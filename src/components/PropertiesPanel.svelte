<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';

  const conditionPlaceholder = '${amount > 1000}';

  let name = $state('');
  let documentation = $state('');
  let executable = $state(false);
  let assignee = $state('');
  let candidateGroups = $state('');
  let condition = $state('');
  let gatewayType = $state('exclusive');

  $effect(() => {
    const selection = editor.selection;
    if (!selection) return;
    name = selection.name;
    documentation = selection.documentation;
    executable = selection.isExecutable;
    assignee = selection.assignee;
    candidateGroups = selection.candidateGroups;
    condition = selection.condition;
    gatewayType = selection.gatewayType || 'exclusive';
  });
</script>

<aside class="panel" class:open={editor.inspectorOpen} aria-label="Свойства">
  {#if !editor.inspectorOpen}
    <div class="rail">
      <button
        class="rail-button"
        aria-label="Развернуть свойства"
        title="Свойства"
        onclick={() => editor.toggleInspector()}
      >
        <span aria-hidden="true">☰</span>
        <span class="rail-label">Свойства</span>
      </button>
      {#if editor.quality.some((check) => !check.ok)}
        <button
          class="rail-issue"
          aria-label={`Качество схемы: ${editor.quality.filter((check) => !check.ok).length} замечаний`}
          title="Качество схемы"
          onclick={() => editor.toggleInspector()}
        >
          !{editor.quality.filter((check) => !check.ok).length}
        </button>
      {/if}
    </div>
  {:else}
  <div class="panel-head">
    <h2>Свойства</h2>
    <button
      class="sheet-toggle"
      onclick={() => editor.toggleInspector()}
      aria-label="Свернуть свойства"
      title="Свернуть свойства"
    >
      ▾
    </button>
  </div>

  {#if editor.simulationActive}
    <div class="simulation-note">
      <strong>Режим симуляции</strong>
      <p>Редактирование свойств недоступно. Остановите симуляцию, чтобы менять диаграмму.</p>
    </div>
  {:else if !editor.selection}
    <div class="empty">
      {#if editor.elementCount > 0}
        <h3>Качество схемы</h3>
        <ul class="checks">
          {#each editor.quality as check}
            <li class:ok={check.ok}>
              {#if !check.ok && check.elementId}
                <button
                  class="check-jump"
                  aria-label={`Перейти к проблеме: ${check.label}`}
                  onclick={() => editor.focusQualityIssue(check.elementId!)}
                >
                  <span class="mark" aria-hidden="true">!</span>
                  <span class="check-text">
                    {check.label}
                    {#if check.hint}<small>{check.hint}</small>{/if}
                  </span>
                </button>
              {:else}
                <span class="mark" aria-hidden="true">{check.ok ? '✓' : '!'}</span>
                <span class="check-text">
                  {check.label}
                  {#if check.hint}<small>{check.hint}</small>{/if}
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      <p>Выберите элемент на холсте, чтобы редактировать его свойства.</p>
    </div>
  {:else}
    {#if editor.readOnly}
      <div class="readonly-note">
        {editor.overviewMode ? 'Быстрый просмотр' : 'Только просмотр'} — свойства доступны для чтения.
        Нажмите «Разрешить редактирование», чтобы менять схему.
      </div>
    {/if}
    <div class="panel-body" inert={editor.readOnly}>
      <div class="meta">
        <span class="badge">{editor.selection.typeLabel}</span>
        <code title="ID элемента">{editor.selection.id}</code>
      </div>

      {#if editor.selection.description}
        <p class="element-description">{editor.selection.description}</p>
      {/if}

      <label>
        <span>Имя</span>
        <input type="text" bind:value={name} onchange={() => editor.updateName(name)} />
      </label>

      <label>
        <span>Документация</span>
        <textarea rows="4" bind:value={documentation} onblur={() => editor.updateDocumentation(documentation)}></textarea>
      </label>

      {#if editor.selection.isProcess}
        <label class="check">
          <input
            type="checkbox"
            bind:checked={executable}
            onchange={() => editor.updateExecutable(executable)}
          />
          <span>Исполняемый процесс</span>
        </label>
      {/if}

      {#if editor.selection.isUserTask || editor.selection.isSequenceFlow}
        <details class="advanced">
          <summary>Дополнительно</summary>
          {#if editor.selection.isUserTask}
            <label>
              <span>Исполнитель</span>
              <input
                type="text"
                bind:value={assignee}
                onchange={() => editor.updateAssignee(assignee)}
                placeholder="camunda:assignee"
              />
            </label>

            <label>
              <span>Группы кандидатов</span>
              <input
                type="text"
                bind:value={candidateGroups}
                onchange={() => editor.updateCandidateGroups(candidateGroups)}
                placeholder="продажи, поддержка"
              />
            </label>
          {/if}

          {#if editor.selection.isSequenceFlow}
            <label>
              <span>Условие перехода</span>
              <textarea
                rows="3"
                bind:value={condition}
                onblur={() => editor.updateCondition(condition)}
                placeholder={conditionPlaceholder}
              ></textarea>
            </label>
          {/if}
        </details>
      {/if}

      {#if editor.selection.isGateway && editor.selection.gatewayType}
        <label>
          <span>Тип развилки</span>
          <select bind:value={gatewayType} onchange={() => editor.setGatewayType(gatewayType)}>
            <option value="exclusive">Одна ветка (XOR)</option>
            <option value="parallel">Все ветки (AND)</option>
            <option value="inclusive">По условиям (OR)</option>
          </select>
        </label>

        {#if editor.selection.outgoingCount === 2}
          <button class="secondary" onclick={() => editor.labelBranches()}>
            Подписать ветки «Да»/«Нет»
          </button>
        {/if}
      {/if}

      <p class="shortcut-hint">Tab — добавить следующий шаг</p>
    </div>
  {/if}
  {/if}
</aside>

<style>
  .panel {
    display: flex;
    flex: 0 0 56px;
    flex-direction: column;
    width: 56px;
    min-height: 0;
    border-left: 1px solid var(--border);
    background: var(--panel);
    transition: width 0.18s ease, flex-basis 0.18s ease;
  }

  .panel.open {
    flex-basis: 300px;
    width: 300px;
  }

  .rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 10px 4px;
  }

  .rail-button,
  .rail-issue {
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
  }

  .rail-button {
    width: 40px;
    padding: 8px 0;
    font: inherit;
    font-size: 15px;
  }

  .rail-label {
    writing-mode: vertical-rl;
    color: var(--muted);
    font-size: 10px;
    letter-spacing: 0.04em;
  }

  .rail-issue {
    width: 28px;
    height: 28px;
    border-color: var(--accent);
    color: var(--accent);
    font: inherit;
    font-size: 11px;
  }

  .rail-button:hover,
  .rail-issue:hover,
  .rail-button:focus-visible,
  .rail-issue:focus-visible {
    border-color: var(--accent);
    color: var(--accent);
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
  }

  .sheet-toggle {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: var(--muted);
    font-size: 12px;
    line-height: 1;
  }

  h2 {
    margin: 0;
    color: var(--text);
    font-size: var(--fs-title);
    font-weight: 650;
    line-height: var(--lh-title);
    letter-spacing: var(--tracking-tight);
  }

  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 14px 16px 24px;
    overflow: auto;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .badge {
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--fs-label);
    font-weight: 650;
    white-space: nowrap;
  }

  code {
    overflow: hidden;
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: var(--fs-label);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--text);
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: -0.005em;
  }

  input, textarea, select {
    font-size: var(--fs-body);
    font-weight: 400;
    line-height: var(--lh-body);
  }

  label.check {
    flex-direction: row;
    align-items: center;
    gap: 8px;
    font-weight: 500;
  }

  input[type='text'],
  select,
  textarea {
    width: 100%;
    padding: 7px 9px;
    border: 1px solid var(--border);
    border-radius: 7px;
    outline: none;
    background: var(--surface);
    color: var(--text);
    font-size: 12.5px;
  }

  input[type='text']:focus,
  select:focus,
  textarea:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
  }

  textarea {
    min-height: 64px;
    resize: vertical;
  }

  .element-description {
    margin: -4px 0 2px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.45;
  }

  .checks {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
  }

  .checks li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    color: var(--warn-text);
    font-size: 12.5px;
  }

  .checks li.ok {
    color: var(--ok-text);
  }

  .mark {
    display: grid;
    flex: 0 0 16px;
    place-items: center;
    width: 16px;
    height: 16px;
    margin-top: 1px;
    border-radius: 50%;
    background: var(--warn-bg);
    color: var(--warn-text);
    font-size: 10px;
    font-weight: 700;
  }

  .checks li.ok .mark {
    background: var(--ok-bg);
    color: var(--ok-text);
  }

  .check-text small {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: 11.5px;
  }

  .empty h3 {
    margin: 0 0 10px;
    color: var(--muted);
    font-size: 12px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .check-jump {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .check-jump:hover .check-text {
    color: var(--accent);
  }

  .check-jump:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .advanced {
    margin-top: 4px;
    padding-top: 8px;
    border-top: 1px solid var(--border);
  }

  .advanced summary {
    cursor: pointer;
    color: var(--muted);
    font-size: 12px;
    padding: 4px 0;
  }

  .advanced summary:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .readonly-note {
    margin: 14px 16px 0;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel);
    color: var(--muted);
    font-size: 12px;
    line-height: 1.4;
  }

  .simulation-note {
    margin: 14px 16px;
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--info-bg);
    color: var(--info-text);
    font-size: 12.5px;
    line-height: 1.45;
  }

  .simulation-note p {
    margin: 4px 0 0;
  }

  .secondary {
    align-self: flex-start;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--surface);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
  }

  .secondary:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .shortcut-hint {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 11.5px;
  }

  .empty {
    padding: 20px 16px;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.5;
  }

  @media (max-width: 1000px) {
    .panel.open {
      flex-basis: 260px;
      width: 260px;
    }
  }

  @media (max-width: 640px) {
    .panel {
      position: fixed;
      right: 0;
      bottom: 28px;
      left: 0;
      z-index: 25;
      width: auto;
      height: min(45vh, 360px);
      border-top: 1px solid var(--border);
      border-left: 0;
      border-radius: 12px 12px 0 0;
      box-shadow: 0 -12px 30px var(--shadow);
      transform: translateY(calc(100% - 40px));
      transition: transform 0.2s ease;
      flex-basis: auto;
    }

    .panel.open {
      transform: translateY(0);
    }

    .sheet-toggle {
      display: inline-grid;
      place-items: center;
    }
  }
</style>