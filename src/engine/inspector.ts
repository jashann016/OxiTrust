import type {
  AgentManifest,
  AgentNetworkDef,
  ComplianceStatus,
  InspectionReport,
  TrustWeights,
} from './types';
import { scanThreats } from './threatScanner';
import { DEFAULT_TRUST_WEIGHTS, evaluateTrust } from './trustEngine';
import { validateAgenticSite } from './validator';

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(input);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16);
  }
  // Simple deterministic fallback hash if SubtleCrypto unavailable
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function runFullInspection(params: {
  targetLabel: string;
  targetUrl?: string | null;
  manifest: AgentManifest;
  network: AgentNetworkDef;
  corsStatus?: 'allowed' | 'missing' | 'unknown' | 'local';
  sourceMode: 'live_url' | 'uploaded_json' | 'preset';
  weights?: TrustWeights;
}): Promise<InspectionReport> {
  const started = performance.now();
  const checks = validateAgenticSite(params.manifest, params.network, {
    targetUrl: params.targetUrl ?? null,
    corsStatus: params.corsStatus ?? 'local',
  });
  const findings = scanThreats(params.manifest, params.network);
  const trust = evaluateTrust(
    checks,
    findings,
    params.manifest,
    params.network,
    params.weights ?? DEFAULT_TRUST_WEIGHTS
  );

  const failCount = checks.filter((c) => c.status === 'fail').length;
  const warnCount = checks.filter((c) => c.status === 'warn' || c.status === 'review').length;
  let complianceStatus: ComplianceStatus = 'compliant';
  if (failCount > 0) complianceStatus = 'non_compliant';
  else if (warnCount > 0) complianceStatus = 'partially_compliant';

  const manifestHash = await sha256Hex(JSON.stringify({ manifest: params.manifest, network: params.network }));
  const duration = Math.max(1, Math.round(performance.now() - started));

  return {
    id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    targetLabel: params.targetLabel,
    targetUrl: params.targetUrl ?? null,
    timestamp: new Date().toISOString(),
    specProfile: 'WWAW-MVP-0.3',
    manifestHash,
    complianceStatus,
    corsStatus: params.corsStatus ?? 'local',
    checks,
    findings,
    trust,
    manifest: params.manifest,
    network: params.network,
    scanDurationMs: duration,
    sourceMode: params.sourceMode,
    limitations: [
      'Static browser-native inspection only; does not guarantee safety of remote server-side code.',
      'CORS-restricted external websites may require pasting manifest/network JSON manually.',
      'Deterministic rule checks do not replace formal security audits or official certification.',
    ],
  };
}

export async function fetchExternalAgentSite(rawUrl: string): Promise<{
  ok: boolean;
  error?: string;
  baseUrl?: string;
  manifest?: AgentManifest;
  network?: AgentNetworkDef;
  corsStatus: 'allowed' | 'missing' | 'unknown';
}> {
  let clean = rawUrl.trim();
  if (!/^https?:\/\//i.test(clean)) clean = `https://${clean}`;

  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return { ok: false, error: 'Please enter a valid http(s) URL.', corsStatus: 'unknown' };
  }

  const basePath = parsed.pathname.endsWith('.json')
    ? parsed.pathname.slice(0, parsed.pathname.lastIndexOf('/') + 1)
    : parsed.pathname.endsWith('/')
      ? parsed.pathname
      : `${parsed.pathname}/`;
  const baseUrl = `${parsed.origin}${basePath}`;
  const manifestUrl = `${baseUrl}agent-manifest.json`;

  try {
    const mRes = await fetch(manifestUrl, { mode: 'cors', headers: { Accept: 'application/json' } });
    if (!mRes.ok) {
      return {
        ok: false,
        error: `Could not load ${manifestUrl} (HTTP ${mRes.status}). Paste JSON manually below to inspect offline.`,
        corsStatus: mRes.status === 0 ? 'missing' : 'unknown',
      };
    }
    const acao = mRes.headers.get('access-control-allow-origin');
    const isSameOrigin = typeof window !== 'undefined' && parsed.origin === window.location.origin;
    const corsStatus: 'allowed' | 'missing' | 'unknown' = isSameOrigin
      ? 'allowed'
      : acao === '*' || (typeof window !== 'undefined' && acao === window.location.origin)
        ? 'allowed'
        : 'unknown';

    const manifest = (await mRes.json()) as AgentManifest;
    let network: AgentNetworkDef = {};
    const hoconRel = manifest.networks?.[0]?.hocon;
    if (hoconRel && typeof hoconRel === 'string') {
      const netUrl = new URL(hoconRel, baseUrl).toString();
      const nRes = await fetch(netUrl, { mode: 'cors', headers: { Accept: 'application/json' } });
      if (nRes.ok) {
        const text = await nRes.text();
        try {
          network = JSON.parse(text) as AgentNetworkDef;
        } catch {
          return {
            ok: false,
            error: `Loaded manifest, but ${netUrl} is HOCON/non-JSON. Paste its JSON representation to run full graph analysis.`,
            corsStatus,
          };
        }
      }
    }
    return { ok: true, baseUrl, manifest, network, corsStatus };
  } catch (err) {
    return {
      ok: false,
      error: `Browser fetch blocked (likely CORS header missing or unreachable host at ${manifestUrl}). Paste manifest JSON directly or test a preset!`,
      corsStatus: 'missing',
    };
  }
}

export function generateTrustBadgeSvg(report: InspectionReport): string {
  const decisionLabel =
    report.trust.decision === 'allow'
      ? 'SPEC CHECKED · ALLOW'
      : report.trust.decision === 'allow_with_restrictions'
        ? 'RESTRICTED'
        : report.trust.decision === 'require_consent'
          ? 'CONSENT REQ'
          : 'BLOCKED';
  const color =
    report.trust.decision === 'allow'
      ? '#10B981'
      : report.trust.decision === 'allow_with_restrictions'
        ? '#06B6D4'
        : report.trust.decision === 'require_consent'
          ? '#F59E0B'
          : '#EF4444';
  const score = `${report.trust.overallScore}/100`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="290" height="28" role="img" aria-label="OxiTrust ${decisionLabel} ${score}">
  <rect width="290" height="28" rx="6" fill="#0B1220"/>
  <rect x="1" y="1" width="288" height="26" rx="5" fill="none" stroke="#1E2C45"/>
  <rect x="108" y="0" width="132" height="28" fill="${color}" fill-opacity="0.18"/>
  <rect x="240" y="0" width="50" height="28" rx="0" fill="${color}"/>
  <text x="14" y="18" fill="#E2E8F0" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="700">OxiTrust · ${report.manifestHash.slice(0, 6)}</text>
  <text x="174" y="18" text-anchor="middle" fill="${color}" font-family="Inter,system-ui,sans-serif" font-size="10" font-weight="700">${decisionLabel}</text>
  <text x="265" y="18" text-anchor="middle" fill="#070B12" font-family="JetBrains Mono,monospace" font-size="10.5" font-weight="700">${score}</text>
</svg>`;
}
