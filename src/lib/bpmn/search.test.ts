import { describe, expect, it } from 'vitest';
import { searchEntries, type SearchEntry } from './search';

const ENTRIES: SearchEntry[] = [
  { id: 'Task_1', name: 'Согласовать', type: 'bpmn:UserTask', typeLabel: 'Пользовательская задача' },
  { id: 'Task_2', name: 'Отклонить', type: 'bpmn:UserTask', typeLabel: 'Пользовательская задача' },
  {
    id: 'Gateway_1',
    name: 'Решение?',
    type: 'bpmn:ExclusiveGateway',
    typeLabel: 'Эксклюзивный шлюз',
    documentation: 'Проверка суммы заявки'
  },
  { id: 'Flow_1', name: '', type: 'bpmn:SequenceFlow', typeLabel: 'Поток управления' }
];

describe('searchEntries', () => {
  it('returns nothing for an empty query', () => {
    expect(searchEntries(ENTRIES, '   ')).toEqual([]);
  });

  it('ranks exact and prefix name matches first', () => {
    expect(searchEntries(ENTRIES, 'Согласовать')[0].id).toBe('Task_1');
    expect(searchEntries(ENTRIES, 'Отклон')[0].id).toBe('Task_2');
  });

  it('matches ids, type labels and documentation', () => {
    expect(searchEntries(ENTRIES, 'gateway_1')[0].id).toBe('Gateway_1');
    expect(searchEntries(ENTRIES, 'шлюз').map((entry) => entry.id)).toContain('Gateway_1');
    expect(searchEntries(ENTRIES, 'суммы')[0].id).toBe('Gateway_1');
  });

  it('is case-insensitive', () => {
    expect(searchEntries(ENTRIES, 'СОГЛАСОВАТЬ')[0].id).toBe('Task_1');
    expect(searchEntries(ENTRIES, 'task_2')[0].id).toBe('Task_2');
  });

  it('limits the number of results', () => {
    const many: SearchEntry[] = Array.from({ length: 80 }, (_, index) => ({
      id: `Task_${index}`,
      name: `Задача ${index}`,
      type: 'bpmn:Task',
      typeLabel: 'Задача'
    }));

    expect(searchEntries(many, 'Задача', 10)).toHaveLength(10);
  });

  it('returns an empty list when nothing matches', () => {
    expect(searchEntries(ENTRIES, 'нет такого элемента')).toEqual([]);
  });
});
