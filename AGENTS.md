# Agent notes

Read `docs/STACK.md`, `docs/BEST-PRACTICES.md` and `docs/ARCHITECTURE.md` before architectural changes.

## Commands

- `npm run check` — svelte-check + TypeScript (must be clean)
- `npm test` — Vitest
- `npm run build` — production build (watch for ineffective dynamic imports)

## Hard rules

- BPMN XML is authoritative: never regenerate DI or re-layout on import.
- Never re-import XML to apply an edit; use the bpmn-js command stack.
- Never put the modeler instance or BPMN elements into Svelte `$state` (deep proxy hazard).
- Keep bpmn-js lazy: `src/lib/bpmn/modeler.ts` must stay behind a dynamic import. Check the build output for `INEFFECTIVE_DYNAMIC_IMPORT`.
- TypeScript is pinned to 6.x until `svelte-check` supports 7.
- Do not add a dependency without measuring the bundle impact and documenting why.
- Avoid CSS filters/shadows on the diagram SVG.
- Watermark removal is scoped to educational, non-commercial use (docs/PERMISSIONS.md). Do not extend it to commercial use without written permission.
- Pin behaviour with tests before optimizing.