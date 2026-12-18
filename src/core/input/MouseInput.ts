import type { InputSink, ScreenAxis } from './InputFrame';

interface MouseSink extends InputSink {
  setCursor(cursor: ScreenAxis | null, atMs: number): void;
}

/** O mouse aponta para a quadra. O clique primário usa a mesma carga do botão de ação. */
export function bindMouse(
  canvas: HTMLCanvasElement,
  sink: MouseSink,
  active: () => boolean,
  pause: () => void,
): () => void {
  let pointer: number | null = null;
  const aim = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !active()) return;
    const rect = canvas.getBoundingClientRect();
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
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  };
  const cancel = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    reset();
    sink.cancelAction('pointer-cancel', performance.now());
  };
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') sink.setCursor(null, performance.now());
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || !active()) return;
    if (event.button === 2) {
      pause();
      return;
    }
    if (event.button !== 0 || pointer !== null) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
    sink.setAction('mouse', true, performance.now());
    event.preventDefault();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId !== pointer) return;
    reset();
    sink.setAction('mouse', false, performance.now());
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  window.addEventListener('blur', reset);
  return reset;
}
