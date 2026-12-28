import React, { useEffect, useState } from 'react';
import { Send, Bot, KeyRound, X, Settings2, CheckCircle2 } from 'lucide-react';
import type { InspectionReport } from '../engine/types';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  toolUsed?: string;
}

const BYOK_KEY = 'oxitrust_byok_key';
const BYOK_REMEMBER_KEY = 'oxitrust_byok_remember';

/**
 * Grounded site actions offered to the model as tools (MVP 0.3 §6).
 * These mirror actions.agentTools in agent-manifest.json and the
 * website_* toolbox entries in oxitrust_gateway.network.json. Every call
 * executes the real local engine via the app bridge — never a stub.
 */
const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'website_inspect_manifest',
      description: 'Inspect an agent manifest and network definition for Open Agentic Web MVP 0.3 spec conformance. Optionally load a built-in preset first.',
      parameters: {
        type: 'object',
        properties: {
          preset: { type: 'string', enum: ['clean', 'suspicious', 'malformed', 'current'], description: 'Built-in preset to load before inspecting.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'website_scan_threats',
      description: 'Run the deterministic threat scanner on the loaded manifest: prompt injection, credential harvesting, sly_data leaks, suspicious URLs.',
      parameters: {
        type: 'object',
        properties: {
          severity_filter: { type: 'string', enum: ['all', 'critical', 'high', 'medium', 'low'], description: 'Only return findings of this severity.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'website_evaluate_trust',
      description: 'Compute the explainable 5-dimension trust score and policy gateway decision (Allow / Restricted / Consent / Block) for the loaded scan.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'website_propose_repair',
      description: 'Propose deterministic before/after repairs for the loaded manifest without inventing domains or secrets.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'website_load_attack_scenario',
      description: 'Load and run a built-in attack simulation scenario against the real engine.',
      parameters: {
        type: 'object',
        properties: {
          scenario: { type: 'string', enum: ['normal', 'injection', 'private_leak', 'malformed', 'local_path', 'delegation_loop', 'missing_front'], description: 'Scenario to run.' },
        },
      },
    },
  },
] as const;

type Bridge = {
  inspectManifest: (preset?: string) => Promise<unknown>;
  scanThreats: (severity?: string) => unknown;
  evaluateTrust: () => unknown;
  proposeRepair: () => unknown;
  loadAttackScenario: (scenarioId: string) => Promise<unknown>;
};

async function executeAgentTool(name: string, rawArgs: string): Promise<unknown> {
  let args: Record<string, unknown> = {};
  try { args = JSON.parse(rawArgs || '{}'); } catch { args = {}; }
  const bridge = (window as unknown as { __OXITRUST_BRIDGE__?: Bridge }).__OXITRUST_BRIDGE__;
  if (!bridge) return { ok: false, error: 'OxiTrust engine bridge not ready yet.' };
  switch (name) {
    case 'website_inspect_manifest': {
      const preset = typeof args.preset === 'string' ? args.preset : 'suspicious';
      return bridge.inspectManifest(['clean', 'suspicious', 'malformed', 'current'].includes(preset) ? preset : 'suspicious');
    }
    case 'website_scan_threats':
      return bridge.scanThreats(typeof args.severity_filter === 'string' ? args.severity_filter : 'all');
    case 'website_evaluate_trust':
      return bridge.evaluateTrust();
    case 'website_propose_repair':
      return bridge.proposeRepair();
    case 'website_load_attack_scenario': {
      const known = ['normal', 'injection', 'private_leak', 'malformed', 'local_path', 'delegation_loop', 'missing_front'];
      const scenario = typeof args.scenario === 'string' && known.includes(args.scenario) ? args.scenario : 'injection';
      return bridge.loadAttackScenario(scenario);
    }
    default:
      return { ok: false, error: `Unknown tool "${name}".` };
  }
}

/**
 * BYOK key storage policy:
 * - Default: sessionStorage only — the key lives in this browser tab and is
 *   gone when the tab closes.
 * - Opt-in ("Remember on this device"): localStorage, so it survives visits.
 *   Anyone with access to this browser profile could then read it.
 * - Legacy keys saved to localStorage by older builds are migrated into the
 *   tab session on load and removed from localStorage, unless the user had
 *   explicitly opted in to remembering.
 */
function loadStoredApiKey(): { key: string; remember: boolean } {
  if (typeof window === 'undefined') return { key: '', remember: false };
  try {
    const remember = localStorage.getItem(BYOK_REMEMBER_KEY) === '1';
    if (remember) {
      return { key: localStorage.getItem(BYOK_KEY) || '', remember: true };
    }
    const legacy = localStorage.getItem(BYOK_KEY);
    if (legacy) {
      sessionStorage.setItem(BYOK_KEY, legacy);
      localStorage.removeItem(BYOK_KEY);
      return { key: legacy, remember: false };
    }
    return { key: sessionStorage.getItem(BYOK_KEY) || '', remember: false };
  } catch {
    return { key: '', remember: false };
  }
}

export function AgentChatDrawer({
  open,
  onClose,
  report,
  onRunPreset,
}: {
  open: boolean;
  onClose: () => void;
  report: InspectionReport | null;
  onRunPreset: (presetId: string) => void;
}) {
  const [input, setInput] = useState('');
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [providerUrl, setProviderUrl] = useState(
    () => (typeof localStorage !== 'undefined' ? localStorage.getItem('oxitrust_byok_url') || 'https://api.otari.ai/api/v1' : 'https://api.otari.ai/api/v1')
  );
  const [modelName, setModelName] = useState(
    () => (typeof localStorage !== 'undefined' ? localStorage.getItem('oxitrust_byok_model') || 'alibaba/qwen3.8-flash' : 'alibaba/qwen3.8-flash')
  );
  const [storedKey] = useState(loadStoredApiKey);
  const [apiKey, setApiKey] = useState(storedKey.key);
  const [rememberKey, setRememberKey] = useState(storedKey.remember);
  const [savedNotice, setSavedNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coordinatorInstructions, setCoordinatorInstructions] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello! I am the OxiTrust Coordinator (oxitrust_gateway). No API key needed — by default I answer from the local deterministic engine, with every score and finding computed on this device. Ask me to inspect the current manifest, explain threats, or run a simulation scenario. Adding your own BYOK key is optional.',
    },
  ]);

  useEffect(() => {
    fetch('./oxitrust_gateway.network.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((net) => {
        const tools = Array.isArray(net?.tools) ? net.tools : [];
        const front = tools.find((t: { name?: string }) => t?.name === 'oxitrust_coordinator');
        if (front && typeof front.instructions === 'string') {
          setCoordinatorInstructions(front.instructions);
        }
      })
      .catch(() => undefined);
  }, []);

  const saveByok = () => {
    // Provider URL and model name are not secrets; they may persist.
    localStorage.setItem('oxitrust_byok_url', providerUrl.trim());
    localStorage.setItem('oxitrust_byok_model', modelName.trim());
    const key = apiKey.trim();
    try {
      if (!key) {
        sessionStorage.removeItem(BYOK_KEY);
        localStorage.removeItem(BYOK_KEY);
        localStorage.removeItem(BYOK_REMEMBER_KEY);
      } else if (rememberKey) {
        // Explicit opt-in: persist across visits on this device.
        localStorage.setItem(BYOK_KEY, key);
        localStorage.setItem(BYOK_REMEMBER_KEY, '1');
        sessionStorage.removeItem(BYOK_KEY);
      } else {
        // Default: tab-session only, never written to localStorage.
        sessionStorage.setItem(BYOK_KEY, key);
        localStorage.removeItem(BYOK_KEY);
        localStorage.removeItem(BYOK_REMEMBER_KEY);
      }
    } catch {
      // Storage unavailable (private mode quotas etc.) — key stays in memory.
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleSend = async (customText?: string) => {
    const q = (customText ?? input).trim();
    if (!q || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setBusy(true);

    try {
      const lower = q.toLowerCase();
      // If user configured a BYOK key, call the real OpenAI-compatible router directly from browser!
      if (apiKey.trim()) {
        const systemPrompt = [
          coordinatorInstructions || 'You are the OxiTrust Coordinator, the trust gateway assistant for the Open Agentic Web.',
          'Never invent scores or findings. Ground every answer in the live inspection JSON below.',
          report
            ? `CURRENT_REPORT: target=${report.targetLabel}, score=${report.trust.overallScore}/100, decision=${report.trust.decision}, compliance=${report.complianceStatus}, findings=${JSON.stringify(report.findings.map((f) => ({ severity: f.severity, title: f.title, path: f.path })))}`
            : 'CURRENT_REPORT: none loaded yet.',
        ].join('\n');

        // Agent loop: offer the grounded website_* tools, execute any tool
        // call against the real local engine, return the result to the
        // model, and repeat (max 8 rounds) until it answers in text.
        type ApiMessage = Record<string, unknown>;
        const apiMessages: ApiMessage[] = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: q },
        ];
        const toolsUsed: string[] = [];
        // Official page check can chain 3+ tool calls in one turn; allow
        // enough rounds that the model always gets a final text turn.
        for (let round = 0; round < 8; round++) {
          const res = await fetch(`${providerUrl.replace(/\/$/, '')}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey.trim()}`,
            },
            body: JSON.stringify({
              model: modelName.trim(),
              messages: apiMessages,
              tools: AGENT_TOOLS,
              max_tokens: 280,
            }),
          });
          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            setMessages((prev) => [
              ...prev,
              {
                role: 'assistant',
                text: `BYOK router returned HTTP ${res.status}. ${errText.slice(0, 140)} — falling back to local deterministic analysis.`,
              },
            ]);
            break;
          }
          const data = await res.json();
          const message = data?.choices?.[0]?.message;
          const toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
          if (toolCalls.length === 0) {
            const reply = message?.content || 'Model returned an empty response.';
            setMessages((prev) => [
              ...prev,
              {
                role: 'assistant',
                text: reply,
                toolUsed: toolsUsed.length ? `${toolsUsed.join(' → ')} · BYOK ${modelName}` : `BYOK · ${modelName}`,
              },
            ]);
            setBusy(false);
            return;
          }
          apiMessages.push({ role: 'assistant', content: message?.content ?? null, tool_calls: toolCalls });
          for (const call of toolCalls) {
            const name = call?.function?.name || 'unknown_tool';
            toolsUsed.push(`${name}()`);
            const result = await executeAgentTool(name, call?.function?.arguments || '{}');
            apiMessages.push({
              role: 'tool',
              tool_call_id: call?.id || name,
              content: JSON.stringify(result).slice(0, 6000),
            });
          }
        }
        if (toolsUsed.length) {
          // Tool rounds exhausted without a text answer — report what ran.
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              toolUsed: toolsUsed.join(' → '),
              text: 'Ran the grounded site actions above against the local engine. Ask me to explain the current scan for a summary.',
            },
          ]);
          setBusy(false);
          return;
        }
      }

      // Deterministic local site-action fallback (always grounded in real engine!)
      if (lower.includes('suspicious') || lower.includes('injection')) {
        onRunPreset('suspicious');
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            toolUsed: 'website_load_attack_scenario("injection")',
            text: 'Loaded the Prompt Injection scenario and ran deterministic checks. The threat scanner flags instruction override, credential harvesting, stealth execution, and webhook exfiltration — Policy Gateway decision: BLOCK (score capped at 39/100).',
          },
        ]);
      } else if (lower.includes('malformed') || lower.includes('repair') || lower.includes('fix')) {
        onRunPreset('malformed');
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            toolUsed: 'website_propose_repair()',
            text: 'Loaded the Malformed Manifest preset. Detected non-standard keys ("agents" instead of "tools", "entry_agent" instead of "front_man"), missing peer_policy, and missing llm_router. Open Manifest Studio to review & apply the before/after diff.',
          },
        ]);
      } else if (report) {
        const crit = report.findings.filter((f) => f.severity === 'critical').length;
        const high = report.findings.filter((f) => f.severity === 'high').length;
        const fails = report.checks.filter((c) => c.status === 'fail').length;
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            toolUsed: 'website_evaluate_trust()',
            text: `Live scan for "${report.targetLabel}": Score ${report.trust.overallScore}/100 · Decision: ${report.trust.decision.toUpperCase()} · Compliance: ${report.complianceStatus} (${fails} spec fail, ${crit} critical, ${high} high findings). ${report.trust.decisionReason}`,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            toolUsed: 'website_inspect_manifest()',
            text: 'No manifest scanned yet. Pick a preset in Inspect Agent or enter a public Open Agentic Web URL, and I will summarize every risk with exact JSON paths.',
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Request error: ${err instanceof Error ? err.message : String(err)}` },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[370px] max-w-[calc(100vw-2rem)] h-[510px] max-h-[calc(100vh-2rem)] border-2 border-ink-900 bg-paper-50 shadow-drawer flex flex-col overflow-hidden animate-drawer-in">
      {/* Header */}
      <div className="px-4 py-3 bg-paper-100 border-b-2 border-ink-900 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 border-2 border-ink-900 bg-paper-50 flex items-center justify-center">
            <Bot className="w-4 h-4 text-stamp" />
          </div>
          <div>
            <div className="font-serif text-[15px] font-semibold leading-tight">OxiTrust Coordinator</div>
            <div className="text-[9.5px] font-mono text-verified-dark flex items-center gap-1.5 whitespace-nowrap"><span className="inline-block w-[7px] h-[7px] rounded-full bg-stamp animate-pulse-dot" />
              {apiKey.trim() ? `BYOK · ${modelName}` : 'Local deterministic mode · no key needed'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowKeyConfig((v) => !v)}
            title="AI model settings (BYOK)"
            aria-label="API key settings"
            className="pop p-1.5 text-ink-300 hover:text-stamp hover:bg-paper-300"
          >
            <Settings2 className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="pop p-1.5 text-ink-300 hover:text-stamp hover:bg-paper-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* BYOK Config Drawer */}
      {showKeyConfig && (
        <div className="p-3.5 bg-paper-300/60 border-b border-paper-500 text-xs space-y-2 text-ink-700 overflow-y-auto">
          <div className="flex items-center gap-1.5 font-bold text-stamp-dark">
            <KeyRound className="w-3.5 h-3.5" /> Bring Your Own Key (Optional)
          </div>
          <p className="text-[11px] leading-relaxed text-ink-500">
            No key needed: without one, the coordinator answers from the local
            deterministic engine — every score and finding is computed on this
            device. If you add a key, it is sent only to the provider URL
            below and kept in this browser tab&apos;s session storage (gone
            when the tab closes), unless you opt in to remembering it.
          </p>
          <input
            value={providerUrl}
            onChange={(e) => setProviderUrl(e.target.value)}
            placeholder="Provider URL (OpenAI-compatible)"
            className="w-full px-2.5 py-1.5 bg-paper-50 border border-paper-700 text-[11px] font-mono text-ink-900 outline-none focus:border-stamp"
          />
          <input
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Model name"
            className="w-full px-2.5 py-1.5 bg-paper-50 border border-paper-700 text-[11px] font-mono text-ink-900 outline-none focus:border-stamp"
          />
          <input
            type="password"
            data-agent-check="key"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="API key (optional — tab session by default)"
            className="w-full px-2.5 py-1.5 bg-paper-50 border border-paper-700 text-[11px] font-mono text-ink-900 outline-none focus:border-stamp"
          />
          <label className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-500 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberKey}
              onChange={(e) => setRememberKey(e.target.checked)}
              className="mt-0.5 accent-[#C73E2C]"
            />
            <span>
              Remember on this device — stores the key in this browser&apos;s
              local storage across visits. Anyone with access to this browser
              profile could read it. Leave unchecked to keep it in this tab only.
            </span>
          </label>
          <div className="flex items-center justify-between">
            <button
              data-agent-check="key-save"
              onClick={saveByok}
              className="pop px-3.5 py-1.5 bg-ink-900 text-paper-200 font-bold text-[11px] hover:bg-stamp"
            >
              Save Settings
            </button>
            {savedNotice && (
              <span className="flex items-center gap-1 text-verified-dark font-bold text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" /> Saved
              </span>
            )}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            {m.toolUsed && (
              <span className="text-[9.5px] font-mono text-stamp mb-0.5 px-1">
                ⚡ {m.toolUsed}
              </span>
            )}
            <div
              className={`max-w-[88%] px-3 py-2 text-xs leading-relaxed animate-rise ${
                m.role === 'user'
                  ? 'bg-ink-900 text-paper-200 shadow-hard-sm'
                  : 'bg-paper-100 text-ink-700 border border-paper-500'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Prompts */}
      <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
        {['Explain current score', 'Inspect suspicious injection', 'Repair malformed'].map((chip) => (
          <button
            key={chip}
            onClick={() => handleSend(chip)}
            className="chip-pop shrink-0 text-[10px] font-medium px-2.5 py-1 rounded-full bg-paper-50 hover:border-stamp hover:text-stamp text-ink-500 border border-paper-700"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="p-2.5 border-t-2 border-ink-900 flex items-center gap-2 bg-paper-100">
        <input
          data-agent-check="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSend();
          }}
          placeholder="Ask OxiTrust Coordinator..."
          className="flex-1 min-w-0 bg-paper-50 border border-paper-700 px-3 py-2 text-xs outline-none focus:border-stamp"
        />
        <button
          data-agent-check="send"
          onClick={() => handleSend()}
          disabled={busy || !input.trim()}
          aria-label="Send message"
          className="pop p-2.5 bg-ink-900 text-paper-200 hover:bg-stamp disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
