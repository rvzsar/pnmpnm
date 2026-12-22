import type { SelectionSnapshot } from './controller.svelte';

export interface CommandContext {
  selection: SelectionSnapshot | null;
  selectionCount: number;
  theme: 'light' | 'dark';
  simulationActive: boolean;
  readOnly: boolean;
  overviewMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

export interface CommandApi {
  insertIntoFlow: () => void;
  createNode: (type: string) => void;
  replaceSelected: (type: string) => void;
  newDiagram: () => Promise<void>;
  open: () => Promise<void>;
  save: () => Promise<void>;
  beginRename: () => void;
  deleteDiagram: () => Promise<void>;
  openSearch: () => void;
  fit: () => void;
  toggleTheme: () => void;
  toggleSimulation: () => void;
  toggleStructure: () => void;
  exportSvg: () => Promise<void>;
  exportPng: () => Promise<void>;
  exportDescription: () => void;
  openDiff: () => void;
  startTour: () => void;
  undo: () => void;
  redo: () => void;
  alignSelection: (alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  distributeSelection: (axis: 'x' | 'y') => void;
}

export interface Command {
  id: string;
  title: string;
  hint: string;
  group: 'Создать' | 'Заменить на' | 'Действия' | 'Вид';
  synonyms: string;
  when?: (ctx: CommandContext) => boolean;
  run: (api: CommandApi) => void;
}

const NODE_TYPES = [
  { id: 'task', title: 'Задача', type: 'bpmn:Task', synonyms: 'таск task' },
  {
    id: 'user-task',
    title: 'Пользовательская задача',
    type: 'bpmn:UserTask',
    synonyms: 'юзер таск user task исполнитель'
  },
  {
    id: 'gateway',
    title: 'Исключающий шлюз',
    type: 'bpmn:ExclusiveGateway',
    synonyms: 'шлюз gateway развилка XOR исключающий'
  },
  {
    id: 'parallel',
    title: 'Параллельный шлюз',
    type: 'bpmn:ParallelGateway',
    synonyms: 'шлюз gateway AND параллельный'
  },
  {
    id: 'inclusive',
    title: 'Шлюз по условиям',
    type: 'bpmn:InclusiveGateway',
    synonyms: 'шлюз gateway OR inclusive по условиям'
  },
  { id: 'subprocess', title: 'Подпроцесс', type: 'bpmn:SubProcess', synonyms: 'sub process' },
  {
    id: 'start',
    title: 'Стартовое событие',
    type: 'bpmn:StartEvent',
    synonyms: 'старт start событие event'
  },
  {
    id: 'end',
    title: 'Конечное событие',
    type: 'bpmn:EndEvent',
    synonyms: 'финиш end событие event'
  }
];

export const commands: Command[] = [
  {
    id: 'insert-flow',
    title: 'Вставить шаг в поток',
    hint: 'Вставить',
    group: 'Создать',
    synonyms: 'вставить шаг задача поток flow',
    when: (ctx) => Boolean(ctx.selection?.isSequenceFlow),
    run: (api) => api.insertIntoFlow()
  },
  ...NODE_TYPES.map((node) => ({
    id: `create-${node.id}`,
    title: node.title,
    hint: 'Создать',
    group: 'Создать' as const,
    synonyms: `создать добавить ${node.synonyms}`,
    when: (ctx: CommandContext) => !ctx.selection?.isSequenceFlow && !ctx.readOnly && !ctx.overviewMode,
    run: (api: CommandApi) => api.createNode(node.type)
  })),
  ...NODE_TYPES.map((node) => ({
    id: `replace-${node.id}`,
    title: node.title,
    hint: 'Заменить',
    group: 'Заменить на' as const,
    synonyms: `заменить сменить тип ${node.synonyms}`,
    when: (ctx: CommandContext) => Boolean(ctx.selection) && !ctx.selection?.isSequenceFlow && !ctx.readOnly && !ctx.overviewMode,
    run: (api: CommandApi) => api.replaceSelected(node.type)
  })),
  { id: 'new', title: 'Новая диаграмма', hint: 'Ctrl+N', group: 'Действия', synonyms: '', run: (api) => void api.newDiagram() },
  { id: 'open', title: 'Открыть файл', hint: 'Ctrl+O', group: 'Действия', synonyms: '', run: (api) => void api.open() },
  { id: 'save', title: 'Сохранить', hint: 'Ctrl+S', group: 'Действия', synonyms: '', run: (api) => void api.save() },
  { id: 'rename', title: 'Переименовать диаграмму', hint: 'Имя', group: 'Действия', synonyms: '', run: (api) => api.beginRename() },
  { id: 'delete', title: 'Удалить диаграмму', hint: 'Удалить', group: 'Действия', synonyms: '', run: (api) => void api.deleteDiagram() },
  { id: 'search', title: 'Поиск по диаграмме', hint: 'Ctrl+F', group: 'Действия', synonyms: '', run: (api) => api.openSearch() },
  { id: 'undo', title: 'Отменить', hint: 'Ctrl+Z', group: 'Действия', synonyms: '', when: (ctx) => ctx.canUndo && !ctx.readOnly, run: (api) => api.undo() },
  { id: 'redo', title: 'Повторить', hint: 'Ctrl+Y', group: 'Действия', synonyms: '', when: (ctx) => ctx.canRedo && !ctx.readOnly, run: (api) => api.redo() },
  { id: 'diff', title: 'Визуальный diff двух XML', hint: 'Diff', group: 'Действия', synonyms: 'сравнить версии изменения', run: (api) => api.openDiff() },
  { id: 'description', title: 'Описание процесса (Markdown)', hint: 'Экспорт', group: 'Действия', synonyms: 'текст описание чеклист', run: (api) => api.exportDescription() },
  { id: 'svg', title: 'Экспорт SVG', hint: 'Экспорт', group: 'Действия', synonyms: '', run: (api) => void api.exportSvg() },
  { id: 'png', title: 'Экспорт PNG', hint: 'Экспорт', group: 'Действия', synonyms: '', run: (api) => void api.exportPng() },
  { id: 'tour', title: 'Показать подсказки', hint: 'Тур', group: 'Действия', synonyms: '', run: (api) => api.startTour() },
  { id: 'fit', title: 'Показать всю диаграмму', hint: 'Fit', group: 'Вид', synonyms: '', run: (api) => api.fit() },
  { id: 'structure', title: 'Структура процесса', hint: 'Panel', group: 'Вид', synonyms: 'дерево иерархия', run: (api) => api.toggleStructure() },
  { id: 'theme', title: 'Сменить тему', hint: 'Тема', group: 'Вид', synonyms: '', run: (api) => api.toggleTheme() },
  { id: 'simulation', title: 'Симуляция токенов', hint: 'Симуляция', group: 'Вид', synonyms: '', when: (ctx) => !ctx.overviewMode, run: (api) => api.toggleSimulation() },
  { id: 'align', title: 'Выровнять выделенное', hint: 'Align', group: 'Вид', synonyms: '', when: (ctx) => ctx.selectionCount >= 2 && !ctx.readOnly, run: (api) => api.alignSelection('center') },
  { id: 'distribute', title: 'Распределить выделенное', hint: 'Distribute', group: 'Вид', synonyms: '', when: (ctx) => ctx.selectionCount >= 3 && !ctx.readOnly, run: (api) => api.distributeSelection('x') }
];

function matches(command: Command, needle: string): boolean {
  if (!needle) return true;
  const text = `${command.title} ${command.hint} ${command.group} ${command.synonyms}`.toLowerCase();
  if (text.includes(needle)) return true;
  let position = 0;
  for (const char of text) {
    if (char === needle[position]) position += 1;
    if (position === needle.length) return true;
  }
  return false;
}

export function filterCommands(query: string, ctx: CommandContext): Command[] {
  const needle = query.trim().toLowerCase();
  return commands.filter((command) => (!command.when || command.when(ctx)) && matches(command, needle));
}
