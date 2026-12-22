<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';

  let before = $state('');
  let after = $state('');
  let busy = $state(false);

  async function pick(event: Event, slot: 'before' | 'after'): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (slot === 'before') before = await file.text();
    else after = await file.text();
  }

  async function compare(): Promise<void> {
    busy = true;
    await editor.runDiff(before, after);
    busy = false;
  }
</script>

{#if editor.diffOpen}
  <div class="diff-overlay">
    <div
      class="diff-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Визуальный diff диаграмм"
      use:focusTrap={() => editor.closeDiff()}
    >
      <div class="head">
        <h2>Визуальный diff</h2>
        <button onclick={() => editor.closeDiff()} aria-label="Закрыть">×</button>
      </div>

      <div class="inputs">
        <label>
          <span>Было</span>
          <input type="file" accept=".bpmn,.xml" onchange={(event) => void pick(event, 'before')} />
        </label>
        <label>
          <span>Стало</span>
          <input type="file" accept=".bpmn,.xml" onchange={(event) => void pick(event, 'after')} />
        </label>
        <button class="compare" disabled={!before || !after || busy} onclick={() => void compare()}>
          {busy ? 'Сравнение…' : 'Сравнить'}
        </button>
      </div>

      {#if editor.diff}
        <p class="summary">
          Добавлено: {editor.diff.added} · Удалено: {editor.diff.removed} · Изменено: {editor.diff.changed}
        </p>
        {#if editor.diff.entries.length}
          <ul>
            {#each editor.diff.entries.slice(0, 40) as entry (entry.id + entry.kind)}
              <li>
                <button onclick={() => editor.focusQualityIssue(entry.id)}>
                  <span class="badge" data-kind={entry.kind}>
                    {entry.kind === 'added' ? '+' : entry.kind === 'removed' ? '−' : '~'}
                  </span>
                  <span>{entry.name || entry.id}</span>
                  <small>{entry.type.replace('bpmn:', '')}</small>
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="empty">Изменений нет.</p>
        {/if}
      {/if}
    </div>
  </div>
{/if}

<style>
  .diff-overlay {
    position: fixed;
    inset: 0;
    z-index: 21;
    display: grid;
    place-items: center;
    padding: 24px;
    background: var(--overlay);
  }

  .diff-dialog {
    width: min(540px, 100%);
    max-height: 80vh;
    overflow: auto;
    padding: 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 24px 60px var(--shadow);
  }

  .head { display: flex; justify-content: space-between; align-items: center; }
  h2 { margin: 0; font-size: 16px; }
  .head button { border: 0; background: none; color: var(--muted); font-size: 20px; cursor: pointer; }

  .inputs { display: grid; gap: 10px; margin: 16px 0; }
  .inputs label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
  .inputs input { font: inherit; font-size: 12px; }
  .compare { padding: 8px; border: 1px solid var(--accent); border-radius: 7px; background: var(--accent-soft); color: var(--accent); cursor: pointer; }

  .summary { font-size: 12.5px; color: var(--muted); }
  ul { margin: 10px 0 0; padding: 0; list-style: none; }
  li button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px; border: 0; border-radius: 6px; background: none; color: var(--text); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
  li button:hover { background: var(--bg); }
  .badge { width: 18px; color: var(--accent); font-weight: 700; }
  .badge[data-kind='removed'] { color: var(--danger); }
  small { margin-left: auto; color: var(--muted); font-size: 10.5px; }
  .empty { color: var(--muted); font-size: 13px; }
</style>
