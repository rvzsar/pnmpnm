<script lang="ts">
  let { open = $bindable(false) }: { open?: boolean } = $props();

  function focusOnMount(node: HTMLButtonElement): void {
    node.focus();
  }

  function trapFocus(node: HTMLElement) {
    const selector =
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
        (element) => element.offsetParent !== null
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    node.addEventListener('keydown', onKeydown);
    return { destroy: () => node.removeEventListener('keydown', onKeydown) };
  }

  let wasOpen = false;

  $effect(() => {
    if (open) {
      wasOpen = true;
    } else if (wasOpen) {
      wasOpen = false;
      document.querySelector<HTMLElement>('button.help')?.focus();
    }
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape' && open) open = false;
  }}
/>

{#if open}
  <div class="help-layer">
    <button class="backdrop" aria-label="Закрыть справку" onclick={() => (open = false)}></button>

    <div class="help" role="dialog" aria-modal="true" aria-labelledby="help-title" use:trapFocus>
      <header class="help-head">
        <div>
          <h2 id="help-title">Справка</h2>
          <p>Коротко о BPMN и работе с редактором</p>
        </div>
        <button class="close" use:focusOnMount onclick={() => (open = false)} aria-label="Закрыть">
          ×
        </button>
      </header>

      <div class="help-content">
        <section>
          <h3>Начало работы</h3>
          <ol class="steps">
            <li>Перетащите элемент из палитры на холст.</li>
            <li>Потяните от края фигуры к другой фигуре, чтобы соединить их.</li>
            <li>Выберите элемент и заполните свойства справа.</li>
            <li>Сохраните файл или откройте меню «Экспорт» для SVG/PNG.</li>
          </ol>
          <p class="note">Последняя версия автоматически сохраняется в браузере.</p>
        </section>

        <section>
          <h3>Элементы</h3>
          <div class="legend">
            <div class="legend-item">
              <span class="icons">
                <span class="icon bpmn-icon-start-event-none" aria-hidden="true"></span>
                <span class="icon bpmn-icon-intermediate-event-none" aria-hidden="true"></span>
                <span class="icon bpmn-icon-end-event-none" aria-hidden="true"></span>
              </span>
              <div>
                <strong>Событие</strong>
                <p>Старт, промежуточное или финиш. Рамка подсказывает тип: тонкая, двойная, жирная.</p>
              </div>
            </div>

            <div class="legend-item">
              <span class="icons">
                <span class="icon bpmn-icon-task" aria-hidden="true"></span>
                <span class="icon bpmn-icon-subprocess-expanded" aria-hidden="true"></span>
              </span>
              <div>
                <strong>Действие</strong>
                <p>Задача или подпроцесс. Подпроцесс прячет внутри отдельную диаграмму.</p>
              </div>
            </div>

            <div class="legend-item">
              <span class="icons">
                <span class="icon bpmn-icon-gateway-xor" aria-hidden="true"></span>
                <span class="icon bpmn-icon-gateway-parallel" aria-hidden="true"></span>
                <span class="icon bpmn-icon-gateway-or" aria-hidden="true"></span>
              </span>
              <div>
                <strong>Шлюз</strong>
                <p>Развилка или условие: XOR, AND, OR.</p>
              </div>
            </div>

            <div class="legend-item">
              <span class="icons">
                <span class="icon bpmn-icon-connection" aria-hidden="true"></span>
              </span>
              <div>
                <strong>Поток</strong>
                <p>Стрелка, задающая порядок выполнения.</p>
              </div>
            </div>
          </div>

          <div class="icon-row">
            <span class="icon-item"><span class="icon bpmn-icon-participant" aria-hidden="true"></span>пул</span>
            <span class="icon-item"><span class="icon bpmn-icon-lane" aria-hidden="true"></span>дорожка</span>
            <span class="icon-item"><span class="icon bpmn-icon-data-object" aria-hidden="true"></span>данные</span>
            <span class="icon-item"><span class="icon bpmn-icon-data-store" aria-hidden="true"></span>хранилище</span>
            <span class="icon-item"><span class="icon bpmn-icon-text-annotation" aria-hidden="true"></span>аннотация</span>
            <span class="icon-item"><span class="icon bpmn-icon-group" aria-hidden="true"></span>группа</span>
          </div>
        </section>

        <section>
          <h3>Шлюзы</h3>
          <div class="icon-row">
            <span class="icon-item"><span class="icon bpmn-icon-gateway-xor" aria-hidden="true"></span>XOR — одна ветка</span>
            <span class="icon-item"><span class="icon bpmn-icon-gateway-parallel" aria-hidden="true"></span>AND — все ветки</span>
            <span class="icon-item"><span class="icon bpmn-icon-gateway-or" aria-hidden="true"></span>OR — по условиям</span>
          </div>
          <div class="rule">
            <strong>Важно:</strong> открывающий и закрывающий шлюзы должны быть одного типа. AND + XOR может выполнить действие дважды, XOR + AND может остановить процесс навсегда.
          </div>
        </section>

        <section>
          <h3>Симуляция</h3>
          <ol class="steps">
            <li>Нажмите «Симуляция» в тулбаре.</li>
            <li>Нажмите ▶ на начальном событии, чтобы создать токен.</li>
            <li>Управляйте воспроизведением, паузой и скоростью в палитре симуляции.</li>
            <li>Журнал показывает, какие элементы прошёл процесс.</li>
          </ol>
          <p class="note">Симуляция показывает движение токенов, но не выполняет скрипты, условия и внешние сервисы. Редактирование диаграммы на это время блокируется.</p>
        </section>

        <section>
          <h3>Горячие клавиши</h3>
          <dl class="keys">
            <dt><kbd>Ctrl</kbd>+<kbd>O</kbd></dt><dd>открыть</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>S</kbd></dt><dd>сохранить</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>Z</kbd></dt><dd>отменить</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>Y</kbd></dt><dd>повторить</dd>
            <dt><kbd>Delete</kbd></dt><dd>удалить</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>V</kbd></dt><dd>копировать / вставить</dd>
          </dl>
          <p class="note">На Mac вместо Ctrl — Cmd.</p>
        </section>
      </div>
    </div>
  </div>
{/if}

<style>
  .help-layer {
    position: fixed;
    inset: 0;
    z-index: 60;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    border: 0;
    background: rgba(11, 18, 32, 0.48);
    cursor: default;
  }

  .help {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    width: min(440px, 100%);
    background: var(--panel);
    box-shadow: -12px 0 32px var(--shadow);
  }

  .help-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px 14px;
    border-bottom: 1px solid var(--border);
  }

  h2 {
    margin: 0;
    font-size: 16px;
  }

  .help-head p {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 12px;
  }

  .close {
    padding: 2px 6px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 24px;
    line-height: 1;
  }

  .close:hover {
    background: var(--bg);
    color: var(--text);
  }

  .help-content {
    padding: 16px 18px 40px;
    overflow: auto;
    font-size: var(--fs-body);
    line-height: 1.55;
  }

  section {
    margin-bottom: 22px;
  }

  section:last-child {
    margin-bottom: 0;
  }

  h3 {
    margin: 0 0 8px;
    font-size: 14px;
  }

  .steps {
    margin: 0 0 6px;
    padding-left: 20px;
  }

  .steps li {
    margin-bottom: 4px;
  }

  .note {
    margin: 0;
    color: var(--muted);
    font-size: 12px;
  }

  .legend {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 10px;
  }

  .legend-item {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }

  .icons {
    display: flex;
    flex: 0 0 62px;
    gap: 3px;
    padding-top: 1px;
  }

  .legend-item strong {
    display: block;
    font-size: 12.5px;
  }

  .legend-item p {
    margin: 2px 0 0;
    color: var(--muted);
    font-size: 12px;
  }

  .icon-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-top: 8px;
  }

  .icon-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--text);
    font-size: 12px;
  }

  .icon {
    display: inline-block;
    color: var(--muted);
    font-size: 18px;
    line-height: 1;
    text-align: center;
  }

  .icon::before {
    font-family: 'bpmn';
    font-style: normal;
    font-weight: normal;
  }

  .rule {
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: 7px;
    background: var(--warn-bg);
    color: var(--warn-text);
    font-size: 12.5px;
  }

  .keys {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 5px 12px;
    margin: 0 0 8px;
  }

  .keys dt {
    white-space: nowrap;
  }

  .keys dd {
    margin: 0;
    color: var(--muted);
  }

  kbd {
    padding: 1px 5px;
    border: 1px solid var(--border);
    border-bottom-width: 2px;
    border-radius: 4px;
    background: var(--bg);
    font-family: inherit;
    font-size: 11px;
  }
</style>