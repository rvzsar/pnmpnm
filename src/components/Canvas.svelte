<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { editor } from '../lib/editor/controller.svelte';
  import BeginnerTour from './BeginnerTour.svelte';
  import Minimap from './Minimap.svelte';
  import OverviewCanvas from './OverviewCanvas.svelte';
  import RecoveryNotice from './RecoveryNotice.svelte';
  import ImportProgress from './ImportProgress.svelte';
  import CoachMark from './CoachMark.svelte';
  import StructurePanel from './StructurePanel.svelte';
  import SearchPanel from './SearchPanel.svelte';
  import WelcomeOverlay from './WelcomeOverlay.svelte';

  let container: HTMLDivElement;
  let dropping = $state(false);

  function onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dropping = true;
  }

  function onDrop(event: DragEvent): void {
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    dropping = false;
    void editor.openDroppedFile(file);
  }

  onMount(() => {
    void editor.init(container);
  });

  onDestroy(() => {
    editor.destroy();
  });
</script>

<div
  class="canvas-wrap"
  class:dropping
  role="region"
  aria-label="Холст редактора"
  ondragover={onDragOver}
  ondragleave={() => (dropping = false)}
  ondrop={onDrop}
>
  <div
    class="canvas-host"
    class:hidden={editor.overviewMode}
    class:labels-hidden={editor.labelsHidden}
    class:read-only={editor.readOnly}
    bind:this={container}
  ></div>

  {#if editor.status === 'loading'}
    <div class="canvas-note">Загрузка редактора…</div>
  {/if}

  {#if editor.status === 'error' && editor.error}
    <div class="canvas-error" role="alert">{editor.error}</div>
  {/if}

  {#if editor.readOnly}
    <div class="read-only-note" role="status">
      <span>
        {editor.overviewMode
          ? 'Большая схема открыта в быстром просмотре.'
          : 'Большая схема: включён режим просмотра.'}
      </span>
      <button onclick={() => editor.allowEditing()}>Разрешить редактирование</button>
    </div>
  {/if}

  {#if editor.overviewMode}
    <OverviewCanvas />
  {/if}

  {#if editor.breadcrumbs.length > 1}
    <nav class="root-breadcrumbs" aria-label="Путь по подпроцессам">
      {#each editor.breadcrumbs as crumb, index (crumb.id)}
        {#if index > 0}<span class="separator" aria-hidden="true">/</span>{/if}
        {#if index === editor.breadcrumbs.length - 1}
          <span class="current">{crumb.name}</span>
        {:else}
          <button onclick={() => editor.goToRoot(index)}>{crumb.name}</button>
        {/if}
      {/each}
    </nav>
  {/if}

  <ImportProgress />
  <CoachMark />
  <StructurePanel />
  <RecoveryNotice />

  {#if !editor.overviewMode}
    <Minimap />
  {/if}
  <SearchPanel />
  <WelcomeOverlay />
  <BeginnerTour />
</div>

<style>
  .canvas-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    background: var(--canvas-bg);
  }

  .canvas-host {
    position: absolute;
    inset: 0;
  }

  .read-only-note {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(560px, calc(100% - 24px));
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 8px 20px var(--shadow);
    color: var(--text);
    font-size: 12.5px;
    transform: translateX(-50%);
  }

  .read-only-note button {
    flex: 0 0 auto;
    padding: 4px 8px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .read-only-note button:hover {
    border-color: var(--accent);
  }

  .canvas-wrap.dropping::after {
    content: 'Отпустите файл .bpmn или .xml';
    position: absolute;
    inset: 12px;
    z-index: 10;
    display: grid;
    place-items: center;
    border: 3px dashed var(--accent);
    border-radius: 12px;
    background: var(--overlay);
    color: var(--text);
    font-size: 15px;
    pointer-events: none;
  }

  .canvas-host.hidden {
    display: none;
  }

  .canvas-note {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--canvas-bg);
    color: var(--muted);
    font-size: 13px;
  }

  .root-breadcrumbs {
    position: absolute;
    top: 14px;
    left: 14px;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: calc(100% - 28px);
    padding: 6px 10px;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--surface);
    box-shadow: 0 4px 12px var(--shadow);
    font-size: 12px;
    white-space: nowrap;
  }

  .root-breadcrumbs button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--muted);
    font: inherit;
    cursor: pointer;
  }

  .root-breadcrumbs button:hover,
  .root-breadcrumbs button:focus-visible {
    color: var(--accent);
  }

  .root-breadcrumbs .current {
    font-weight: 600;
  }

  .root-breadcrumbs .separator {
    color: var(--muted);
  }

  .canvas-error {
    position: absolute;
    right: 16px;
    bottom: 16px;
    left: 16px;
    padding: 10px 14px;
    border: 1px solid var(--danger-border);
    border-radius: 8px;
    background: var(--danger-bg);
    color: var(--danger);
    font-size: 12.5px;
  }
</style>