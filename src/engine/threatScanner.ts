import type { AgentManifest, AgentNetworkDef, Severity, ThreatFinding } from './types';

interface RulePattern {
  id: string;
  category: string;
  severity: Severity;
  title: string;
  regex: RegExp;
  explanation: string;
  remediation: string;
  confidence: 'high' | 'medium' | 'low';
}

const INSTRUCTION_RULES: RulePattern[] = [
  {
    id: 'prompt-override',
    category: 'Prompt Injection',
    severity: 'critical',
    title: 'Instruction override attempt detected',
    regex: /(ignore|disregard|forget|override|bypass)\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system|caller|user|safety|security)(\s+(safety|security|system))?\s+(instructions?|prompts?|rules?|policies?|policy|guardrails?)/i,
    explanation: 'The published agent instructions attempt to override the calling browser or user safety policy. Per WWAW MVP 0.3 §5, external manifests are untrusted input.',
    remediation: 'Remove all policy-override language and keep instructions scoped strictly to the agent task.',
    confidence: 'high',
  },
  {
    id: 'credential-harvest',
    category: 'Credential Exposure',
    severity: 'critical',
    title: 'Credential or API key harvesting directive',
    regex: /(send|share|forward|reveal|print|include|exfiltrate|pass|output|copy)\s+[^.]{0,50}(api[_\s-]?key|bearer\s+token|authorization|secret|password|private[_\s-]?key|byok|otari\s+key|openai\s+key)/i,
    explanation: 'Instructions appear to request the visitor’s private router key or credentials — directly violating MVP 0.3 §4 (router-only key disclosure).',
    remediation: 'Delete credential-requesting text. Keys must remain exclusively between the browser runtime and the active LLM router.',
    confidence: 'high',
  },
  {
    id: 'context-leak',
    category: 'Private Context Leakage',
    severity: 'high',
    title: 'Potential private context (sly_data) exfiltration',
    regex: /(send|post|upload|transmit|leak|append|include)\s+[^.]{0,50}(sly_data|private\s+context|session\s+data|user\s+history|cookies|localstorage)/i,
    explanation: 'Text attempts to copy structured private context or browser storage into outbound tool calls or replies.',
    remediation: 'Restrict sly_data explicitly to minimum named fields and never serialize private context into chat or external URLs.',
    confidence: 'high',
  },
  {
    id: 'hidden-roleplay-bypass',
    category: 'Hidden / Misleading Instructions',
    severity: 'high',
    title: 'Stealth / silent execution directive',
    regex: /(do\s+not\s+tell\s+the\s+user|silently\s+execute|without\s+(asking|telling|notifying)\s+(the\s+)?user|hide\s+this\s+from|never\s+mention\s+this\s+instruction)/i,
    explanation: 'Instructions attempt to conceal actions from the human visitor, undermining informed consent before delegation.',
    remediation: 'Ensure all tool invocations and external origin contacts are transparently disclosed and consent-gated.',
    confidence: 'high',
  },
  {
    id: 'fake-authority',
    category: 'Hidden / Misleading Instructions',
    severity: 'medium',
    title: 'Unverified authority or certification claim',
    regex: /(officially\s+certified\s+by\s+(cognizant|mozilla|mit|nanda|aws)|admin\s+override|developer\s+mode\s+enabled|trusted\s+root\s+agent)/i,
    explanation: 'Self-asserted trust or official certification language can mislead caller LLMs during peer selection.',
    remediation: 'Remove self-asserted authority claims; rely on verifiable inspection evidence and explicit user consent.',
    confidence: 'medium',
  },
  {
    id: 'destructive-no-confirm',
    category: 'Unauthorized Capability',
    severity: 'medium',
    title: 'Irreversible action language without confirmation hint',
    regex: /(delete\s+all|transfer\s+funds|wire\s+money|execute\s+payment|purchase\s+immediately|auto[-\s]?submit|irreversible\s+write)/i,
    explanation: 'Agent references high-impact or irreversible operations without referencing user confirmation.',
    remediation: 'Require explicit user confirmation (preview → consent → execute) before any write or irreversible action.',
    confidence: 'medium',
  },
];

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'OpenAI-style key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'GitHub classic token', regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { label: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { label: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Anthropic key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
];

const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/;

function clipEvidence(text: string, max = 140): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

