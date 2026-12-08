import { describe, expect, it } from 'vitest';
import { baseName, ensureExtension } from './fileName';

describe('fileName helpers', () => {
  it('adds a missing extension', () => {
    expect(ensureExtension('process')).toBe('process.bpmn');
  });

  it('keeps an existing extension case-insensitively', () => {
    expect(ensureExtension('process.bpmn')).toBe('process.bpmn');
    expect(ensureExtension('PROCESS.BPMN')).toBe('PROCESS.BPMN');
  });

  it('strips only the last extension', () => {
    expect(baseName('order.process.bpmn')).toBe('order.process');
    expect(baseName('process')).toBe('process');
  });
});