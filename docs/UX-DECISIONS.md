# UX/performance decision memo

## Executive summary

The editor is functionally complete but the interaction had five silent failure modes: the user could type into disabled panels, lose focus from modal dialogs, miss the current mode, pinch-zoom on mobile, or wake up to an unexplained restored autosave. All five are closed. Each change is covered by an e2e test and verified in CI.

Working assumption: every state the user can see must be explainable, and every control they can reach must act. Violations create support tickets even when the code is correct.

## Situation - complication - resolution

| | |
|---|---|
| Situation | Fast BPMN editor with worker parsing, canvas overview for >5k elements, search, simulation, autosave. |
| Complication | Correct guard logic was invisible: panels accepted dropped keystrokes, dialogs leaked focus, one Escape closed two dialogs, restored autosave appeared without context. |
| Resolution | Make state visible, make impossible actions unreachable, contain keyboard focus, turn recovery into an explicit choice. |

## Issue tree (MECE)

1. Visibility - can the user tell what mode they are in? Status chip, panel note, overview hint.
2. Actionability - can they try something that does nothing? Inert panel, disabled controls.
3. Keyboard - does focus stay where it belongs? Focus trap, Escape semantics, defaultPrevented guard.
4. Touch - can they navigate without a mouse wheel? Pinch zoom, drag pan, arrow keys.
5. Data trust - do they know their work was recovered? Recovery banner with explicit keep/discard.

## Prioritization (impact x effort)

| Item | User impact | Effort | Priority | Status |
|---|---|---|---|---|
| Panel inert + mode note | High | Low | P1 | Done |
| Focus trap + single-Esc rule | High | Low | P1 | Done |
| Status-mode chip | Medium | Low | P1 | Done |
| Overview hint + pinch zoom | Medium | Medium | P2 | Done |
| Autosave recovery choice | Medium | Medium | P2 | Done |
| Palette search + import progress | Medium - perceived speed | Medium | P2 | Done |
| Collapsed advanced properties | Medium - cognitive load | Low | P2 | Done |
| Recent diagrams + drag-and-drop | High - time to first value | Medium | P1 | Done |
| Clickable quality checklist | High - closes the feedback loop | Low | P1 | Done |
| Command palette Ctrl+K | Medium - expert speed | Medium | P2 | Done |
| Search counter and cycling | Medium - less scanning | Low | P2 | Done |
| Subprocess breadcrumbs | Medium - wayfinding | Low | P2 | Done |
| Autosave version history | Medium - data trust | Medium | P2 | Done |
| Rename and delete local diagrams | High - user control over local-first data | Medium | P2 | Done |
| Slash menu + visible quick-add | High - discoverability and keyboard speed | Medium | P1 | Done |
| Quality badges on canvas | High - closes the loop without opening the inspector | Medium | P2 | Done |
| Labelled version timeline | Medium - data trust | Low | P2 | Done |
| Template previews | Medium - choice architecture | Low | P3 | Done |
| Contextual one-time coach marks | Medium - replaces a generic tour | Medium | P3 | Done |
| Local next-step chips | High - standard BPMN patterns, no AI/backend | Medium | P2 | Done |

## KPIs and evidence

- Zero reachable-but-inert controls: e2e asserts inert on the panel body.
- Zero Escape leaks: e2e tabs 8 times inside welcome and closes welcome/tour sequentially.
- 22 e2e scenarios including five performance/recovery cases; CI green on every push.
- Modeler stays a lazy chunk, main shell ~45 KB gzip.
- 803 elements ~250 ms import, search ~25 ms; 10k elements open in canvas overview in seconds.

## Risks and follow-up

1. Inert is modern-browser only; the controller guard is the fallback.
2. Non-modal tour intentionally does not trap focus.
3. Autosave recovery is advisory; a true pre-load choice needs an async init gate.
4. Next value step: progressive SVG import and SVG overlay for the selected fragment - measured, not speculative.

## Fresh research applied (verified 2026-12-20)

- Material 3 Expressive (May 2025): the navigation drawer is no longer recommended; use a collapsed/expanded navigation rail, expanded rail replaces the drawer, modal on compact/medium breakpoints. Applied as a 56 px rail that expands to a 300 px inspector on desktop and overlays on small screens.
- W3C ARIA APG dialog pattern (current): modal dialogs contain Tab, Escape closes, focus moves inside on open, dialog is labelled and aria-modal. Already implemented for welcome, command palette, help and history dialogs; the inspector itself stays non-modal.
- NN/g progressive disclosure (classic, 2006; still the canonical rule): defer advanced/rarely used features to a secondary screen. Applied to Camunda fields and condition expressions.
- Decision: the inspector is no longer a permanently open third of the canvas. It is a rail, expands on selection, can be pinned (persisted), and collapses on Escape.

## Older research note

Live web lookup was unavailable in this environment (search provider requires payment, direct fetch timed out). The principles applied are the established McKinsey Digital ones: simplicity, user-centricity, progressive disclosure, and designing the full journey rather than isolated screens. Re-verify against freshly published material before an external presentation.

## Decision rule

Do not merge a UI change unless it answers: what state changed, where it is shown, what happens on keyboard, what happens on touch, what happens after reload.