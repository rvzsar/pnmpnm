export function ensureExtension(name: string, extension = '.bpmn'): string {
  return name.toLowerCase().endsWith(extension.toLowerCase()) ? name : `${name}${extension}`;
}

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}