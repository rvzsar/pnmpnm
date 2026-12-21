import type { StoredSnapshot } from './autosave';

const ELEMENT = /<bpmn:(task|startEvent|endEvent|sequenceFlow|gateway|subProcess)\b/gi;

function countElements(xml: string): number {
  return (xml.match(ELEMENT) ?? []).length;
}

/** Short human-readable labels for the version-history timeline. */
export function describeHistory(snapshots: StoredSnapshot[]): string[] {
  return snapshots.map((snapshot, index) => {
    const older = snapshots[index + 1];
    if (!older) return 'Первая сохранённая версия';
    if (snapshot.name !== older.name) return `Переименовано из «${older.name}»`;
    const diff = countElements(snapshot.xml) - countElements(older.xml);
    if (diff > 0) return `Добавлено элементов: ${diff}`;
    if (diff < 0) return `Удалено элементов: ${-diff}`;
    return 'Изменены свойства';
  });
}
