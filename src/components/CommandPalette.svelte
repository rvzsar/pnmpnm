<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';

  interface Command {
    id: string;
    label: string;
    hint: string;
    group: 'Создать' | 'Заменить на' | 'Действия';
    synonyms: string;
    run: () => void;
  }

  const nodeTypes = [
    { id: 'task', label: 'Задача', type: 'bpmn:Task', synonyms: 'таск task' },
    {
      id: 'user-task',
      label: 'Пользовательская задача',
      type: 'bpmn:UserTask',
      synonyms: 'юзер таск user task исполнитель'
    },
    {
      id: 'gateway',
      label: 'Исключающий шлюз',
      type: 'bpmn:ExclusiveGateway',
      synonyms: 'шлюз gateway развилка XOR исключающий'
    },
    {
      id: 'parallel',
      label: 'Параллельный шлюз',
      type: 'bpmn:ParallelGateway',
      synonyms: 'шлюз gateway AND параллельный'
    },
    {
      id: 'inclusive',
      label: 'Шлюз по условиям',
      type: 'bpmn:InclusiveGateway',
      synonyms: 'шлюз gateway OR inclusive по условиям'
    },
    { id: 'subprocess', label: 'Подпроцесс', type: 'bpmn:SubProcess', synonyms: 'sub process' },
    {
      id: 'start',
      label: 'Стартовое событие',
      type: 'bpmn:StartEvent',
      synonyms: 'старт start событие event'
    },
    {
      id: 'end',
      label: 'Конечное событие',
      type: 'bpmn:EndEvent',
      synonyms: 'финиш end событие event'
    }
  ];

  const commands = $derived<Command[]>([
    ...(editor.selection?.isSequenceFlow
      ? [
          {
            id: 'insert',
            label: 'Вставить шаг в поток',
            hint: 'Вставить',
            group: 'Создать' as const,
            synonyms: 'вставить шаг task задача поток flow',
            run: () => editor.insertIntoFlow()
          }
        ]
      : [
          ...nodeTypes.map((node) => ({
            id: `create-${node.id}`,
            label: node.label,
            hint: 'Создать',
            group: 'Создать' as const,
            synonyms: `создать добавить ${node.synonyms}`,
            run: () => editor.createNode(node.type)
          })),
          ...(editor.selection
            ? nodeTypes.map((node) => ({
                id: `replace-${node.id}`,
                label: node.label,
                hint: 'Заменить',
                group: 'Заменить на' as const,
                synonyms: `заменить сменить тип ${node.synonyms}`,
                run: () => editor.replaceSelected(node.type)
              }))
            : [])
        ]),
    { id: 'new', label: 'Новая диаграмма', hint: 'Ctrl+N', group: 'Действия', synonyms: '', run: () => void editor.newDiagram() },
    { id: 'open', label: 'Открыть файл', hint: 'Ctrl+O', group: 'Действия', synonyms: '', run: () => void editor.open() },
    { id: 'save', label: 'Сохранить', hint: 'Ctrl+S', group: 'Действия', synonyms: '', run: () => void editor.save() },
    { id: 'rename', label: 'Переименовать диаграмму', hint: 'Имя', group: 'Действия', synonyms: '', run: () => editor.beginRename() },
    { id: 'delete', label: 'Удалить диаграмму', hint: 'Удалить', group: 'Действия', synonyms: '', run: () => void editor.deleteDiagram() },
    { id: 'search', label: 'Поиск по диаграмме', hint: 'Ctrl+F', group: 'Действия', synonyms: '', run: () => editor.openSearch() },
    { id: 'fit', label: 'Показать всю диаграмму', hint: 'Fit', group: 'Действия', synonyms: '', run: () => editor.fit() },
    { id: 'theme', label: 'Сменить тему', hint: 'Тема', group: 'Действия', synonyms: '', run: () => editor.toggleTheme() },
    { id: 'sim', label: 'Симуляция токенов', hint: 'Симуляция', group: 'Действия', synonyms: '', run: () => editor.toggleSimulation() },
    { id: 'diff', label: 'Визуальный diff двух XML', hint: 'Diff', group: 'Действия', synonyms: 'сравнить версии изменения diff', run: () => editor.openDiff() },
    { id: 'description', label: 'Описание процесса (Markdown)', hint: 'Экспорт', group: 'Действия', synonyms: 'текст описание чеклист markdown', run: () => editor.exportDescription() },
    { id: 'svg', label: 'Экспорт SVG', hint: 'Экспорт', group: 'Действия', synonyms: '', run: () => void editor.exportSvg() },
    { id: 'png', label: 'Экспорт PNG', hint: 'Экспорт', group: 'Действия', synonyms: '', run: () => void editor.exportPng() },
    { id: 'tour', label: 'Показать подсказки', hint: 'Тур', group: 'Действия', synonyms: '', run: () => editor.startTour() }
  ]);

  function matches(command: Command, needle: string): boolean {
    if (!needle) return true;
    const text = `${command.label} ${command.hint} ${command.group} ${command.synonyms}`.toLowerCase();
    if (text.includes(needle)) return true;
    let position = 0;
    for (const char of text) {
      if (char === needle[position]) position += 1;
      if (position === needle.length) return true;
    }
    return false;
  }

  let query = $state('');
  let index = $state(0);

  $effect(() => {
    if (editor.commandOpen) {
      query = '';
      index = 0;
    }
  });

  const results = $derived(commands.filter((command) => matches(command, query.trim().toLowerCase())));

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
                <small>{command.group} · {command.hint}</small>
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