import * as THREE from 'three';

/**
 * Só a arquibancada recebe o desfoque de fundo. A bola e a rede ficam no passe
 * principal, com o MSAA do canvas, mesmo ao cruzar a silhueta de alguém na torcida.
 */
export class ArenaFocus {
  private readonly gallery = new THREE.Scene();
  private readonly lens = new THREE.Vector2();
  private target?: THREE.WebGLRenderTarget;
  private readonly plane = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      uniforms: { image: { value: null }, stepUV: { value: this.lens } },
      vertexShader: `varying vec2 v;
      void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }`,
      fragmentShader: `uniform sampler2D image;
      uniform vec2 stepUV;
      varying vec2 v;
      void main(){
        vec3 c=texture2D(image,v).rgb*0.2;
        for(int i=0;i<8;i++){
          float a=0.785398*float(i);
          c+=texture2D(image,v+vec2(cos(a),sin(a))*stepUV).rgb*0.1;
        }
        c=vec3(.003,.007,.018)+c*vec3(.83,.88,.94);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly stands: THREE.Group,
  ) {
    this.gallery.add(new THREE.HemisphereLight(0xcce3ff, 0x5e7396, 1.35));
    const key = new THREE.DirectionalLight(0x9dc8fa, 1.25);
    key.position.set(-10, 19, -8);
    this.gallery.add(key);
    this.plane.frustumCulled = false;
    this.plane.renderOrder = -100;
  }

  setEnabled(enabled: boolean): void {
    if (enabled === !!this.target) return;
    if (enabled) {
      this.target = new THREE.WebGLRenderTarget(1, 1);
      this.target.texture.colorSpace = THREE.SRGBColorSpace;
      this.plane.material.uniforms.image.value = this.target.texture;
      this.gallery.add(this.stands);
      this.scene.add(this.plane);
    } else {
      this.plane.removeFromParent();
      this.scene.add(this.stands);
      this.plane.material.uniforms.image.value = null;
      this.target?.dispose();
      this.target = undefined;
    }
  }

  render(camera: THREE.Camera): void {
    const { renderer, scene, target } = this;
    if (!target) {
      renderer.render(scene, camera);
      return;
    }
    const { width, height } = renderer.domElement;
    const scale = Math.min(0.68, 1280 / width, 850 / height);
    target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    const radius = THREE.MathUtils.clamp(1.95 - camera.position.y * 0.14, 0.68, 1.8);
    this.lens.set(radius / target.width, radius / target.height);
    const info = renderer.info;
    const original = info.autoReset;
    const output = renderer.getRenderTarget();
    // Inclui a torcida e a composição nas estatísticas exibidas pelo medidor de desempenho.
    info.autoReset = false;
    info.reset();
    try {
      this.gallery.background = scene.background;
      renderer.setRenderTarget(target);
      renderer.render(this.gallery, camera);
      renderer.setRenderTarget(output);
      renderer.render(scene, camera);
    } finally {
      if (renderer.getRenderTarget() !== output) renderer.setRenderTarget(output);
      info.autoReset = original;
    }
  }
}
