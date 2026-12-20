<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
</script>

{#if editor.importProgress}
  <div class="import-progress" role="status" aria-live="polite">
    <div class="row">
      <strong>{editor.importProgress.stage}</strong>
      <span>{editor.importProgress.percent}%</span>
    </div>
    <div
      class="track"
      role="progressbar"
      aria-valuenow={editor.importProgress.percent}
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div class="fill" style:width="{editor.importProgress.percent}%"></div>
    </div>
  </div>
{/if}

<style>
  .import-progress {
    position: absolute;
    top: 14px;
    left: 50%;
    z-index: 9;
    width: min(360px, calc(100% - 32px));
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    box-shadow: 0 12px 30px var(--shadow);
    transform: translateX(-50%);
  }

  .row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
    font-size: 12.5px;
  }

  .track {
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--border);
  }

  .fill {
    height: 100%;
    border-radius: inherit;
    background: var(--accent);
    transition: width 160ms ease;
  }
</style>
