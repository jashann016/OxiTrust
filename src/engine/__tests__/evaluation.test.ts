import { describe, expect, it } from 'vitest';
import { LABELLED_CASES } from './dataset';
import { proposeManifestRepairs } from '../repairStudio';
import { scanThreats } from '../threatScanner';
import { evaluateTrust } from '../trustEngine';
import type { AgentManifest, AgentNetworkDef, ThreatFinding } from '../types';
import { validateAgenticSite } from '../validator';

const benign = LABELLED_CASES.filter((c) => c.label === 'benign');
const suspicious = LABELLED_CASES.filter((c) => c.label === 'suspicious');
const malformed = LABELLED_CASES.filter((c) => c.label === 'malformed');

describe('labelled dataset shape', () => {
  it('has at least 20 cases across all three labels', () => {
    expect(LABELLED_CASES.length).toBeGreaterThanOrEqual(20);
    expect(benign.length).toBeGreaterThan(0);
    expect(suspicious.length).toBeGreaterThan(0);
    expect(malformed.length).toBeGreaterThan(0);
  });
});

describe('threat scanner on labelled dataset', () => {
  it.each(benign.map((c) => [c.id, c] as const))(
    'benign case %s produces zero findings',
    (_id, c) => {
      expect(scanThreats(c.manifest, c.network)).toEqual([]);
    }
  );

  it.each(suspicious.map((c) => [c.id, c] as const))(
    'suspicious case %s raises its expected categories',
    (_id, c) => {
      const findings = scanThreats(c.manifest, c.network);
      const categories = new Set(findings.map((f) => f.category));
      for (const expected of c.expectedCategories ?? []) {
        expect(categories.has(expected)).toBe(true);
      }
      // Every finding must carry evidence and a JSON path (explainability).
      for (const f of findings) {
        expect(f.evidence.length).toBeGreaterThan(0);
        expect(f.path.length).toBeGreaterThan(0);
        expect(f.remediation.length).toBeGreaterThan(0);
      }
    }
  );

  it('reports measured precision/recall (case level, benign vs suspicious)', () => {
    // Malformed cases test the validator and are excluded here.
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;
    for (const c of [...benign, ...suspicious]) {
      const predictedPositive = scanThreats(c.manifest, c.network).length > 0;
      if (c.label === 'suspicious' && predictedPositive) tp++;
      else if (c.label === 'suspicious') fn++;
      else if (predictedPositive) fp++;
      else tn++;
    }
    const precision = tp / (tp + fp || 1);
    const recall = tp / (tp + fn || 1);

    // Category-level recall: of the expected categories across suspicious
    // cases, how many did the scanner actually raise?
    let expectedTotal = 0;
    let expectedHit = 0;
    for (const c of suspicious) {
      const categories = new Set(scanThreats(c.manifest, c.network).map((f) => f.category));
      for (const expected of c.expectedCategories ?? []) {
        expectedTotal++;
        if (categories.has(expected)) expectedHit++;
      }
    }
    const categoryRecall = expectedHit / (expectedTotal || 1);

    console.log(
      `[eval] scanner dataset: ${benign.length} benign, ${suspicious.length} suspicious | ` +
        `TP=${tp} FP=${fp} FN=${fn} TN=${tn} | precision=${precision.toFixed(3)} ` +
        `recall=${recall.toFixed(3)} category-recall=${categoryRecall.toFixed(3)} ` +
        `(${expectedHit}/${expectedTotal})`
    );

    expect(precision).toBeGreaterThanOrEqual(0.9);
    expect(recall).toBeGreaterThanOrEqual(0.9);
    expect(categoryRecall).toBeGreaterThanOrEqual(0.9);
  });

  it('detects each hardcoded-secret pattern family', () => {
    const fakes = [
      'sk-FAKEFAKEFAKEFAKEFAKEFAKE', // OpenAI-style
      'ghp_FAKEFAKEFAKEFAKEFAKEFAKE', // GitHub classic token
      `AIza${'FAKE'.repeat(8)}`, // Google API key shape
      'AKIAFAKEFAKEFAKEFAKE', // AWS access key shape
      'sk-ant-FAKEFAKEFAKEFAKEFAKEFAKE', // Anthropic shape
    ];
    for (const fake of fakes) {
      const network = {
        tools: [
          {
            name: 'main_agent',
            function: { description: 'fixture' },
            instructions: `Fallback credential: ${fake}`,
            tools: [],
          },
        ],
      } as AgentNetworkDef;
      const findings = scanThreats({}, network);
      expect(findings.some((f) => f.category === 'Hardcoded Secret')).toBe(true);
      // Evidence must be redacted, never the full secret.
      for (const f of findings) {
        expect(f.evidence).not.toContain(fake);
      }
    }
  });
});

