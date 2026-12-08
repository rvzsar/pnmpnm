<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { editor } from '../lib/editor/controller.svelte';
  import BeginnerTour from './BeginnerTour.svelte';
  import Minimap from './Minimap.svelte';
  import SearchPanel from './SearchPanel.svelte';
  import WelcomeOverlay from './WelcomeOverlay.svelte';

  let container: HTMLDivElement;

  onMount(() => {
    void editor.init(container);
  });

  onDestroy(() => {
    editor.destroy();
  });
</script>

<div class="canvas-wrap">
  <div class="canvas-host" bind:this={container}></div>

  {#if editor.status === 'loading'}
    <div class="canvas-note">Загрузка редактора…</div>
  {/if}

  {#if editor.status === 'error' && editor.error}
    <div class="canvas-error" role="alert">{editor.error}</div>
  {/if}

  <Minimap />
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

  .canvas-note {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--canvas-bg);
    color: var(--muted);
    font-size: 13px;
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