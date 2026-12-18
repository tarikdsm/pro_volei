import type { InputSink, ScreenAxis } from './InputFrame';

interface MouseSink extends InputSink {
  setCursor(cursor: ScreenAxis | null, atMs: number): void;
}

/** O mouse aponta para a quadra. O clique primário usa a mesma carga do botão de ação. */
export function bindMouse(
  surface: HTMLElement,
  sink: MouseSink,
  active: () => boolean,
  pause: () => void,
): () => void {
  let pointer: number | null = null;
  const canAim = (event: PointerEvent) =>
    event.pointerType === 'mouse' &&
    active() &&
    !(event.target instanceof Element && event.target.closest('button'));
  const aim = (event: PointerEvent) => {
    if (!canAim(event)) return;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    sink.setCursor(
      {
        right: ((event.clientX - rect.left) * 2) / rect.width - 1,
        up: 1 - ((event.clientY - rect.top) * 2) / rect.height,
      },
      performance.now(),
    );
  };
  const reset = () => {
    const id = pointer;
    pointer = null;
    if (id !== null && surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
  };
  const cancel = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    reset();
    sink.cancelAction('pointer-cancel', performance.now());
  };
  surface.addEventListener('pointermove', aim);
  surface.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') sink.setCursor(null, performance.now());
  });
  surface.addEventListener('pointerdown', (event) => {
    if (!canAim(event)) return;
    if (event.button === 2) {
      pause();
      return;
    }
    if (event.button !== 0 || pointer !== null) return;
    pointer = event.pointerId;
    surface.setPointerCapture(pointer);
    aim(event);
    sink.setAction('mouse', true, performance.now());
    event.preventDefault();
  });
  surface.addEventListener('pointerup', (event) => {
    if (event.pointerId !== pointer) return;
    reset();
    sink.setAction('mouse', false, performance.now());
  });
  surface.addEventListener('contextmenu', (event) => {
    if (active()) event.preventDefault();
  });
  surface.addEventListener('pointercancel', cancel);
  surface.addEventListener('lostpointercapture', cancel);
  window.addEventListener('blur', reset);
  return reset;
}