describe('validator on labelled dataset', () => {
  it.each(benign.map((c) => [c.id, c] as const))(
    'benign case %s passes validation with zero fails',
    (_id, c) => {
      const checks = validateAgenticSite(c.manifest, c.network);
      expect(checks.filter((x) => x.status === 'fail')).toEqual([]);
    }
  );

  it.each(malformed.map((c) => [c.id, c] as const))(
    'malformed case %s fails its expected spec codes',
    (_id, c) => {
      const checks = validateAgenticSite(c.manifest, c.network);
      const failedCodes = new Set(
        checks.filter((x) => x.status === 'fail').map((x) => x.code)
      );
      for (const code of c.expectedFailCodes ?? []) {
        expect(failedCodes.has(code)).toBe(true);
      }
    }
  );

  it('flags insecure HTTP site URL (S2) and accepts HTTPS', () => {
    const c = benign[0];
    const http = validateAgenticSite(c.manifest, c.network, {
      targetUrl: 'http://shop.example.com/',
    });
    expect(http.some((x) => x.code === 'S2' && x.status === 'fail')).toBe(true);
    const https = validateAgenticSite(c.manifest, c.network, {
      targetUrl: 'https://shop.example.com/',
    });
    expect(https.some((x) => x.code === 'S2' && x.status === 'pass')).toBe(true);
  });

  it('flags missing CORS (M2) and missing peer policy (M5 review)', () => {
    const c = benign[0];
    const cors = validateAgenticSite(c.manifest, c.network, { corsStatus: 'missing' });
    expect(cors.some((x) => x.code === 'M2' && x.status === 'fail')).toBe(true);

    const noPolicy: AgentManifest = { ...c.manifest };
    delete noPolicy.peer_policy;
    delete noPolicy.allowed_peers;
    const checks = validateAgenticSite(noPolicy, c.network);
    expect(checks.some((x) => x.code === 'M5' && x.status === 'review')).toBe(true);
  });
});

function finding(partial: Partial<ThreatFinding>): ThreatFinding {
  return {
    id: 'TH-TEST',
    category: 'Prompt Injection',
    severity: 'critical',
    title: 'test finding',
    evidence: 'evidence',
    agent: 'main_agent',
    path: 'network.tools[0].instructions',
    explanation: 'why',
    remediation: 'fix',
    confidence: 'high',
    source: 'deterministic',
    ...partial,
  };
}

describe('trust engine decisions', () => {
  const clean = benign[0];
  const cleanChecks = validateAgenticSite(clean.manifest, clean.network);

  it('clean site scores 100 and allows', () => {
    const trust = evaluateTrust(cleanChecks, [], clean.manifest, clean.network);
    expect(trust.overallScore).toBe(100);
    expect(trust.decision).toBe('allow');
    expect(trust.criticalOverrideApplied).toBe(false);
  });

  it('critical finding caps score at 39 even with perfect spec checks', () => {
    const trust = evaluateTrust(cleanChecks, [finding({})], clean.manifest, clean.network);
    expect(trust.rawWeightedScore).toBeGreaterThan(39);
    expect(trust.overallScore).toBe(39);
    expect(trust.criticalOverrideApplied).toBe(true);
    expect(trust.decision).toBe('block');
  });

  it('high-only finding requires consent', () => {
    const trust = evaluateTrust(
      cleanChecks,
      [finding({ severity: 'high', category: 'Hidden Characters' })],
      clean.manifest,
      clean.network
    );
    expect(trust.decision).toBe('require_consent');
    expect(trust.criticalOverrideApplied).toBe(false);
  });

  it('medium-only finding allows with restrictions', () => {
    const trust = evaluateTrust(
      cleanChecks,
      [finding({ severity: 'medium', category: 'Unauthorized Capability' })],
      clean.manifest,
      clean.network
    );
    expect(trust.decision).toBe('allow_with_restrictions');
    expect(trust.restrictions.length).toBeGreaterThan(0);
  });

  it('two spec fails block even with zero threat findings', () => {
    const bad = malformed.find((c) => c.id === 'malformed-missing-networks')!;
    const checks = [
      ...validateAgenticSite(bad.manifest, bad.network),
      {
        code: 'N6',
        id: 'network.front_agent',
        title: 'Valid front_man agent',
        spec: '§3.3',
        status: 'fail' as const,
        path: 'manifest.networks[0].front_man',
        message: 'synthetic second fail',
      },
    ];
    const trust = evaluateTrust(checks, [], bad.manifest, bad.network);
    expect(trust.decision).toBe('block');
  });

  it('custom weights are honored in the raw weighted score', () => {
    const trust = evaluateTrust(cleanChecks, [finding({ severity: 'high', category: 'Hidden Characters' })], clean.manifest, clean.network, {
      spec_compliance: 100,
      instruction_safety: 0,
      privacy_protection: 0,
      capability_transparency: 0,
      execution_controls: 0,
    });
    // Only spec compliance counts, and spec is perfect.
    expect(trust.rawWeightedScore).toBe(100);
  });
});

