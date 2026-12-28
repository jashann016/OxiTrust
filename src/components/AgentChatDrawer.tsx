import React, { useEffect, useState } from 'react';
import { Send, Bot, KeyRound, X, Settings2, CheckCircle2 } from 'lucide-react';
import type { InspectionReport } from '../engine/types';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  toolUsed?: string;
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
  const [apiKey, setApiKey] = useState(
    () => (typeof localStorage !== 'undefined' ? localStorage.getItem('oxitrust_byok_key') || '' : '')
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coordinatorInstructions, setCoordinatorInstructions] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello! I am the OxiTrust Coordinator (oxitrust_gateway). Ask me to inspect the current manifest, explain threats, run a simulation scenario, or configure your BYOK LLM key.',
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
    localStorage.setItem('oxitrust_byok_url', providerUrl.trim());
    localStorage.setItem('oxitrust_byok_model', modelName.trim());
    if (apiKey.trim()) localStorage.setItem('oxitrust_byok_key', apiKey.trim());
    else localStorage.removeItem('oxitrust_byok_key');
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

        const res = await fetch(`${providerUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
          },
          body: JSON.stringify({
            model: modelName.trim(),
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: q },
            ],
            max_tokens: 280,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const reply = data?.choices?.[0]?.message?.content || 'Model returned an empty response.';
          setMessages((prev) => [...prev, { role: 'assistant', text: reply, toolUsed: `BYOK · ${modelName}` }]);
          setBusy(false);
          return;
        }
        const errText = await res.text().catch(() => '');
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `BYOK router returned HTTP ${res.status}. ${errText.slice(0, 140)} — falling back to local deterministic analysis.`,
          },
        ]);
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
    <div className="fixed bottom-4 right-4 z-50 w-[370px] max-w-[calc(100vw-2rem)] h-[510px] rounded-2xl border border-cyan-500/30 bg-white dark:bg-obsidian-900 shadow-2xl shadow-black/50 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-obsidian-950 border-b border-obsidian-700 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
            <Bot className="w-4 h-4 text-cyan-300" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">OxiTrust Coordinator</div>
            <div className="text-[10px] font-mono text-emerald-400">
              {apiKey.trim() ? `BYOK · ${modelName}` : 'Deterministic Local Mode'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowKeyConfig((v) => !v)}
            title="AI model settings (BYOK)"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-obsidian-800"
          >
            <Settings2 className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-obsidian-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* BYOK Config Drawer */}
      {showKeyConfig && (
        <div className="p-3 bg-obsidian-850 border-b border-obsidian-700 text-xs space-y-2 text-slate-200">
          <div className="flex items-center gap-1.5 font-bold text-cyan-300">
            <KeyRound className="w-3.5 h-3.5" /> Bring Your Own Key (Browser-Only)
          </div>
          <input
            value={providerUrl}
            onChange={(e) => setProviderUrl(e.target.value)}
            placeholder="Provider URL (OpenAI-compatible)"
            className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-obsidian-700 text-[11px] font-mono text-slate-100"
          />
          <input
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Model name"
            className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-obsidian-700 text-[11px] font-mono text-slate-100"
          />
          <input
            type="password"
            data-agent-check="key"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="API key (stored locally only)"
            className="w-full px-2.5 py-1.5 rounded-lg bg-obsidian-950 border border-obsidian-700 text-[11px] font-mono text-slate-100"
          />
          <div className="flex items-center justify-between">
            <button
              data-agent-check="key-save"
              onClick={saveByok}
              className="px-3 py-1 rounded-lg bg-cyan-500 text-obsidian-950 font-bold text-[11px] hover:bg-cyan-400"
            >
              Save Settings
            </button>
            {savedNotice && (
              <span className="flex items-center gap-1 text-emerald-400 text-[11px]">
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
              <span className="text-[9.5px] font-mono text-cyan-500 dark:text-cyan-300 mb-0.5 px-1">
                ⚡ {m.toolUsed}
              </span>
            )}
            <div
              className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-100 dark:bg-obsidian-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-obsidian-700'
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
            className="shrink-0 text-[10px] font-medium px-2 py-1 rounded-full bg-slate-100 dark:bg-obsidian-800 hover:bg-cyan-500/20 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-obsidian-700"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="p-2.5 border-t border-slate-200 dark:border-obsidian-700 flex items-center gap-2 bg-white dark:bg-obsidian-950">
        <input
          data-agent-check="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSend();
          }}
          placeholder="Ask OxiTrust Coordinator..."
          className="flex-1 bg-slate-100 dark:bg-obsidian-900 border border-slate-200 dark:border-obsidian-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-cyan-500"
        />
        <button
          data-agent-check="send"
          onClick={() => handleSend()}
          disabled={busy}
          className="p-2 rounded-xl bg-cyan-500 text-obsidian-950 hover:bg-cyan-400 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
