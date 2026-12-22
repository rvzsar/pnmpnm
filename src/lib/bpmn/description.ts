export interface DescriptionNode {
  id: string;
  name?: string;
  type: string;
  documentation?: string;
  incoming: string[];
  outgoing: string[];
  default?: string;
  role?: string;
}

const TYPE_LABELS: Record<string, string> = {
  'bpmn:StartEvent': 'Старт',
  'bpmn:EndEvent': 'Финиш',
  'bpmn:ExclusiveGateway': 'Развилка',
  'bpmn:ParallelGateway': 'Параллельный шлюз',
  'bpmn:InclusiveGateway': 'Шлюз по условиям',
  'bpmn:Task': 'Задача',
  'bpmn:UserTask': 'Задача пользователя',
  'bpmn:ServiceTask': 'Сервисная задача',
  'bpmn:SubProcess': 'Подпроцесс',
  'bpmn:CallActivity': 'Вызов процесса'
};

/** Linearizes a BPMN graph into a stable Markdown description. */
export function processToMarkdown(nodes: DescriptionNode[], title: string): string {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const numbers = new Map<string, number>();
  const lines = [`# ${title}`, ''];
  const queue: string[] = [];
  let step = 0;

  const enqueue = (id: string): number => {
    const existing = numbers.get(id);
    if (existing) return existing;
    step += 1;
    numbers.set(id, step);
    queue.push(id);
    return step;
  };

  for (const node of nodes) {
    if (node.type === 'bpmn:StartEvent') enqueue(node.id);
  }

  while (queue.length) {
    const id = queue.shift()!;
    const node = byId.get(id);
    if (!node) continue;
    const label = node.name?.trim() || TYPE_LABELS[node.type] || 'Без имени';
    lines.push(`### ${numbers.get(id)}. ${label}`, '', `Тип: ${TYPE_LABELS[node.type] ?? node.type}`);
    if (node.role) lines.push(`Роль: ${node.role}`);
    if (node.documentation) lines.push('', node.documentation);
    if (node.name?.trim()) lines.push('', `ID: ${node.id}`);
    else lines.push('', `ID: ${node.id} (без имени)`);

    const outgoing = [...node.outgoing].sort((a, b) => {
      if (a === node.default) return 1;
      if (b === node.default) return -1;
      return 0;
    });
    if (outgoing.length) {
      lines.push('', 'Переходы:');
      for (const target of outgoing) {
        const number = enqueue(target);
        lines.push(`- → шаг ${number}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
