<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
</script>

{#if editor.recoveryVisible}
  <div class="recovery" role="status">
    <span>
      Восстановлена резервная копия{editor.recoveryAt
        ? ` от ${new Date(editor.recoveryAt).toLocaleString('ru-RU')}`
        : ''}.
    </span>
    <button onclick={() => void editor.openHistory()}>Все версии</button>
    <button onclick={() => editor.dismissRecovery()}>Оставить</button>
    <button class="discard" onclick={() => void editor.discardRecovery()}>Начать заново</button>
  </div>
{/if}

<style>
  .recovery {
    position: absolute;
    top: 12px;
    left: 14px;
    z-index: 8;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: min(560px, calc(100% - 28px));
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 8px 20px var(--shadow);
    color: var(--text);
    font-size: 12.5px;
  }

  button {
    flex: 0 0 auto;
    padding: 4px 8px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--accent);
  }

  .discard {
    border-color: var(--accent);
    color: var(--accent);
  }
</style>
