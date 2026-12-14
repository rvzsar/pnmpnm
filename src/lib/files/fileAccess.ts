import { ensureExtension } from './fileName';

export interface OpenedFile {
  name: string;
  text: string;
  handle?: FileSystemFileHandle;
}

export interface SavedFile {
  name: string;
  handle?: FileSystemFileHandle;
}

interface PickerOptions {
  suggestedName?: string;
  types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
}

interface WritableStreamLike {
  write(data: string | BufferSource | Blob): Promise<void>;
  close(): Promise<void>;
}

type Permission = 'granted' | 'denied' | 'prompt';

type WritableHandle = FileSystemFileHandle & {
  createWritable: () => Promise<WritableStreamLike>;
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<Permission>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<Permission>;
};

type PickerWindow = Window & {
  showOpenFilePicker?: (options?: PickerOptions) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options?: PickerOptions) => Promise<FileSystemFileHandle>;
};

const BPMN_TYPES = [
  { description: 'BPMN diagram', accept: { 'application/xml': ['.bpmn', '.xml'] } }
];

export async function openBpmnFile(): Promise<OpenedFile | null> {
  const picker = window as PickerWindow;

  if (picker.showOpenFilePicker) {
    try {
      const [handle] = await picker.showOpenFilePicker({ types: BPMN_TYPES, multiple: false });
      const file = await handle.getFile();
      return { name: file.name, text: await file.text(), handle };
    } catch (error) {
      if (isAbort(error)) return null;
      throw error;
    }
  }

  return openViaInput();
}

export async function saveBpmnFile(
  text: string,
  suggestedName: string,
  existing?: FileSystemFileHandle | null
): Promise<SavedFile | null> {
  const picker = window as PickerWindow;

  try {
    if (existing) {
      const handle = existing as WritableHandle;
      if (await ensurePermission(handle)) {
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
        return { name: existing.name, handle: existing };
      }
    }

    if (picker.showSaveFilePicker) {
      const handle = (await picker.showSaveFilePicker({
        suggestedName,
        types: BPMN_TYPES
      })) as WritableHandle;
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return { name: handle.name, handle };
    }
  } catch (error) {
    if (isAbort(error)) return null;
    throw error;
  }

  const name = ensureExtension(suggestedName);
  downloadText(text, name);
  return { name };
}

export function downloadText(text: string, name: string, mime = 'application/xml'): void {
  downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), name);
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function ensurePermission(handle: WritableHandle): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const descriptor = { mode: 'readwrite' as const };
  if ((await handle.queryPermission(descriptor)) === 'granted') return true;
  return (await handle.requestPermission(descriptor)) === 'granted';
}

function openViaInput(): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.bpmn,.xml,application/xml,text/xml';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.addEventListener(
      'change',
      async () => {
        const file = input.files?.[0];
        input.remove();
        resolve(file ? { name: file.name, text: await file.text() } : null);
      },
      { once: true }
    );
    input.addEventListener(
      'cancel',
      () => {
        input.remove();
        resolve(null);
      },
      { once: true }
    );

    input.click();
  });
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}