<script lang="ts">
  import { editor } from '../lib/editor/controller.svelte';
  import type { StructureNode } from '../lib/bpmn/structure';
</script>

{#if editor.structureOpen}
  <nav class="structure" aria-label="Структура процесса">
    <div class="head">
      <strong>Структура</strong>
      <button onclick={() => editor.toggleStructure()} aria-label="Закрыть структуру">×</button>
    </div>
    {#snippet branch(nodes: StructureNode[])}
      <ul>
        {#each nodes as node (node.id)}
          <li>
            <button
              onclick={() => editor.focusQualityIssue(node.id)}
              title={`${node.type}: ${node.id}`}
            >
              <span>{node.name}</span>
              <small>{node.type.replace('bpmn:', '')}</small>
            </button>
            {#if node.children.length}
              {@render branch(node.children)}
            {/if}
          </li>
        {/each}
      </ul>
    {/snippet}
    {@render branch(editor.structure)}
  </nav>
{/if}

<style>
  .structure {
    position: absolute;
    top: 56px;
    left: 14px;
    z-index: 7;
    width: 250px;
    max-height: min(60vh, 520px);
    overflow: auto;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--surface);
    box-shadow: 0 10px 28px var(--shadow);
    font-size: 12.5px;
  }

  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 2px 4px 8px;
  }

  .head button {
    padding: 0 5px;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: 17px;
    cursor: pointer;
  }

  ul {
    margin: 0;
    padding-left: 12px;
    list-style: none;
  }

  .structure > ul { padding-left: 0; }

  li button {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    padding: 4px 6px;
    border: 0;
    border-radius: 5px;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  li button:hover,
  li button:focus-visible {
    background: var(--accent-soft);
  }

  small {
    color: var(--muted);
    font-size: 10px;
  }

  @media (max-width: 760px) {
    .structure { display: none; }
  }
</style>
