<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';

  let input = $state<HTMLInputElement>();

  $effect(() => {
    const open = editor.searchOpen;
    const token = editor.searchFocusToken;
    if (open && token && input) {
      input.focus();
      input.select();
    }
  });

  $effect(() => {
    const index = editor.searchIndex;
    if (!editor.searchOpen) return;
    document
      .querySelectorAll('.search-panel .results button')
      [index]?.scrollIntoView({ block: 'nearest' });
  });

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      editor.closeSearch();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      editor.moveSearchSelection(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      editor.moveSearchSelection(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      editor.advanceSearchSelection();
    }
  }

  function pick(index: number): void {
    editor.selectSearchResult(index);
    input?.focus();
  }
</script>

{#if editor.searchOpen}
  <div class="search-panel" role="dialog" aria-label="Поиск по диаграмме">
    <div class="search-row">
      <span class="icon" aria-hidden="true">⌕</span>
      <input
        bind:this={input}
        type="text"
        value={editor.searchQuery}
        oninput={(event) => editor.setSearchQuery(event.currentTarget.value)}
        onkeydown={onKeydown}
        placeholder="Имя, ID или тип элемента"
        aria-label="Поиск по диаграмме"
        autocomplete="off"
        spellcheck="false"
      />
      <button class="close" onclick={() => editor.closeSearch()} aria-label="Закрыть поиск">×</button>
    </div>

    {#if editor.searchQuery.trim()}
      {#if editor.searchResults.length}
        <ul class="results" role="listbox" aria-label="Результаты поиска">
          {#each editor.searchResults as entry, index (entry.id)}
            <li>
              <button
                type="button"
                role="option"
                aria-selected={index === editor.searchIndex}
                class:active={index === editor.searchIndex}
                onclick={() => pick(index)}
              >
                <span class="name">{entry.name || entry.id}</span>
                <span class="type">{entry.typeLabel}</span>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Ничего не найдено</p>
      {/if}
    {/if}

    {#if editor.searchQuery.trim() && editor.searchResults.length}
      <p class="counter">{editor.searchIndex + 1} из {editor.searchResults.length}</p>
    {/if}
    <p class="hint">↑↓ выбор · Enter перейти · Esc закрыть</p>
  </div>
{/if}

<style>
  .search-panel {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 7;
    width: min(340px, calc(100% - 28px));
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    box-shadow: 0 16px 40px var(--shadow);
    color: var(--text);
  }

  .search-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .icon {
    padding-left: 4px;
    color: var(--muted);
    font-size: 15px;
    line-height: 1;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 7px 6px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--text);
    font-size: var(--fs-body);
  }

  input::placeholder {
    color: var(--muted);
  }

  .close {
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 18px;
    line-height: 1;
  }

  .close:hover {
    background: var(--bg);
    color: var(--text);
  }

  .results {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 260px;
    margin: 6px 0 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }

  .results button {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    padding: 7px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--text);
    text-align: left;
  }

  .results button:hover,
  .results button.active {
    background: var(--accent-soft);
  }

  .name {
    overflow: hidden;
    font-size: 12.5px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .type {
    flex: 0 0 auto;
    color: var(--muted);
    font-size: 10.5px;
  }

  .empty {
    margin: 10px 8px 6px;
    color: var(--muted);
    font-size: 12px;
  }

  .counter {
    margin: 6px 0 0;
    color: var(--accent);
    font-size: 11.5px;
    text-align: right;
  }

  .hint {
    margin: 7px 8px 2px;
    color: var(--muted);
    font-size: 10.5px;
  }
</style>
