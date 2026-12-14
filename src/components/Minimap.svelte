<script lang="ts">
  import { editor, type MinimapSnapshot, type Theme } from '../lib/editor/controller.svelte';
  import {
    fitBounds,
    mapRect,
    toDiagram,
    toMinimap
  } from '../lib/minimap/geometry';

  const WIDTH = 180;
  const HEIGHT = 120;
  const PADDING = 10;

  const COLORS: Record<
    Theme,
    {
      background: string;
      shape: string;
      event: string;
      gateway: string;
      edge: string;
      viewport: string;
      viewportFill: string;
    }
  > = {
    light: {
      background: '#ffffff',
      shape: '#64748b',
      event: '#b45309',
      gateway: '#7c3aed',
      edge: '#7c8798',
      viewport: '#2563eb',
      viewportFill: 'rgba(37, 99, 235, 0.12)'
    },
    dark: {
      background: '#282a36',
      shape: '#6272a4',
      event: '#50fa7b',
      gateway: '#ff79c6',
      edge: '#8be9fd',
      viewport: '#f1fa8c',
      viewportFill: 'rgba(241, 250, 140, 0.14)'
    }
  };

  let canvas = $state<HTMLCanvasElement>();
  let frame = 0;
  let base: HTMLCanvasElement | null = null;
  let baseKey = '';

  $effect(() => {
    const theme = editor.theme;
    // Track diagram changes and panning, but rebuild the snapshot after the
    // current paint so a large registry scan never blocks the Svelte flush.
    void editor.diagramVersion;
    void editor.viewport;
    if (!canvas) return;

    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw(editor.getMinimapSnapshot(), theme);
    });

    return () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
  });

  function draw(snapshot: MinimapSnapshot, theme: Theme): void {
    if (!canvas) return;

    const colors = COLORS[theme];
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(WIDTH * dpr);
    const pixelHeight = Math.round(HEIGHT * dpr);

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    const context = canvas.getContext('2d');
    if (!context) return;

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bounds = snapshot.bounds ?? snapshot.viewbox;
    if (!bounds.width || !bounds.height) {
      context.clearRect(0, 0, WIDTH, HEIGHT);
      return;
    }

    const transform = fitBounds(bounds, WIDTH, HEIGHT, PADDING);
    const key = [
      snapshot.version,
      theme,
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      WIDTH,
      HEIGHT,
      dpr
    ].join('|');

    if (!base) base = document.createElement('canvas');

    if (baseKey !== key) {
      base.width = pixelWidth;
      base.height = pixelHeight;
      const baseContext = base.getContext('2d');
      if (!baseContext) return;

      baseContext.setTransform(dpr, 0, 0, dpr, 0, 0);
      baseContext.fillStyle = colors.background;
      baseContext.fillRect(0, 0, WIDTH, HEIGHT);

      baseContext.strokeStyle = colors.edge;
      baseContext.lineWidth = 0.75;
      for (const edge of snapshot.edges) {
        baseContext.beginPath();
        edge.points.forEach((point, index) => {
          const mapped = toMinimap(point, transform);
          if (index === 0) baseContext.moveTo(mapped.x, mapped.y);
          else baseContext.lineTo(mapped.x, mapped.y);
        });
        baseContext.stroke();
      }

      for (const shape of snapshot.shapes) {
        const rect = mapRect(shape, transform);
        if (shape.kind === 'event') {
          baseContext.fillStyle = colors.event;
          baseContext.beginPath();
          baseContext.arc(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
            Math.max(1, Math.min(rect.width, rect.height) / 2),
            0,
            Math.PI * 2
          );
          baseContext.fill();
        } else {
          baseContext.fillStyle = shape.kind === 'gateway' ? colors.gateway : colors.shape;
          baseContext.fillRect(rect.x, rect.y, Math.max(1, rect.width), Math.max(1, rect.height));
        }
      }

      baseKey = key;
    }

    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(base, 0, 0);
    context.restore();
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const raw = mapRect(snapshot.viewbox, transform);
    const width = Math.min(raw.width, WIDTH);
    const height = Math.min(raw.height, HEIGHT);
    const viewport = {
      x: Math.max(0, Math.min(raw.x, WIDTH - width)),
      y: Math.max(0, Math.min(raw.y, HEIGHT - height)),
      width,
      height
    };

    context.fillStyle = colors.viewportFill;
    context.fillRect(viewport.x, viewport.y, viewport.width, viewport.height);
    context.strokeStyle = colors.viewport;
    context.lineWidth = 1.5;
    context.strokeRect(
      viewport.x + 0.75,
      viewport.y + 0.75,
      Math.max(0, viewport.width - 1.5),
      Math.max(0, viewport.height - 1.5)
    );
  }

  function navigate(event: MouseEvent): void {
    if (!canvas) return;
    // Keyboard-activated clicks have no coordinates; arrow keys handle those.
    if (event.detail === 0) return;

    const snapshot = editor.getMinimapSnapshot();
    const bounds = snapshot.bounds ?? snapshot.viewbox;
    if (!bounds.width || !bounds.height) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const point = {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT
    };

    editor.centerViewportAt(toDiagram(point, fitBounds(bounds, WIDTH, HEIGHT, PADDING)));
  }

  function navigateWithKeys(event: KeyboardEvent): void {
    const viewport = editor.viewport;
    if (!viewport.width || !viewport.height) return;

    const step = 0.25;
    let dx = 0;
    let dy = 0;

    if (event.key === 'ArrowLeft') dx = -viewport.width * step;
    else if (event.key === 'ArrowRight') dx = viewport.width * step;
    else if (event.key === 'ArrowUp') dy = -viewport.height * step;
    else if (event.key === 'ArrowDown') dy = viewport.height * step;
    else return;

    event.preventDefault();
    editor.centerViewportAt({
      x: viewport.x + viewport.width / 2 + dx,
      y: viewport.y + viewport.height / 2 + dy
    });
  }
</script>

<div class="minimap">
  <canvas bind:this={canvas} class="minimap-canvas" aria-hidden="true"></canvas>
  <button
    type="button"
    class="minimap-hit"
    aria-label="Миникарта: клик или стрелки перемещают область просмотра"
    onclick={navigate}
    onkeydown={navigateWithKeys}
  ></button>
</div>

<style>
  .minimap {
    position: absolute;
    right: 14px;
    bottom: 14px;
    z-index: 4;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 8px 20px var(--shadow);
  }

  .minimap-canvas {
    display: block;
    width: 180px;
    height: 120px;
    border-radius: 5px;
  }

  .minimap-hit {
    position: absolute;
    top: 4px;
    left: 4px;
    width: 180px;
    height: 120px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    cursor: crosshair;
  }

  .minimap-hit:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--accent);
  }

  @media (max-width: 760px) {
    .minimap {
      display: none;
    }
  }
</style>
