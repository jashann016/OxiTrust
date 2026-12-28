# OxiTrust — Agentic Trust Gateway

> **Trust Before Delegation.**
> Built by **Oxi (Jashanpreet Singh)** for the **Cognizant Open Agentic Web Challenge** (WWAW MVP Profile 0.3).

**Live site:** https://oxitrust.vercel.app
**Repository:** https://github.com/jashann016/OxiTrust

![OxiTrust Overview — Living Audit Certificate](https://oxitrust.vercel.app/og-overview.png)
![OxiTrust verdict after a preset scan](https://oxitrust.vercel.app/og-verdict.png)

OxiTrust is an open-source, browser-native security gateway and trust scanner for Open Agentic Websites. It **is itself a conforming Open Agentic Website** (publishing `agent-manifest.json`, `oxitrust_gateway.network.json`, `links.json`, `site-actions.js`, and the official browser runtime under `public/runtime/`).

## Lifecycle

`Inspect → Understand → Decide → Protect → Repair → Interact`

## Architecture

Everything runs in the visitor's browser. There is no OxiTrust server: the
deterministic engine (validator, scanner, trust policy, repair) is plain
TypeScript, and the optional LLM is the visitor's own BYOK key talking
directly to their chosen router.

```mermaid
flowchart LR
    subgraph External["External agentic website (untrusted)"]
        M[agent-manifest.json]
        N[network.json]
    end
    subgraph Browser["Visitor browser — OxiTrust"]
        I[Inspector<br/>fetch + CORS check]
        V[Spec Validator<br/>WWAW MVP 0.3 rules]
        S[Threat Scanner<br/>deterministic rules]
        T[Trust Engine<br/>5 dimensions + critical override]
        G[Policy Gateway<br/>Allow / Restricted / Consent / Block]
        R[Repair Studio<br/>before/after patches]
        B[Trust Badge<br/>hash-linked SVG]
        C[Coordinator Chat<br/>local engine by default]
    end
    M --> I
    N --> I
    I --> V --> T
    I --> S --> T
    T --> G
    V --> R
    S --> R
    R -->|revalidate| V
    G --> B
    C -.->|optional BYOK key,<br/>visitor's own router| LLM[LLM router]
```

Code layout: `src/engine/` holds the reusable deterministic engine
(`validator.ts`, `threatScanner.ts`, `trustEngine.ts`, `repairStudio.ts`,
`inspector.ts`, `presets.ts`); `src/components/tabs/` holds one component
per UI tab (Overview, Inspect, Threats, Network, Gateway, Repair,
Simulation, Badge & SDK); `src/App.tsx` is the shell that owns state.

## Key Features

- **Agent Website Inspector** — Fetch live public agentic websites (with CORS checks) or inspect/edit `agent-manifest.json` & `<network>.network.json` directly against WWAW MVP 0.3 rules (`S2`, `M1–M5`, `N3–N11`).
- **Deterministic Threat Scanner** — Rule-based detection for prompt-injection overrides, credential harvesting, hardcoded secrets, wildcard `sly_data` leakage, hidden zero-width Unicode chars, suspicious/exfiltration URLs, wide fan-out, and circular delegation cycles. Every finding carries evidence, the exact JSON path, and a remediation.
- **Explainable 5-Dimension Trust Engine & Policy Gateway** — Transparent weighted scoring with **Critical Finding Override** (a critical threat caps the score at 39/100; it is never averaged away) and enforced decisions: `Allow`, `Allow (Restricted)`, `Require Consent`, or `Block`.
- **Manifest Repair Studio** — Deterministic before/after patches without inventing real domains or secrets (`Review Required` tags mark fields needing publisher input), plus 1-click **Apply All & Revalidate**.
- **Interactive Agent Network Visualizer** — Risk-colored SVG node-edge graph with clickable node inspection (permissions, `sly_data`, instructions, and attached findings).
- **Live Attack Simulation Lab** — 7 synthetic attack scenarios run live against the real engine (`normal`, `injection`, `private_leak`, `malformed`, `local_path`, `delegation_loop`, `missing_front`).
- **Embeddable Trust Badge & Reusable Engine Modules** — Evidence-linked SVG badge (manifest SHA-256 hash, spec profile, timestamp). The engine in `src/engine/` is plain TypeScript with no UI dependencies, so other sites can vendor it; it is **not** published as an npm package yet (`package.json` stays `private` until it is).
- **Browser-Native Coordinator Chat (BYOK optional)** — No key needed: by default the coordinator answers from the local deterministic engine, with every score computed on-device. With a visitor's own OpenAI-compatible key, the coordinator runs as an agent: the model is offered the grounded `website_*` site actions as tools, every tool call executes the real local engine, and the result is returned to the model before it answers. If a visitor adds their own OpenAI-compatible key, it is kept in the tab's **session storage** by default (gone when the tab closes) and only persisted to local storage if they explicitly tick "Remember on this device". The key is sent only to the provider URL they configure.

## Evaluation (measured, with caveats)

The engine is tested against a labelled dataset in
`src/engine/__tests__/dataset.ts`: **38 cases** — 10 benign (including
near-miss wording like "password reset help" that a naive keyword scanner
would flag), 18 suspicious (one per threat pattern family), and 10
malformed (validator spec-code failures).

Measured on that dataset (`npm test`, 70 tests):

| Metric | Result |
| --- | --- |
| Scanner precision (benign vs suspicious, case level) | 1.000 (TP=18, FP=0) |
| Scanner recall (case level) | 1.000 (FN=0, TN=10) |
| Expected-category recall | 18/18 |
| Benign cases with zero findings / zero validator fails | 10/10 |
| Malformed cases failing their expected spec codes | 10/10 |

Honest caveats: the dataset is small and self-authored, and the scanner is
deterministic pattern matching — these numbers show the rules fire as
designed on known patterns, **not** that OxiTrust catches novel attacks or
guarantees any site is safe. The evaluation test prints the confusion
matrix on every run so the numbers above can be re-measured, not trusted.

## Quick Start

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Official Stage 1 Conformance Check

Judges run the official checker from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
against the live site (Node.js 22+ and Chrome required; see
`conformance/README.md` in that repo):

```bash
git clone https://github.com/cognizant-ai-labs/agentic-web
cd agentic-web
node conformance/check_site.mjs https://oxitrust.vercel.app/
# Optional, also exercises one real model request with your own Otari key:
CONFORMANCE_OTARI_API_KEY=<your key> node conformance/check_site.mjs https://oxitrust.vercel.app/
```

## Limitations (Disclosed Honestly)

- Static browser-native analysis does not guarantee the safety of remote server-side code.
- External sites without `Access-Control-Allow-Origin: *` must be pasted/uploaded manually.
- Deterministic checks supplement — not replace — formal security audits or official certification.
- The evaluation dataset is small (38 cases) and self-authored; precision/recall figures describe known-pattern detection, not real-world attack coverage.
- A remembered BYOK key lives in browser local storage, readable by anyone with access to that browser profile; that is why remembering is opt-in and session-only is the default.

## License

MIT License — see [LICENSE](LICENSE).
