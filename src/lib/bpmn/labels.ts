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

export function isProcess(type: string | undefined): boolean {
  return type === 'bpmn:Process';
}

export function isUserTask(type: string | undefined): boolean {
  return type === 'bpmn:UserTask';
}

export function isSequenceFlow(type: string | undefined): boolean {
  return type === 'bpmn:SequenceFlow';
}