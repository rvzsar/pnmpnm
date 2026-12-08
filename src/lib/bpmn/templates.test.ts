import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';

describe('diagram templates', () => {
  for (const template of TEMPLATES) {
    it(`parses ${template.id} as valid BPMN`, async () => {
      const moddle = new BpmnModdle();
      const { rootElement, warnings } = await moddle.fromXML(template.xml);

      expect(rootElement.$type).toBe('bpmn:Definitions');
      expect(warnings).toHaveLength(0);
      expect(template.xml).toContain('<bpmndi:BPMNPlane');
    });
  }
});