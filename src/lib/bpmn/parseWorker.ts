import { BpmnModdle } from 'bpmn-moddle';
import camundaModdle from 'camunda-bpmn-moddle/resources/camunda.json';
import { serializeModdleGraph, type SerializedDefinitions } from './moddleGraph';

export interface ParseRequest {
  xml: string;
}

export type ParseResponse =
  | { ok: true; definitions: SerializedDefinitions; warnings: string[] }
  | { ok: false; error: string; parse: boolean };

const moddle = new BpmnModdle({ camunda: camundaModdle });
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ParseRequest>) => void) | null;
  postMessage: (message: ParseResponse) => void;
};

scope.onmessage = async (event) => {
  let rootElement: any;
  let warnings: string[] = [];

  try {
    const result = await moddle.fromXML(event.data.xml);
    rootElement = result.rootElement;
    warnings = result.warnings.map((warning) => String(warning));
  } catch (error) {
    scope.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      parse: true
    });
    return;
  }

  let graph: SerializedDefinitions;
  try {
    graph = serializeModdleGraph(rootElement);
  } catch (error) {
    scope.postMessage({
      ok: false,
      error: 'SERIALIZE: ' + (error instanceof Error ? error.message : String(error)),
      parse: false
    });
    return;
  }

  try {
    scope.postMessage({ ok: true, definitions: graph, warnings });
  } catch (error) {
    scope.postMessage({
      ok: false,
      error: 'POST: ' + (error instanceof Error ? error.message : String(error)),
      parse: false
    });
  }
};
