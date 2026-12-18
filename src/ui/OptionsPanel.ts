import type { AudioSettings } from '../core/audio/AudioSettings';
import type { Preferences } from '../platform/save/SaveSchema';

export function optionsPanel(
  preferences: Preferences,
  confirmReset: boolean,
  escapeHtml: (value: string) => string,
): string {
  function preferenceChoices(
    label: string,
    key: string,
    selected: string,
    values: readonly (readonly [string, string])[],
  ): string {
    return `<section class="option-section">
    <h2>${escapeHtml(label)}</h2>
    <div class="option-buttons">
      ${values
        .map(
          ([value, name]) =>
            `<button data-pref="${key}" data-value="${value}" class="${value === selected ? 'sel' : ''}" aria-pressed="${value === selected}">${escapeHtml(name)}</button>`,
        )
        .join('')}
    </div>
  </section>`;
  }

  function togglePreference(label: string, key: string, enabled: boolean): string {
    return `<button class="toggle-option ${enabled ? 'sel' : ''}" data-pref="${key}" data-value="${!enabled}" aria-pressed="${enabled}"><span>${escapeHtml(label)}</span><strong>${enabled ? 'LIGADO' : 'DESLIGADO'}</strong></button>`;
  }

  function audioSlider(label: string, channel: keyof AudioSettings, value: number): string {
    const percentage = Math.round(value * 100);
    return `<label class="audio-slider"><span>${escapeHtml(label)}</span><input type="range" min="0" max="100" step="1" value="${percentage}" data-audio="${channel}" aria-label="Volume ${escapeHtml(label)}"><output>${percentage}%</output></label>`;
  }

  return `
      <div class="panel options-panel">
        <h1 class="endtitle">OPÇÕES</h1>
        <p class="tagline">preferências aplicadas e salvas imediatamente</p>
        <div class="options-grid">
          ${preferenceChoices('COR', 'colorPreset', preferences.colorPreset, [
            ['default', 'Padrão'],
            ['protan-deutan', 'Protan/Deutan'],
            ['tritan', 'Tritan'],
          ])}
          ${preferenceChoices('CONTRASTE', 'highContrast', String(preferences.highContrast), [
            ['false', 'Padrão'],
            ['true', 'Alto'],
          ])}
          ${preferenceChoices('HUD', 'hudScale', String(preferences.hudScale), [
            ['0.85', '85%'],
            ['1', '100%'],
            ['1.15', '115%'],
          ])}
          ${preferenceChoices('TIMING HUMANO', 'timingAssist', preferences.timingAssist, [
            ['normal', 'Normal'],
            ['wide', 'Amplo'],
          ])}
          <section class="option-section toggles-section">
            <h2>ACESSIBILIDADE</h2>
            ${togglePreference('Movimento reduzido', 'reducedMotion', preferences.reducedMotion)}
            ${togglePreference('Tremor e câmera dinâmica', 'shakeEnabled', preferences.shakeEnabled)}
            ${togglePreference('Câmera lenta e replay', 'replayEnabled', preferences.replayEnabled)}
            ${togglePreference('Legendas de áudio', 'captionsEnabled', preferences.captionsEnabled)}
            ${togglePreference('Vibração', 'hapticsEnabled', preferences.hapticsEnabled)}
          </section>
          <section class="option-section audio-section">
            <h2>ÁUDIO</h2>
            ${audioSlider('Master', 'master', preferences.audio.master)}
            ${audioSlider('Efeitos', 'effects', preferences.audio.effects)}
            ${audioSlider('Torcida', 'crowd', preferences.audio.crowd)}
            ${audioSlider('Música', 'music', preferences.audio.music)}
          </section>
        </div>
        <div class="reset-progress">
          ${
            confirmReset
              ? `<p role="alert">Apagar Copa, estatísticas e recompensas? Suas opções serão preservadas.</p>
                 <div class="inline-confirm"><button id="btn-reset-confirm" class="danger-btn">CONFIRMAR RESET</button><button id="btn-reset-cancel" class="ghost-btn">CANCELAR</button></div>`
              : '<button id="btn-reset" class="danger-btn">RESETAR PROGRESSO</button>'
          }
        </div>
        <button id="btn-options-back" class="ghost-btn">VOLTAR</button>
        <p id="release-metadata" class="release-metadata" aria-label="Versão do jogo"></p>
      </div>`;
}
