import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Xoshiro128StarStar } from '../core/random';

/** O anel superior e os refletores distantes são pré-iluminados numa faixa panorâmica.
 * As primeiras fileiras continuam em 3D com a torcida instanciada. */
function panorama(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2048);
  const h = (canvas.height = 896);
  const c = canvas.getContext('2d')!;
  const rng = new Xoshiro128StarStar(0x50564f4c);
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#04091a');
  bg.addColorStop(0.54, '#10294e');
  bg.addColorStop(1, '#041224');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    halo.addColorStop(0, color);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = halo;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  const tones = ['#214169', '#15315c', '#654354', '#243a62', '#29558d', '#50629e', '#3172a7'];
  for (let row = 0; row < 24; row++) {
    const y = 352 + 23 * row;
    c.fillStyle = row % 2 ? '#091530' : '#0b172d';
    c.fillRect(0, y, w, 14);
    for (let x = 0; x < w; x += 16) {
      if (x % 256 < 27) {
        c.fillStyle = '#214376';
        c.fillRect(x, y + 9, 17, 5);
        continue;
      }
      const cx = x + rng.range(-4, 4);
      const cy = y + rng.range(-7, 1);
      c.fillStyle = rng.pick(tones);
      c.beginPath();
      c.ellipse(cx, cy + 4, 7, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rng.pick(['#505578', '#876964', '#21223c', '#315696']);
      c.beginPath();
      c.arc(cx, cy - 7, 4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#060b19';
      c.fillRect(cx - 3, cy - 11, 6, 3);
      if (rng.chance(0.034)) {
        glow(cx, cy, 12, 11, '#5fe8ff');
        c.fillStyle = '#e0fcff';
        c.fillRect(cx - 1, cy, 3, 3);
      }
    }
  }
  // Treliças de aço nos dois níveis, com diagonais recortadas contra a luz.
  for (const y of [178, 344, 602]) {
    c.fillStyle = '#020c20';
    c.fillRect(0, y, w, 12);
    c.fillRect(0, y - 44, w, 5);
    c.beginPath();
    for (let i = 0; i <= w; i += 32) c.lineTo(i, y - 42 * (i % 64 ? 1 : 0));
    c.strokeStyle = '#09132a';
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = '#246a9d';
    c.fillRect(0, y + 9, w, 2);
  }
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  for (const y of [364, 634]) {
    c.fillStyle = '#062451';
    c.fillRect(0, y, w, 38);
    c.fillStyle = '#36d6ff';
    c.fillRect(0, y, w, 3);
    c.fillStyle = '#0a81ee';
    c.fillRect(0, y + 36, w, 3);
    for (let x = 0; x < w; x += 256) {
      c.fillStyle = x % 512 ? '#ffd849' : '#bbf5ff';
      c.font = 'italic 900 22px Arial';
      c.fillText(x % 512 ? 'PRÓ VOLEI' : '◆   BRASIL   ◆', x + 128, y + 21);
    }
  }
  c.fillStyle = 'rgba(3,10,29,0.42)';
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighter';
  for (const y of [305, 578]) {
    for (let i = 0; i < 8; i++) {
      const x = 128 + i * 256;
      glow(x, y, 258, 169, '#002f76');
      glow(x, y, 198, 52, '#165599');
      glow(x, y, 159, 6, '#468ccb');
      for (let lamp = -3; lamp <= 3; lamp++) {
        const lx = x + lamp * 17;
        glow(lx, y, 26, 35, '#497699');
        c.fillStyle = i % 3 === 1 ? '#fff3c9' : '#e6fcff';
        c.fillRect(lx - 6, y - 13, 12, 10);
        c.fillRect(lx - 6, y + 3, 12, 10);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Painéis de LED com margens inteiras nas emendas e contraste constante sob luz da quadra. */
function ledBand(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 96;
  const c = canvas.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 2048, 0);
  g.addColorStop(0, '#0e45ad');
  g.addColorStop(0.49, '#051639');
  g.addColorStop(1, '#1154d8');
  c.fillStyle = g;
  c.fillRect(0, 0, 2048, 96);
  c.fillStyle = '#52e6ff';
  c.fillRect(0, 0, 2048, 3);
  c.fillRect(0, 92, 2048, 3);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'italic 900 58px Arial';
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i % 2 ? '#bcedff' : '#fff';
    c.fillText(i % 2 ? 'BRASIL' : 'PRÓ VOLEI', i * 512 + 257, 51);
    for (let stroke = 0; stroke < 3; stroke++) {
      c.save();
      c.translate(474 + i * 512 + stroke * 18, 48);
      c.transform(1, 0, -0.38, 1, 0, 0);
      c.fillStyle = stroke === 2 ? '#ffdf37' : '#35e6f9';
      c.fillRect(0, -23, 11, 46);
      c.restore();
    }
  }
  c.fillStyle = '#00092940';
  for (let i = 0; i < 96; i += 3) c.fillRect(0, i, 2048, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function perimeter(
  x: number,
  z: number,
  height: number,
  centerY: number,
  texture: THREE.Texture,
): THREE.Mesh {
  const panels: THREE.PlaneGeometry[] = [];
  for (const side of [-1, 1]) {
    panels.push(
      new THREE.PlaneGeometry(x * 2, height)
        .rotateY(side > 0 ? Math.PI : 0)
        .translate(0, centerY, side * z),
      new THREE.PlaneGeometry(z * 2, height)
        .rotateY((-side * Math.PI) / 2)
        .translate(side * x, centerY, 0),
    );
  }
  const mesh = new THREE.Mesh(
    mergeGeometries(panels),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  for (const panel of panels) panel.dispose();
  return mesh;
}

/** Feixes com atenuação axial. Todos compartilham um único passe aditivo sem pós-processamento. */
function lightShafts(): THREE.Mesh {
  const cones: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1])
    for (const z of [-13.4, -8, 8, 13.4]) {
      const top = new THREE.Vector3(sign * 19.5, 7.9, z);
      const floor = new THREE.Vector3(sign * 5.6, -1, z * 0.34);
      const axis = top.clone().sub(floor);
      const length = axis.length();
      const center = top.clone().lerp(floor, 0.5);
      const cone = new THREE.CylinderGeometry(0.66, 2.5, length, 12, 1, true);
      cone.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()),
      );
      cone.translate(center.x, center.y, center.z);
      cones.push(cone);
    }
  const mesh = new THREE.Mesh(
    mergeGeometries(cones),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying float vHeight;
      void main() {vHeight=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float vHeight;
      void main() {gl_FragColor=vec4(0.37,0.7,1.,0.06*vHeight*vHeight);}`,
    }),
  );
  for (const cone of cones) cone.dispose();
  return mesh;
}

export function stadiumLights(group: THREE.Group, lowSpec: boolean): void {
  group.add(
    perimeter(26.9, 22.4, 20, 9.98, panorama()),
    perimeter(15.18, 10.38, 0.88, 0.43, ledBand()),
  );
  if (!lowSpec) group.add(lightShafts());
}
