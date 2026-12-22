import BpmnModeler from 'bpmn-js/lib/Modeler';
import TokenSimulationModule from 'bpmn-js-token-simulation';
import camundaModdle from 'camunda-bpmn-moddle/resources/camunda.json';
import { ruTranslateModule } from './i18n';
import { insertOnFlowModule } from './insertOnFlow';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js-token-simulation/assets/css/bpmn-js-token-simulation.css';

export function createModeler(container: HTMLElement): BpmnModeler {
  const modeler = new BpmnModeler({
    container,
    moddleExtensions: { camunda: camundaModdle },
    additionalModules: [ruTranslateModule, TokenSimulationModule, insertOnFlowModule]
  });

  // Educational, non-commercial use only. See docs/PERMISSIONS.md.
  // Restore the watermark for any use outside that scope.
  container.querySelector('.bjs-powered-by')?.remove();

  return modeler;
}

export type Modeler = BpmnModeler;