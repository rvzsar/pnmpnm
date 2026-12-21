<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';

  function elementWord(count: number): string {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return 'элемент';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'элемента';
    return 'элементов';
  }

  const autosaveLabel = $derived(
    !editor.storageAvailable
      ? 'Автосохранение недоступно'
      : editor.autosave === 'saving'
      ? 'Автосохранение…'
      : editor.autosave === 'saved'
        ? 'Сохранено'
        : editor.autosave === 'error'
          ? 'Ошибка автосохранения'
          : ''
  );

  const savedAt = $derived(
    editor.lastSavedAt
      ? new Date(editor.lastSavedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
      : ''
  );
</script>

<footer class="statusbar">
  {#if editor.renaming}
    <input
      class="file-input"
      bind:value={editor.renameValue}
      onkeydown={(event) => {
        if (event.key === 'Enter') void editor.commitRename();
        else if (event.key === 'Escape') editor.cancelRename();
      }}
      onblur={() => void editor.commitRename()}
      aria-label="Имя диаграммы"
      autocomplete="off"
    />
  {:else}
    <button class="file" onclick={() => editor.beginRename()} title="Переименовать диаграмму">
      {editor.fileName}
      {#if editor.dirty}<span class="dot" title="Есть несохранённые изменения"></span>{/if}
    </button>
  {/if}
  {#if editor.overviewMode}
    <span class="chip">Быстрый просмотр</span>
  {:else if editor.readOnly}
    <span class="chip">Только просмотр</span>
  {/if}
  <span>{editor.elementCount} {elementWord(editor.elementCount)}</span>
  <span>{Math.round(editor.zoom * 100)}%</span>
  <span class="spacer"></span>
  {#if autosaveLabel}
    <span class:error={editor.autosave === 'error'}>
      {autosaveLabel}{#if savedAt} · {savedAt}{/if}
    </span>
  {/if}
</footer>

<style>
  .statusbar {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 14px;
    height: 28px;
    padding: 0 12px;
    border-top: 1px solid var(--border);
    background: var(--panel);
    color: var(--muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  button.file {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: text;
  }

  button.file:hover {
    color: var(--accent);
  }

  .file-input {
    width: 180px;
    padding: 2px 4px;
    border: 1px solid var(--accent);
    border-radius: 4px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }

  .chip {
    padding: 1px 6px;
    border: 1px solid var(--border);
    border-radius: 999px;
    color: var(--accent);
    font-size: 11px;
  }

  .file {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--text);
    font-weight: 600;
    letter-spacing: -0.006em;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #f59e0b;
  }

  .spacer {
    flex: 1;
  }

  .error {
    color: var(--danger);
  }
</style>