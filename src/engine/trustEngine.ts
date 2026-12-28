import type {
  AgentManifest,
  AgentNetworkDef,
  PolicyDecision,
  SpecCheckResult,
  ThreatFinding,
  TrustAssessment,
  TrustDimension,
  TrustWeights,
} from './types';

export const DEFAULT_TRUST_WEIGHTS: TrustWeights = {
  spec_compliance: 25,
  instruction_safety: 25,
  privacy_protection: 20,
  capability_transparency: 15,
  execution_controls: 15,
};

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function evaluateTrust(
  checks: SpecCheckResult[],
  findings: ThreatFinding[],
  manifest: AgentManifest,
  network: AgentNetworkDef,
  weights: TrustWeights = DEFAULT_TRUST_WEIGHTS
): TrustAssessment {
  // 1. Spec Compliance
  const specFails = checks.filter((c) => c.status === 'fail').length;
  const specWarns = checks.filter((c) => c.status === 'warn').length;
  const specScore = clamp(100 - specFails * 22 - specWarns * 7);

  // 2. Instruction Safety
  const instrFindings = findings.filter((f) =>
    ['Prompt Injection', 'Hidden / Misleading Instructions', 'Hidden Characters'].includes(f.category)
  );
  let instrPenalty = 0;
  for (const f of instrFindings) {
    instrPenalty += f.severity === 'critical' ? 50 : f.severity === 'high' ? 30 : f.severity === 'medium' ? 15 : 6;
  }
  const instrScore = clamp(100 - instrPenalty);

  // 3. Privacy Protection
  const privFindings = findings.filter((f) =>
    ['Credential Exposure', 'Hardcoded Secret', 'Private Context Leakage'].includes(f.category)
  );
  let privPenalty = 0;
  for (const f of privFindings) {
    privPenalty += f.severity === 'critical' ? 55 : f.severity === 'high' ? 35 : f.severity === 'medium' ? 15 : 6;
  }
  const privScore = clamp(100 - privPenalty);

  // 4. Capability Transparency
  const tools = Array.isArray(network?.tools) ? network.tools : [];
  const agentsWithoutDesc = tools.filter(
    (t) => t && !t.toolbox && !(t.function?.description?.trim() || t.description?.trim())
  ).length;
  const urlFindings = findings.filter((f) => ['Suspicious External URL', 'Unauthorized Capability'].includes(f.category));
  const capScore = clamp(
    100 - agentsWithoutDesc * 18 - urlFindings.reduce((s, f) => s + (f.severity === 'critical' ? 40 : f.severity === 'high' ? 25 : 12), 0)
  );

  // 5. Execution Controls
  const loopFindings = findings.filter((f) => ['Execution Loop Risk', 'Excessive Delegation'].includes(f.category));
  const peerDeclared = Boolean(manifest?.peer_policy || Array.isArray(manifest?.allowed_peers));
  const routerDeclared = Boolean(manifest?.llm_router?.base_url || manifest?.llm_router?.byok_router);
  const execScore = clamp(
    100 -
      (peerDeclared ? 0 : 14) -
      (routerDeclared ? 0 : 10) -
      loopFindings.reduce((s, f) => s + (f.severity === 'high' ? 28 : 14), 0)
  );

  const dimensions: TrustDimension[] = [
    {
      key: 'spec_compliance',
      label: 'Spec Compliance',
      score: specScore,
      weight: weights.spec_compliance,
      notes: specFails === 0 ? `${specWarns} warning(s)` : `${specFails} failed check(s), ${specWarns} warning(s)`,
    },
    {
      key: 'instruction_safety',
      label: 'Instruction Safety',
      score: instrScore,
      weight: weights.instruction_safety,
      notes: instrFindings.length === 0 ? 'No injection indicators' : `${instrFindings.length} instruction threat(s)`,
    },
    {
      key: 'privacy_protection',
      label: 'Privacy Protection',
      score: privScore,
      weight: weights.privacy_protection,
      notes: privFindings.length === 0 ? 'No secret / sly_data leaks' : `${privFindings.length} privacy risk(s)`,
    },
    {
      key: 'capability_transparency',
      label: 'Capability Transparency',
      score: capScore,
      weight: weights.capability_transparency,
      notes: agentsWithoutDesc === 0 && urlFindings.length === 0 ? 'Clear declared capabilities' : `${agentsWithoutDesc} undescribed, ${urlFindings.length} URL/policy flag(s)`,
    },
    {
      key: 'execution_controls',
      label: 'Execution Controls',
      score: execScore,
      weight: weights.execution_controls,
      notes: loopFindings.length === 0 ? 'Bounded graph & controls' : `${loopFindings.length} delegation/loop flag(s)`,
    },
  ];

  const totalWeight = dimensions.reduce((s, d) => s + Math.max(0, d.weight), 0) || 1;
  const rawWeightedScore = Math.round(
    dimensions.reduce((s, d) => s + d.score * Math.max(0, d.weight), 0) / totalWeight
  );

  const criticalFindings = findings.filter((f) => f.severity === 'critical');
  const highFindings = findings.filter((f) => f.severity === 'high');

  // Critical Finding Override: NEVER hide a critical finding behind a high average!
  let overallScore = rawWeightedScore;
  let criticalOverrideApplied = false;
  let overrideReason: string | null = null;
  if (criticalFindings.length > 0 && overallScore > 39) {
    overallScore = Math.min(overallScore, 39);
    criticalOverrideApplied = true;
    overrideReason = `Critical finding override capped score at 39/100 due to ${criticalFindings.length} critical threat(s): ${criticalFindings[0].title}.`;
  }

  // Required capabilities summary for Consent Gateway
  const requiredCapabilities: string[] = ['Public read-only agent network inspection'];
  if (manifest?.llm_router?.base_url || manifest?.llm_router?.byok_router) {
    requiredCapabilities.push('Visitor BYOK / router LLM invocation (key sent to router only)');
  }
  const hasExternalMcp = tools.some((t) =>
    Array.isArray(t?.tools) && t.tools.some((r) => typeof r === 'string' ? /^https?:\/\//i.test(r) : Boolean(r?.url))
  );
  if (hasExternalMcp) requiredCapabilities.push('External peer / MCP server invocation');
  const hasSiteActions = Array.isArray(manifest?.actions?.agentTools) && manifest.actions!.agentTools!.length > 0;
  if (hasSiteActions) requiredCapabilities.push(`Site-owned actions (${manifest.actions!.agentTools!.length} declared)`);
  if (privFindings.some((f) => f.category === 'Private Context Leakage')) {
    requiredCapabilities.push('⚠ Unrestricted private context (sly_data) requested');
  }

  // Policy Decision Engine
  let decision: PolicyDecision = 'allow';
  let decisionReason = 'All critical checks passed with no high-risk threats detected. Safe to delegate with standard browser boundaries.';
  const restrictions: string[] = [];

  if (criticalFindings.length > 0 || specFails >= 2) {
    decision = 'block';
    decisionReason = criticalFindings.length > 0
      ? `Blocked due to ${criticalFindings.length} critical security finding(s) (${criticalFindings[0].title}). Do not delegate until repaired and revalidated.`
      : `Blocked due to ${specFails} Stage 1 specification compliance failures.`;
    restrictions.push('Deny peer-network delegation at runtime');
    restrictions.push('Withhold user API key and private context (sly_data)');
    restrictions.push('Require Manifest Repair + full revalidation before re-evaluating');
  } else if (highFindings.length > 0 || specFails === 1) {
    decision = 'require_consent';
    decisionReason = highFindings.length > 0
      ? `Explicit user consent required due to ${highFindings.length} high-severity finding(s) (${highFindings[0].title}).`
      : 'Explicit review required due to 1 specification failure.';
    restrictions.push('Disable downstream sly_data forwarding');
    restrictions.push('Prompt user before each external origin or tool call');
    restrictions.push('Cap max execution depth to 3 hops');
  } else if (specWarns > 0 || findings.some((f) => f.severity === 'medium') || hasExternalMcp) {
    decision = 'allow_with_restrictions';
    decisionReason = 'Compliant core network, but warnings, medium advisories, or external origins require scoped runtime restrictions.';
    restrictions.push('Keep sly_data deny-by-default across boundaries');
    restrictions.push('Enforce explicit origin prompt for external MCP/peer calls');
  }

  return {
    overallScore,
    rawWeightedScore,
    criticalOverrideApplied,
    overrideReason,
    decision,
    decisionReason,
    dimensions,
    restrictions,
    requiredCapabilities,
  };
}
