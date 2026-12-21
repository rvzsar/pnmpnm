<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';
</script>

{#if editor.historyOpen}
  <div class="history-overlay">
    <div
      class="history-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="История версий"
      use:focusTrap={() => editor.closeHistory()}
    >
      <div class="head">
        <h2>История версий</h2>
        <button class="close" onclick={() => editor.closeHistory()} aria-label="Закрыть">×</button>
      </div>
      {#if editor.snapshots.length}
        <ul>
          {#each editor.snapshots as snapshot, index (snapshot.key)}
            <li>
              <button onclick={() => void editor.restoreSnapshot(snapshot.key)}>
                <strong>{snapshot.name}</strong>
                <span>
                  <span>{new Date(snapshot.updatedAt).toLocaleString('ru-RU')}</span>
                  <small>{editor.historyLabels[index] ?? ''}</small>
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Сохранённых версий пока нет.</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .history-overlay {
    position: fixed;
    inset: 0;
    z-index: 19;
    display: grid;
    place-items: center;
    padding: 24px;
    background: var(--overlay);
  }

  .history-dialog {
    width: min(480px, 100%);
    padding: 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 24px 60px var(--shadow);
  }

  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  h2 {
    margin: 0;
    font-size: 16px;
  }

  .close {
    padding: 2px 8px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  ul {
    max-height: 320px;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }

  li + li {
    margin-top: 6px;
  }

  li button {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 9px 10px;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
  }

  li button:hover,
  li button:focus-visible {
    border-color: var(--accent);
  }

  li button span {
    display: grid;
    gap: 2px;
    color: var(--muted);
    font-size: 11.5px;
  }

  li button small {
    color: var(--accent);
    font-size: 10.5px;
  }

  .empty {
    color: var(--muted);
    font-size: 13px;
  }
</style>