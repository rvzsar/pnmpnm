import { describe, expect, it } from 'vitest';
import { EMPTY_DIAGRAM_XML } from './emptyDiagram';

describe('EMPTY_DIAGRAM_XML', () => {
  it('is a minimal valid BPMN definitions document', () => {
    expect(EMPTY_DIAGRAM_XML).toContain('<bpmn:definitions');
    expect(EMPTY_DIAGRAM_XML).toContain('<bpmn:process id="Process_1"');
    expect(EMPTY_DIAGRAM_XML).toContain('bpmnElement="Process_1"');
  });
});