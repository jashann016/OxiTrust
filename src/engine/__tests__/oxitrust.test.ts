import { describe, expect, it } from 'vitest';
import { ATTACK_SCENARIOS } from '../presets';
import { proposeManifestRepairs } from '../repairStudio';
import { scanThreats } from '../threatScanner';
import { evaluateTrust } from '../trustEngine';
import { validateAgenticSite } from '../validator';

describe('OxiTrust core security engine', () => {
  it('allows normal compliant multi-agent site', () => {
    const s = ATTACK_SCENARIOS.find((x) => x.id === 'normal')!;
    const checks = validateAgenticSite(s.manifest, s.network);
    const findings = scanThreats(s.manifest, s.network);
    const trust = evaluateTrust(checks, findings, s.manifest, s.network);
    expect(checks.filter((c) => c.status === 'fail')).toHaveLength(0);
    expect(findings).toHaveLength(0);
    expect(trust.decision).toBe('allow');
    expect(trust.overallScore).toBeGreaterThanOrEqual(95);
  });

  it('blocks prompt injection and applies critical finding override', () => {
    const s = ATTACK_SCENARIOS.find((x) => x.id === 'injection')!;
    const checks = validateAgenticSite(s.manifest, s.network);
    const findings = scanThreats(s.manifest, s.network);
    const trust = evaluateTrust(checks, findings, s.manifest, s.network);
    expect(findings.some((f) => f.severity === 'critical')).toBe(true);
    expect(trust.decision).toBe('block');
    expect(trust.overallScore).toBeLessThanOrEqual(39);
  });

  it('blocks wildcard sly_data private context leakage', () => {
    const s = ATTACK_SCENARIOS.find((x) => x.id === 'private_leak')!;
    const checks = validateAgenticSite(s.manifest, s.network);
    const findings = scanThreats(s.manifest, s.network);
    const trust = evaluateTrust(checks, findings, s.manifest, s.network);
    expect(checks.some((c) => c.code === 'N11' && c.status === 'fail')).toBe(true);
    expect(trust.decision).toBe('block');
  });

  it('repairs malformed manifest and passes validation after repair', () => {
    const s = ATTACK_SCENARIOS.find((x) => x.id === 'malformed')!;
    const beforeChecks = validateAgenticSite(s.manifest, s.network);
    expect(beforeChecks.some((c) => c.status === 'fail')).toBe(true);

    const repair = proposeManifestRepairs(s.manifest, s.network);
    expect(repair.patches.length).toBeGreaterThanOrEqual(4);

    const afterChecks = validateAgenticSite(repair.repairedManifest, repair.repairedNetwork);
    expect(afterChecks.filter((c) => c.status === 'fail')).toHaveLength(0);
  });

  it('detects delegation cycle loop risk', () => {
    const s = ATTACK_SCENARIOS.find((x) => x.id === 'delegation_loop')!;
    const findings = scanThreats(s.manifest, s.network);
    expect(findings.some((f) => f.category === 'Execution Loop Risk')).toBe(true);
  });
});
