// OxiTrust site-owned actions exposed to the browser agent runtime.
// Every action calls the live client-side bridge registered by the React app
// (window.__OXITRUST_BRIDGE__) so agent answers are 100% grounded in real scans.

const getBridge = () => (typeof window !== "undefined" ? window.__OXITRUST_BRIDGE__ : null);

export const siteActions = {
  inspect_manifest: {
    name: "inspect_manifest",
    description: "Inspect the currently loaded agent-manifest.json and network definition for Open Agentic Web MVP 0.3 spec conformance.",
    effect: "read",
    parameters: {
      type: "object",
      properties: {
        preset: {
          type: "string",
          description: "Optional built-in preset ID to load before inspecting: clean, suspicious, malformed, or current."
        }
      }
    },
    handler: async (args = {}) => {
      const bridge = getBridge();
      if (!bridge) return { ok: false, error: "OxiTrust UI bridge not initialized yet." };
      return bridge.inspectManifest(args.preset);
    }
  },
  scan_threats: {
    name: "scan_threats",
    description: "Run the deterministic threat scanner for prompt injections, credential requests, sly_data leaks, suspicious URLs, and excessive delegation.",
    effect: "read",
    parameters: {
      type: "object",
      properties: {
        severity_filter: {
          type: "string",
          description: "Optional filter: all, critical, high, medium, or low."
        }
      }
    },
    handler: async (args = {}) => {
      const bridge = getBridge();
      if (!bridge) return { ok: false, error: "OxiTrust UI bridge not initialized yet." };
      return bridge.scanThreats(args.severity_filter);
    }
  },
  evaluate_trust: {
    name: "evaluate_trust",
    description: "Compute the 5-dimension explainable trust assessment and enforced policy decision (Allow, Allow with Restrictions, Require Consent, or Block).",
    effect: "read",
    parameters: {
      type: "object",
      properties: {}
    },
    handler: async () => {
      const bridge = getBridge();
      if (!bridge) return { ok: false, error: "OxiTrust UI bridge not initialized yet." };
      return bridge.evaluateTrust();
    }
  },
  propose_repair: {
    name: "propose_repair",
    description: "Generate deterministic before/after manifest and network repair suggestions without inventing missing publisher facts.",
    effect: "read",
    parameters: {
      type: "object",
      properties: {}
    },
    handler: async () => {
      const bridge = getBridge();
      if (!bridge) return { ok: false, error: "OxiTrust UI bridge not initialized yet." };
      return bridge.proposeRepair();
    }
  },
  load_attack_scenario: {
    name: "load_attack_scenario",
    description: "Load and run one of the synthetic Attack Simulation Lab scenarios to demonstrate live security enforcement.",
    effect: "read",
    parameters: {
      type: "object",
      properties: {
        scenario_id: {
          type: "string",
          description: "Scenario ID: normal, injection, private_leak, malformed, local_path, delegation_loop, or missing_front."
        }
      },
      required: ["scenario_id"]
    },
    handler: async (args = {}) => {
      const bridge = getBridge();
      if (!bridge) return { ok: false, error: "OxiTrust UI bridge not initialized yet." };
      return bridge.loadAttackScenario(args.scenario_id);
    }
  }
};

export default siteActions;
