const RU: Record<string, string> = {
  'Activate create/remove space tool': 'Инструмент изменения пространства',
  'Activate global connect tool': 'Глобальное соединение',
  'Activate hand tool': 'Инструмент «рука»',
  'Activate lasso tool': 'Инструмент «лассо»',
  'Add lane above': 'Добавить дорожку выше',
  'Add lane below': 'Добавить дорожку ниже',
  'Add text annotation': 'Добавить аннотацию',
  'Align elements': 'Выровнять элементы',
  'Append compensation activity': 'Добавить компенсационную активность',
  'Append conditional intermediate catch event': 'Добавить промежуточное событие-условие',
  'Append end event': 'Добавить конечное событие',
  'Append gateway': 'Добавить шлюз',
  'Append intermediate/boundary event': 'Добавить промежуточное/граничное событие',
  'Append message intermediate catch event': 'Добавить промежуточное событие-сообщение',
  'Append receive task': 'Добавить задачу получения',
  'Append signal intermediate catch event': 'Добавить промежуточное событие-сигнал',
  'Append task': 'Добавить задачу',
  'Append timer intermediate catch event': 'Добавить промежуточное событие-таймер',
  'Change element': 'Изменить элемент',
  Collection: 'Коллекция',
  'Connect to other element': 'Соединить с другим элементом',
  'Connect using association': 'Соединить ассоциацией',
  'Connect using data input association': 'Соединить ассоциацией данных',
  'Create data object reference': 'Создать объект данных',
  'Create data store reference': 'Создать хранилище данных',
  'Create end event': 'Создать конечное событие',
  'Create expanded sub-process': 'Создать развёрнутый подпроцесс',
  'Create gateway': 'Создать шлюз',
  'Create group': 'Создать группу',
  'Create intermediate/boundary event': 'Создать промежуточное/граничное событие',
  'Create pool/participant': 'Создать пул/участника',
  'Create start event': 'Создать начальное событие',
  'Create task': 'Создать задачу',
  Delete: 'Удалить',
  'Distribute elements horizontally': 'Распределить элементы по горизонтали',
  'Distribute elements vertically': 'Распределить элементы по вертикали',
  'Divide into three lanes': 'Разделить на три дорожки',
  'Divide into two lanes': 'Разделить на две дорожки',
  Loop: 'Цикл',
  'Open {element}': 'Открыть {element}',
  'Parallel multi-instance': 'Параллельный мульти-экземпляр',
  'Participant multiplicity': 'Множественность участника',
  'Search in diagram': 'Поиск на диаграмме',
  'Sequential multi-instance': 'Последовательный мульти-экземпляр',
  'Toggle non-interrupting': 'Сделать непрерывающим'
};

export function ruTranslate(template: string, replacements?: Record<string, string>): string {
  const translated = RU[template] ?? template;
  if (!replacements) return translated;
  return translated.replace(/{([^}]+)}/g, (_, key: string) => replacements[key] ?? `{${key}}`);
}

export const ruTranslateModule = {
  translate: ['value', ruTranslate]
};