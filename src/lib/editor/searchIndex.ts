import { getService, type ServiceProvider } from '../bpmn/service';
import { elementLabel } from '../bpmn/labels';
import { readDocumentation } from '../bpmn/properties';
import { searchEntries } from '../bpmn/search';
import type { SearchEntry } from '../bpmn/search';
import type { BpmnBusinessObject } from '../bpmn/types';

interface IndexedElement {
  id?: string;
  parent?: unknown;
  labelTarget?: unknown;
  type?: string;
  businessObject?: { name?: string; documentation?: unknown };
}

/** Cached, incrementally updated search index; no UI state lives here. */
export class SearchIndex {
  #entries: SearchEntry[] = [];
  #map: Map<string, SearchEntry> | null = null;
  #dirty = false;
  #cycled = false;
  #version = -1;

  constructor(private readonly provider: ServiceProvider) {}

  get hasMap(): boolean {
    return this.#map !== null;
  }

  get version(): number {
    return this.#version;
  }

  set version(value: number) {
    this.#version = value;
  }

  get cycled(): boolean {
    return this.#cycled;
  }

  set cycled(value: boolean) {
    this.#cycled = value;
  }

  seed(entries: SearchEntry[], version: number): void {
    this.#map = new Map(entries.map((entry) => [entry.id, entry]));
    this.#entries = [...this.#map.values()];
    this.#dirty = false;
    this.#version = version;
    this.#cycled = false;
  }

  reset(): void {
    this.#map = null;
    this.#entries = [];
    this.#dirty = false;
    this.#version = -1;
    this.#cycled = false;
  }

  rebuild(): void {
    const registry = getService<any>(this.provider, 'elementRegistry');
    const entries = new Map<string, SearchEntry>();
    for (const element of registry.getAll() as IndexedElement[]) {
      const entry = this.#entryFor(element);
      if (entry) entries.set(entry.id, entry);
    }
    this.#map = entries;
    this.#entries = [...entries.values()];
    this.#dirty = false;
    this.#cycled = false;
  }

  updateFromElements(elements: IndexedElement[]): void {
    if (!this.#map) return;
    const registry = getService<any>(this.provider, 'elementRegistry');
    for (const element of elements) {
      const live = registry.get(element.id) as IndexedElement | undefined;
      const entry = live ? this.#entryFor(live) : null;
      if (entry) this.#map.set(element.id!, entry);
      else this.#map.delete(element.id!);
    }
    this.#dirty = true;
  }

  sync(version: number): SearchEntry[] {
    if (this.#dirty && this.#map) {
      this.#entries = [...this.#map.values()];
      this.#dirty = false;
      this.#version = version;
    }
    return this.#entries;
  }

  query(text: string, version: number, limit?: number): SearchEntry[] {
    const entries = this.sync(version);
    this.#cycled = false;
    return searchEntries(entries, text, limit);
  }

  #entryFor(element: IndexedElement): SearchEntry | null {
    if (!element.parent || element.labelTarget || !element.businessObject) return null;
    if (typeof element.id !== 'string' || typeof element.type !== 'string') return null;
    return {
      id: element.id,
      name: element.businessObject.name ?? '',
      type: element.type,
      typeLabel: elementLabel(element.type),
      documentation: readDocumentation(element.businessObject as BpmnBusinessObject)
    };
  }
}
