import { COURT } from '../core/constants';
import type { Attempt, Outcome, PracticeReport } from '../game/mechanics/PracticeReport';
import './attackMap.css';

const scale = 18;
const shapes: Record<Outcome, string> = {
  point: '<circle r="5.2" fill="#6cffcc" stroke="#062d42" stroke-width="1.8" />',
  lost: '<path d="M-4 -4L4 4M4 -4L-4 4" fill="none" stroke="#ff8d81" stroke-width="3" stroke-linecap="round"/>',
  defended: '<path d="M0 -5L5 0 0 5 -5 0Z" fill="#092349" stroke="#ffd878" stroke-width="2.2"/>',
};
const outcomes = { point: 'Ponto direto', lost: 'Erro ou bloqueio', defended: 'Bola defendida' };

const keys = Object.keys(outcomes) as Outcome[];
const palette = { point: '#6cffcc', lost: '#ff8d81', defended: '#ffd878' };

function position(a: Attempt) {
  return {
    x: Math.max(13, Math.min(187, 100 + scale * a.z)),
    y: Math.max(13, Math.min(189, 181 - scale * a.x)),
  };
}

/** Agrupa alvos indistinguíveis na escala do desenho. Preserva as coordenadas
 * originais de cada batida para a inspeção individual. */
export function groupShots(attempts: readonly Attempt[]) {
  const groups: { x: number; y: number; shots: Attempt[] }[] = [];
  for (const shot of attempts) {
    const { x, y } = position(shot);
    const target = groups.find((g) => Math.hypot(g.x - x, g.y - y) < 22);
    if (target) target.shots.push(shot);
    else groups.push({ x, y, shots: [shot] });
  }
  return groups;
}

function markers(attempts: readonly Attempt[]): string {
  return groupShots(attempts)
    .map(({ x, y, shots }) => {
      const count = shots.length;
      let path = shapes[shots[0].outcome];
      if (count > 1) {
        path = '<circle r="10" fill="#061831"/>';
        let offset = 0;
        for (const key of keys) {
          const n = shots.filter((s) => s.outcome === key).length;
          if (!n) continue;
          const length = (100 * n) / count;
          path += `<circle r="10" fill="none" stroke="${palette[key]}" stroke-width="3.5" pathLength="100" stroke-dasharray="${length} 100" stroke-dashoffset="-${offset}" transform="rotate(-90)"/>`;
          offset += length;
        }
        path += `<text y="4" fill="white" text-anchor="middle">${count}</text>`;
      }
      return `<g data-count="${count}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})">${path}</g>`;
    })
    .join('');
}

/** Mesmo eixo lateral da câmera traseira. O mapa mostra os alvos no contato,
 * inclusive quando um bloqueio impede a bola de chegar ao destino. */
export function drawAttackMap(result: HTMLElement, report: PracticeReport): void {
  const shots = report.attempts;
  const legend = keys.map((key) => {
    const count = report.attempts.filter((shot) => shot.outcome === key).length;
    return `<li data-outcome="${key}"><svg aria-hidden="true" viewBox="-8 -8 16 16">${shapes[key]}</svg>${outcomes[key]}<strong>${count}</strong></li>`;
  });
  const line = 181 - COURT.attackLine * scale;
  result.insertAdjacentHTML(
    'afterbegin',
    `<section class="shot-chart">
    <svg class="attack-map" viewBox="0 0 200 206" role="img" aria-label="Alvos de ${shots.length} ataques vistos de trás da rede">
      <rect width="200" height="206" rx="5" fill="#064355"/>
      <path d="M19 19H181V181H19Z" fill="#183e63" stroke="#b6dcf1" stroke-width="1.5"/>
      <path d="M19 ${line}H181V181H19Z" fill="#7ca2c8" opacity=".19"/>
      <path d="M19 ${line}H181" stroke="#b6dcf1" stroke-width="1.25"/>
      <path d="M10 181H190" stroke="white" stroke-width="3"/>
      <text x="100" y="198" fill="white" text-anchor="middle">REDE</text>
      <g class="plot"></g>
    </svg>
    <div><h2>Seus alvos</h2><ul>${legend.join('')}</ul>
      <div class="inspect-shot">
        <button aria-label="Ataque anterior">‹</button>
        <output aria-live="polite"></output>
        <button aria-label="Próximo ataque">›</button>
      </div>
    </div>
  </section>`,
  );
  const plot = result.querySelector<SVGGElement>('.plot')!;
  const output = result.querySelector('output')!;
  const labels = result.querySelectorAll<HTMLElement>('[data-outcome]');
  let index = 0;
  const show = (delta: number) => {
    index = (index + delta + shots.length + 1) % (shots.length + 1);
    const a = shots[index - 1];
    for (const label of labels)
      label.classList.toggle('selected', label.dataset.outcome === a?.outcome);
    if (!a) {
      plot.innerHTML = markers(shots);
      output.textContent = 'Todos';
      output.setAttribute('aria-label', 'Todos os ataques');
      return;
    }
    const { x, y } = position(a);
    plot.innerHTML =
      `<path d="M${100 + scale * a.crossZ} 181L${x} ${y}" stroke="white" stroke-dasharray="4 3" fill="none"/>` +
      markers([a]);
    output.textContent = `${index}/${shots.length} · ${a.speed} km/h`;
    output.setAttribute(
      'aria-label',
      `Ataque ${index} de ${shots.length} · ${a.speed} km/h · ${outcomes[a.outcome]}`,
    );
  };
  const [prev, next] = result.querySelectorAll('button');
  prev.onclick = () => show(-1);
  next.onclick = () => show(1);
  show(0);
}
