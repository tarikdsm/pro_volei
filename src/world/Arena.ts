import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS, COURT } from '../core/constants';
import { stadiumLights } from './Stadium';

// Ginásio: arquibancadas em 4 lados, iluminação de arena, placar suspenso, banners.
export class Arena {
  group = new THREE.Group();
  loadPanorama!: () => void;
  readonly stands = new THREE.Group();
  standsInfo: {
    origin: THREE.Vector3;
    right: THREE.Vector3;
    up: THREE.Vector3;
    rows: number;
    cols: number;
  }[] = [];
  private scoreCanvas!: HTMLCanvasElement;
  private scoreTex!: THREE.CanvasTexture;
  private keyLight!: THREE.DirectionalLight;
  private stepsMaterial!: THREE.MeshStandardMaterial;
  private facesMaterial!: THREE.MeshStandardMaterial;
  private wallMaterial!: THREE.MeshStandardMaterial;
  private ceilingMaterial!: THREE.MeshStandardMaterial;
  private accentMaterial!: THREE.MeshStandardMaterial;

  constructor(private lowSpec = false) {
    this.group.add(this.stands);
    this.buildStands();
    this.buildLights();
    this.buildScoreboard();
    this.buildAmbience();
  }

  setPalette(
    palette: Readonly<{
      steps: number;
      faces: number;
      wall: number;
      ceiling: number;
      accent: number;
    }>,
  ): void {
    this.stepsMaterial.color.setHex(palette.steps).multiplyScalar(0.42);
    this.facesMaterial.color.setHex(palette.faces).multiplyScalar(0.38);
    this.wallMaterial.color.setHex(palette.wall);
    this.ceilingMaterial.color.setHex(palette.ceiling);
    this.accentMaterial.color.setHex(palette.accent).multiplyScalar(0.26);
  }

