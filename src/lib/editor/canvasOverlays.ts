import { getService, type ServiceProvider } from '../bpmn/service';
import { suggestNextSteps, type NextStep } from '../bpmn/nextSteps';
import type { QualityCheck } from '../bpmn/quality';
import type { BpmnElement } from '../bpmn/types';
import type { SelectionSnapshot } from './controller.svelte';

export interface OverlayCallbacks {
  quickAppend: () => void;
  nextStep: (action: NextStep['action']) => void;
  focusIssue: (id: string) => void;
}

/** Owns the transient DOM overlays attached to the selected diagram element. */
export class CanvasOverlays {
  #provider: ServiceProvider;
  #callbacks: OverlayCallbacks;
  #quickAdd: string | null = null;
  #quality = new Map<string, string>();
  #qualityKey = '';

  constructor(provider: ServiceProvider, callbacks: OverlayCallbacks) {
    this.#provider = provider;
    this.#callbacks = callbacks;
  }

  clear(): void {
    const overlays = getService<any>(this.#provider, 'overlays');
    if (this.#quickAdd) overlays.remove(this.#quickAdd);
    for (const id of this.#quality.values()) overlays.remove(id);
    this.#quickAdd = null;
    this.#quality.clear();
    this.#qualityKey = '';
  }

  syncQuickAdd(
    element: BpmnElement | null,
    selection: SelectionSnapshot | null,
    enabled: boolean
  ): void {
    if (this.#quickAdd) {
      getService<any>(this.#provider, 'overlays').remove(this.#quickAdd);
      this.#quickAdd = null;
    }
    if (!element || !enabled || element.type === 'bpmn:EndEvent') return;

    const wrapper = document.createElement('div');
    wrapper.className = 'next-steps';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quick-add';
    button.title = 'Следующий шаг (Tab)';
    button.setAttribute('aria-label', 'Добавить следующий шаг');
    button.textContent = '+';
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      this.#callbacks.quickAppend();
    });
    wrapper.appendChild(button);

    for (const step of suggestNextSteps(selection)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'next-step-chip';
      chip.dataset.action = step.action;
      chip.setAttribute('aria-label', `Добавить: ${step.label}`);
      chip.textContent = step.label;
      chip.addEventListener('click', (event) => {
        event.stopPropagation();
        this.#callbacks.nextStep(step.action);
      });
      wrapper.appendChild(chip);
    }

    this.#quickAdd = getService<any>(this.#provider, 'overlays').add(element, {
      // Keep the chip row above the element: the context pad sits below/right.
      position: { left: 0, top: -48 },
      html: wrapper,
      show: { minZoom: 0.4 }
    });
  }

  syncQuality(checks: QualityCheck[], enabled = true): void {
    if (!enabled) return;
    const ids = new Set<string>();
    for (const check of checks) {
      if (check.ok) continue;
      if (check.elementIds) for (const id of check.elementIds) ids.add(id);
      else if (check.elementId) ids.add(check.elementId);
    }
    const key = [...ids].sort().join(',');
    if (key === this.#qualityKey) return;

    this.#clearQuality();
    const registry = getService<any>(this.#provider, 'elementRegistry');
    const overlays = getService<any>(this.#provider, 'overlays');
    for (const id of ids) {
      const element = registry.get(id);
      if (!element) continue;
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'quality-badge';
      badge.textContent = '!';
      badge.title = 'Проблема в схеме — нажмите, чтобы исправить';
      badge.setAttribute('aria-label', 'Перейти к проблеме в схеме');
      badge.addEventListener('click', (event) => {
        event.stopPropagation();
        this.#callbacks.focusIssue(id);
      });
      this.#quality.set(id, overlays.add(element, { position: { top: -10, right: -10 }, html: badge }));
    }
    this.#qualityKey = key;
  }

  #clearQuality(): void {
    const overlays = getService<any>(this.#provider, 'overlays');
    for (const id of this.#quality.values()) overlays.remove(id);
    this.#quality.clear();
    this.#qualityKey = '';
  }
}
