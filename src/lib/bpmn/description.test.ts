import { describe, expect, it } from 'vitest';
import { processToMarkdown, type DescriptionNode } from './description';

const node = (id: string, patch: Partial<DescriptionNode> = {}): DescriptionNode => ({
  id, type: 'bpmn:Task', incoming: [], outgoing: [], ...patch
});

describe('processToMarkdown', () => {
  it('numbers steps in XML order, puts default last and links cycles', () => {
    const nodes = [
      node('S', { type: 'bpmn:StartEvent', name: 'Старт', outgoing: ['G'] }),
      node('G', { type: 'bpmn:ExclusiveGateway', name: 'Решение', incoming: ['S'], outgoing: ['A', 'B'], default: 'B' }),
      node('A', { name: 'Согласовать', incoming: ['G'], outgoing: ['E'] }),
      node('B', { name: 'Отклонить', incoming: ['G'], outgoing: ['G'] }),
      node('E', { type: 'bpmn:EndEvent', name: 'Финиш', incoming: ['A', 'B'] })
    ];

    const md = processToMarkdown(nodes, 'Процесс');
    expect(md).toContain('# Процесс');
    expect(md.indexOf('### 3. Согласовать')).toBeLessThan(md.indexOf('### 4. Отклонить'));
    expect(md).toContain('- → шаг 2');
  });
});
