import * as THREE from 'three';
import { NetSurface } from './NetSurface';
import { COURT, COLORS } from '../core/constants';

import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { baselineMarks, floorMap, floorSurface } from './CourtFinish';

// Quadra oficial: piso taraflex com linhas, zona livre, rede com postes e antenas.
export class Court {
  group = new THREE.Group();
  net!: NetSurface;
  private freeMaterial!: THREE.MeshStandardMaterial;
  private floorMaterial!: THREE.MeshStandardMaterial;
  private zoneMaterial!: THREE.MeshStandardMaterial;
  private lineMaterial!: THREE.MeshBasicMaterial;

  constructor() {
    this.buildFloor();
    this.buildLines();
    this.buildNet();
  }

  setTheme(theme: Readonly<{ free: number; floor: number; zone: number; lines: number }>): void {
    this.freeMaterial.color.setHex(theme.free);
    this.floorMaterial.color.setHex(theme.floor);
    this.zoneMaterial.color.setHex(theme.zone);
    this.lineMaterial.color.setHex(theme.lines);
  }

  private buildFloor(): void {
    const { halfLength, halfWidth, freeZone } = COURT;

    const taraflex = floorMap();
    this.group.add(baselineMarks());

    // zona livre (base maior)
    const freeGeo = new THREE.PlaneGeometry(
      (halfLength + freeZone) * 2,
      (halfWidth + freeZone) * 2,
    );
    this.freeMaterial = floorSurface(COLORS.floorFree, taraflex);
    const free = new THREE.Mesh(freeGeo, this.freeMaterial);
    free.rotation.x = -Math.PI / 2;
    free.position.y = -0.01;
    free.receiveShadow = true;
    this.group.add(free);

    // quadra de jogo com leve variação de tom entre os lados da linha de 3m
    // Brilho de taraflex: roughness mais baixa dá o reflexo suave da iluminação de TV.
    this.floorMaterial = floorSurface(COLORS.floorCourt, taraflex);
    const court = new THREE.Mesh(
      new THREE.PlaneGeometry(halfLength * 2, halfWidth * 2),
      this.floorMaterial,
    );
    court.rotation.x = -Math.PI / 2;
    court.position.y = 0.0;
    court.receiveShadow = true;
    this.group.add(court);

    // faixas da zona de ataque (tom levemente diferente)
    this.zoneMaterial = floorSurface(COLORS.floorZone, taraflex);
    for (const s of [-1, 1]) {
      const zone = new THREE.Mesh(
        new THREE.PlaneGeometry(COURT.attackLine, halfWidth * 2),
        this.zoneMaterial,
      );
      zone.rotation.x = -Math.PI / 2;
      zone.position.set(s * COURT.attackLine * 0.5, 0.002, 0);
      zone.receiveShadow = true;
      this.group.add(zone);
    }
  }

