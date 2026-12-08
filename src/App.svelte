<script lang="ts">
  import { onMount } from 'svelte';
  import Canvas from './components/Canvas.svelte';
  import HelpPanel from './components/HelpPanel.svelte';
  import PropertiesPanel from './components/PropertiesPanel.svelte';
  import StatusBar from './components/StatusBar.svelte';
  import Toolbar from './components/Toolbar.svelte';
  import { editor } from './lib/editor/controller.svelte';

  let helpOpen = $state(false);

  $effect(() => {
    document.documentElement.dataset.theme = editor.theme;
  });

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const target = event.target as HTMLElement | null;
      const editable =
        target?.isContentEditable ||
        (target ? ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) : false);

      if (event.key === 'Escape' && editor.searchOpen) {
        editor.closeSearch();
        return;
      }

      if (
        event.key === 'Tab' &&
        !mod &&
        !event.altKey &&
        !editable &&
        editor.selection &&
        !document.querySelector('.djs-popup, [role="dialog"]')
      ) {
        event.preventDefault();
        editor.quickAppendTask();
        return;
      }

      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 'f') {
        event.preventDefault();
        editor.openSearch();
      } else if (key === 's') {
        event.preventDefault();
        void editor.save();
      } else if (key === 'o') {
        event.preventDefault();
        void editor.open();
      }
    };
    window.addEventListener('keydown', onKeydown);
    return () => window.removeEventListener('keydown', onKeydown);
  });
</script>

<div class="app">
  <Toolbar onHelp={() => (helpOpen = true)} />
  <div class="workspace">
    <Canvas />
    <PropertiesPanel />
  </div>
  <StatusBar />
</div>

<HelpPanel bind:open={helpOpen} />