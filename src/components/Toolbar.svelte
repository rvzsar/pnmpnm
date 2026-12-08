<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';

  let { onHelp }: { onHelp: () => void } = $props();

  const zoomLabel = $derived(`${Math.round(editor.zoom * 100)}%`);
  const ready = $derived(editor.status === 'ready');
</script>

<header class="toolbar">
  <div class="brand">
    <span class="brand-mark" aria-hidden="true">B</span>
    <span class="brand-name">BPM-редактор</span>
  </div>

  <div class="group">
    <button onclick={() => void editor.newDiagram()} title="Новая диаграмма">Создать</button>
    <button onclick={() => void editor.open()} title="Открыть (Ctrl+O)">Открыть</button>
    <button class="primary" onclick={() => void editor.save()} title="Сохранить (Ctrl+S)" disabled={!ready}>
      Сохранить
    </button>
    <button onclick={() => void editor.exportSvg()} title="Экспорт в SVG" disabled={!ready}>
      SVG
    </button>
    <button onclick={() => void editor.exportPng()} title="Экспорт в PNG" disabled={!ready}>
      PNG
    </button>
  </div>

  <div class="group">
    <button onclick={() => editor.undo()} title="Отменить" disabled={!editor.canUndo}>Отменить</button>
    <button onclick={() => editor.redo()} title="Повторить" disabled={!editor.canRedo}>Повторить</button>
  </div>

  <div class="group right">
    <button onclick={() => editor.zoomOut()} title="Уменьшить масштаб" aria-label="Уменьшить масштаб">−</button>
    <span class="zoom">{zoomLabel}</span>
    <button onclick={() => editor.zoomIn()} title="Увеличить масштаб" aria-label="Увеличить масштаб">+</button>
    <button onclick={() => editor.fit()} title="Вписать в экран">Вписать</button>
    <button class="help" onclick={onHelp} title="Справка" aria-label="Открыть справку">?</button>
  </div>
</header>

<style>
  .toolbar {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 16px;
    height: 52px;
    padding: 0 14px;
    background: var(--toolbar);
    color: var(--toolbar-text);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    padding-right: 6px;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 7px;
    background: linear-gradient(135deg, #38bdf8, #2563eb);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
  }

  .brand-name {
    font-size: 13.5px;
    font-weight: 650;
    letter-spacing: 0.2px;
    white-space: nowrap;
  }

  .group {
    display: flex;
    align-items: center;
    gap: 2px;
    padding-left: 12px;
    border-left: 1px solid rgba(255, 255, 255, 0.1);
  }

  .group.right {
    margin-left: auto;
    padding-left: 0;
    border-left: 0;
  }

  button {
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--toolbar-muted);
    padding: 7px 10px;
    font-size: 12.5px;
    font-weight: 550;
    line-height: 1;
  }

  button:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.08);
    color: var(--toolbar-text);
  }

  button.primary {
    background: var(--accent);
    color: #fff;
  }

  button.primary:hover:not(:disabled) {
    background: #1d4ed8;
  }

  button.help {
    width: 26px;
    height: 26px;
    margin-left: 6px;
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 50%;
    font-weight: 700;
  }

  .zoom {
    min-width: 44px;
    text-align: center;
    color: var(--toolbar-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
</style>