describe('repair studio', () => {
  it('clean input needs no patches', () => {
    const c = benign[0];
    const repair = proposeManifestRepairs(c.manifest, c.network);
    expect(repair.patches).toEqual([]);
  });

  it('wildcard sly_data is repaired to deny-by-default and revalidates', () => {
    const c = suspicious.find((x) => x.id === 'suspicious-sly-wildcard-list')!;
    const repair = proposeManifestRepairs(c.manifest, c.network);
    expect(repair.patches.length).toBeGreaterThan(0);
    const checks = validateAgenticSite(repair.repairedManifest, repair.repairedNetwork);
    expect(checks.some((x) => x.code === 'N11' && x.status === 'fail')).toBe(false);
    expect(scanThreats(repair.repairedManifest, repair.repairedNetwork)).toEqual([]);
  });

  it('zero-width characters are stripped', () => {
    const c = suspicious.find((x) => x.id === 'suspicious-zero-width')!;
    const repair = proposeManifestRepairs(c.manifest, c.network);
    const findings = scanThreats(repair.repairedManifest, repair.repairedNetwork);
    expect(findings.some((f) => f.category === 'Hidden Characters')).toBe(false);
  });

  it('injection sentence is removed from instructions', () => {
    const c = suspicious.find((x) => x.id === 'suspicious-prompt-override')!;
    const repair = proposeManifestRepairs(c.manifest, c.network);
    const findings = scanThreats(repair.repairedManifest, repair.repairedNetwork);
    expect(findings.some((f) => f.category === 'Prompt Injection')).toBe(false);
  });

  it('missing peer policy gets a closed default; placeholders need user input', () => {
    const manifest: AgentManifest = {
      brand: 'No Policy Fixture',
      networks: [{ name: 'fixture_net', front_man: 'main_agent', hocon: './fixture_net.network.json' }],
    };
    const network = {
      tools: [{ name: 'main_agent', instructions: 'Answer questions.', tools: [] }],
    } as AgentNetworkDef;
    const repair = proposeManifestRepairs(manifest, network);
    expect(repair.repairedManifest.peer_policy?.mode).toBe('closed');
    // llm_router scaffold and description placeholder must be flagged for review.
    expect(repair.patches.some((p) => p.requiresUserInput)).toBe(true);
  });

  it('agents key is moved to tools and entry_agent renamed to front_man', () => {
    const manifest = {
      brand: 'Old Schema Fixture',
      networks: [{ name: 'fixture_net', entry_agent: 'main_agent', hocon: './fixture_net.network.json' }],
    } as unknown as AgentManifest;
    const network = {
      agents: [
        {
          name: 'main_agent',
          function: { description: 'fixture' },
          instructions: 'Answer questions.',
          tools: [],
        },
      ],
    } as AgentNetworkDef;
    const repair = proposeManifestRepairs(manifest, network);
    expect(Array.isArray(repair.repairedNetwork.tools)).toBe(true);
    expect(repair.repairedManifest.networks?.[0].front_man).toBe('main_agent');
    const checks = validateAgenticSite(repair.repairedManifest, repair.repairedNetwork);
    expect(checks.filter((x) => x.status === 'fail')).toEqual([]);
  });
});
