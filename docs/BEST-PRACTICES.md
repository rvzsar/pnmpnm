# Best practices

These are project rules, not general advice. Each rule has a reason.

## bpmn-js / diagram-js

- **The BPMN XML is authoritative.** Never regenerate DI or re-layout on import. Import and export must round-trip unknown extension elements.
- **Never re-import XML to apply an edit.** Use `modeling.updateProperties()` / the command stack. Re-import rebuilds the whole SVG and resets undo history.
- **Do not wrap the diagram in framework reactivity.** bpmn-js owns its DOM. Svelte renders the toolbar and panel only. No `$state` around the modeler instance or its elements.
- **Keep third-party instances out of `$state`.** Svelte 5 deep-proxies plain objects/arrays; a proxied modeler or element graph is a correctness and performance hazard.
- **Scope theme overrides away from simulation.** bpmn-js writes diagram colors inline; dark-theme rules need `!important` and must be scoped to `.bjs-container:not(.simulation)` so token simulation keeps control of active/inactive flows.
- **Avoid CSS filters on the diagram.** `filter: drop-shadow(...)` on the SVG container made text measurement dramatically slower in [diagram-js#510](https://github.com/bpmn-io/diagram-js/issues/510). No SVG filters or expensive shadows on `.djs-container`.
- **Text measurement is hot.** diagram-js now measures with canvas `measureText` instead of `getBBox`, but labels are still a major cost. Do not force layout thrash by reading geometry in a loop; batch reads and writes.
- **Batch and debounce.** Autosave, search indexing, minimap redraw and linting run on idle/debounced timers, never per keystroke.
- **Dispose everything.** Remove event-bus listeners and call `modeler.destroy()` when the canvas unmounts.
- **Lazy-load the modeler.** The editor chunk is imported after the shell renders; the first paint must not wait for bpmn-js.
- **Do not pass `keyboard.bindTo`.** Keyboard binding became implicit in diagram-js 15; the old option logs `unsupported configuration <keyboard.bindTo>` ([diagram-js#661](https://github.com/bpmn-io/diagram-js/issues/661)).
- **Use the official assets.** Import `diagram-js.css`, `bpmn-js.css` and the BPMN font from `bpmn-js/dist/assets`.
- **Benchmark before optimizing.** Use the same operations as bpmn-js PR #2460: import, getParents, copy, select all, move preview, space preview, move commit, paste, at 1k/4k/8k elements.

## Onboarding

- Show the welcome overlay only when the diagram is empty; never block an existing document.
- The simple palette is the default. Keep advanced entries one click away instead of removing them.
- Use plain language first, the BPMN term second: «Развилка (шлюз)».
- Quality checks are advisory heuristics. They must never block editing or saving.
- Auto-name elements at `create.start`, before the create command runs, so undo removes the element and its name in one step.

## Svelte 5

- Use runes (`$state`, `$derived`, `$effect`, `$props`) in `.svelte` and `.svelte.ts` files.
- Keep `$effect` for synchronization with external systems only. Do not use it to derive state; use `$derived`.
- Do not read and write the same `$state` inside one effect (infinite-loop hazard).
- The controller singleton lives in `controller.svelte.ts`; components read its reactive fields and call its methods.
- Use `onMount` for the modeler lifecycle and return cleanup from `onMount`/`onDestroy`.

## TypeScript

- **TypeScript is pinned to 6.x** until `svelte-check` supports 7. Do not run `npm install typescript@latest` casually.
- `strict` is on. Avoid `any` at module boundaries; the two allowed escape hatches are bpmn-js services (`getService<T>`) and the File System Access API handle casts.
- Prefer structural types (`BpmnBusinessObject`) over importing bpmn-js internals.

## Vite / bundling

- Use dynamic `import()` for the modeler so it lands in a separate chunk.
- Target `es2022`; no legacy polyfills.
- Do not add a dependency without measuring its effect on the bundle and writing down why.
- Keep sourcemaps for error reporting; Vercel serves them only if we ship them.

## Vercel

- Static output only for now: `dist`.
- Hashed assets are immutable; `sw.js` and the web manifest must not be long-cached (see `vercel.json`).
- No SPA rewrite is configured because the app has a single route. Add a rewrite only when a client-side router appears.
- If a backend appears later (sharing, accounts), add serverless functions or an external API; the editor itself stays static.
- Record new dependencies with a measured bundle delta and why. `@vercel/analytics` was added by integration PR and is documented in STACK (+0.87 KB gzip).

## PWA

- `registerType: 'autoUpdate'`; the service worker must never serve a stale editor shell forever.
- Precache the shell and the modeler chunk for offline use; raise `maximumFileSizeToCacheInBytes` if the modeler chunk grows.
- Test offline mode in Playwright before shipping.

## Typography

- Use the shared type tokens (`--fs-*`, `--lh-*`) following M3 roles: label, body, title, headline. Do not hard-code one-off font sizes in new components.
- Keep the zero-download system font stack; adding a webfont requires a measured bundle/performance impact first.
- Use tabular numerals for counts, zoom and timestamps; monospace only for IDs/code.
- Headings use tight tracking, body uses neutral tracking; never rely on synthetic bold/italic.

## Canvas overlays

- An overlay container around diagram elements must be `pointer-events: none`; only its real buttons opt back in with `pointer-events: auto`. Otherwise the invisible gaps block clicks on neighbouring elements.
- Verify this with an e2e hit-test: select an element, then click a neighbouring one without `force` and confirm selection changes.
- Place overlays clear of the bpmn-js context pad and remove them on selection change, import, overview entry and `destroy`.
- Do not promise child creation inside a subprocess unless its DI plane exists; offer to enter the subprocess instead of silently creating in the parent root.

## Accessibility

- Modal dialogs must trap Tab focus, focus their first control and close on Escape; one Escape must not close two stacked dialogs.
- Inert or disable controls that cannot act (read-only panels); never accept input that is silently discarded.
- Show the current interaction mode in both the status bar and the affected panel, not only in a toast.

## Large diagrams

- Never post moddle elements to a worker directly. References are non-enumerable and methods live on prototypes, so use `serializeModdleGraph` / `hydrateModdleGraph`.
- Traverse large moddle graphs iteratively; a linear chain of sequence flows overflows a recursive walk.
- Gate worker parsing by input size; worker startup and graph hydration cost more than parsing a small file.
- Update indexes from `elements.changed` instead of rescanning the registry after every command.
- Hide labels with CSS in overview mode rather than removing them from the DOM; keep the selected element's label visible.
- Measure with `npm run bench` before and after a performance change; keep the CI thresholds generous enough for shared runners.

## Testing

- Unit: pure helpers (labels, property readers, file names, XML constants) with Vitest.
- E2E: boot, palette, properties panel, import/export round-trip, undo/redo, autosave restore.
- Compatibility: MIWG BPMN test suite fixtures for import/export fidelity.
- Performance: a benchmark harness with thresholds in CI before any "optimization" claim.

## Token simulation

- Keep `bpmn-js-token-simulation` inside the lazy modeler chunk; its CSS belongs there too.
- Drive the mode through the `toggleMode` service and track it via the `tokenSimulation.toggleMode` event. Do not read private plugin state.
- Guard all modeling commands (property updates, undo/redo) while simulation is active; the plugin locks the canvas.
- Route plugin strings through the shared `translate` service.
- Treat it as a simulator, not an execution engine: it does not run scripts, expressions or external services.

## Image export

- Export SVG first, then rasterize it through an `Image` and a canvas with a white background and a 2x scale. Keep the SVG as the source of truth.
- Canvas is browser-only: unit-test the pure parts (size parsing, SVG cleaning) and verify the actual download in Playwright.

## Security

- Treat imported BPMN XML as untrusted input. Do not inject it with `innerHTML`.
- Never resolve external entities from user XML.
- Sanitize file names before download; keep the `Blob` MIME type explicit.
- No secrets in the client bundle.