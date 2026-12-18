import * as THREE from 'three';

/** Mancha de oclusão no solo. A interpolação radial dispensa textura e continua no celular. */
export function contactShadow(radius: number, opacity: number) {
  const geometry = new THREE.CircleGeometry(radius, 24);
  const colors = new Float32Array(geometry.attributes.position.count * 4);
  colors.fill(1);
  for (let i = 1; i < geometry.attributes.position.count; i++) colors[4 * i + 3] = 0;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const material = new THREE.MeshBasicMaterial({
    color: 0x02060b,
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return { geometry, material };
}
