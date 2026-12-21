<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';

  interface Command {
    id: string;
    label: string;
    hint: string;
    run: () => void;
  }

  const commands: Command[] = [
    { id: 'new', label: 'Новая диаграмма', hint: 'Ctrl+N', run: () => void editor.newDiagram() },
    { id: 'open', label: 'Открыть файл', hint: 'Ctrl+O', run: () => void editor.open() },
    { id: 'save', label: 'Сохранить', hint: 'Ctrl+S', run: () => void editor.save() },
    { id: 'rename', label: 'Переименовать диаграмму', hint: 'Имя', run: () => editor.beginRename() },
    { id: 'delete', label: 'Удалить диаграмму', hint: 'Удалить', run: () => void editor.deleteDiagram() },
    { id: 'search', label: 'Поиск по диаграмме', hint: 'Ctrl+F', run: () => editor.openSearch() },
    { id: 'fit', label: 'Показать всю диаграмму', hint: 'Fit', run: () => editor.fit() },
    { id: 'theme', label: 'Сменить тему', hint: 'Тема', run: () => editor.toggleTheme() },
    { id: 'sim', label: 'Симуляция токенов', hint: 'Симуляция', run: () => editor.toggleSimulation() },
    { id: 'svg', label: 'Экспорт SVG', hint: 'Экспорт', run: () => void editor.exportSvg() },
    { id: 'png', label: 'Экспорт PNG', hint: 'Экспорт', run: () => void editor.exportPng() },
    { id: 'tour', label: 'Показать подсказки', hint: 'Тур', run: () => editor.startTour() }
  ];

  let query = $state('');
  let index = $state(0);

  $effect(() => {
    if (editor.commandOpen) {
      query = '';
      index = 0;
    }
  });

  const results = $derived(
    commands.filter((command) => {
      const needle = query.trim().toLowerCase();
      return !needle || (command.label + ' ' + command.hint).toLowerCase().includes(needle);
    })
  );

  function run(command: Command): void {
    editor.closeCommands();
    command.run();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      index = (index + 1) % Math.max(1, results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      index = (index - 1 + Math.max(1, results.length)) % Math.max(1, results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = results[index];
      if (command) run(command);
    }
  }
</script>

{#if editor.commandOpen}
  <div class="command-overlay">
    <div
      class="command-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Команды редактора"
      use:focusTrap={() => editor.closeCommands()}
    >
      <input
        type="text"
        bind:value={query}
        onkeydown={onKeydown}
        placeholder="Введите команду..."
        aria-label="Поиск команд"
        autocomplete="off"
      />
      {#if results.length}
        <ul role="listbox" aria-label="Команды">
          {#each results as command, position (command.id)}
            <li>
              <button
                type="button"
                role="option"
                aria-selected={position === index}
                class:active={position === index}
                onclick={() => run(command)}
              >
                <span>{command.label}</span>
                <small>{command.hint}</small>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Команды не найдены</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .command-overlay {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: start center;
    padding-top: 12vh;
    background: var(--overlay);
  }

  .command-dialog {
    width: min(520px, calc(100% - 32px));
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 24px 60px var(--shadow);
  }

  input {
    width: 100%;
    padding: 12px 14px;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 14px;
  }

  input:focus-visible {
    outline: none;
  }

  ul {
    max-height: 320px;
    margin: 0;
    padding: 6px;
    overflow: auto;
    list-style: none;
  }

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

  button.active {
    background: var(--panel);
    color: var(--accent);
  }

  small {
    color: var(--muted);
  }

  .empty {
    margin: 0;
    padding: 16px;
    color: var(--muted);
    font-size: var(--fs-body);
    text-align: center;
  }
</style>