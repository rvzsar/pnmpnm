<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { editor, type Theme } from '../lib/editor/controller.svelte';
  import type { OverviewShape, OverviewPoint } from '../lib/overview/types';

  const COLORS: Record<Theme, { background: string; shape: string; event: string; gateway: string; edge: string; selection: string; label: string }> = {
    light: {
      background: '#ffffff', shape: '#64748b', event: '#b45309', gateway: '#7c3aed',
      edge: '#94a3b8', selection: '#2563eb', label: '#0f172a'
    },
    dark: {
      background: '#282a36', shape: '#6272a4', event: '#50fa7b', gateway: '#ff79c6',
      edge: '#8be9fd', selection: '#f1fa8c', label: '#f8f8f2'
    }
  };

  let canvas = $state<HTMLCanvasElement>();
  let view = { x: 0, y: 0, scale: 1 };
  let width = 0;
  let height = 0;
  let frame = 0;
  let observer: ResizeObserver | null = null;
  let dragging = $state(false);
  let moved = false;
  let last = { x: 0, y: 0 };
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;

  $effect(() => {
    const theme = editor.theme;
    const overview = editor.overview;
    const selected = editor.selection?.id;
    void theme;
    void overview;
    void selected;
    scheduleDraw();
  });

  $effect(() => {
    const token = editor.overviewFocusToken;
    if (!token) return;
    focus(editor.overviewFocusId);
  });

  onMount(() => {
    editor.setOverviewControls({
      zoomIn: () => zoomAtCenter(1.2),
      zoomOut: () => zoomAtCenter(1 / 1.2),
      fit,
      focus,
      toPng
    });
    const element = canvas?.parentElement;
    if (element && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        resize();
        fit();
      });
      observer.observe(element);
    }
    resize();
    fit();
  });

  onDestroy(() => {
    observer?.disconnect();
    if (frame) cancelAnimationFrame(frame);
    editor.setOverviewControls(null);
  });

  function resize(): void {
    if (!canvas) return;
    const rect = canvas.parentElement?.getBoundingClientRect();
    if (!rect) return;
    width = rect.width;
    height = rect.height;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    scheduleDraw();
  }

  function fit(): void {
    const bounds = editor.overview?.bounds;
    if (!bounds || !width || !height) return;
    const scale = Math.max(
      0.02,
      Math.min(width / Math.max(1, bounds.width), height / Math.max(1, bounds.height)) * 0.9
    );
    view = {
      scale,
      x: width / 2 - (bounds.x + bounds.width / 2) * scale,
      y: height / 2 - (bounds.y + bounds.height / 2) * scale
    };
    editor.setOverviewZoom(scale);
    scheduleDraw();
  }

  function zoomAt(px: number, py: number, factor: number): void {
    const next = Math.min(4, Math.max(0.02, view.scale * factor));
    const ratio = next / view.scale;
    view = { scale: next, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio };
    editor.setOverviewZoom(next);
    scheduleDraw();
  }

  function zoomAtCenter(factor: number): void {
    zoomAt(width / 2, height / 2, factor);
  }

  function focus(id: string): void {
    const shape = editor.overview?.shapes.find((item) => item.elementId === id);
    if (!shape) return;
    view = {
      ...view,
      x: width / 2 - (shape.x + shape.width / 2) * view.scale,
      y: height / 2 - (shape.y + shape.height / 2) * view.scale
    };
    scheduleDraw();
  }

  function toPng(): string | null {
    if (!canvas || !width || !height) return null;
    const saved = { ...view };
    const bounds = editor.overview?.bounds;
    if (bounds && bounds.width && bounds.height) {
      const scale = Math.min(width / bounds.width, height / bounds.height) * 0.95;
      view = {
        scale,
        x: width / 2 - (bounds.x + bounds.width / 2) * scale,
        y: height / 2 - (bounds.y + bounds.height / 2) * scale
      };
    }
    draw();
    const url = canvas.toDataURL('image/png');
    view = saved;
    draw();
    return url;
  }

  function scheduleDraw(): void {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }

  function draw(): void {
    if (!canvas) return;
    const context = canvas.getContext('2d');
    const overview = editor.overview;
    if (!context || !overview) return;
    const dpr = window.devicePixelRatio || 1;
    const colors = COLORS[editor.theme];
    const selected = editor.selection?.id;

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = colors.background;
    context.fillRect(0, 0, width, height);
    context.save();
    context.translate(view.x, view.y);
    context.scale(view.scale, view.scale);

    context.strokeStyle = colors.edge;
    context.lineWidth = 1.2 / view.scale;
    for (const edge of overview.edges) {
      const points = edge.points;
      context.beginPath();
      points.forEach((point, index) => {
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      context.stroke();
      drawArrow(context, points, colors.edge);
    }

    for (const shape of overview.shapes) {
      const active = shape.elementId === selected;
      context.fillStyle = isEvent(shape) ? colors.event : isGateway(shape) ? colors.gateway : colors.shape;
      context.strokeStyle = active ? colors.selection : colors.background;
      context.lineWidth = (active ? 2.5 : 1) / view.scale;
      drawShape(context, shape);
    }

    if (view.scale >= 0.35) {
      context.fillStyle = colors.label;
      context.font = `${12 / view.scale}px system-ui, sans-serif`;
      context.textAlign = 'center';
      for (const shape of overview.shapes) {
        if (shape.name) context.fillText(shape.name, shape.x + shape.width / 2, shape.y - 4 / view.scale);
      }
    }
    context.restore();
  }

  function isEvent(shape: OverviewShape): boolean {
    return shape.type.includes('Event');
  }

  function isGateway(shape: OverviewShape): boolean {
    return shape.type.includes('Gateway');
  }

  function drawShape(context: CanvasRenderingContext2D, shape: OverviewShape): void {
    const { x, y, width: w, height: h } = shape;
    context.beginPath();
    if (isEvent(shape)) {
      context.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    } else if (isGateway(shape)) {
      context.moveTo(x + w / 2, y);
      context.lineTo(x + w, y + h / 2);
      context.lineTo(x + w / 2, y + h);
      context.lineTo(x, y + h / 2);
      context.closePath();
    } else {
      context.rect(x, y, w, h);
    }
    context.fill();
    context.stroke();
  }

  function drawArrow(context: CanvasRenderingContext2D, points: OverviewPoint[], color: string): void {
    if (points.length < 2) return;
    const end = points[points.length - 1];
    const before = points[points.length - 2];
    const angle = Math.atan2(end.y - before.y, end.x - before.x);
    const size = 7 / view.scale;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(end.x, end.y);
    context.lineTo(end.x - size * Math.cos(angle - 0.5), end.y - size * Math.sin(angle - 0.5));
    context.lineTo(end.x - size * Math.cos(angle + 0.5), end.y - size * Math.sin(angle + 0.5));
    context.closePath();
    context.fill();
  }

  function toDiagram(event: PointerEvent | WheelEvent): OverviewPoint {
    const rect = canvas!.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - view.x) / view.scale,
      y: (event.clientY - rect.top - view.y) / view.scale
    };
  }

  function hitTest(point: OverviewPoint): string | null {
    const overview = editor.overview;
    if (!overview) return null;
    for (let index = overview.shapes.length - 1; index >= 0; index -= 1) {
      const shape = overview.shapes[index];
      if (
        point.x >= shape.x && point.x <= shape.x + shape.width &&
        point.y >= shape.y && point.y <= shape.y + shape.height
      ) {
        return shape.elementId;
      }
    }
    const limit = 6 / view.scale;
    for (const edge of overview.edges) {
      for (let index = 1; index < edge.points.length; index += 1) {
        if (distanceToSegment(point, edge.points[index - 1], edge.points[index]) <= limit) {
          return edge.elementId;
        }
      }
    }
    return null;
  }

  function distanceToSegment(point: OverviewPoint, a: OverviewPoint, b: OverviewPoint): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0;
    return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
  }

  function pointerDistance(): number {
    const [first, second] = [...pointers.values()];
    return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
  }

  function pointerCenter(): { x: number; y: number } {
    const values = [...pointers.values()];
    const count = values.length || 1;
    return {
      x: values.reduce((sum, point) => sum + point.x, 0) / count,
      y: values.reduce((sum, point) => sum + point.y, 0) / count
    };
  }

  function onPointerDown(event: PointerEvent): void {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas?.setPointerCapture(event.pointerId);
    if (pointers.size === 1) {
      dragging = true;
      moved = false;
      last = { x: event.clientX, y: event.clientY };
      return;
    }
    dragging = false;
    moved = true;
    pinchDistance = pointerDistance();
  }

  function onPointerMove(event: PointerEvent): void {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2) {
      const distance = pointerDistance();
      if (pinchDistance && distance && canvas) {
        const center = pointerCenter();
        const rect = canvas.getBoundingClientRect();
        zoomAt(center.x - rect.left, center.y - rect.top, distance / pinchDistance);
      }
      pinchDistance = distance;
      return;
    }

    if (!dragging) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    last = { x: event.clientX, y: event.clientY };
    view = { ...view, x: view.x + dx, y: view.y + dy };
    scheduleDraw();
  }

  function onPointerUp(event: PointerEvent): void {
    if (!pointers.delete(event.pointerId)) return;
    canvas?.releasePointerCapture(event.pointerId);
    if (pointers.size < 2) pinchDistance = 0;
    if (pointers.size || !dragging) return;
    dragging = false;
    if (moved) return;
    const id = hitTest(toDiagram(event));
    if (id) editor.selectOverviewElement(id);
    else editor.clearOverviewSelection();
  }

  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    const rect = canvas!.getBoundingClientRect();
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, Math.exp(-event.deltaY * 0.001));
  }

  function onKeydown(event: KeyboardEvent): void {
    const step = 80;
    if (event.key === 'ArrowLeft') view = { ...view, x: view.x + step };
    else if (event.key === 'ArrowRight') view = { ...view, x: view.x - step };
    else if (event.key === 'ArrowUp') view = { ...view, y: view.y + step };
    else if (event.key === 'ArrowDown') view = { ...view, y: view.y - step };
    else return;
    event.preventDefault();
    scheduleDraw();
  }
</script>

<canvas
  bind:this={canvas}
  class="overview-canvas"
  class:dragging
  tabindex="0"
  aria-label="Быстрый просмотр больших схем: перетаскивайте, масштабируйте колесом, стрелки перемещают вид"
  onpointerdown={onPointerDown}
  onpointermove={onPointerMove}
  onpointerup={onPointerUp}
  onwheel={onWheel}
  onkeydown={onKeydown}
></canvas>

<div class="overview-hint">Перетащите, чтобы перемещаться · колесо или щипок — масштаб</div>

<style>
  .overview-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    cursor: grab;
    touch-action: none;
  }

  .overview-hint {
    position: absolute;
    left: 14px;
    bottom: 14px;
    z-index: 5;
    padding: 5px 9px;
    border-radius: 999px;
    background: var(--panel);
    color: var(--muted);
    font-size: 11.5px;
    pointer-events: none;
  }

  .overview-canvas.dragging {
    cursor: grabbing;
  }

  .overview-canvas:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
</style>
