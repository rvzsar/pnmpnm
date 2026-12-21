# Stack decisions

Status: accepted for v0.1. Last reviewed: 2026-12-21 against the installed `package.json` tree.

## Summary

| Layer | Choice | Version | Why |
|---|---|---|---|
| Build | Vite | 8.x | Fast dev server, native ESM, code splitting for the lazy modeler, first-class static output for Vercel. |
| Language | TypeScript | 6.x (pinned) | Strict typing across the editor. **Pinned to 6.x**: `svelte-check` 4.x declares a peer range of `^5.0.0 || ^6.0.0`; TypeScript 7 crashes its TS shim. Revisit when svelte-check supports 7. |
| UI shell | Svelte | 5.x | Tiny runtime (~12 KB gzip), compiled output, runes. The shell is small; the diagram stays imperative. |
| BPMN engine | bpmn-js / diagram-js | 18.33.x / 15.30.x | The de facto BPMN 2.0 modeler: full XML round-trip, DI, modeling commands, undo/redo, Camunda extensions. Used by Camunda Modeler itself. |
| Moddle extensions | camunda-bpmn-moddle | 8.x | Camunda 7/8 extension attributes (`camunda:assignee`, `camunda:candidateGroups`, …). |
| XML parsing | bpmn-moddle (direct) | 10.4.x | Large files parse in a worker; a plain graph is rehydrated with the modeler's moddle instance. Worker is a separate ~82 KB chunk loaded on demand and precached for offline use. |
| Persistence | IndexedDB via `idb` | 8.x | Local-first autosave; tiny promise wrapper over IndexedDB. |
| PWA | vite-plugin-pwa | 2.x | Offline shell + modeler precache, manifest generation. |
| Unit tests | Vitest | 5.x | Native Vite integration. |
| E2E | Playwright | 1.65.x | Real Chromium for SVG/canvas and file API flows. |
| Hosting | Vercel | — | Static SPA; HTTPS; edge caching; optional serverless later. |
| Analytics | @vercel/analytics | 2.0.x | Client-side `inject()` in `main.ts` for aggregate usage by Vercel; no backend in our code. Measured +0.87 KB gzip to the main chunk (54.20 vs 53.33 KB); revisit if privacy or bundle budget changes. |

## Constraints we accept

1. **bpmn-js is not MIT.** It ships under the bpmn.io licence: MIT-like, but the bpmn.io watermark on rendered diagrams must remain visible and unaltered. Watermark removal is permitted here **only for educational, non-commercial use**, per the permission recorded in `docs/PERMISSIONS.md` (2026-12-07). Commercial use requires separate written permission or the watermark must be restored.
2. **bpmn-js renders SVG/DOM.** That is the right trade-off for an editor (text editing, accessibility, hit-testing, CSS), but it means DOM count matters on huge diagrams.
3. **`modeler.get(name)` returns `unknown` in bpmn-js 18 typings.** All service lookups go through `getService<T>()` in `src/lib/bpmn/modeler.ts`.
4. **Vite 8 needs a modern Node.** Node 20.19+ / 22.12+; the project was scaffolded on Node 26.
5. **PWA icons are SVG.** Chrome accepts SVG manifest icons; if we need strict Lighthouse/installability on all platforms, generate PNG masks later.
6. **Moddle elements cannot cross a worker boundary as-is.** References live in non-enumerable properties and methods sit on prototypes, so structured clone loses them. `serializeModdleGraph` / `hydrateModdleGraph` transfer a plain reference graph instead.

## Alternatives considered

### BPMN engine

- **bpmn-js** (chosen): ~9.8k GitHub stars, ~2M npm downloads/month, active in 2026. Its `diagram-js` core recently removed quadratic behaviour: `getParents` 1 517 ms → 1.7 ms, `space preview` 19.2 s → 2.1 s on 8 099 elements ([bpmn-js PR #2460](https://github.com/bpmn-io/bpmn-js/pull/2460)). Import remains the main-thread bottleneck; files above 250 KB now parse in a worker.
- **@bpmnkit/editor** (spike candidate): MIT, no watermark, from-scratch TypeScript, full palette/connect/resize/undo/properties panel. But as of this review: repo created 2026-02, 19 stars, ~1.1k npm downloads/month vs ~2M for bpmn-js, and no public large-diagram benchmark. Promising, not yet a primary dependency.
- **JointJS / GoJS**: strong generic diagramming, but BPMN semantics, DI round-trip and Camunda extensions are your problem. JointJS+ and GoJS are commercial; GoJS is canvas-based and fast, but the BPMN layer would be custom.
- **Custom WebGL/canvas renderer**: months of work before you match BPMN XML fidelity, editing and accessibility. Only justified if benchmarks prove SVG cannot meet the target.

### UI framework

- **Svelte 5** (chosen): ~12 KB gzip runtime, compiled updates, runes. Good fit for a thin shell around an imperative editor.
- **SolidJS**: ~48 KB gzip runtime (bundlephobia, v2.0.5); excellent fine-grained reactivity, but more runtime for little gain here.
- **Preact**: ~5 KB gzip; smallest, but less pleasant Svelte-like component model. Fine fallback if bundle size ever becomes critical.
- **React**: heaviest runtime and the most tempting to wrap the diagram in reconciliation. We specifically want to avoid that.
- **Qwik/Astro/RSC**: resumability/hydration optimizations target content-heavy pages. This is a long-lived interactive canvas; they add complexity without helping.

## Renderer policy

SVG for editing. Canvas for the minimap and for the >5 000-element overview; SVG editing is imported on demand when the user opts in. WebGL only if a measured benchmark proves 2D canvas insufficient.

Benchmarks show SVG cost grows with object count while canvas stays nearly flat ([Boris Smus](https://smus.com/canvas-vs-svg-performance/)), but SVG wins on interaction, text editing, accessibility and CSS ([JointJS](https://www.jointjs.com/blog/svg-versus-canvas)). An editor needs the latter; a viewer needs the former.

## Deployment

Vercel static deployment. `npm run build` → `dist`. `vercel.json` sets immutable caching for hashed assets and no-cache for the service worker and manifest. No server runtime is required.