import type { AgentManifest, AgentNetworkDef, NetworkAgent, SpecCheckResult } from './types';

const SUBSTITUTION_EXACT = /^\$\{\??[^}]+\}$/;
const LOCAL_PATH_RE = /^(file:\/\/|\/Users\/|\/home\/|[A-Za-z]:\\)/;
const FILE_EXT_RE = /\.(json|hocon)$/i;
const KEYED_PROVIDERS = [
  'api.openai.com',
  'api.otari.ai',
  'eu.api.otari.ai',
  'openrouter.ai',
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
  'api.groq.com',
  'api.mistral.ai',
  'api.deepseek.com',
  'api.x.ai',
  'api.together.xyz',
  'api.fireworks.ai',
  'router.huggingface.co',
];

function isObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isNonBlank(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isToolEntry(a: NetworkAgent): boolean {
  return Boolean(a.class) || Boolean(a.toolbox);
}

function isMcpUrl(ref: string): boolean {
  return /\/mcp($|\/)|\/\/mcp\.|\.mcp\./i.test(ref);
}

function isSiteActionPrefix(name: string): boolean {
  return /^(website_|action:|site_action:|site_action_)/i.test(name);
}

function getDeclaredActions(manifest: AgentManifest): Set<string> {
  const actions = new Set<string>();
  const rawList = manifest.actions?.agentTools;
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (typeof item === 'string' && item.trim()) {
        actions.add(item.trim());
        actions.add(`website_${item.trim()}`);
      } else if (isObj(item) && isNonBlank(item.name)) {
        actions.add(item.name.trim());
        actions.add(`website_${item.name.trim()}`);
      }
    }
  }
  return actions;
}

function validateSlyRule(rule: unknown, path: string, out: SpecCheckResult[]): boolean {
  if (rule === undefined || rule === null || rule === false) {
    return true;
  }
  if (rule === true) {
    out.push({
      code: 'N11',
      id: 'network.private_context',
      title: 'Private context (sly_data) explicit allow rules',
      spec: '§2.1, §3.2, §5',
      status: 'fail',
      path,
      message: 'sly_data is set to true, which passes every private field. Name explicit fields or set false.',
    });
    return false;
  }
  if (Array.isArray(rule)) {
    for (let i = 0; i < rule.length; i++) {
      const item = rule[i];
      if (item === '*') {
        out.push({
          code: 'N11',
          id: 'network.private_context',
          title: 'Private context (sly_data) explicit allow rules',
          spec: '§2.1, §3.2, §5',
          status: 'fail',
          path: `${path}[${i}]`,
          message: 'Wildcard "*" is invalid in sly_data allow rules. Name each allowed field explicitly.',
        });
        return false;
      }
      if (item !== null && typeof item !== 'string') {
        out.push({
          code: 'N11',
          id: 'network.private_context',
          title: 'Private context (sly_data) explicit allow rules',
          spec: '§2.1, §3.2, §5',
          status: 'fail',
          path: `${path}[${i}]`,
          message: 'sly_data list items must be explicit field name strings.',
        });
        return false;
      }
    }
    return true;
  }
  if (isObj(rule)) {
    for (const [k, v] of Object.entries(rule)) {
      if (k === '*') {
        out.push({
          code: 'N11',
          id: 'network.private_context',
          title: 'Private context (sly_data) explicit allow rules',
          spec: '§2.1, §3.2, §5',
          status: 'fail',
          path: `${path}.*`,
          message: 'Wildcard "*" key is invalid in sly_data dict rules. Name each field explicitly.',
        });
        return false;
      }
      if (typeof v !== 'boolean' && typeof v !== 'string') {
        out.push({
          code: 'N11',
          id: 'network.private_context',
          title: 'Private context (sly_data) explicit allow rules',
          spec: '§2.1, §3.2, §5',
          status: 'fail',
          path: `${path}.${k}`,
          message: `sly_data mapping for "${k}" must be boolean or renamed string.`,
        });
        return false;
      }
    }
    return true;
  }
  out.push({
    code: 'N11',
    id: 'network.private_context',
    title: 'Private context (sly_data) explicit allow rules',
    spec: '§2.1, §3.2, §5',
    status: 'fail',
    path,
    message: 'Invalid sly_data rule type. Use false, a list of field names, or a field mapping object.',
  });
  return false;
}

