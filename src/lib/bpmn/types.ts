export interface BpmnDocumentation {
  text?: string;
}

export interface BpmnExpression {
  body?: string;
}

export interface BpmnBusinessObject {
  $type: string;
  id: string;
  name?: string;
  documentation?: BpmnDocumentation[];
  isExecutable?: boolean;
  conditionExpression?: BpmnExpression;
  assignee?: string;
  candidateGroups?: string;
  [key: string]: unknown;
}

export interface BpmnElement {
  id: string;
  type: string;
  businessObject: BpmnBusinessObject;
}