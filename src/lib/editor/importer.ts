import { buildOverview } from '../overview/build';
import type { SerializedDefinitions } from '../bpmn/moddleGraph';
import type { OverviewData } from '../overview/types';

export const LARGE_DIAGRAM_LIMIT = 5000;

export interface ImportHooks {
  parse: (xml: string) => Promise<SerializedDefinitions | null>;
  importGraph: (graph: SerializedDefinitions) => Promise<void>;
  importXML: (xml: string) => Promise<void>;
  enterOverview: (graph: SerializedDefinitions, overview: OverviewData) => void;
  setProgress: (progress: { stage: string; percent: number } | null) => void;
  nextFrame: () => Promise<void>;
}

/** Shared import pipeline: worker parse, overview decision, SVG fallback. */
export async function openXml(xml: string, hooks: ImportHooks): Promise<void> {
  const showProgress = xml.length > 100_000;
  const startedAt = showProgress ? Date.now() : 0;
  if (showProgress) {
    hooks.setProgress({ stage: 'Разбор XML', percent: 10 });
    await hooks.nextFrame();
  }
  try {
    const parsed = await hooks.parse(xml);
    if (parsed) {
      if (showProgress) {
        hooks.setProgress({ stage: 'Построение вида', percent: 55 });
        await hooks.nextFrame();
      }
      const overview = buildOverview(parsed);
      if (overview.size > LARGE_DIAGRAM_LIMIT) {
        hooks.enterOverview(parsed, overview);
        return;
      }
      try {
        await hooks.importGraph(parsed);
        return;
      } catch (error) {
        console.warn('Worker import failed, retrying on the main thread.', error);
      }
    }
    await hooks.importXML(xml);
    if (showProgress) {
      const remaining = 300 - (Date.now() - startedAt);
      if (remaining > 0) await new Promise<void>((resolve) => setTimeout(resolve, remaining));
    }
  } finally {
    if (showProgress) hooks.setProgress(null);
  }
}
