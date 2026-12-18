const NAVIGATION_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

export function nextFocusIndex(length: number, current: number, key: string): number | null {
  if (!Number.isInteger(length) || length <= 0 || !NAVIGATION_KEYS.has(key)) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  return Math.max(0, Math.min(length - 1, current + direction));
}

/** Um único botão de saída fica fixo. As setas percorrem o texto do guia
 * também quando o dispositivo não produz eventos de rolagem do navegador. */
function scrollGuide(root: HTMLElement, key: string): boolean {
  const panel = root.querySelector<HTMLElement>('.guide-scroll');
  if (!panel) return false;
  const fraction =
    key === 'ArrowDown' || key === 'down' ? 1 : key === 'ArrowUp' || key === 'up' ? -1 : 0;
  if (fraction) panel.scrollTop += fraction * Math.min(90, panel.clientHeight / 3);
  else if (key === 'Home') panel.scrollTop = 0;
  else if (key === 'End') panel.scrollTop = panel.scrollHeight;
  else return false;
  return true;
}

export function bindMenuFocusNavigation(root: HTMLElement, onEscape: () => void): () => void {
  const listener = (event: KeyboardEvent): void => {
    if (getComputedStyle(root).display === 'none') return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) onEscape();
      return;
    }
    if (scrollGuide(root, event.key)) {
      event.preventDefault();
      return;
    }
    const controls = Array.from(
      root.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.offsetParent !== null);
    const current = controls.indexOf(document.activeElement as HTMLElement);
    // O gesto da partida não deve retomar a pausa ou reiniciar durante a rotação.
    if (event.code === 'Space' && root.querySelector('.pause-panel,#portrait-break')) {
      event.preventDefault();
      return;
    }
    if (document.activeElement?.classList.contains('guide-scroll') && event.code === 'Space')
      return;
    if (event.code === 'Space' || event.key === 'Enter') {
      if (current < 0 || event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat)
          (controls[current] ?? root.querySelector<HTMLElement>('.big-btn:enabled'))?.click();
      }
      return;
    }
    if (
      controls[current] instanceof HTMLInputElement &&
      ['ArrowLeft', 'ArrowRight'].includes(event.key)
    ) {
      event.stopPropagation(); // mantém o comportamento nativo do slider sem mover a atleta
      return;
    }
    const next = nextFocusIndex(controls.length, current, event.key);
    if (next === null) return;
    event.preventDefault();
    controls[next]?.focus();
  };
  document.addEventListener('keydown', listener);
  return () => document.removeEventListener('keydown', listener);
}

/** Navegação sem sintetizar teclas, para não vazar comandos do menu para o rally. */
export function navigatePad(
  root: HTMLElement,
  command: import('../core/input/GamepadInput').PadCommand,
  back: () => void,
): void {
  if (command === 'back' || command === 'pause') return back();
  if (scrollGuide(root, command)) return;
  const controls = Array.from(
    root.querySelectorAll<HTMLElement>('button:enabled, input:enabled'),
  ).filter((control) => control.offsetParent !== null);
  if (!controls.length) return;
  const current = controls.indexOf(document.activeElement as HTMLElement);
  const focused = controls[current];
  const primary = root.querySelector<HTMLElement>('.big-btn:enabled') ?? controls[0];
  if (command === 'confirm') {
    (focused ?? primary).click();
    return;
  }
  if (focused instanceof HTMLInputElement && (command === 'left' || command === 'right')) {
    if (command === 'left') focused.stepDown(5);
    else focused.stepUp(5);
    focused.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const delta = command === 'left' || command === 'up' ? -1 : 1;
  const next =
    current < 0 ? primary : controls[(current + delta + controls.length) % controls.length];
  next.focus();
}
