const COMMAND = 'insertOnFlow';

function midpoint(flow: { waypoints?: Array<{ x: number; y: number }> }): { x: number; y: number } {
  const points = flow.waypoints ?? [];
  if (!points.length) return { x: 0, y: 0 };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2
  };
}

class NoopHandler {
  execute(): void {
    // Work happens in preExecute so nested modeling commands stay in one undo step.
  }
}

class InsertOnFlow {
  static $inject = ['commandStack'];

  constructor(private readonly commandStack: any) {}

  execute(flow: unknown, type: string): void {
    this.commandStack.execute(COMMAND, { flow, type });
  }
}

class RegisterHandler {
  static $inject = ['commandStack', 'eventBus', 'modeling', 'elementFactory'];

  constructor(commandStack: any, eventBus: any, modeling: any, elementFactory: any) {
    commandStack.registerHandler(COMMAND, NoopHandler);
    eventBus.on(`commandStack.${COMMAND}.preExecute`, (event: any) => {
      const { flow, type } = event.context;
      const shape = elementFactory.createShape({ type });
      modeling.createShape(shape, midpoint(flow), flow.parent ?? null);
      // DropOnFlowBehavior reconnects the flow when a shape moves onto it.
      modeling.moveElements([shape], { x: 0, y: 0 }, flow);
      event.context.shape = shape;
    });
  }
}

export const insertOnFlowModule = {
  __init__: ['insertOnFlowHandlers'],
  insertOnFlowHandlers: ['type', RegisterHandler],
  insertOnFlow: ['type', InsertOnFlow]
};
