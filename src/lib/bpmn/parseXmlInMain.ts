import { serializeModdleGraph, type SerializedDefinitions } from './moddleGraph';

/** Parses a diagram on the main thread for side-by-side diff, never for editing. */
export async function parseXmlInMain(xml: string): Promise<SerializedDefinitions> {
  const [{ BpmnModdle }, { default: camundaModdle }] = await Promise.all([
    import('bpmn-moddle'),
    import('camunda-bpmn-moddle/resources/camunda.json')
  ]);
  const moddle = new BpmnModdle({ camunda: camundaModdle });
  const { rootElement } = await moddle.fromXML(xml);
  return serializeModdleGraph(rootElement);
}