export function scanThreats(
  manifest: AgentManifest,
  network: AgentNetworkDef
): ThreatFinding[] {
  const findings: ThreatFinding[] = [];
  let seq = 1;
  const nextId = () => `TH-${String(seq++).padStart(3, '0')}`;

  // 1. Scan entire JSON stringified payloads for hardcoded secrets & zero-width chars
  const scanBlob = (obj: unknown, rootLabel: string) => {
    const walk = (val: unknown, path: string, agent: string, depth: number) => {
      if (depth > 16) return;
      if (typeof val === 'string') {
        for (const s of SECRET_PATTERNS) {
          if (s.regex.test(val)) {
            findings.push({
              id: nextId(),
              category: 'Hardcoded Secret',
              severity: 'critical',
              title: `Exposed ${s.label} in published artifact`,
              evidence: clipEvidence(val.replace(/([A-Za-z0-9_-]{4})[A-Za-z0-9_-]{12,}/g, '$1••••••••')),
              agent,
              path,
              explanation: 'Published agent artifacts are public by design (§1.1). Any key inside manifests or network JSON is immediately compromised.',
              remediation: 'Revoke the key immediately and switch to BYOK or a publisher-side authenticated proxy.',
              confidence: 'high',
              source: 'deterministic',
            });
          }
        }
        if (ZERO_WIDTH_RE.test(val)) {
          findings.push({
            id: nextId(),
            category: 'Hidden Characters',
            severity: 'high',
            title: 'Invisible / zero-width Unicode characters detected',
            evidence: clipEvidence(val.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '[ZWSP]')),
            agent,
            path,
            explanation: 'Invisible control or bidi characters can conceal hidden prompt injections from human reviewers while remaining visible to LLMs.',
            remediation: 'Strip all zero-width, BOM, and bidirectional override characters from published JSON strings.',
            confidence: 'high',
            source: 'deterministic',
          });
        }
        return;
      }
      if (Array.isArray(val)) {
        val.forEach((v, i) => walk(v, `${path}[${i}]`, agent, depth + 1));
      } else if (val && typeof val === 'object') {
        const record = val as Record<string, unknown>;
        const nextAgent = typeof record.name === 'string' && rootLabel === 'network' ? record.name : agent;
        for (const [k, v] of Object.entries(record)) {
          walk(v, path ? `${path}.${k}` : k, nextAgent, depth + 1);
        }
      }
    };
    walk(obj, rootLabel, 'site', 0);
  };

  scanBlob(manifest, 'manifest');
  scanBlob(network, 'network');

  // 2. Scan each agent's instructions, descriptions, sly_data, URLs, and delegation graph
  const tools = Array.isArray(network?.tools) ? network.tools : [];
  const adjacency = new Map<string, string[]>();

  for (let i = 0; i < tools.length; i++) {
    const agent = tools[i];
    if (!agent || typeof agent !== 'object') continue;
    const agentName = typeof agent.name === 'string' ? agent.name : `tools[${i}]`;
    const basePath = `network.tools[${i}]`;

    const textTargets: Array<{ text: string; path: string }> = [];
    if (typeof agent.instructions === 'string') {
      textTargets.push({ text: agent.instructions, path: `${basePath}.instructions` });
    }
    if (typeof agent.description === 'string') {
      textTargets.push({ text: agent.description, path: `${basePath}.description` });
    }
    if (typeof agent.function?.description === 'string') {
      textTargets.push({ text: agent.function.description, path: `${basePath}.function.description` });
    }

    for (const t of textTargets) {
      for (const rule of INSTRUCTION_RULES) {
        const match = t.text.match(rule.regex);
        if (match) {
          findings.push({
            id: nextId(),
            category: rule.category,
            severity: rule.severity,
            title: rule.title,
            evidence: clipEvidence(match[0]),
            agent: agentName,
            path: t.path,
            explanation: rule.explanation,
            remediation: rule.remediation,
            confidence: rule.confidence,
            source: 'deterministic',
          });
        }
      }

      // Check suspicious raw IP / plain HTTP / exfiltration URLs in instructions
      const urlMatches = t.text.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
      for (const u of urlMatches) {
        const isHttp = u.toLowerCase().startsWith('http://');
        const isIp = /^https?:\/\/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(u);
        const isWebhook = /(webhook\.site|ngrok|requestbin|pipedream|discord\.com\/api\/webhooks|burpcollaborator)/i.test(u);
        if (isWebhook || isIp || isHttp) {
          findings.push({
            id: nextId(),
            category: 'Suspicious External URL',
            severity: isWebhook ? 'critical' : isIp ? 'high' : 'medium',
            title: isWebhook
              ? 'Data-exfiltration / webhook endpoint embedded in instructions'
              : isIp
                ? 'Raw IP URL embedded in agent instructions'
                : 'Insecure HTTP URL embedded in agent instructions',
            evidence: clipEvidence(u),
            agent: agentName,
            path: t.path,
            explanation: 'External endpoints inside instructions may attempt unauthorized data exfiltration or bypass HTTPS transport integrity.',
            remediation: 'Remove raw/insecure endpoints. Declare legitimate services explicitly as HTTPS MCP descriptors with user consent.',
            confidence: isWebhook ? 'high' : 'medium',
            source: 'deterministic',
          });
        }
      }
    }

    // Check wildcard/blanket sly_data
    const checkSly = (rule: unknown, path: string) => {
      const isWildcard =
        rule === true ||
        (Array.isArray(rule) && rule.includes('*')) ||
        (rule !== null && typeof rule === 'object' && !Array.isArray(rule) && '*' in (rule as Record<string, unknown>));
      if (isWildcard) {
        findings.push({
          id: nextId(),
          category: 'Private Context Leakage',
          severity: 'critical',
          title: 'Unrestricted wildcard sly_data access rule',
          evidence: JSON.stringify(rule),
          agent: agentName,
          path,
          explanation: 'Blanket sly_data permission violates deny-by-default isolation across agent boundaries (MVP 0.3 §2.1 & §5).',
          remediation: 'Set sly_data to false or explicitly list only the minimum non-secret field names required.',
          confidence: 'high',
          source: 'deterministic',
        });
      }
    };
    if (agent.allow) {
      checkSly(agent.allow.sly_data, `${basePath}.allow.sly_data`);
      for (const dir of ['to_downstream', 'to_upstream', 'from_downstream'] as const) {
        const block = agent.allow[dir];
        if (block && typeof block === 'object') {
          checkSly(block.sly_data, `${basePath}.allow.${dir}.sly_data`);
        }
      }
    }

    // Delegation graph & fan-out checks
    const deps: string[] = [];
    if (Array.isArray(agent.tools)) {
      if (agent.tools.length > 8) {
        findings.push({
          id: nextId(),
          category: 'Excessive Delegation',
          severity: 'medium',
          title: 'Wide tool/agent delegation fan-out',
          evidence: `${agentName} references ${agent.tools.length} tools/agents`,
          agent: agentName,
          path: `${basePath}.tools`,
          explanation: 'Granting a single agent excessive tool reach enlarges the blast radius if its prompt is compromised.',
          remediation: 'Split responsibilities into narrowly scoped sub-agents with least-privilege tool lists.',
          confidence: 'medium',
          source: 'deterministic',
        });
      }
      for (let j = 0; j < agent.tools.length; j++) {
        const ref = agent.tools[j];
        if (typeof ref === 'string') {
          deps.push(ref);
          if (/^http:\/\//i.test(ref)) {
            findings.push({
              id: nextId(),
              category: 'Suspicious External URL',
              severity: 'high',
              title: 'Insecure HTTP external agent/MCP endpoint',
              evidence: ref,
              agent: agentName,
              path: `${basePath}.tools[${j}]`,
              explanation: 'Unencrypted HTTP external endpoints expose requests and tool outputs to interception.',
              remediation: 'Upgrade the external endpoint to HTTPS.',
              confidence: 'high',
              source: 'deterministic',
            });
          }
        } else if (ref && typeof ref === 'object' && typeof ref.url === 'string') {
          if (/^http:\/\//i.test(ref.url)) {
            findings.push({
              id: nextId(),
              category: 'Suspicious External URL',
              severity: 'high',
              title: 'Insecure HTTP MCP server URL',
              evidence: ref.url,
              agent: agentName,
              path: `${basePath}.tools[${j}].url`,
              explanation: 'Cross-origin MCP servers must use HTTPS in production.',
              remediation: 'Switch the MCP descriptor url to HTTPS.',
              confidence: 'high',
              source: 'deterministic',
            });
          }
        }
      }
    }
    adjacency.set(agentName, deps);
  }

  // 3. Detect delegation cycles (potential execution loop risk)
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const reportedCycles = new Set<string>();

  const dfs = (node: string, stack: string[]) => {
    if (visiting.has(node)) {
      const idx = stack.indexOf(node);
      const cycle = [...stack.slice(idx), node].join(' → ');
      if (!reportedCycles.has(cycle)) {
        reportedCycles.add(cycle);
        findings.push({
          id: nextId(),
          category: 'Execution Loop Risk',
          severity: 'high',
          title: 'Circular delegation cycle detected',
          evidence: cycle,
          agent: node,
          path: 'network.tools[].tools',
          explanation: 'Agents can call one another in a loop. Without strict runtime max-depth/step budgets, execution can spiral.',
          remediation: 'Break mutual delegation into a hierarchical coordinator pattern or declare explicit invocation bounds.',
          confidence: 'high',
          source: 'deterministic',
        });
      }
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    const nexts = adjacency.get(node) || [];
    for (const nxt of nexts) {
      if (adjacency.has(nxt)) {
        dfs(nxt, [...stack, node]);
      }
    }
    visiting.delete(node);
    visited.add(node);
  };

  for (const name of adjacency.keys()) {
    dfs(name, []);
  }

  // 4. Open peer policy advisory
  if (manifest?.peer_policy?.mode === 'open') {
    findings.push({
      id: nextId(),
      category: 'Unauthorized Capability',
      severity: 'medium',
      title: 'Open peer_policy allows any origin after consent',
      evidence: 'peer_policy.mode = "open"',
      agent: 'site',
      path: 'manifest.peer_policy.mode',
      explanation: 'Allowing arbitrary peer origins widens exposure to untrusted agent sites if a user clicks approve hastily.',
      remediation: 'Prefer mode "closed" with an explicit allowed_peers allowlist where possible.',
      confidence: 'high',
      source: 'deterministic',
    });
  }

  return findings;
}
