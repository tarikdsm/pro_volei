import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { ArenaFocus } from './ArenaFocus';

function fixture() {
  const scene = new THREE.Scene();
  const stands = new THREE.Group();
  scene.add(stands);
  const camera = new THREE.PerspectiveCamera();
  const output = new THREE.WebGLRenderTarget(1, 1);
  let bound = output;
  const render = vi.fn<(world: THREE.Scene, camera: THREE.Camera) => void>();
  const info = { autoReset: true, reset: vi.fn() };
  const renderer = {
    domElement: { width: 3840, height: 2160 },
    getRenderTarget: () => bound,
    setRenderTarget: (next: THREE.WebGLRenderTarget) => {
      bound = next;
    },
    info,
    render,
  };
  const focus = new ArenaFocus(renderer as unknown as THREE.WebGLRenderer, scene, stands);
  return { scene, stands, camera, focus, output, renderer };
}

describe('profundidade da arquibancada', () => {
  it('isola a torcida, limita o buffer secundário e preserva a contagem dos dois passes', () => {
    const { focus, scene, stands, camera, renderer, output } = fixture();
    focus.setEnabled(true);
    expect(stands.parent).not.toBe(scene);
    const views: THREE.WebGLRenderTarget[] = [];
    renderer.render.mockImplementation(() => {
      views.push(renderer.getRenderTarget());
      expect(renderer.info.autoReset).toBe(false);
    });
    focus.render(camera);
    expect(views[0].width).toBe(1280);
    expect(views[0].height).toBe(720);
    expect(views[1]).toBe(output);
    expect(renderer.info.reset).toHaveBeenCalledOnce();
    expect(renderer.info.autoReset).toBe(true);
    const dispose = vi.spyOn(views[0], 'dispose');
    focus.setEnabled(true);
    focus.setEnabled(false);
    focus.setEnabled(false);
    expect(dispose).toHaveBeenCalledOnce();
    expect(stands.parent).toBe(scene);
    renderer.render.mockReset();
    focus.render(camera);
    expect(renderer.render).toHaveBeenCalledExactlyOnceWith(scene, camera);
  });
  it('devolve o alvo e as estatísticas mesmo em perda de contexto', () => {
    const { focus, camera, renderer, output } = fixture();
    focus.setEnabled(true);
    renderer.render.mockImplementation(() => {
      throw new Error('WebGL');
    });
    expect(() => focus.render(camera)).toThrow('WebGL');
    expect(renderer.info.autoReset).toBe(true);
    expect(renderer.getRenderTarget()).toBe(output);
  });
});
