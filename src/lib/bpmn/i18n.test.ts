import { describe, expect, it } from 'vitest';
import { ruTranslate } from './i18n';

describe('ruTranslate', () => {
  it('translates known diagram strings', () => {
    expect(ruTranslate('Create task')).toBe('Создать задачу');
    expect(ruTranslate('Delete')).toBe('Удалить');
  });

  it('interpolates replacements', () => {
    expect(ruTranslate('Open {element}', { element: 'Задача' })).toBe('Открыть Задача');
  });

  it('passes unknown strings through', () => {
    expect(ruTranslate('Unknown string')).toBe('Unknown string');
  });
});