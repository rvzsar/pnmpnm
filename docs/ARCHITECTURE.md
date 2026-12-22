# Architecture

## Module map

```
src/
  main.ts                       mount the Svelte app
  App.svelte                    layout + global shortcuts
  app.css                       design tokens and global styles
  components/
    Canvas.svelte               host element, modeler lifecycle
    Toolbar.svelte              file, edit and zoom actions
    PropertiesPanel.svelte      selection-driven property editing
    HelpPanel.svelte            in-app BPMN cheat sheet and editor guide
    WelcomeOverlay.svelte       first-run template picker
    BeginnerTour.svelte         three-step in-app tour
    SearchPanel.svelte          Ctrl+F diagram search and result navigation
    Minimap.svelte              canvas overview with viewport rectangle and click-to-navigate
    StatusBar.svelte            file, element count, zoom, autosave state
  lib/
    bpmn/
      modeler.ts                createModeler() + typed getService() + token simulation module
      emptyDiagram.ts           minimal valid BPMN definitions
      labels.ts                 element type labels, descriptions and guards
      search.ts                 pure ranked search over the cached element index
      quality.ts                pure diagram quality checks
      templates.ts              starter BPMN diagrams
      properties.ts             pure property readers
      types.ts                  structural BPMN types
    editor/
      controller.svelte.ts      singleton state + commands (the only owner of the modeler)
      canvasOverlays.ts         quick-add chips and quality badges on the canvas
      importer.ts               worker parse -> overview decision -> SVG import pipeline
      documentCommands.ts       local-first rename/delete/recent/recovery operations
      searchIndex.ts            incremental cached search index
      insertOnFlow.ts           atomic insert-step-into-flow command module
      description.ts            stable Markdown linearization of the process graph
      commands.ts               single command registry shared by /, Ctrl+K and toolbar
    overview/
      diff.ts                   added/removed/changed comparison of two parsed diagrams
    errors.ts                   shared error-to-message helper
    files/
      fileAccess.ts             File System Access API + fallbacks, downloads
      imageExport.ts            SVG cleaning, size parsing, SVG → PNG rasterization
      fileName.ts               extension helpers
    minimap/
      geometry.ts               pure bounds, fitting and coordinate mapping helpers
    storage/
      autosave.ts               IndexedDB persistence
```

## Ownership

- `EditorController` owns the `BpmnModeler` instance, the selected element, the file handle, the autosave timer, the debounced search index and the minimap snapshot cache.
- The modeler instance and the selected element are **plain fields**, never `$state`.
- Reactive state is limited to primitives/snapshots: selection snapshot, canUndo/canRedo, dirty, file name, status, zoom, element count, autosave state.
- Components never call `modeler.get()` directly; they call controller methods.
- Entering a collapsed subprocess switches the diagram-js root; `Canvas.svelte` shows a back control driven by the controller, and the minimap only renders the active root.

## Data flow

```
user gesture
  → bpmn-js command stack
    → 'commandStack.changed'
      → controller refreshes flags + schedules autosave
        → saveXML (main thread, bpmn-js)
          → IndexedDB
```

File flow:

```
open  → File System Access API (or <input type=file>)
      → importXML
save  → saveXML → existing handle (permission check) or save picker
      → fallback: Blob download
```

## Persistence schema

Database `bpm-editor`, object store `documents`, key `current`:

```ts
interface StoredDocument {
  xml: string;
  name: string;
  updatedAt: number;
}
```

Autosave is debounced (900 ms), serialized so older snapshots cannot overwrite newer ones, and never clears the "unsaved to file" flag; it is a crash-recovery mechanism, not a file save. If IndexedDB is unavailable the editor still loads, disables autosave and reports it in the status bar.

## Performance budget

| Metric | Target |
|---|---|
| Shell interactive | < 1 s on a mid-range laptop |
| Shell JS | < 100 KB gzip |
| Import 1 000 elements | < 300 ms |
| Import 8 000 elements | < 1.5 s, no freeze > 100 ms |
| Pan/zoom | 60 fps |
| Drag frame | < 8 ms |
| Property panel update | < 16 ms |
| Memory, 5 000 elements | < 250 MB |

## Hot paths

- A single `elementRegistry.getAll()` snapshot feeds counting, the quality checklist and class decoration on every command.
- Element-kind classes are cached per SVG node in a `WeakMap`; unchanged elements get no `classList` writes.
- The quality checklist is only recomputed when nothing is selected (that is the only time it is rendered).
- The search index is built lazily on first open. After that, `elements.changed` updates only the touched entries (even while the panel is closed); normalized lowercase fields are cached per entry.
- XML above 250 KB is parsed in a module worker. The worker returns a reference-safe graph which is rehydrated with the modeler's own moddle instance; smaller files stay on the main thread to avoid worker startup.
- Pan/zoom state updates are coalesced into one `requestAnimationFrame`; the minimap rebuilds inside its draw frame, not during the Svelte flush.
- Labels are hidden below 0.45 zoom on diagrams with more than 200 elements (the selected element keeps its label).
- Diagrams above 5,000 elements skip SVG creation entirely: `buildOverview` derives geometry/search data from the worker graph, and `OverviewCanvas.svelte` draws it on one canvas with pan/zoom/hit-testing. `commandStack.execute/undo/redo` and `canExecute` stay guarded; «Разрешить редактирование» imports the same XML into the SVG modeler on demand, reusing the cached worker graph. SVG/PNG export also works from the overview without building SVG DOM.
- Autosave skips unchanged diagram versions, serializes without pretty-printing and runs inside `requestIdleCallback`; file saves keep formatting.

`npm run bench` imports a generated 803-element diagram and measures import and search latency (`[perf]` line); a second case imports 2 003 elements through the worker. Reference run: ~250 ms end-to-end for 803 elements, ~550 ms for 2 003, search ~25 ms. The same tests run in CI with generous regression thresholds.

## Known bottlenecks and roadmap

1. **Import** now parses XML above 250 KB in a worker, but SVG creation still happens on the main thread. Next step: progressive rendering after `import.render.start`, or a read-only canvas viewer for very large files.
2. **Text measurement / labels** on huge diagrams. Labels already hide below the overview threshold; caching repeated label metrics is still open.
3. **Copy/paste and space tool** were quadratic; recent diagram-js releases fixed much of it. Keep bpmn-js current and benchmark.
4. **Properties panel** re-renders only on selection changes; commits happen on `change`/`blur`, not per keystroke.
5. **Huge diagrams**: >5k elements use the canvas overview; the next step is an SVG overlay only for the selected fragment and progressive rendering during SVG import.

## Extension roadmap

- BPMN linting (`bpmnlint`) in a worker.
- Camunda 8 elements (`zeebe:*`) and element templates.
- DMN decision tables (`dmn-js`) as a separate lazy chunk.
- Collaboration/sharing requires a backend; the editor stays local-first.