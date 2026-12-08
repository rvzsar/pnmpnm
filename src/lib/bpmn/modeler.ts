import BpmnModeler from 'bpmn-js/lib/Modeler';
import camundaModdle from 'camunda-bpmn-moddle/resources/camunda.json';
import { ruTranslateModule } from './i18n';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';

export function createModeler(container: HTMLElement): BpmnModeler {
  return new BpmnModeler({
    container,
    moddleExtensions: { camunda: camundaModdle },
    additionalModules: [ruTranslateModule]
  });
}

export type Modeler = BpmnModeler;