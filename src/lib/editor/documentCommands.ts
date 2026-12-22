import {
  clearDocument,
  deleteDocument,
  loadRecentDocuments,
  loadSnapshot,
  renameDocument,
  type RecentDocument
} from '../storage/autosave';
import { ensureExtension } from '../files/fileName';
import { EMPTY_DIAGRAM_XML } from '../bpmn/emptyDiagram';
import { message } from '../errors';

export interface DocumentContext {
  hasModeler: () => boolean;
  getDirty: () => boolean;
  getFileName: () => string;
  getRenameValue: () => string;
  setFileName: (name: string) => void;
  setRenaming: (value: boolean) => void;
  setWelcome: (visible: boolean) => void;
  setDirty: (dirty: boolean) => void;
  setError: (text: string | null) => void;
  setLastSavedAt: (value: number | null) => void;
  setRecent: (recent: RecentDocument[]) => void;
  setRecoveryVisible: (visible: boolean) => void;
  clearFileHandle: () => void;
  importXml: (xml: string) => Promise<void>;
  confirm: (text: string) => boolean;
}

/** Local-first document lifecycle: recent files, rename, delete and recovery. */
export class DocumentCommands {
  constructor(private readonly ctx: DocumentContext) {}

  async refreshRecent(): Promise<void> {
    try {
      this.ctx.setRecent(await loadRecentDocuments());
    } catch {
      // A missing history must not block editing.
    }
  }

  async openRecent(name: string): Promise<void> {
    if (!this.ctx.hasModeler()) {
      this.ctx.setError('Редактор ещё загружается, попробуйте снова.');
      return;
    }
    if (this.ctx.getDirty() && !this.ctx.confirm('Отменить несохранённые изменения?')) return;
    try {
      const document = await loadSnapshot(name);
      if (!document) {
        this.ctx.setError('Резервная копия не найдена.');
        return;
      }
      await this.ctx.importXml(document.xml);
      this.ctx.setFileName(document.name);
      this.ctx.setWelcome(false);
      this.ctx.setDirty(false);
    } catch (error) {
      this.ctx.setError(message(error));
    }
  }

  async openDropped(file: File): Promise<void> {
    if (!this.ctx.hasModeler()) {
      this.ctx.setError('Редактор ещё загружается, попробуйте снова.');
      return;
    }
    if (!/\.(bpmn|xml)$/i.test(file.name)) {
      this.ctx.setError('Поддерживаются файлы .bpmn и .xml.');
      return;
    }
    if (this.ctx.getDirty() && !this.ctx.confirm('Отменить несохранённые изменения?')) return;
    try {
      await this.ctx.importXml(await file.text());
      this.ctx.clearFileHandle();
      this.ctx.setFileName(file.name);
      this.ctx.setWelcome(false);
      this.ctx.setDirty(false);
    } catch (error) {
      this.ctx.setError(message(error));
    }
  }

  async discardRecovery(): Promise<void> {
    this.ctx.setRecoveryVisible(false);
    try {
      await clearDocument();
      await this.refreshRecent();
      this.ctx.setLastSavedAt(null);
      await this.ctx.importXml(EMPTY_DIAGRAM_XML);
      this.ctx.setWelcome(true);
    } catch (error) {
      this.ctx.setError(message(error));
    }
  }

  beginRename(): void {
    this.ctx.setRenaming(true);
  }

  cancelRename(): void {
    this.ctx.setRenaming(false);
  }

  async commitRename(): Promise<void> {
    const next = ensureExtension(this.ctx.getRenameValue().trim());
    this.ctx.setRenaming(false);
    const from = this.ctx.getFileName();
    if (!next || next === from) return;
    try {
      await renameDocument(from, next);
      this.ctx.setFileName(next);
      this.ctx.setError(null);
      await this.refreshRecent();
    } catch (error) {
      this.ctx.setError(message(error));
    }
  }

  async deleteDiagram(name = this.ctx.getFileName()): Promise<void> {
    if (!this.ctx.confirm(`Удалить диаграмму «${name}» из локального хранилища?`)) return;
    try {
      await deleteDocument(name);
      if (name === this.ctx.getFileName()) {
        this.ctx.clearFileHandle();
        await this.ctx.importXml(EMPTY_DIAGRAM_XML);
        this.ctx.setFileName('process.bpmn');
        this.ctx.setWelcome(true);
        this.ctx.setDirty(false);
      }
      await this.refreshRecent();
      this.ctx.setError(null);
    } catch (error) {
      this.ctx.setError(message(error));
    }
  }
}
