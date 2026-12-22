<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import { focusTrap } from '../lib/ui/focusTrap';

import { filterCommands } from '../lib/editor/commands';

  let query = $state('');
  let index = $state(0);

  $effect(() => {
    if (editor.commandOpen) {
      query = '';
      index = 0;
    }
  });

  const context = $derived(editor.commandContext());
  const results = $derived(filterCommands(query, context));

  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      index = (index + 1) % Math.max(1, results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      index = (index - 1 + Math.max(1, results.length)) % Math.max(1, results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = results[index];
      if (command) editor.runCommand(command.id);
    }
  }
</script>

{#if editor.commandOpen}
  <div class="command-overlay">
    <div
      class="command-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Команды редактора"
      use:focusTrap={() => editor.closeCommands()}
    >
      <input
        type="text"
        bind:value={query}
        onkeydown={onKeydown}
        placeholder="Введите команду..."
        aria-label="Поиск команд"
        autocomplete="off"
      />
      {#if results.length}
        <ul role="listbox" aria-label="Команды">
          {#each results as command, position (command.id)}
            <li>
              <button
                type="button"
                role="option"
                aria-selected={position === index}
                class:active={position === index}
                onclick={() => editor.runCommand(command.id)}
              >
                <span>{command.title}</span>
                <small>{command.group} · {command.hint}</small>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Команды не найдены</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .command-overlay {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: start center;
    padding-top: 12vh;
    background: var(--overlay);
  }

  .command-dialog {
    width: min(520px, calc(100% - 32px));
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 24px 60px var(--shadow);
  }

  input {
    width: 100%;
    padding: 12px 14px;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 14px;
  }

  input:focus-visible {
    outline: none;
  }

  ul {
    max-height: 320px;
    margin: 0;
    padding: 6px;
    overflow: auto;
    list-style: none;
  }

  button {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: var(--fs-body);
    text-align: left;
    cursor: pointer;
  }

  button.active {
    background: var(--panel);
    color: var(--accent);
  }

  small {
    color: var(--muted);
  }

  .empty {
    margin: 0;
    padding: 16px;
    color: var(--muted);
    font-size: var(--fs-body);
    text-align: center;
  }
</style>