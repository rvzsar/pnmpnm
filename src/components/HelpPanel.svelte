<script lang="ts">
  let { open = $bindable(false) }: { open?: boolean } = $props();

  function focusOnMount(node: HTMLButtonElement): void {
    node.focus();
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape' && open) open = false;
  }}
/>

{#if open}
  <div class="help-layer">
    <button class="backdrop" aria-label="Закрыть справку" onclick={() => (open = false)}></button>

    <div class="help" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <header class="help-head">
        <div>
          <h2 id="help-title">Справка</h2>
          <p>Краткая шпаргалка по BPMN и редактору</p>
        </div>
        <button class="close" use:focusOnMount onclick={() => (open = false)} aria-label="Закрыть">
          ×
        </button>
      </header>

      <div class="help-content">
        <nav class="toc" aria-label="Содержание">
          <a href="#help-start">Быстрый старт</a>
          <a href="#help-elements">Элементы</a>
          <a href="#help-gateways">Шлюзы</a>
          <a href="#help-example">Пример</a>
          <a href="#help-editor">Редактор</a>
        </nav>

        <section id="help-start">
          <h3>Быстрый старт</h3>
          <ol>
            <li><strong>Добавьте элемент:</strong> перетащите фигуру из палитры слева на холст.</li>
            <li><strong>Соедините:</strong> потяните от края фигуры к другой фигуре или выберите «Соединить» в контекстном меню.</li>
            <li><strong>Настройте:</strong> выберите элемент и заполните поля в панели справа.</li>
            <li><strong>Сохраните:</strong> <kbd>Ctrl</kbd>+<kbd>S</kbd> пишет <code>.bpmn</code>, кнопки SVG и PNG дают картинку.</li>
            <li><strong>Можно закрывать вкладку:</strong> последняя версия автоматически сохраняется в браузере.</li>
          </ol>
        </section>

        <section id="help-elements">
          <h3>Основные элементы</h3>
          <p>В статье их делят на четыре группы: события, действия, шлюзы и потоки.</p>
          <ul>
            <li>
              <span class="chip event">Событие</span>
              старт, промежуточное или финиш. Рамка подсказывает тип: тонкая у старта, двойная у промежуточного, жирная у финиша. Характер: пустое, сообщение, таймер, ошибка.
            </li>
            <li>
              <span class="chip action">Действие</span>
              задача или подпроцесс. Подпроцесс нужен для декомпозиции: сложный кусок прячется внутрь отдельной диаграммы.
            </li>
            <li>
              <span class="chip gateway">Шлюз</span>
              развилка или условие: исключающее ИЛИ, И, включающее ИЛИ.
            </li>
            <li>
              <span class="chip flow">Поток</span>
              стрелка, задающая порядок выполнения.
            </li>
          </ul>
          <p>Дорожки и артефакты необязательны, но дорожки удобно использовать для разграничения микросервисов и систем.</p>
        </section>

        <section id="help-gateways">
          <h3>Шлюзы и «токен»</h3>
          <p>Токен — маркер выполнения. Шлюз на входе решает, куда токен пойдёт, шлюз на выходе ждёт нужное количество токенов.</p>
          <ul>
            <li><strong>Исключающее ИЛИ (XOR):</strong> выбирает одну ветку.</li>
            <li><strong>И (AND):</strong> запускает все ветки параллельно и при слиянии ждёт все токены.</li>
            <li><strong>Включающее ИЛИ (OR):</strong> запускает одну или несколько веток по условиям.</li>
          </ul>
          <div class="rule ok"><strong>Как надо:</strong> открывающий и закрывающий шлюзы одного типа.</div>
          <div class="rule warn"><strong>Можно, но не стоит:</strong> AND открывает, XOR закрывает. Действие после слияния может выполниться дважды.</div>
          <div class="rule bad"><strong>Нельзя:</strong> XOR открывает, AND закрывает. AND ждёт токены из всех веток, а они не придут никогда — процесс не завершится.</div>
          <p>Если действие должно повториться в каждой ветке, продублируйте его в ветках, а не полагайтесь на смешанные шлюзы.</p>
        </section>

        <section id="help-example">
          <h3>Пример из статьи: лента новостей</h3>
          <p>Базовый процесс: старт → поиск друзей и интересов → отбор записей друзей и рекомендаций → отсечение лишних → сортировка по релевантности → финиш.</p>
          <p>Дальше автор добавляет события-сообщения на входе и выходе, ветку ошибки через XOR, дорожки под микросервисы и отдельный подпроцесс для рекламных записей. Хороший пример того, как не перегрузить схему: сложное прячется в подпроцесс, ответственность разносится по дорожкам.</p>
        </section>

        <section id="help-editor">
          <h3>Редактор</h3>
          <h4>Файлы</h4>
          <ul>
            <li><code>.bpmn</code> — основной формат, XML с координатами. Открывается другими BPMN-инструментами.</li>
            <li><code>.svg</code> и <code>.png</code> — картинки для документации и презентаций.</li>
            <li>Автосохранение хранит последнюю версию в IndexedDB этого браузера.</li>
          </ul>

          <h4>Горячие клавиши</h4>
          <dl class="keys">
            <dt><kbd>Ctrl</kbd>+<kbd>O</kbd></dt><dd>открыть файл</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>S</kbd></dt><dd>сохранить</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>Z</kbd></dt><dd>отменить</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>Y</kbd></dt><dd>повторить</dd>
            <dt><kbd>Delete</kbd></dt><dd>удалить выбранное</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd></dt><dd>копировать / вставить</dd>
          </dl>
          <p>На Mac вместо Ctrl используется Cmd. Масштаб меняется кнопками − и +, а «Вписать» показывает всю диаграмму.</p>
        </section>

        <section class="source">
          <h3>Источник</h3>
          <p>
            Материал по BPMN основан на статье
            <a href="https://habr.com/ru/companies/sberbank/articles/836092/" target="_blank" rel="noopener">«Памятка по BPMN и BPMN-диаграммам»</a>
            (Сбер, Хабр, 14.08.2024). Это краткий пересказ, а не исчерпывающая документация.
          </p>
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
    width: min(460px, 100%);
    background: #fff;
    box-shadow: -12px 0 32px rgba(15, 23, 42, 0.18);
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
    font-size: 13px;
    line-height: 1.55;
  }

  .toc {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 18px;
  }

  .toc a {
    padding: 4px 8px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: #1d4ed8;
    font-size: 11.5px;
    font-weight: 600;
    text-decoration: none;
  }

  section {
    margin-bottom: 22px;
    scroll-margin-top: 8px;
  }

  h3 {
    margin: 0 0 8px;
    font-size: 14px;
  }

  h4 {
    margin: 14px 0 6px;
    color: #374151;
    font-size: 12.5px;
  }

  p {
    margin: 0 0 8px;
    color: #374151;
  }

  ul,
  ol {
    margin: 0 0 8px;
    padding-left: 20px;
  }

  li {
    margin-bottom: 5px;
  }

  .chip {
    display: inline-block;
    margin-right: 6px;
    padding: 1px 7px;
    border-radius: 999px;
    color: #fff;
    font-size: 10.5px;
    font-weight: 700;
    vertical-align: 1px;
  }

  .chip.event { background: #3b82f6; }
  .chip.action { background: #22c55e; }
  .chip.gateway { background: #ef4444; }
  .chip.flow { background: #eab308; }

  .rule {
    margin: 6px 0;
    padding: 7px 10px;
    border-radius: 7px;
    font-size: 12.5px;
  }

  .rule.ok { background: #ecfdf5; color: #065f46; }
  .rule.warn { background: #fffbeb; color: #92400e; }
  .rule.bad { background: #fef2f2; color: #991b1b; }

  .keys {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 5px 12px;
    margin: 0 0 8px;
  }

  .keys dt { white-space: nowrap; }
  .keys dd { margin: 0; color: var(--muted); }

  kbd {
    padding: 1px 5px;
    border: 1px solid var(--border);
    border-bottom-width: 2px;
    border-radius: 4px;
    background: #f8fafc;
    font-family: inherit;
    font-size: 11px;
  }

  code {
    padding: 1px 4px;
    border-radius: 4px;
    background: var(--bg);
    font-size: 11.5px;
  }

  .source {
    padding-top: 14px;
    border-top: 1px solid var(--border);
  }

  .source a {
    color: var(--accent);
  }
</style>