import { describe, expect, it } from 'vitest';
import { filterCommands, type CommandContext } from './commands';

const ctx: CommandContext = {
  selection: null,
  selectionCount: 0,
  theme: 'light',
  simulationActive: false,
  readOnly: false,
  overviewMode: false,
  canUndo: false,
  canRedo: false
};

describe('command registry', () => {
  it('finds create commands by Russian synonyms', () => {
    const ids = filterCommands('юзер таск', ctx).map((command) => command.id);
    expect(ids).toContain('create-user-task');
  });

  it('respects context: a flow offers insertion instead of creation', () => {
    const flowContext: CommandContext = {
      ...ctx,
      selection: { id: 'F', type: 'bpmn:SequenceFlow', isSequenceFlow: true } as never
    };
    const ids = filterCommands('', flowContext).map((command) => command.id);
    expect(ids).toContain('insert-flow');
    expect(ids).not.toContain('create-user-task');
  });
});
