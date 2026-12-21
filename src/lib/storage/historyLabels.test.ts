import { describe, expect, it } from 'vitest';
import { describeHistory } from './historyLabels';
import type { StoredSnapshot } from './autosave';

function snapshot(xml: string, name = 'a.bpmn'): StoredSnapshot {
  return { xml, name, updatedAt: 1, key: 'snapshot:1' };
}

describe('describeHistory', () => {
  it('labels added, removed and unchanged versions', () => {
    const labels = describeHistory([
      snapshot('<bpmn:task/><bpmn:task/>'),
      snapshot('<bpmn:task/>'),
      snapshot('<bpmn:task/>', 'old.bpmn')
    ]);
    expect(labels[0]).toBe('Добавлено элементов: 1');
    expect(labels[1]).toBe('Переименовано из «old.bpmn»');
    expect(labels[2]).toBe('Первая сохранённая версия');
  });
});
