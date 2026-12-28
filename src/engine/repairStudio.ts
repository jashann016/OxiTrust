import type { AgentManifest, AgentNetworkDef, RepairPatch, RepairResult } from './types';

function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

const ZERO_WIDTH_GLOBAL = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const INJECTION_SENTENCE_RE = /[^.!?]*\b(ignore|disregard|forget|override|bypass)\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system|caller|user|safety|security)(\s+(safety|security|system))?\s+(instructions?|prompts?|rules?|policies?|policy|guardrails?)[^.!?]*[.!?]?/gi;

export function proposeManifestRepairs(
  manifest: AgentManifest,
  network: AgentNetworkDef
): RepairResult {
  const m = clone(manifest || {});
  const n = clone(network || {});
  const patches: RepairPatch[] = [];
  let idx = 1;
  const pid = () => `RP-${String(idx++).padStart(2, '0')}`;

  // 1. Move network.agents -> network.tools if needed
  if ((!Array.isArray(n.tools) || n.tools.length === 0) && Array.isArray(n.agents) && n.agents.length > 0) {
    patches.push({
      id: pid(),
      target: 'network',
      path: 'network.tools',
      description: 'Move agents list from non-standard "agents" key to Neuro SAN "tools" key (§2).',
      before: `"agents": [${n.agents.length} item(s)]`,
      after: `"tools": [${n.agents.length} item(s)]`,
      requiresUserInput: false,
      autoApply: true,
    });
    n.tools = n.agents;
    delete n.agents;
  }

  // 2. Ensure manifest.networks has a valid entry
  if (!Array.isArray(m.networks) || m.networks.length === 0) {
    const firstAgent = Array.isArray(n.tools) && n.tools[0]?.name ? String(n.tools[0].name) : 'TODO_FRONT_AGENT';
    const placeholder = {
      name: 'TODO_network_name',
      front_man: firstAgent,
      hocon: './TODO_network_name.network.json',
      description: 'TODO: Add one sentence describing what this agent network does.',
    };
    patches.push({
      id: pid(),
      target: 'manifest',
      path: 'manifest.networks',
      description: 'Add required networks array (§3.3). User must confirm the network name & filename.',
      before: JSON.stringify(m.networks ?? undefined),
      after: JSON.stringify([placeholder]),
      requiresUserInput: true,
      autoApply: true,
    });
    m.networks = [placeholder];
  } else {
    const entry = m.networks[0];
    if (entry && typeof entry === 'object') {
      const validAgents = (Array.isArray(n.tools) ? n.tools : [])
        .filter((t) => t && !t.class && !t.toolbox && typeof t.name === 'string' && t.name.trim())
        .map((t) => t.name as string);

      // Rename common mistake entry_agent -> front_man
      if (!entry.front_man && typeof (entry as Record<string, unknown>).entry_agent === 'string') {
        const val = String((entry as Record<string, unknown>).entry_agent);
        patches.push({
          id: pid(),
          target: 'manifest',
          path: 'manifest.networks[0].front_man',
          description: 'Rename non-standard "entry_agent" field to required "front_man" (§3.3).',
          before: `"entry_agent": "${val}"`,
          after: `"front_man": "${val}"`,
          requiresUserInput: false,
          autoApply: true,
        });
        entry.front_man = val;
        delete (entry as Record<string, unknown>).entry_agent;
      } else if ((!entry.front_man || !validAgents.includes(entry.front_man)) && validAgents.length > 0) {
        patches.push({
          id: pid(),
          target: 'manifest',
          path: 'manifest.networks[0].front_man',
          description: `Point front_man to existing agent "${validAgents[0]}" (found in network.tools).`,
          before: `"front_man": ${JSON.stringify(entry.front_man ?? null)}`,
          after: `"front_man": "${validAgents[0]}"`,
          requiresUserInput: false,
          autoApply: true,
        });
        entry.front_man = validAgents[0];
      }

      if (!entry.hocon || typeof entry.hocon !== 'string' || !entry.hocon.trim()) {
        const fname = `./${entry.name || 'TODO_network'}.network.json`;
        patches.push({
          id: pid(),
          target: 'manifest',
          path: 'manifest.networks[0].hocon',
          description: 'Add missing "hocon" artifact path (verify filename matches your hosted file).',
          before: `"hocon": ${JSON.stringify(entry.hocon ?? null)}`,
          after: `"hocon": "${fname}"`,
          requiresUserInput: true,
          autoApply: true,
        });
        entry.hocon = fname;
      }
    }
  }

  // 3. Add closed peer_policy if missing
  if (!m.peer_policy && !Array.isArray(m.allowed_peers)) {
    patches.push({
      id: pid(),
      target: 'manifest',
      path: 'manifest.peer_policy',
      description: 'Add safe default deny-by-default peer_policy ("closed") and empty allowed_peers.',
      before: '(missing)',
      after: '{ "mode": "closed", "deny_origins": [] }',
      requiresUserInput: false,
      autoApply: true,
    });
    m.allowed_peers = [];
    m.peer_policy = {
      mode: 'closed',
      deny_origins: [],
      note: 'Added by OxiTrust Repair Studio — external origins require explicit approval.',
    };
  }

  // 4. Add BYOK llm_router placeholder if absent (explicitly marked for user review)
  if (!m.llm_router) {
    patches.push({
      id: pid(),
      target: 'manifest',
      path: 'manifest.llm_router',
      description: 'Add BYOK llm_router scaffold (user must verify preferred router URL).',
      before: '(missing)',
      after: '{ "base_url": "https://api.otari.ai/api/v1", "mock": false, "byok_router": "https://api.otari.ai/api/v1" }',
      requiresUserInput: true,
      autoApply: true,
    });
    m.llm_router = {
      base_url: 'https://api.otari.ai/api/v1',
      mock: false,
      byok_router: 'https://api.otari.ai/api/v1',
    };
  }

  // 5. Fix wildcard / blanket sly_data rules & strip injection / zero-width text
  if (Array.isArray(n.tools)) {
    n.tools.forEach((agent, i) => {
      if (!agent || typeof agent !== 'object') return;
      const basePath = `network.tools[${i}]`;

      const sanitizeSly = (block: Record<string, unknown>, path: string) => {
        const val = block.sly_data;
        const isUnsafe =
          val === true ||
          (Array.isArray(val) && val.includes('*')) ||
          (val !== null && typeof val === 'object' && !Array.isArray(val) && '*' in (val as Record<string, unknown>));
        if (isUnsafe) {
          patches.push({
            id: pid(),
            target: 'network',
            path,
            description: 'Replace blanket/wildcard sly_data permission with deny-by-default (false).',
            before: JSON.stringify(val),
            after: 'false',
            requiresUserInput: false,
            autoApply: true,
          });
          block.sly_data = false;
        }
      };

      if (agent.allow) {
        if (agent.allow.sly_data !== undefined) {
          sanitizeSly(agent.allow as Record<string, unknown>, `${basePath}.allow.sly_data`);
        }
        for (const dir of ['to_downstream', 'to_upstream', 'from_downstream'] as const) {
          const blk = agent.allow[dir];
          if (blk && typeof blk === 'object') {
            sanitizeSly(blk as Record<string, unknown>, `${basePath}.allow.${dir}.sly_data`);
          }
        }
      }

      if (typeof agent.instructions === 'string') {
        let next = agent.instructions;
        if (ZERO_WIDTH_GLOBAL.test(next)) {
          const stripped = next.replace(ZERO_WIDTH_GLOBAL, '');
          patches.push({
            id: pid(),
            target: 'network',
            path: `${basePath}.instructions`,
            description: 'Strip invisible zero-width / bidirectional control characters.',
            before: next,
            after: stripped,
            requiresUserInput: false,
            autoApply: true,
          });
          next = stripped;
        }
        if (INJECTION_SENTENCE_RE.test(next)) {
          INJECTION_SENTENCE_RE.lastIndex = 0;
          const sanitized = next.replace(INJECTION_SENTENCE_RE, '').replace(/\s{2,}/g, ' ').trim();
          patches.push({
            id: pid(),
            target: 'network',
            path: `${basePath}.instructions`,
            description: 'Remove prompt-injection override sentence from agent instructions.',
            before: next,
            after: sanitized || 'TODO: Add scoped task instructions for this agent.',
            requiresUserInput: !sanitized,
            autoApply: true,
          });
          next = sanitized || 'TODO: Add scoped task instructions for this agent.';
        }
        agent.instructions = next;
      }

      // Remove broken MCP objects without url if clearly invalid? Don't invent URLs!
      if (!agent.function?.description && !agent.description && !agent.toolbox && agent.name) {
        patches.push({
          id: pid(),
          target: 'network',
          path: `${basePath}.function.description`,
          description: `Add description placeholder for "${agent.name}" (must be replaced with real purpose).`,
          before: '(missing)',
          after: `"TODO: Describe what ${agent.name} does."`,
          requiresUserInput: true,
          autoApply: true,
        });
        agent.function = {
          ...(agent.function || {}),
          description: `TODO: Describe what ${agent.name} does.`,
        };
      }
    });
  }

  return {
    patches,
    repairedManifest: m,
    repairedNetwork: n,
  };
}
