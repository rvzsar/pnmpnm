declare module 'bpmn-moddle' {
  export class BpmnModdle {
    constructor(extensions?: Record<string, unknown>);
    create(type: string, attrs?: Record<string, unknown>): any;
    fromXML(xml: string, options?: Record<string, unknown>): Promise<{ rootElement: any; references: any[]; warnings: any[] }>;
    toXML(definitions: any, options?: Record<string, unknown>): Promise<{ xml: string }>;
  }
}