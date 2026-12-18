<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';

  const onKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape' && editor.tourVisible) {
      event.preventDefault();
      editor.dismissTour();
    }
  };

  const steps = [
    { title: 'Добавьте первый элемент', text: 'Перетащите фигуру из палитры слева на холст.' },
    { title: 'Соедините шаги', text: 'Потяните от края одной фигуры к другой — появится поток.' },
    { title: 'Настройте свойства', text: 'Выберите элемент и заполните поля в панели справа.' }
  ];
</script>

<svelte:window onkeydown={onKeydown} />

{#if editor.tourVisible}
  <div class="tour" role="dialog" aria-label="Подсказки для новичка">
    <div class="tour-top">
      <span>Шаг {editor.tourStep + 1} из {steps.length}</span>
      <button class="close" onclick={() => editor.dismissTour()} aria-label="Закрыть подсказки">×</button>
    </div>
    <strong>{steps[editor.tourStep].title}</strong>
    <p>{steps[editor.tourStep].text}</p>
    <button class="next" onclick={() => editor.nextTourStep()}>
      {editor.tourStep === steps.length - 1 ? 'Готово' : 'Далее'}
    </button>
  </div>
{/if}

<style>
  .tour {
    position: absolute;
    bottom: 16px;
    left: 16px;
    z-index: 6;
    width: min(280px, calc(100% - 32px));
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    box-shadow: 0 12px 30px var(--shadow);
    font-size: 12.5px;
  }

  .tour-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
    color: var(--muted);
    font-size: 11px;
  }

  .close {
    padding: 0 2px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 18px;
    line-height: 1;
  }

  strong {
    display: block;
    margin-bottom: 3px;
    font-size: 13px;
  }

  p {
    margin: 0 0 10px;
    color: var(--muted);
    line-height: 1.45;
  }

  .next {
    padding: 6px 10px;
    border: 0;
    border-radius: 6px;
    background: var(--accent);
    color: var(--accent-contrast);
    font-size: 12px;
    font-weight: 600;
  }

  .next:hover {
    background: var(--accent-strong);
  }

  @media (max-width: 640px) {
    .tour {
      bottom: 56px;
    }
  }
</style>