  // Arquibancadas: degraus de concreto; guarda posições p/ a torcida instanciada
  private buildStands(): void {
    const rows = 11;
    const stepH = 0.422,
      stepD = 0.9;
    const startDist = { long: COURT.halfWidth + 6.2, short: COURT.halfLength + 6.5 };
    this.stepsMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.arenaSteps,
      roughness: 0.95,
    });
    this.facesMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.arenaFaces,
      roughness: 0.95,
    });

    // 2 laterais longas (±z) e 2 fundos (±x)
    const sides = [
      { axis: 'z' as const, sign: 1, len: 30, dist: startDist.long },
      { axis: 'z' as const, sign: -1, len: 30, dist: startDist.long },
      { axis: 'x' as const, sign: 1, len: 22, dist: startDist.short },
      { axis: 'x' as const, sign: -1, len: 22, dist: startDist.short },
    ];

    // Degraus mesclados por material (4E): 48 meshes viravam 48 draw calls estáticos; as
    // transforms são cozidas na geometria e sobram 2 meshes (um por material).
    const stepGeos: THREE.BufferGeometry[] = [];
    const faceGeos: THREE.BufferGeometry[] = [];
    for (const s of sides) {
      const rotY =
        s.axis === 'z' ? (s.sign > 0 ? 0 : Math.PI) : s.sign > 0 ? Math.PI / 2 : -Math.PI / 2;
      const position =
        s.axis === 'z'
          ? new THREE.Vector3(0, 0, s.sign * s.dist)
          : new THREE.Vector3(s.sign * s.dist, 0, 0);
      const matrix = new THREE.Matrix4().makeRotationY(rotY).setPosition(position);
      for (let r = 0; r < rows; r++) {
        const geo = new THREE.BoxGeometry(s.len, stepH, stepD);
        geo.translate(0, r * stepH + stepH / 2, r * stepD + stepD / 2);
        geo.applyMatrix4(matrix);
        (r % 2 ? stepGeos : faceGeos).push(geo);
      }

      // registra info p/ Crowd: origem = 1ª fileira, right ao longo do comprimento, up = subida
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const back = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      this.standsInfo.push({
        // Senta a primeira fileira dentro do degrau. Os joelhos ficam atrás do LED.
        origin: position.clone().addScaledVector(back, stepD * 0.3),
        right,
        up: new THREE.Vector3(back.x * stepD, stepH, back.z * stepD),
        rows,
        cols: Math.floor(s.len / 0.75) - 2,
      });
    }
    for (const [geos, material] of [
      [stepGeos, this.stepsMaterial],
      [faceGeos, this.facesMaterial],
    ] as const) {
      const merged = new THREE.Mesh(mergeGeometries(geos), material);
      merged.receiveShadow = true;
      this.stands.add(merged);
      for (const geo of geos) geo.dispose();
    }

    // paredes do ginásio
    this.wallMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.arenaWall,
      roughness: 1,
      side: THREE.BackSide,
    });
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(38, 38, 22, 24, 1, true),
      this.wallMaterial,
    );
    wall.position.y = 11;
    this.stands.add(wall);
    this.ceilingMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.arenaCeiling,
      side: THREE.BackSide,
    });
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(38, 24), this.ceilingMaterial);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 21.9;
    this.stands.add(ceil);

    this.loadPanorama = stadiumLights(this.group, this.stands, this.lowSpec);
  }

  private buildLights(): void {
    // luz ambiente + hemisférica de ginásio
    this.group.add(new THREE.AmbientLight(0xfcf4f0, 0.16));
    const hemi = new THREE.HemisphereLight(0xb2d5ff, 0x73533f, 0.52);
    this.group.add(hemi);

    // principal com sombras
    const key = new THREE.DirectionalLight(0xffe5c6, 1.78);
    this.keyLight = key;
    key.position.set(10, 23, 7);
    key.shadow.radius = 2.6;
    key.shadow.normalBias = 0.02;
    key.castShadow = true;
    const shadowRes = this.lowSpec ? 1024 : 2048;
    key.shadow.mapSize.set(shadowRes, shadowRes);
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -16;
    key.shadow.camera.far = 60;
    key.shadow.bias = -0.0005;
    this.group.add(key);

    const fill = new THREE.DirectionalLight(0xc6e7ff, 0.69);
    fill.position.set(-14, 18, -12);
    this.group.add(fill);

    // contra-luz fria (rim) sem sombra: recorta as atletas do fundo, estilo transmissão.
    const rim = new THREE.DirectionalLight(0x7bcaff, 1.15);
    rim.position.set(16, 5, -17);
    this.group.add(rim);
  }

  // Placar 3D suspenso no centro — atualizado via canvas
  /** Redimensiona o shadow map da key light em runtime (tiers de qualidade, 4E). */
  setShadowResolution(resolution: number): void {
    const shadow = this.keyLight.shadow;
    if (shadow.mapSize.x === resolution) return;
    shadow.mapSize.set(resolution, resolution);
    shadow.map?.dispose();
    shadow.map = null;
  }

  private buildScoreboard(): void {
    this.scoreCanvas = document.createElement('canvas');
    this.scoreCanvas.width = 512;
    this.scoreCanvas.height = 256;
    this.scoreTex = new THREE.CanvasTexture(this.scoreCanvas);
    this.updateScoreboard(0, 0, 0, 0, 1);

    const boxMat = new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.4 });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.7, 5.2), boxMat);
    cube.position.y = 16;
    this.group.add(cube);
    const faceMat = new THREE.MeshBasicMaterial({ map: this.scoreTex });
    for (let i = 0; i < 4; i++) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), faceMat);
      const a = (i * Math.PI) / 2;
      face.position.set(Math.sin(a) * 2.62, 16, Math.cos(a) * 2.62);
      face.rotation.y = a;
      this.group.add(face);
    }
    // cabo
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 4.5, 6),
      new THREE.MeshBasicMaterial({ color: 0x555555 }),
    );
    cable.position.y = 19.6;
    this.group.add(cable);
  }

  updateScoreboard(hs: number, as: number, hSets: number, aSets: number, setNum: number): void {
    const c = this.scoreCanvas.getContext('2d')!;
    c.fillStyle = '#060a10';
    c.fillRect(0, 0, 512, 256);
    c.textAlign = 'center';
    c.fillStyle = '#8fa3b8';
    c.font = 'bold 28px Arial';
    c.fillText(`SET ${setNum}`, 256, 40);
    c.fillStyle = '#4f8fe8';
    c.font = 'bold 30px Arial';
    c.fillText('VOCÊ', 128, 88);
    c.fillStyle = '#e85a4f';
    c.fillText('CPU', 384, 88);
    c.fillStyle = '#ffe14f';
    c.font = 'bold 96px Arial';
    c.fillText(String(hs), 128, 185);
    c.fillText(String(as), 384, 185);
    c.fillStyle = '#8fa3b8';
    c.font = 'bold 26px Arial';
    c.fillText(`SETS  ${hSets} — ${aSets}`, 256, 235);
    this.scoreTex.needsUpdate = true;
  }

  private buildAmbience(): void {
    this.accentMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.bannerWall,
      roughness: 0.85,
    });
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(54, 45), this.accentMaterial);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = -0.04;
    deck.receiveShadow = true;
    this.stands.add(deck);
  }
}