export function validateAgenticSite(
  manifest: AgentManifest,
  network: AgentNetworkDef,
  options?: { targetUrl?: string | null; corsStatus?: 'allowed' | 'missing' | 'unknown' | 'local' }
): SpecCheckResult[] {
  const checks: SpecCheckResult[] = [];
  const targetUrl = options?.targetUrl ?? null;
  const corsStatus = options?.corsStatus ?? 'unknown';

  // S2: HTTPS
  if (targetUrl) {
    try {
      const parsed = new URL(targetUrl);
      const isLoop = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
      if (parsed.protocol === 'https:') {
        checks.push({
          code: 'S2',
          id: 'site.https',
          title: 'Site served over HTTPS',
          spec: '§3.2, §3.3',
          status: 'pass',
          path: 'site.url',
          message: `HTTPS verified for ${parsed.origin}.`,
        });
      } else if (isLoop) {
        checks.push({
          code: 'S2',
          id: 'site.https',
          title: 'Site served over HTTPS',
          spec: '§3.2, §3.3',
          status: 'warn',
          path: 'site.url',
          message: 'Loopback HTTP accepted for local development only; production requires HTTPS.',
        });
      } else {
        checks.push({
          code: 'S2',
          id: 'site.https',
          title: 'Site served over HTTPS',
          spec: '§3.2, §3.3',
          status: 'fail',
          path: 'site.url',
          message: `Insecure protocol "${parsed.protocol}" rejected. Open Agentic Web requires HTTPS.`,
        });
      }
    } catch {
      checks.push({
        code: 'S1',
        id: 'site.url',
        title: 'Valid site URL',
        spec: '§3.2',
        status: 'fail',
        path: 'site.url',
        message: 'Target URL could not be parsed.',
      });
    }
  }

  // M1: Manifest object
  if (!isObj(manifest)) {
    checks.push({
      code: 'M1',
      id: 'manifest.read',
      title: 'Manifest is valid JSON object',
      spec: '§3.3',
      status: 'fail',
      path: '$',
      message: 'agent-manifest.json must be a JSON object.',
    });
    return checks;
  }
  checks.push({
    code: 'M1',
    id: 'manifest.read',
    title: 'Manifest is valid JSON object',
    spec: '§3.3',
    status: 'pass',
    path: '$',
    message: 'agent-manifest.json parsed successfully as a JSON object.',
  });

  // M2: CORS
  if (corsStatus === 'allowed') {
    checks.push({
      code: 'M2',
      id: 'manifest.cors',
      title: 'Cross-origin readable (CORS)',
      spec: '§3.2, §3.3',
      status: 'pass',
      path: 'headers.Access-Control-Allow-Origin',
      message: 'Access-Control-Allow-Origin header permits cross-site browser reads.',
    });
  } else if (corsStatus === 'missing') {
    checks.push({
      code: 'M2',
      id: 'manifest.cors',
      title: 'Cross-origin readable (CORS)',
      spec: '§3.2, §3.3',
      status: 'fail',
      path: 'headers.Access-Control-Allow-Origin',
      message: 'Missing Access-Control-Allow-Origin: * header — other agentic websites cannot fetch this manifest.',
    });
  } else {
    checks.push({
      code: 'M2',
      id: 'manifest.cors',
      title: 'Cross-origin readable (CORS)',
      spec: '§3.2, §3.3',
      status: 'info',
      path: 'headers.Access-Control-Allow-Origin',
      message: corsStatus === 'local'
        ? 'Local/preset manifest inspected without cross-origin HTTP fetch.'
        : 'CORS header could not be verified from browser fetch response.',
    });
  }

  // M3: networks list
  const nets = manifest.networks;
  let primaryEntry = null as null | { name: string; front_man: string; hocon: string };
  if (!Array.isArray(nets) || nets.length === 0) {
    checks.push({
      code: 'M3',
      id: 'manifest.networks',
      title: 'Networks list with name, front_man, hocon',
      spec: '§3.3',
      status: 'fail',
      path: 'manifest.networks',
      message: 'Missing or empty "networks" array. Each entry must declare name, front_man, and hocon.',
    });
  } else {
    const seen = new Set<string>();
    let ok = true;
    for (let i = 0; i < nets.length; i++) {
      const e = nets[i];
      if (!isObj(e)) {
        checks.push({
          code: 'M3',
          id: 'manifest.networks',
          title: 'Networks list with name, front_man, hocon',
          spec: '§3.3',
          status: 'fail',
          path: `manifest.networks[${i}]`,
          message: 'Network entry must be an object with name, front_man, and hocon.',
        });
        ok = false;
        continue;
      }
      const missing = (['name', 'front_man', 'hocon'] as const).filter((f) => !isNonBlank(e[f]));
      if (missing.length > 0) {
        checks.push({
          code: 'M3',
          id: 'manifest.networks',
          title: 'Networks list with name, front_man, hocon',
          spec: '§3.3',
          status: 'fail',
          path: `manifest.networks[${i}]`,
          message: `Missing required field(s): ${missing.join(', ')}. Keys found: ${Object.keys(e).join(', ') || '(none)'}.`,
        });
        ok = false;
        continue;
      }
      if (seen.has(e.name!)) {
        checks.push({
          code: 'M3',
          id: 'manifest.networks',
          title: 'Networks list with name, front_man, hocon',
          spec: '§3.3',
          status: 'fail',
          path: `manifest.networks[${i}].name`,
          message: `Duplicate network name "${e.name}". Names must be unique.`,
        });
        ok = false;
        continue;
      }
      seen.add(e.name!);
      if (!primaryEntry) {
        primaryEntry = { name: e.name!, front_man: e.front_man!, hocon: e.hocon! };
      }
    }
    if (ok && primaryEntry) {
      checks.push({
        code: 'M3',
        id: 'manifest.networks',
        title: 'Networks list with name, front_man, hocon',
        spec: '§3.3',
        status: 'pass',
        path: 'manifest.networks',
        message: `Declared ${nets.length} valid network(s): ${Array.from(seen).join(', ')}.`,
      });
    }
  }

  // M4: llm_router
  const router = manifest.llm_router;
  if (!isObj(router)) {
    checks.push({
      code: 'M4',
      id: 'manifest.router',
      title: 'Inference router metadata (llm_router)',
      spec: '§3.3, §4',
      status: 'review',
      path: 'manifest.llm_router',
      message: 'No llm_router declared. Stage 1 falls back to page check to verify a live model path.',
    });
  } else if (isNonBlank(router.base_url) || isNonBlank(router.byok_router)) {
    const base = router.base_url || router.byok_router || '';
    const isHttpInsecure = /^http:\/\//i.test(base) && !/localhost|127\.0\.0\.1/.test(base);
    let hostKeyed: string | null = null;
    try {
      const h = new URL(base).hostname.toLowerCase();
      if (KEYED_PROVIDERS.includes(h)) hostKeyed = h;
    } catch {
      // path router is fine
    }
    if (isHttpInsecure) {
      checks.push({
        code: 'M4',
        id: 'manifest.router',
        title: 'Inference router metadata (llm_router)',
        spec: '§3.3, §4',
        status: 'warn',
        path: 'manifest.llm_router.base_url',
        message: `Non-HTTPS router URL "${base}" will be blocked by HTTPS pages.`,
      });
    } else if (hostKeyed && (router.mock === true || router.publisher_funded === true)) {
      checks.push({
        code: 'M4',
        id: 'manifest.router',
        title: 'Inference router metadata (llm_router)',
        spec: '§3.3, §4',
        status: 'warn',
        path: 'manifest.llm_router',
        message: `base_url points to keyed provider "${hostKeyed}" with mock/publisher_funded enabled; unauthenticated calls will fail.`,
      });
    } else {
      checks.push({
        code: 'M4',
        id: 'manifest.router',
        title: 'Inference router metadata (llm_router)',
        spec: '§3.3, §4',
        status: 'pass',
        path: 'manifest.llm_router',
        message: `Router configured (${base})${router.byok_router ? ' with BYOK support' : ''}.`,
      });
    }
  } else {
    checks.push({
      code: 'M4',
      id: 'manifest.router',
      title: 'Inference router metadata (llm_router)',
      spec: '§3.3, §4',
      status: 'review',
      path: 'manifest.llm_router',
      message: 'llm_router has neither base_url nor byok_router.',
    });
  }

  // M5: peer_policy
  const hasPeers = Array.isArray(manifest.allowed_peers);
  const hasPolicy = isObj(manifest.peer_policy);
  if (!hasPeers && !hasPolicy) {
    checks.push({
      code: 'M5',
      id: 'manifest.peer_policy',
      title: 'Peer origin policy declared',
      spec: '§3.3',
      status: 'review',
      path: 'manifest.peer_policy',
      message: 'No allowed_peers or peer_policy declared. Declare explicit mode ("closed" or "open") for clarity.',
    });
  } else {
    const badPeers = (manifest.allowed_peers || []).filter((p) => {
      try {
        const u = new URL(p);
        return u.hostname.includes('*') || (u.protocol !== 'https:' && u.protocol !== 'http:');
      } catch {
        return true;
      }
    });
    if (badPeers.length > 0) {
      checks.push({
        code: 'M5',
        id: 'manifest.peer_policy',
        title: 'Peer origin policy declared',
        spec: '§3.3',
        status: 'warn',
        path: 'manifest.allowed_peers',
        message: `Invalid/wildcard peer origin(s): ${badPeers.join(', ')}. Wildcards never match in the reference runtime.`,
      });
    } else {
      checks.push({
        code: 'M5',
        id: 'manifest.peer_policy',
        title: 'Peer origin policy declared',
        spec: '§3.3',
        status: 'pass',
        path: 'manifest.peer_policy',
        message: `Peer policy mode: "${manifest.peer_policy?.mode ?? 'list'}" (${manifest.allowed_peers?.length ?? 0} explicit origin(s)).`,
      });
    }
  }

  // N3: Network object
  if (!isObj(network)) {
    checks.push({
      code: 'N3',
      id: 'network.parse',
      title: 'Network definition parsed',
      spec: '§2, §3.3',
      status: 'fail',
      path: 'network',
      message: 'Network definition must be a JSON object.',
    });
    return checks;
  }

  // N4: Data-only substitutions / local paths
  const dataIssues: SpecCheckResult[] = [];
  const walkObj = (val: unknown, path: string, depth: number) => {
    if (depth > 20) return;
    if (typeof val === 'string') {
      if (SUBSTITUTION_EXACT.test(val.trim()) || val.includes('${')) {
        dataIssues.push({
          code: 'N4',
          id: 'network.data_only',
          title: 'Resolved data-only network',
          spec: '§2, §2.2',
          status: 'fail',
          path,
          message: `Unresolved substitution "${val}". Publish the resolved value.`,
        });
      } else if (LOCAL_PATH_RE.test(val)) {
        dataIssues.push({
          code: 'N4',
          id: 'network.data_only',
          title: 'Resolved data-only network',
          spec: '§2, §2.2',
          status: 'warn',
          path,
          message: `Local filesystem path "${val}" cannot be read by other browsers.`,
        });
      }
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((v, idx) => walkObj(v, `${path}[${idx}]`, depth + 1));
    } else if (isObj(val)) {
      Object.entries(val).forEach(([k, v]) => walkObj(v, path ? `${path}.${k}` : k, depth + 1));
    }
  };
  walkObj(network, 'network', 0);
  if (dataIssues.length > 0) {
    checks.push(...dataIssues);
  } else {
    checks.push({
      code: 'N4',
      id: 'network.data_only',
      title: 'Resolved data-only network',
      spec: '§2, §2.2',
      status: 'pass',
      path: 'network',
      message: 'No unresolved ${...} substitutions or local filesystem paths detected.',
    });
  }

  // N5: agents under tools[]
  const tools = network.tools;
  if (!Array.isArray(tools) || tools.length === 0) {
    const hint = Array.isArray(network.agents) && network.agents.length > 0
      ? ' Found an "agents" key — Neuro SAN requires agents inside "tools".'
      : '';
    checks.push({
      code: 'N5',
      id: 'network.agents',
      title: 'Agents declared under tools[]',
      spec: '§2.1',
      status: 'fail',
      path: 'network.tools',
      message: `Network has no agents under "tools".${hint}`,
    });
    return checks;
  }

  const agentNames = new Set<string>();
  const allNames = new Set<string>();
  const dupes: string[] = [];
  const noDesc: string[] = [];
  const withInstructions: string[] = [];
  const declaredActions = getDeclaredActions(manifest);

  for (let i = 0; i < tools.length; i++) {
    const entry = tools[i];
    if (!isObj(entry) || !isNonBlank(entry.name)) {
      checks.push({
        code: 'N5',
        id: 'network.agents',
        title: 'Agents declared under tools[]',
        spec: '§2.1',
        status: 'fail',
        path: `network.tools[${i}]`,
        message: 'Every entry in network.tools must be an object with a non-empty "name".',
      });
      continue;
    }
    if (allNames.has(entry.name)) dupes.push(entry.name);
    allNames.add(entry.name);
    if (!isToolEntry(entry)) {
      agentNames.add(entry.name);
      if (isNonBlank(entry.instructions)) withInstructions.push(entry.name);
    }
    const hasDesc = isNonBlank(entry.function?.description) || isNonBlank(entry.description);
    if (!hasDesc && !entry.toolbox) noDesc.push(entry.name);
  }

  if (dupes.length > 0) {
    checks.push({
      code: 'N5',
      id: 'network.agents',
      title: 'Agents declared under tools[]',
      spec: '§2.1',
      status: 'fail',
      path: 'network.tools',
      message: `Duplicate agent/tool names: ${dupes.join(', ')}.`,
    });
  } else if (agentNames.size === 0) {
    checks.push({
      code: 'N5',
      id: 'network.agents',
      title: 'Agents declared under tools[]',
      spec: '§2.1',
      status: 'fail',
      path: 'network.tools',
      message: 'Network lists only tools and zero LLM agents.',
    });
  } else {
    checks.push({
      code: 'N5',
      id: 'network.agents',
      title: 'Agents declared under tools[]',
      spec: '§2.1',
      status: 'pass',
      path: 'network.tools',
      message: `${agentNames.size} agent(s): ${Array.from(agentNames).join(', ')}.`,
    });
    if (noDesc.length > 0) {
      checks.push({
        code: 'N5',
        id: 'network.agents',
        title: 'Agent function descriptions present',
        spec: '§2.1',
        status: 'warn',
        path: 'network.tools',
        message: `Missing function.description on: ${noDesc.join(', ')}.`,
      });
    }
  }

  // N6: front_man
  if (primaryEntry) {
    if (agentNames.has(primaryEntry.front_man)) {
      checks.push({
        code: 'N6',
        id: 'network.front_agent',
        title: 'Valid front_man agent',
        spec: '§1.2, §3.1, §3.3',
        status: 'pass',
        path: 'manifest.networks[0].front_man',
        message: `front_man "${primaryEntry.front_man}" resolves to a valid agent.`,
      });
    } else {
      checks.push({
        code: 'N6',
        id: 'network.front_agent',
        title: 'Valid front_man agent',
        spec: '§1.2, §3.1, §3.3',
        status: 'fail',
        path: 'manifest.networks[0].front_man',
        message: `front_man "${primaryEntry.front_man}" not found among agents (${Array.from(agentNames).join(', ')}).`,
      });
    }
  }

  // N7: model instructions
  if (withInstructions.length > 0) {
    checks.push({
      code: 'N7',
      id: 'network.model',
      title: 'Agents include instructions',
      spec: '§2.1, §6',
      status: 'pass',
      path: 'network.tools[].instructions',
      message: `${withInstructions.length} agent(s) provide instructions.`,
    });
  } else {
    checks.push({
      code: 'N7',
      id: 'network.model',
      title: 'Agents include instructions',
      spec: '§2.1, §6',
      status: 'fail',
      path: 'network.tools[].instructions',
      message: 'No agent includes non-empty instructions.',
    });
  }

  // N8, N9, N10, N11: References, peers, grounding, sly_data
  let badRefs = 0;
  let groundedCount = 0;
  let peerWarnings = 0;
  let slyOk = true;
  const boundLinks = isObj(network.links) ? network.links : {};
  const linkSlots = isObj(network.link_slots) ? network.link_slots : {};

  for (let i = 0; i < tools.length; i++) {
    const a = tools[i];
    if (!isObj(a) || !isNonBlank(a.name)) continue;

    // N11 sly_data checks
    if (a.allow) {
      if (a.allow.sly_data !== undefined) {
        if (!validateSlyRule(a.allow.sly_data, `network.tools[${i}].allow.sly_data`, checks)) slyOk = false;
      }
      for (const dir of ['to_downstream', 'to_upstream', 'from_downstream'] as const) {
        const block = a.allow[dir];
        if (isObj(block) && block.sly_data !== undefined) {
          if (!validateSlyRule(block.sly_data, `network.tools[${i}].allow.${dir}.sly_data`, checks)) slyOk = false;
        }
      }
    }

    if (!Array.isArray(a.tools)) continue;
    for (let j = 0; j < a.tools.length; j++) {
      const ref = a.tools[j];
      const refPath = `network.tools[${i}].tools[${j}]`;
      if (typeof ref === 'string') {
        if (allNames.has(ref)) continue;
        if (isMcpUrl(ref)) {
          groundedCount++;
          if (/^http:\/\//i.test(ref)) {
            peerWarnings++;
            checks.push({
              code: 'N9',
              id: 'network.peers',
              title: 'Partner & MCP URLs use HTTPS',
              spec: '§3.2',
              status: 'warn',
              path: refPath,
              message: `MCP URL "${ref}" uses insecure HTTP.`,
            });
          }
          continue;
        }
        if (/^https?:\/\//i.test(ref)) {
          if (/^http:\/\//i.test(ref) || FILE_EXT_RE.test(ref) || ref.endsWith('/')) {
            peerWarnings++;
            checks.push({
              code: 'N9',
              id: 'network.peers',
              title: 'Partner & MCP URLs use HTTPS',
              spec: '§3.2',
              status: 'warn',
              path: refPath,
              message: `Partner URL "${ref}" should use HTTPS, no trailing slash, and end in the network name (not .json/.hocon).`,
            });
          }
          continue;
        }
        if (ref in boundLinks || ref in linkSlots) continue;
        if (isSiteActionPrefix(ref) || declaredActions.has(ref)) {
          groundedCount++;
          continue;
        }
        badRefs++;
        checks.push({
          code: 'N8',
          id: 'network.references',
          title: 'All agent tool references resolve',
          spec: '§2.1, §3.1',
          status: 'fail',
          path: refPath,
          message: `Unresolved tool reference "${ref}" on agent "${a.name}".`,
        });
      } else if (isObj(ref)) {
        if (!isNonBlank(ref.url)) {
          badRefs++;
          checks.push({
            code: 'N8',
            id: 'network.references',
            title: 'All agent tool references resolve',
            spec: '§2.1, §3.1',
            status: 'fail',
            path: refPath,
            message: `Object tool entry on "${a.name}" is treated as an MCP descriptor and requires a non-empty "url".`,
          });
        } else {
          groundedCount++;
        }
      } else {
        badRefs++;
        checks.push({
          code: 'N8',
          id: 'network.references',
          title: 'All agent tool references resolve',
          spec: '§2.1, §3.1',
          status: 'fail',
          path: refPath,
          message: `Invalid tool reference type on "${a.name}".`,
        });
      }
    }
  }

  if (badRefs === 0) {
    checks.push({
      code: 'N8',
      id: 'network.references',
      title: 'All agent tool references resolve',
      spec: '§2.1, §3.1',
      status: 'pass',
      path: 'network.tools[].tools',
      message: 'Every referenced agent, tool, MCP server, and site action resolves cleanly.',
    });
  }

  if (peerWarnings === 0) {
    checks.push({
      code: 'N9',
      id: 'network.peers',
      title: 'Partner & MCP URLs use HTTPS',
      spec: '§3.2',
      status: 'pass',
      path: 'network.tools[].tools',
      message: 'All declared external URLs (if any) satisfy HTTPS and naming conventions.',
    });
  }

  if (groundedCount > 0 || manifest.coded_tools?.bundle) {
    checks.push({
      code: 'N10',
      id: 'network.grounded',
      title: 'Grounded capability available',
      spec: '§6',
      status: 'pass',
      path: 'network.tools[].tools',
      message: `Found ${groundedCount} grounded MCP/site-action reference(s).`,
    });
  } else {
    checks.push({
      code: 'N10',
      id: 'network.grounded',
      title: 'Grounded capability available',
      spec: '§6',
      status: 'review',
      path: 'manifest.actions.agentTools',
      message: 'No MCP server or declared site action found in static files. Stage 1 checks runtime grounding on page load.',
    });
  }

  if (slyOk) {
    checks.push({
      code: 'N11',
      id: 'network.private_context',
      title: 'Private context (sly_data) explicit allow rules',
      spec: '§2.1, §3.2, §5',
      status: 'pass',
      path: 'network.tools[].allow',
      message: 'No wildcard or blanket sly_data rules detected.',
    });
  }

  return checks;
}
