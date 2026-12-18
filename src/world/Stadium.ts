import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Xoshiro128StarStar } from '../core/random';

/** Antes do WebP ou na ausência de codec, a mesma textura já contém a arquibancada local.
 * O anel de refletores intermediário encontra a iluminação dos setores 3D. */
function panorama() {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2048);
  const h = (canvas.height = 896);
  const c = canvas.getContext('2d')!;
  const rng = new Xoshiro128StarStar(0x50564f4c);
  c.fillStyle = '#061532';
  c.fillRect(0, 0, w, h);
  for (let row = 0; row < 26; row++) {
    const y = 312 + row * 23;
    c.fillStyle = '#0b2246';
    c.fillRect(0, y, w, 6);
    for (let x = 0; x < w; x += 16) {
      if (x % 256 < 24) continue;
      const cx = x + rng.range(-4, 4),
        cy = y + rng.range(-8, 0);
      c.fillStyle = rng.pick(['#17355a', '#294060', '#342f48', '#1b2e55', '#284878']);
      c.beginPath();
      c.ellipse(cx, cy + 5, 7, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#383853';
      c.fillRect(cx - 4, cy - 10, 8, 7);
    }
  }
  const lights = () => {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let x = 128; x < w; x += 256) {
      c.save();
      c.translate(x, 557);
      c.scale(1, 0.55);
      const halo = c.createRadialGradient(0, 0, 0, 0, 0, 190);
      halo.addColorStop(0, '#267ad1');
      halo.addColorStop(0.4, '#082e65');
      halo.addColorStop(1, '#00152f00');
      c.fillStyle = halo;
      c.fillRect(-190, -190, 380, 380);
      c.fillStyle = '#d3edff';
      for (let i = -3; i <= 3; i++) {
        c.fillRect(i * 15 - 5, -17, 10, 13);
        c.fillRect(i * 15 - 5, 4, 10, 13);
      }
      c.restore();
    }
    c.restore();
  };
  lights();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  let requested = false;
  const load = () => {
    if (requested || typeof Image === 'undefined') return;
    requested = true;
    const stands = new Image();
    stands.decoding = 'async';
    stands.fetchPriority = 'low';
    stands.onload = () => {
      c.drawImage(stands, 0, 0, w, h);
      lights();
      tex.needsUpdate = true;
    };
    stands.onerror = () => {
      requested = false;
    };
    stands.src = './assets/arquibancada.webp';
  };
  return { tex, load };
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

export function stadiumLights(
  group: THREE.Group,
  stands: THREE.Group,
  lowSpec: boolean,
): () => void {
  const { tex, load } = panorama();
  stands.add(perimeter(26.9, 22.4, 20, 9.98, tex));
  group.add(perimeter(15.18, 10.38, 0.88, 0.43, ledBand()));
  if (!lowSpec) group.add(lightShafts());
  return load;
}