  private buildLines(): void {
    const { halfLength, halfWidth, attackLine } = COURT;
    this.lineMaterial = new THREE.MeshBasicMaterial({ color: COLORS.lines });
    const w = 0.05; // largura da linha
    const y = 0.005;

    const lines: THREE.PlaneGeometry[] = [];
    const addLine = (cx: number, cz: number, lx: number, lz: number) => {
      lines.push(new THREE.PlaneGeometry(lx, lz).rotateX(-Math.PI / 2).translate(cx, y, cz));
    };

    // laterais e fundos
    addLine(0, -halfWidth, halfLength * 2 + w, w);
    addLine(0, halfWidth, halfLength * 2 + w, w);
    addLine(-halfLength, 0, w, halfWidth * 2 + w);
    addLine(halfLength, 0, w, halfWidth * 2 + w);
    // linha central
    addLine(0, 0, w, halfWidth * 2);
    // linhas de ataque (3m)
    addLine(-attackLine, 0, w, halfWidth * 2);
    addLine(attackLine, 0, w, halfWidth * 2);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          addLine(x * attackLine, z * (halfWidth + 0.24 + i * 0.35), w, 0.15);
        addLine(x * (halfLength + 0.27), z * halfWidth, 0.15, w);
      }
    this.group.add(new THREE.Mesh(mergeGeometries(lines), this.lineMaterial));
    for (const line of lines) line.dispose();
  }

  private buildNet(): void {
    const { halfWidth, netHeight } = COURT;
    const postH = netHeight + 0.35;
    const bandH = 0.07;
    const netTopY = netHeight;
    const netBottomY = netHeight - 1.0;

    // malha da rede — textura procedural em canvas
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const c = canvas.getContext('2d')!;
    c.clearRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(13,30,54,0.8)';
    c.lineWidth = 1.85;
    for (let x = 0; x < 256; x += 25.6) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 256);
      c.stroke();
    }
    for (let y = 0; y < 256; y += 25.6) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(256, y);
      c.stroke();
    }
    const netTex = new THREE.CanvasTexture(canvas);
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    netTex.repeat.set(10, 1);
    netTex.anisotropy = 4;
    netTex.colorSpace = THREE.SRGBColorSpace;

    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    netMat.forceSinglePass = true;
    const width = halfWidth * 2 + 1;
    const segments = 60;
    const mesh = new THREE.PlaneGeometry(width, netTopY - netBottomY, segments, 8)
      .rotateY(Math.PI / 2)
      .translate(0, (netTopY + netBottomY) / 2, 0);
    this.group.add(new THREE.Mesh(mesh, netMat));

    // O topo da faixa coincide com o plano físico. As duas ponteiras e os
    // tirantes ligam a malha aos postes, sem chamadas de desenho adicionais.
    const trim = [
      new THREE.BoxGeometry(0.02, bandH, width, 1, 1, segments).translate(
        0,
        netTopY - bandH / 2,
        0,
      ),
      new THREE.BoxGeometry(0.014, 0.028, width, 1, 1, segments).translate(0, netBottomY, 0),
    ];
    for (const sign of [-1, 1]) {
      for (const z of [halfWidth, width / 2]) {
        trim.push(new THREE.BoxGeometry(0.016, 1, 0.038).translate(0, netBottomY + 0.5, z * sign));
      }
      for (const y of [netBottomY, netBottomY + 0.44, netTopY - 0.035]) {
        trim.push(
          new THREE.BoxGeometry(0.012, 0.014, 0.3).translate(0, y, sign * (width / 2 + 0.15)),
        );
      }
    }
    const band = new THREE.Mesh(
      mergeGeometries(trim),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
    );
    for (const piece of trim) piece.dispose();
    band.castShadow = true;
    this.group.add(band);
    this.net = new NetSurface(mesh, band.geometry);

    // postes
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x37474f,
      roughness: 0.4,
      metalness: 0.6,
    });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, postH, 12), postMat);
      post.position.set(0, postH / 2, s * (halfWidth + 0.8));
      post.castShadow = true;
      this.group.add(post);
      // proteção acolchoada
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.129, 0.129, 1.93, 16),
        new THREE.MeshStandardMaterial({ color: 0x1248a6, roughness: 0.9 }),
      );
      pad.position.set(0, 0.965, s * (halfWidth + 0.8));
      this.group.add(pad);

      // antenas (vermelho/branco)
      const pole = new THREE.CylinderGeometry(0.016, 0.016, 0.88, 8, 8, true).toNonIndexed();
      const stripes: number[] = [];
      for (let segment = 0; segment < 8; segment++) {
        const color = new THREE.Color(segment % 2 ? 0xe22a3b : 0xffffff);
        for (let v = 0; v < 8 * 6; v++) stripes.push(color.r, color.g, color.b);
      }
      pole.setAttribute('color', new THREE.Float32BufferAttribute(stripes, 3));
      const antenna = new THREE.Mesh(
        pole,
        new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      );
      antenna.position.set(0, netTopY + 0.44, s * halfWidth);
      this.group.add(antenna);
    }

    // cadeira do juiz (ao lado do poste, lado -z)
    const parts: THREE.BoxGeometry[] = [];
    for (const side of [-1, 1]) {
      for (const depth of [-0.31, 0.31]) {
        parts.push(new THREE.BoxGeometry(0.056, 2.18, 0.056).translate(side * 0.33, 1.09, depth));
      }
      parts.push(new THREE.BoxGeometry(0.059, 0.055, 0.65).translate(side * 0.33, 2.16, 0));
      parts.push(new THREE.BoxGeometry(0.04, 0.66, 0.04).translate(side * 0.33, 1.83, 0.31));
    }
    for (let i = 0; i < 6; i++)
      parts.push(new THREE.BoxGeometry(0.68, 0.036, 0.056).translate(0, 0.19 + i * 0.25, -0.31));
    parts.push(new THREE.BoxGeometry(0.79, 0.08, 0.8).translate(0, 1.47, 0));
    const stand = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshStandardMaterial({ color: 0x31527b, metalness: 0.36, roughness: 0.51 }),
    );
    stand.position.z = -(halfWidth + 1.55);
    stand.castShadow = true;
    this.group.add(stand);
    for (const part of parts) part.dispose();
  }
}
