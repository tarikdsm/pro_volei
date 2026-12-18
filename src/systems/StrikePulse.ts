import * as THREE from 'three';
import { clamp } from '../core/math3d';

/** Pulso concêntrico no plano do impacto, orientado pela velocidade real de saída. */
export class StrikePulse {
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { progress: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vDot;
      void main() { vDot = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float progress;
      varying vec2 vDot;
      void main() {
        float r = length(vDot);
        float d = abs(r-0.76);
        float wave = 0.82 * (1.0 - smoothstep(0.0,0.04,d)) + 0.31 * exp(-d * 11.0);
        float ray = pow(abs(cos(atan(vDot.y,vDot.x)*10.0)),18.);
        wave += ray * smoothstep(0.43,0.8,r) * (1.-smoothstep(0.8,1.0,r));
        gl_FragColor = vec4(1.,0.83,0.46,wave * (1.-progress));
      }`,
  });
  readonly mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
  private readonly normal = new THREE.Vector3(0, 0, 1);
  private readonly direction = new THREE.Vector3();
  private strength = 0;
  constructor() {
    this.mesh.visible = false;
    this.material.forceSinglePass = true;
  }

  trigger(origin: THREE.Vector3, velocity: THREE.Vector3): void {
    this.strength = clamp(velocity.length() / 20, 0.45, 1.2);
    this.direction.copy(velocity).normalize();
    this.mesh.quaternion.setFromUnitVectors(this.normal, this.direction);
    this.mesh.position.copy(origin);
    this.material.uniforms.progress.value = 0;
    this.mesh.visible = true;
    this.update(0);
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    const progress = Math.min(1, this.material.uniforms.progress.value + dt / 0.185);
    this.material.uniforms.progress.value = progress;
    this.mesh.scale.setScalar(0.23 + this.strength * (1 - Math.pow(1 - progress, 3)) * 1.03);
    if (progress >= 1) this.mesh.visible = false;
  }
}
