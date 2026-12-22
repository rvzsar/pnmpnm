<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';

  let { onHelp }: { onHelp: () => void } = $props();

  const zoomLabel = $derived(`${Math.round(editor.zoom * 100)}%`);
  const ready = $derived(editor.status === 'ready');

  let exportOpen = $state(false);
  let exportWrap = $state<HTMLDivElement>();
  let alignOpen = $state(false);
  let alignWrap = $state<HTMLDivElement>();
  let distributeOpen = $state(false);
  let distributeWrap = $state<HTMLDivElement>();

  $effect(() => {
    if (!exportOpen && !alignOpen && !distributeOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (exportWrap && !exportWrap.contains(event.target as Node)) exportOpen = false;
      if (alignWrap && !alignWrap.contains(event.target as Node)) alignOpen = false;
      if (distributeWrap && !distributeWrap.contains(event.target as Node)) distributeOpen = false;
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        exportOpen = false;
        alignOpen = false;
        distributeOpen = false;
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeydown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeydown);
    };
  });

  function exportAs(format: 'svg' | 'png'): void {
    exportOpen = false;
    alignOpen = false;
    distributeOpen = false;
    if (format === 'svg') void editor.exportSvg();
    else void editor.exportPng();
  }
</script>

<header class="toolbar">
  <div class="brand">
    <span class="brand-mark" aria-hidden="true">B</span>
    <span class="brand-name">BPM-редактор</span>
  </div>

  <div class="group">
    <button
      onclick={() => editor.runCommand('new')}
      title="Новая диаграмма"
      disabled={editor.status === 'loading'}
    >
      Создать
    </button>
    <button
      onclick={() => editor.runCommand('open')}
      title="Открыть (Ctrl+O)"
      disabled={editor.status === 'loading'}
    >
      Открыть
    </button>
    <button onclick={() => void editor.openHistory()} title="История версий" disabled={!ready}>
      История
    </button>
    <button class="primary" onclick={() => editor.runCommand('save')} title="Сохранить (Ctrl+S)" disabled={!ready}>
      Сохранить
    </button>

    <div class="export" bind:this={exportWrap}>
      <button
        class="export-toggle"
        aria-haspopup="menu"
        aria-expanded={exportOpen}
        onclick={() => (exportOpen = !exportOpen)}
        title="Экспорт"
        disabled={!ready}
      >
        Экспорт
      </button>
      {#if exportOpen}
        <div class="menu" role="menu" aria-label="Формат экспорта">
          <button role="menuitem" onclick={() => exportAs('svg')}>
            SVG <span>вектор</span>
          </button>
          <button role="menuitem" onclick={() => exportAs('png')}>
            PNG <span>2x</span>
          </button>
        </div>
      {/if}
    </div>
  </div>

  <div class="group">
    <button onclick={() => editor.runCommand('undo')} title="Отменить" disabled={!editor.canUndo || editor.simulationActive || editor.readOnly}>Отменить</button>
    <button onclick={() => editor.runCommand('redo')} title="Повторить" disabled={!editor.canRedo || editor.simulationActive || editor.readOnly}>Повторить</button>
    <div class="export" bind:this={alignWrap}>
      <button
        onclick={() => (alignOpen = !alignOpen)}
        title="Выровнять выделенные элементы"
        disabled={editor.selectionCount < 2 || editor.simulationActive || editor.readOnly}
      >
        Выровнять
      </button>
      {#if alignOpen}
        <div class="menu" role="menu" aria-label="Выравнивание">
          {#each [
            { id: 'left', label: 'По левому краю' },
            { id: 'center', label: 'По центру' },
            { id: 'right', label: 'По правому краю' },
            { id: 'top', label: 'По верхнему краю' },
            { id: 'middle', label: 'По середине' },
            { id: 'bottom', label: 'По нижнему краю' }
          ] as mode (mode.id)}
            <button
              role="menuitem"
              onclick={() => {
                editor.alignSelection(mode.id as 'left');
                alignOpen = false;
              }}
            >
              {mode.label}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="export" bind:this={distributeWrap}>
      <button
        onclick={() => (distributeOpen = !distributeOpen)}
        title="Распределить выделенные элементы"
        disabled={editor.selectionCount < 3 || editor.simulationActive || editor.readOnly}
      >
        Распределить
      </button>
      {#if distributeOpen}
        <div class="menu" role="menu" aria-label="Распределение">
          <button
            role="menuitem"
            onclick={() => {
              editor.distributeSelection('x');
              distributeOpen = false;
            }}
          >
            По горизонтали
          </button>
          <button
            role="menuitem"
            onclick={() => {
              editor.distributeSelection('y');
              distributeOpen = false;
            }}
          >
            По вертикали
          </button>
        </div>
      {/if}
    </div>

    <button
      class="simulation"
      class:active={editor.simulationActive}
      onclick={() => editor.runCommand('simulation')}
      title={editor.simulationActive ? 'Остановить симуляцию' : 'Запустить симуляцию'}
      disabled={!ready || editor.overviewMode}
    >
      {editor.simulationActive ? 'Остановить' : 'Симуляция'}
    </button>
  </div>

  <div class="group right">
    <button onclick={() => editor.zoomOut()} title="Уменьшить масштаб" aria-label="Уменьшить масштаб">−</button>
    <span class="zoom">{zoomLabel}</span>
    <button onclick={() => editor.zoomIn()} title="Увеличить масштаб" aria-label="Увеличить масштаб">+</button>
    <button onclick={() => editor.runCommand('fit')} title="Вписать в экран">Вписать</button>
    <button onclick={() => editor.runCommand('structure')} title="Структура процесса">Структура</button>
    <button
      class="theme"
      onclick={() => editor.runCommand('theme')}
      title="Переключить тему"
      aria-label={editor.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
      aria-pressed={editor.theme === 'dark'}
    >
      {editor.theme === 'dark' ? '☀' : '☾'}
    </button>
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
    background: linear-gradient(135deg, #ff79c6, #bd93f9);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
  }

  .brand-name {
    font-size: var(--fs-body-strong);
    font-weight: 650;
    letter-spacing: var(--tracking-tight);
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
    font-size: var(--fs-body);
    font-weight: 600;
    line-height: 1.2;
  }

  button:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.08);
    color: var(--toolbar-text);
  }

  button.primary {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  button.primary:hover:not(:disabled) {
    background: var(--accent-strong);
  }

  button.help,
  button.theme {
    width: 26px;
    height: 26px;
    margin-left: 6px;
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 50%;
    font-weight: 700;
  }

  button.theme {
    margin-left: 4px;
    font-size: 13px;
    font-weight: 400;
  }

  button.simulation.active {
    background: rgba(34, 197, 94, 0.16);
    color: #86efac;
  }

  .zoom {
    min-width: 44px;
    text-align: center;
    color: var(--toolbar-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .export {
    position: relative;
  }

  .menu {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: 30;
    min-width: 170px;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 12px 30px var(--shadow);
  }

  .menu button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    width: 100%;
    padding: 8px 10px;
    border-radius: 6px;
    color: var(--text);
    font-size: 12.5px;
    font-weight: 600;
    text-align: left;
  }

  .menu button:hover:not(:disabled) {
    background: var(--bg);
    color: var(--text);
  }

  .menu button span {
    color: var(--muted);
    font-size: 11px;
    font-weight: 500;
  }

  @media (max-width: 760px) {
    .toolbar {
      gap: 8px;
      overflow-x: auto;
    }

    .brand-name {
      display: none;
    }

    .group {
      padding-left: 8px;
    }
  }
</style>