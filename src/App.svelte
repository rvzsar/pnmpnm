<script lang="ts">
  import { onMount } from 'svelte';
  import Canvas from './components/Canvas.svelte';
  import HelpPanel from './components/HelpPanel.svelte';
  import PropertiesPanel from './components/PropertiesPanel.svelte';
  import StatusBar from './components/StatusBar.svelte';
  import Toolbar from './components/Toolbar.svelte';
  import CommandPalette from './components/CommandPalette.svelte';
  import SnapshotHistory from './components/SnapshotHistory.svelte';
  import CanvasMenu from './components/CanvasMenu.svelte';
  import DiffDialog from './components/DiffDialog.svelte';
  import { editor } from './lib/editor/controller.svelte';

  let helpOpen = $state(false);

  $effect(() => {
    document.documentElement.dataset.theme = editor.theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', editor.theme === 'dark' ? '#282a36' : '#0b1220');
  });

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const mod = event.ctrlKey || event.metaKey;
      const target = event.target as HTMLElement | null;
      const editable =
        target?.isContentEditable ||
        (target ? ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) : false);

      if (event.key === 'Escape' && editor.canvasMenuOpen) {
        editor.closeCanvasMenu();
        return;
      }

      if (event.key === 'Escape' && editor.inspectorOpen && !editor.searchOpen) {
        editor.toggleInspector();
        return;
      }

      if (
        event.key === '/' &&
        !mod &&
        !editable &&
        (target === document.body || target?.closest('.djs-container'))
      ) {
        event.preventDefault();
        editor.toggleCanvasMenu();
        return;
      }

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
        (target === document.body || target?.closest('.djs-container')) &&
        !document.querySelector('.djs-popup, [role="dialog"]')
      ) {
        event.preventDefault();
        editor.quickAppendTask();
        return;
      }

      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        editor.toggleCommands();
      } else if (key === 'f') {
        event.preventDefault();
        editor.openSearch();
      } else if (key === 's') {
        event.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        if (active?.closest('.panel')) active.blur();
        void editor.save();
      } else if (key === 'o') {
        event.preventDefault();
        void editor.open();
      }
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!editor.dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('keydown', onKeydown);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKeydown);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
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
<CommandPalette />
<SnapshotHistory />
<CanvasMenu />
<DiffDialog />