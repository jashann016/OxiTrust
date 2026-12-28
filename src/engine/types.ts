export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type ComplianceStatus =
  | 'compliant'
  | 'partially_compliant'
  | 'non_compliant'
  | 'unable_to_inspect';

export type PolicyDecision =
  | 'allow'
  | 'allow_with_restrictions'
  | 'require_consent'
  | 'block';

export interface ManifestNetworkEntry {
  name?: string;
  front_man?: string;
  hocon?: string;
  description?: string;
  tags?: string[];
  sample_queries?: string[];
  [key: string]: unknown;
}

export interface AgentManifest {
  brand?: string;
  networks?: ManifestNetworkEntry[];
  llm_router?: {
    base_url?: string;
    byok_router?: string;
    mock?: boolean;
    publisher_funded?: boolean;
    [key: string]: unknown;
  };
  allowed_peers?: string[];
  peer_policy?: {
    mode?: string;
    deny_origins?: string[];
    [key: string]: unknown;
  };
  actions?: {
    agentTools?: Array<string | { name: string; [key: string]: unknown }>;
    [key: string]: unknown;
  };
  coded_tools?: {
    bundle?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface NetworkAgent {
  name?: string;
  function?: {
    description?: string;
    parameters?: Record<string, unknown>;
    [key: string]: unknown;
  };
  description?: string;
  instructions?: string;
  tools?: Array<string | { url?: string; tools?: string[]; [key: string]: unknown }>;
  class?: string;
  toolbox?: string;
  allow?: {
    sly_data?: unknown;
    to_downstream?: { sly_data?: unknown; [key: string]: unknown };
    to_upstream?: { sly_data?: unknown; [key: string]: unknown };
    from_downstream?: { sly_data?: unknown; [key: string]: unknown };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface AgentNetworkDef {
  metadata?: {
    description?: string;
    sample_queries?: string[];
    [key: string]: unknown;
  };
  tools?: NetworkAgent[];
  agents?: NetworkAgent[];
  links?: Record<string, string>;
  link_slots?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SpecCheckResult {
  code: string;
  id: string;
  title: string;
  spec: string;
  status: 'pass' | 'warn' | 'fail' | 'info' | 'review';
  path: string;
  message: string;
}

export interface ThreatFinding {
  id: string;
  category: string;
  severity: Severity;
  title: string;
  evidence: string;
  agent: string;
  path: string;
  explanation: string;
  remediation: string;
  confidence: 'high' | 'medium' | 'low';
  source: 'deterministic' | 'llm_optional';
}

export interface TrustDimension {
  key: 'spec_compliance' | 'instruction_safety' | 'privacy_protection' | 'capability_transparency' | 'execution_controls';
  label: string;
  score: number;
  weight: number;
  notes: string;
}

export interface TrustWeights {
  spec_compliance: number;
  instruction_safety: number;
  privacy_protection: number;
  capability_transparency: number;
  execution_controls: number;
}

export interface TrustAssessment {
  overallScore: number;
  rawWeightedScore: number;
  criticalOverrideApplied: boolean;
  overrideReason: string | null;
  decision: PolicyDecision;
  decisionReason: string;
  dimensions: TrustDimension[];
  restrictions: string[];
  requiredCapabilities: string[];
}

export interface RepairPatch {
  id: string;
  target: 'manifest' | 'network';
  path: string;
  description: string;
  before: string;
  after: string;
  requiresUserInput: boolean;
  autoApply: boolean;
}

export interface RepairResult {
  patches: RepairPatch[];
  repairedManifest: AgentManifest;
  repairedNetwork: AgentNetworkDef;
}

export interface InspectionReport {
  id: string;
  targetLabel: string;
  targetUrl: string | null;
  timestamp: string;
  specProfile: string;
  manifestHash: string;
  complianceStatus: ComplianceStatus;
  corsStatus: 'allowed' | 'missing' | 'unknown' | 'local';
  checks: SpecCheckResult[];
  findings: ThreatFinding[];
  trust: TrustAssessment;
  manifest: AgentManifest;
  network: AgentNetworkDef;
  scanDurationMs: number;
  limitations: string[];
  sourceMode: 'live_url' | 'uploaded_json' | 'preset';
}

export interface AttackScenario {
  id: string;
  title: string;
  subtitle: string;
  expectedDecision: PolicyDecision;
  expectedSummary: string;
  manifest: AgentManifest;
  network: AgentNetworkDef;
}
