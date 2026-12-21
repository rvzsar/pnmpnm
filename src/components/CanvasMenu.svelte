<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';

  interface Action {
    id: string;
    label: string;
    hint: string;
    run: () => void;
  }

  $effect(() => {
    if (editor.canvasMenuOpen) {
      editor.canvasMenuQuery = '';
      editor.canvasMenuIndex = 0;
    }
  });

  const actions = $derived<Action[]>([
    ...(editor.selection
      ? [
          { id: 'next', label: 'Следующий шаг', hint: 'Tab', run: () => editor.quickAppendTask() },
          { id: 'gateway', label: 'Шлюз после шага', hint: 'Решение', run: () => editor.appendGateway() },
          { id: 'delete', label: 'Удалить выбранное', hint: 'Delete', run: () => editor.deleteSelected() }
        ]
      : []),
    { id: 'search', label: 'Поиск по диаграмме', hint: 'Ctrl+F', run: () => editor.openSearch() },
    { id: 'fit', label: 'Показать всю диаграмму', hint: 'Fit', run: () => editor.fit() },
    { id: 'save', label: 'Сохранить', hint: 'Ctrl+S', run: () => void editor.save() }
  ]);

  const results = $derived(
    actions.filter((action) => {
      const needle = editor.canvasMenuQuery.trim().toLowerCase();
      return !needle || (action.label + ' ' + action.hint).toLowerCase().includes(needle);
    })
  );

  function run(action: Action): void {
    editor.closeCanvasMenu();
    action.run();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      editor.moveCanvasMenu(1, results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      editor.moveCanvasMenu(-1, results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const action = results[editor.canvasMenuIndex];
      if (action) run(action);
    }
  }
</script>

{#if editor.canvasMenuOpen}
  <div class="canvas-menu-overlay">
    <div
      class="canvas-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Действия на холсте"
      use:focusTrap={() => editor.closeCanvasMenu()}
    >
      <input
        type="text"
        bind:value={editor.canvasMenuQuery}
        oninput={() => (editor.canvasMenuIndex = 0)}
        onkeydown={onKeydown}
        placeholder="Действие на холсте..."
        aria-label="Поиск действий на холсте"
        autocomplete="off"
      />
      {#if results.length}
        <ul role="listbox" aria-label="Действия">
          {#each results as action, position (action.id)}
            <li>
              <button
                type="button"
                role="option"
                aria-selected={position === editor.canvasMenuIndex}
                class:active={position === editor.canvasMenuIndex}
                onclick={() => run(action)}
              >
                <span>{action.label}</span>
                <small>{action.hint}</small>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Действия не найдены</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .canvas-menu-overlay {
    position: fixed;
    inset: 0;
    z-index: 18;
    display: grid;
    place-items: start center;
    padding-top: 16vh;
    background: var(--overlay);
  }

  .canvas-menu {
    width: min(420px, calc(100% - 32px));
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 20px 50px var(--shadow);
  }

  input {
    width: 100%;
    padding: 11px 13px;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: var(--fs-body);
  }

  input:focus-visible { outline: none; }

  ul { max-height: 300px; margin: 0; padding: 6px; overflow: auto; list-style: none; }

  button {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: var(--fs-body);
    text-align: left;
    cursor: pointer;
  }

  button.active { background: var(--panel); color: var(--accent); }
  small { color: var(--muted); }
  .empty { margin: 0; padding: 14px; color: var(--muted); font-size: var(--fs-body); text-align: center; }
</style>