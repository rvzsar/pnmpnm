<script lang="ts">
  import { onMount } from 'svelte';
  import Canvas from './components/Canvas.svelte';
  import HelpPanel from './components/HelpPanel.svelte';
  import PropertiesPanel from './components/PropertiesPanel.svelte';
  import StatusBar from './components/StatusBar.svelte';
  import Toolbar from './components/Toolbar.svelte';
  import { editor } from './lib/editor/controller.svelte';

  let helpOpen = $state(false);

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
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