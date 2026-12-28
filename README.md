# OxiTrust — Agentic Trust Gateway

> **Trust Before Delegation.**  
> Built by **Oxi (Jashanpreet Singh)** for the **Cognizant Open Agentic Web Challenge** (WWAW MVP Profile 0.3).

OxiTrust is an open-source, browser-native security gateway and trust scanner for Open Agentic Websites. It **is itself a conforming Open Agentic Website** (publishing `agent-manifest.json`, `oxitrust_gateway.network.json`, `links.json`, `site-actions.js`, and the official browser runtime under `public/runtime/`).

## Lifecycle

`Inspect → Understand → Decide → Protect → Repair → Interact`

## Key Features

- **Agent Website Inspector** — Fetch live public agentic websites (with CORS checks) or inspect/edit `agent-manifest.json` & `<network>.network.json` directly against WWAW MVP 0.3 rules (`S2`, `M1–M5`, `N3–N11`).
- **Deterministic Threat Scanner** — Rule-based detection for prompt-injection overrides, credential harvesting, hardcoded secrets, wildcard `sly_data` leakage, hidden zero-width Unicode chars, suspicious/exfiltration URLs, wide fan-out, and circular delegation cycles.
- **Explainable 5-Dimension Trust Engine & Policy Gateway** — Transparent weighted scoring with **Critical Finding Override** (never hides a critical threat behind a high average) and enforced decisions: `Allow`, `Allow (Restricted)`, `Require Consent`, or `Block`.
- **Manifest Repair Studio** — Deterministic before/after patches without inventing real domains or secrets (`Review Required` tags mark fields needing publisher input), plus 1-click **Apply All & Revalidate**.
- **Interactive Agent Network Visualizer** — Risk-colored SVG node-edge graph with clickable node inspection (permissions, `sly_data`, instructions, and attached findings).
- **Live Attack Simulation Lab** — 7 synthetic attack scenarios run live against the real engine (`normal`, `injection`, `private_leak`, `malformed`, `local_path`, `delegation_loop`, `missing_front`).
- **Embeddable Trust Badge & Reusable Modules** — Evidence-linked SVG badge (manifest SHA-256 hash, spec profile, timestamp) and open-source TypeScript engine modules (`src/engine/`).
- **Browser-Native Coordinator Chat (BYOK)** — Optional OpenAI-compatible API key configuration (stored locally in browser only) with grounded local fallback actions.

## Quick Start

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Official Stage 1 Conformance Check

Serve the built site with the official server and run `check_site.mjs`:

```bash
node ../oxitrust-ref/skills/agentify-website/scripts/serve_site.mjs ./dist --port 8089
node ../oxitrust-ref/conformance/check_site.mjs http://localhost:8089/ --files-only
```

## Limitations (Disclosed Honestly)

- Static browser-native analysis does not guarantee the safety of remote server-side code.
- External sites without `Access-Control-Allow-Origin: *` must be pasted/uploaded manually.
- Deterministic checks supplement — not replace — formal security audits or official certification.

## License

MIT License — see [LICENSE](LICENSE).
