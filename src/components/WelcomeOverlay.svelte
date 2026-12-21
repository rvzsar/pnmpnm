<script lang="ts">
  import { TEMPLATES } from '../lib/bpmn/templates';
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';

  let dropping = $state(false);

  function onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    dropping = false;
    const file = event.dataTransfer?.files[0];
    if (file) void editor.openDroppedFile(file);
  }
</script>

{#if editor.welcomeVisible}
  <div
    class="welcome"
    class:dropping
    role="region"
    aria-label="Начальный экран"
    ondragover={(event) => {
      event.preventDefault();
      dropping = true;
    }}
    ondragleave={() => (dropping = false)}
    ondrop={onDrop}
  >
    <div
      class="welcome-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
      use:focusTrap={() => editor.dismissWelcome()}
    >
      <h2 id="welcome-title">С чего начать?</h2>
      <p>Соберите первый процесс из готового примера или откройте свою схему.</p>

      {#if editor.recent.length}
        <div class="recent">
          <h3>Недавние схемы</h3>
          {#each editor.recent as document (document.name)}
            <div class="recent-row">
              <button class="recent-item" onclick={() => void editor.openRecent(document.name)}>
                <strong>{document.name}</strong>
                <span>{new Date(document.updatedAt).toLocaleString('ru-RU')}</span>
              </button>
              <button
                class="recent-delete"
                aria-label={`Удалить ${document.name}`}
                title="Удалить"
                onclick={(event) => {
                  event.stopPropagation();
                  void editor.deleteDiagram(document.name);
                }}
              >
                ×
              </button>
            </div>
          {/each}
        </div>
      {/if}

      <div class="options">
        {#each TEMPLATES as template}
          <button class="option" onclick={() => void editor.loadTemplate(template.id)}>
            <span class="template-preview">{@html template.preview}</span>
            <strong>{template.title}</strong>
            <span>{template.description}</span>
          </button>
        {/each}

        <button class="option" onclick={() => void editor.open()}>
          <strong>Открыть файл</strong>
          <span>У вас уже есть .bpmn или .xml</span>
        </button>
      </div>

      <button class="skip" onclick={() => editor.dismissWelcome()}>Начать с нуля</button>
    </div>
  </div>
{/if}

<style>
  .welcome {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: grid;
    place-items: center;
    padding: 24px;
    background: var(--overlay);
  }

  .welcome.dropping {
    outline: 3px dashed var(--accent);
    outline-offset: -12px;
  }

  .recent {
    display: grid;
    gap: 6px;
    margin-bottom: 18px;
  }

  .recent h3 {
    margin: 0 0 2px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 500;
  }

  .recent-row {
    display: flex;
    align-items: stretch;
    gap: 6px;
  }

  .recent-delete {
    flex: 0 0 32px;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--panel);
    color: var(--muted);
    font-size: 16px;
    cursor: pointer;
  }

  .recent-delete:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .recent-item {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 7px 10px;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    font-size: 12px;
    text-align: left;
    cursor: pointer;
  }

  .recent-item:hover {
    border-color: var(--accent);
  }

  .recent-item span {
    color: var(--muted);
    font-size: 11px;
  }

  .welcome-card {
    width: min(520px, 100%);
    padding: 24px;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    box-shadow: 0 20px 60px var(--shadow);
  }

  h2 {
    margin: 0;
    font-size: var(--fs-headline);
    font-weight: 700;
    line-height: var(--lh-headline);
    letter-spacing: -0.025em;
  }

  p {
    margin: 6px 0 18px;
    color: var(--muted);
    font-size: var(--fs-body);
    line-height: 1.55;
  }

  .options {
    display: grid;
    gap: 8px;
  }

  .template-preview {
    display: block;
    width: 96px;
    height: 48px;
    margin-bottom: 8px;
    color: var(--accent);
  }

  .option {
    display: flex;
    flex-direction: column;
    gap: 3px;
    width: 100%;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--surface);
    text-align: left;
    transition: border-color 0.15s, background 0.15s;
  }

  .option:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .option strong {
    font-size: var(--fs-body-strong);
    font-weight: 650;
    letter-spacing: -0.01em;
  }

  .option span {
    color: var(--muted);
    font-size: 12.5px;
    line-height: 1.45;
  }

  .option .template-preview {
    color: var(--accent);
    font-size: inherit;
  }

  .skip {
    margin-top: 14px;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    text-decoration: underline;
  }

  .skip:hover {
    color: var(--text);
  }
</style>