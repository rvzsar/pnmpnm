const LABELS: Record<string, string> = {
  'bpmn:Process': 'Процесс',
  'bpmn:Collaboration': 'Коллаборация',
  'bpmn:Participant': 'Пул',
  'bpmn:Lane': 'Дорожка',
  'bpmn:StartEvent': 'Начальное событие',
  'bpmn:EndEvent': 'Конечное событие',
  'bpmn:IntermediateThrowEvent': 'Промежуточное событие',
  'bpmn:IntermediateCatchEvent': 'Промежуточное событие',
  'bpmn:BoundaryEvent': 'Граничное событие',
  'bpmn:Task': 'Задача',
  'bpmn:UserTask': 'Пользовательская задача',
  'bpmn:ServiceTask': 'Сервисная задача',
  'bpmn:ScriptTask': 'Скрипт-задача',
  'bpmn:BusinessRuleTask': 'Бизнес-правило',
  'bpmn:ManualTask': 'Ручная задача',
  'bpmn:SendTask': 'Задача отправки',
  'bpmn:ReceiveTask': 'Задача получения',
  'bpmn:CallActivity': 'Вызов активности',
  'bpmn:SubProcess': 'Подпроцесс',
  'bpmn:ExclusiveGateway': 'Эксклюзивный шлюз',
  'bpmn:ParallelGateway': 'Параллельный шлюз',
  'bpmn:InclusiveGateway': 'Инклюзивный шлюз',
  'bpmn:EventBasedGateway': 'Шлюз по событию',
  'bpmn:ComplexGateway': 'Комплексный шлюз',
  'bpmn:SequenceFlow': 'Поток управления',
  'bpmn:MessageFlow': 'Поток сообщений',
  'bpmn:Association': 'Ассоциация',
  'bpmn:TextAnnotation': 'Аннотация',
  'bpmn:Group': 'Группа',
  'bpmn:DataObjectReference': 'Объект данных',
  'bpmn:DataStoreReference': 'Хранилище данных'
};

export function elementLabel(type: string | undefined): string {
  if (!type) return 'Элемент';
  return LABELS[type] ?? type.replace(/^[^:]+:/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

const DESCRIPTIONS: Record<string, string> = {
  'bpmn:Process': 'Контейнер всего процесса: здесь хранятся элементы и настройки.',
  'bpmn:StartEvent': 'Точка старта процесса.',
  'bpmn:EndEvent': 'Точка завершения процесса.',
  'bpmn:IntermediateCatchEvent': 'Промежуточное событие: процесс ждёт сообщение, таймер или условие.',
  'bpmn:IntermediateThrowEvent': 'Промежуточное событие: процесс сообщает о чём-то или отправляет сообщение.',
  'bpmn:BoundaryEvent': 'Событие на границе задачи: прерывает её или запускает альтернативную ветку.',
  'bpmn:Task': 'Действие, которое нужно выполнить.',
  'bpmn:UserTask': 'Действие, которое выполняет человек.',
  'bpmn:ServiceTask': 'Действие, которое выполняет система или сервис.',
  'bpmn:ScriptTask': 'Действие, которое выполняет скрипт.',
  'bpmn:BusinessRuleTask': 'Действие, которое принимает решение по бизнес-правилам.',
  'bpmn:ManualTask': 'Действие, которое выполняется вручную, без системы.',
  'bpmn:SendTask': 'Действие: отправить сообщение.',
  'bpmn:ReceiveTask': 'Действие: дождаться сообщения.',
  'bpmn:CallActivity': 'Вызов другого процесса.',
  'bpmn:SubProcess': 'Вложенный процесс: сложный кусок внутри отдельной диаграммы.',
  'bpmn:ExclusiveGateway': 'Развилка: выполняется ровно одна ветка.',
  'bpmn:ParallelGateway': 'Развилка: выполняются все ветки одновременно.',
  'bpmn:InclusiveGateway': 'Развилка: выполняются ветки, удовлетворяющие условиям.',
  'bpmn:EventBasedGateway': 'Развилка: продолжит та ветка, событие которой случится первой.',
  'bpmn:ComplexGateway': 'Сложная развилка с произвольной логикой.',
  'bpmn:SequenceFlow': 'Стрелка порядка: что выполняется после чего.',
  'bpmn:MessageFlow': 'Обмен сообщением между участниками.',
  'bpmn:Association': 'Связь элемента с комментарием или данными.',
  'bpmn:TextAnnotation': 'Комментарий к схеме.',
  'bpmn:Group': 'Визуальная группа элементов.',
  'bpmn:DataObjectReference': 'Объект данных, который используется процессом.',
  'bpmn:DataStoreReference': 'Хранилище данных.',
  'bpmn:Participant': 'Пул: участник процесса или система.',
  'bpmn:Lane': 'Дорожка внутри пула: зона ответственности.'
};

export function elementDescription(type: string | undefined): string {
  if (!type) return '';
  return DESCRIPTIONS[type] ?? '';
}

export function gatewayKind(type: string | undefined): 'exclusive' | 'parallel' | 'inclusive' | '' {
  if (type === 'bpmn:ExclusiveGateway') return 'exclusive';
  if (type === 'bpmn:ParallelGateway') return 'parallel';
  if (type === 'bpmn:InclusiveGateway') return 'inclusive';
  return '';
}

export function isProcess(type: string | undefined): boolean {
  return type === 'bpmn:Process';
}

export function isUserTask(type: string | undefined): boolean {
  return type === 'bpmn:UserTask';
}

export function isSequenceFlow(type: string | undefined): boolean {
  return type === 'bpmn:SequenceFlow';
}