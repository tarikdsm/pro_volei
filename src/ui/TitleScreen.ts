import { DIFFICULTIES, MATCH_FORMATS } from '../core/constants';
import './title.css';

const strokes = {
  play: 'M7 4L20 12 7 20Z',
  training: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l8-8m-3 0h3v3',
  cup: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-4 1h8',
  kit: 'M8 3 2 6l2 5 3-1v11h10V10l3 1 2-5-6-3a4 4 0 0 1-8 0Z',
  settings: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M8 4v4h4V4ZM14 10v4h4v-4ZM7 16v4h4v-4Z',
  pad: 'M10 5c-5-2-7 3-8 11 0 4 4 4 7-1h6c3 5 7 5 7 1-1-8-3-13-8-11ZM6 10h4M8 8v4m8-1h0m2-2h0',
};
function icon(key: keyof typeof strokes): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${strokes[key]}"/></svg>`;
}

const formatDetail = MATCH_FORMATS.map((f) =>
  f.sets === 1
    ? `1 × ${f.pointsPerSet}`
    : `${f.pointsPerSet} · ${f.pointsPerSet} · ${f.decidingPoints}`,
);
export function matchChoices(difficulty: number, format: number): string {
  return `<div class="opt-group">
      <div class="opt-heading" id="diff-label">Dificuldade</div>
      <div class="opts" role="group" aria-labelledby="diff-label" id="opt-diff">
        ${DIFFICULTIES.map((d, i) => `<button data-i="${i}" aria-pressed="${i === difficulty}" class="${i === difficulty ? 'sel' : ''}">${d.name}</button>`).join('')}
      </div>
    </div>
    <div class="opt-group">
      <div class="opt-heading" id="fmt-label">Partida</div>
      <div class="opts" role="group" aria-labelledby="fmt-label" id="opt-fmt">
        ${MATCH_FORMATS.map((f, i) => `<button data-i="${i}" aria-label="${f.name}" aria-pressed="${i === format}" class="${i === format ? 'sel' : ''}">${f.name.split(' ')[0]}<small>${formatDetail[i]}</small></button>`).join('')}
      </div>
    </div>`;
}

export function titleScreen(difficulty: number, format: number, touch: boolean): string {
  return `<div class="title-panel">
    <header>
      <div class="eyebrow"><i></i>VÔLEI DE QUADRA <b>6 × 6</b></div>
      <h1 class="logo">PRÓ <span>VOLEI</span></h1>
    </header>
    ${matchChoices(difficulty, format)}
    <div class="menu-actions">
      <button id="btn-start" class="big-btn">${icon('play')}JOGAR</button>
      <button id="btn-practice">${icon('training')}TREINO</button>
      <button id="btn-cup">${icon('cup')}COPA</button>
    </div>
    <nav class="menu-tools" aria-label="Ajustes e ajuda">
      <button id="btn-cosmetics">${icon('kit')}VISUAL</button>
      <button id="btn-options">${icon('settings')}OPÇÕES</button>
      <button id="btn-controls">${icon('pad')}COMANDOS</button>
    </nav>
    <div class="device-strip">
      <span class="natural">${touch ? 'Gire para jogar na horizontal' : '<kbd>← ↑ ↓ →</kbd> Direção <kbd>Espaço</kbd> Ação <kbd>Esc</kbd> Pausa'}</span>
      <span class="ps"><kbd>DualSense</kbd> Direção <kbd>× / R2</kbd> Ação <kbd>Options</kbd> Pausa</span>
      <span class="xbox"><kbd>Controle</kbd> Direção <kbd>A / RT</kbd> Ação <kbd>Menu</kbd> Pausa</span>
    </div>
  </div>`;
}

export function controlGuide(): string {
  return `<div class="panel controls-panel">
    <div class="guide-heading">
      <h1 class="endtitle" id="guide-title">COMANDOS</h1>
      <button id="btn-controls-back" class="big-btn">VOLTAR</button>
    </div>
    <div class="guide-scroll" role="region" aria-labelledby="guide-title" tabindex="0">
      <table>
        <thead><tr><th>Dispositivo</th><th>Direção</th><th>Ação</th><th>Pausa</th></tr></thead>
        <tbody>
          <tr><th>Teclado</th><td>Setas</td><td>Espaço</td><td>Esc</td></tr>
          <tr><th>Mouse</th><td>Aponte na quadra</td><td>Esquerdo</td><td>Direito</td></tr>
          <tr><th>PS5</th><td>Analógico esquerdo ou cruzeta</td><td>× ou R2</td><td>Options</td></tr>
          <tr><th>Xbox</th><td>Analógico esquerdo ou cruzeta</td><td>A ou RT</td><td>Menu</td></tr>
          <tr><th>Toque</th><td>Lado direito</td><td>Lado esquerdo</td><td>Ⅱ ou gire a tela</td></tr>
        </tbody>
      </table>
      <p>Para ativar um controle conectado, mova o analógico ou aperte um botão.</p>
      <ol>
        <li><b>Saque</b> Mire o círculo, segure a ação e solte na faixa verde.</li>
        <li><b>Passe</b> Corra até a marca. Quando vir a linha, aponte para a colega. Soltar mantém a escolha. A ação melhora a precisão e ajuda contra uma cortada forte.</li>
        <li><b>Levantamento</b> Aponte à esquerda, para a frente ou à direita. Se a levantadora estiver na rede, o meio chama o ataque do fundo. Toque para levantar alto ou segure para acelerar.</li>
        <li><b>Cortada</b> Segure a ação na faixa verde. No ar, desvie das mãos marcadas. Na borda amarela, uma pancada pode desviar nos dedos e sair. Um toque curto com direção coloca a bola. Sem direção, faz uma largada.</li>
        <li><b>Bloqueio</b> Acompanhe a atacante junto à rede e segure a ação para fechar o ângulo.</li>
      </ol>
    </div>
  </div>`;
}
