import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Xoshiro128StarStar } from '../core/random';
import { COURT } from '../core/constants';

/** Vinil com emendas, granulado e polimento irregular. Uma amostra para todo o piso. */
export function floorMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const pixels = c.createImageData(512, 512);
  const random = new Xoshiro128StarStar(0x73504f52);
  for (let i = 0; i < 512 * 512; i++) {
    const x = i % 512;
    const y = Math.floor(i / 512);
    const seam = x % 128;
    const value =
      (seam === 0 ? 212 : seam === 1 ? 255 : 245) +
      random.range(-6, 5) +
      1.4 * Math.sin(y * 0.16 + x * 0.22) +
      1.9 * Math.sin(x * 3.11);
    pixels.data.fill(value, 4 * i, 4 * i + 3);
    pixels.data[4 * i + 3] = 255;
  }
  c.putImageData(pixels, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Reflexo dos dois bancos laterais calculado no raio da câmera, sem segunda renderização
 * da cena. O mapa usa coordenadas da quadra, alinhando as emendas nas três zonas. */
export function floorSurface(color: number, map: THREE.Texture): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color, map, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vFloor;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vFloor = (modelMatrix * vec4(position,1.0)).xyz;
        vMapUv = vFloor.xz * 0.167;`,
      );
    shader.fragmentShader =
      'varying vec3 vFloor;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec2 incidence = (vFloor.xz - cameraPosition.xz) / max(cameraPosition.y,0.5);
       vec2 bank = abs(vFloor.xz + 7.0 * incidence);
       float row = exp(-0.20*pow(abs(bank.x - 22.),2.)) * exp(-0.025*pow(abs(bank.y - 8.4),2.));
       float side = exp(-0.23*pow(abs(bank.y - 18.),2.)) * exp(-0.021*pow(abs(bank.x - 9.),2.));
       float spot = 0.14 + 0.05*cos(2.96*bank.y) + 0.035*cos(7.65*bank.y);
       float edge = smoothstep(4.,12.,abs(vFloor.z)) + smoothstep(8.,17.,abs(vFloor.x));
       outgoingLight *= 0.87 - 0.29*edge;
       outgoingLight += vec3(0.69,0.86,1.0)*(row*spot + side*0.125);
       #include <opaque_fragment>`,
      );
  };
  return material;
}

/** Identidade pintada nas duas zonas livres, sem disputar contraste com as linhas oficiais. */
export function baselineMarks(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const c = canvas.getContext('2d')!;
  c.font = 'italic 900 134px Arial';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fcffff';
  c.fillText('PRÓ VOLEI', 590, 86);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i === 2 ? '#ffda3c' : '#efffff';
    c.save();
    c.transform(1, 0, -0.32, 1, 0, 0);
    c.fillRect(69 + i * 42, 29, 28, 106);
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const strips = [];
  for (const side of [-1, 1]) {
    const line = new THREE.PlaneGeometry(5.4, 0.85);
    line.rotateX(-Math.PI / 2);
    line.rotateY(-Math.PI / 2);
    line.translate(side * (COURT.halfLength + 1.07), -0.006, 0);
    strips.push(line);
    const edge = new THREE.PlaneGeometry(4.6, 0.72);
    edge.rotateX(-Math.PI / 2);
    if (side < 0) edge.rotateY(Math.PI);
    edge.translate(0, -0.006, side * (COURT.halfWidth + 2.05));
    strips.push(edge);
  }
  const logo = new THREE.Mesh(
    mergeGeometries(strips),
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  for (const strip of strips) strip.dispose();
  return logo;
}
