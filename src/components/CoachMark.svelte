<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
</script>

{#if editor.coach}
  <div class="coach" role="status">
    <span>{editor.coach.text}</span>
    <button onclick={() => editor.dismissCoach()} aria-label="Скрыть подсказку">×</button>
  </div>
{/if}

<style>
  .coach {
    position: absolute;
    bottom: 16px;
    left: 50%;
    z-index: 8;
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: min(420px, calc(100% - 32px));
    padding: 9px 12px;
    border: 1px solid var(--accent);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 8px 24px var(--shadow);
    color: var(--text);
    font-size: 12.5px;
    transform: translateX(-50%);
  }

  button {
    flex: 0 0 auto;
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
  }

  button:hover {
    color: var(--accent);
  }
</style>
