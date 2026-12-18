import type { SerializedDefinitions } from './moddleGraph';
import type { ParseResponse } from './parseWorker';

/**
 * Above this size the moddle parse is moved off the main thread. Below it the
 * worker startup, graph serialization and hydration cost more than they save.
 */
export const WORKER_PARSE_THRESHOLD = 250_000;

export class BpmnParseError extends Error {}

export interface ParsedDefinitions {
  definitions: SerializedDefinitions;
  warnings: string[];
}

export function shouldParseInWorker(xml: string): boolean {
  return xml.length >= WORKER_PARSE_THRESHOLD && typeof Worker !== 'undefined';
}

/**
 * Parses BPMN XML in a module worker and returns moddle definitions that
 * `modeler.importDefinitions()` can consume. The worker is terminated on both
 * success and failure, so only large imports pay for startup.
 */
export async function parseBpmnInWorker(xml: string): Promise<ParsedDefinitions> {
  const worker = new Worker(new URL('./parseWorker.ts', import.meta.url), {
    type: 'module',
    name: 'bpmn-parse'
  });

  try {
    return await new Promise<ParsedDefinitions>((resolve, reject) => {
      // A broken or stalled worker must never block the import forever.
      const timer = setTimeout(() => reject(new Error('Worker parse timeout')), 15000);
      worker.onmessage = (event: MessageEvent<ParseResponse>) => {
        clearTimeout(timer);
        const data = event.data;
        if (data.ok) {
          resolve({ definitions: data.definitions, warnings: data.warnings });
          return;
        }
        reject(data.parse ? new BpmnParseError(data.error) : new Error(data.error));
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        reject(new Error(event.message || 'Не удалось запустить разбор BPMN.'));
      };
      worker.postMessage({ xml });
    });
  } finally {
    worker.terminate();
  }
}
