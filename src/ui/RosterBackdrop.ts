import { CanvasTexture, SRGBColorSpace } from 'three';
/** Fundo do provador. A mesma textura é atualizada só ao trocar a atleta ou a janela. */
export function drawBackdrop(
  texture: CanvasTexture,
  width: number,
  height: number,
  number: number,
  close: boolean,
): void {
  const canvas = texture.image as HTMLCanvasElement;
  const aspect = width / height;
  const tall = aspect < 0.97;
  canvas.height = 960;
  canvas.width = Math.round(960 * Math.min(2.5, aspect));
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width,
    h = canvas.height;
  const x = w * (tall ? 0.5 : 0.6565),
    y = h * 0.41;
  const blue = number <= 6;
  const color = blue ? '54,201,255' : '255,114,97';
  const fill = ctx.createRadialGradient(x, y, 0, x, y, h * 0.74);
  fill.addColorStop(0, blue ? '#155aa0' : '#803050');
  fill.addColorStop(0.54, blue ? '#0c3363' : '#381e43');
  fill.addColorStop(1, '#03132b');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.transform(1, 0, -0.31, 1, 0, 0);
  ctx.fillStyle = 'rgba(' + color + ',.046)';
  for (let i = -3; i <= 4; i++) ctx.fillRect(x + 115 + i * 119, 0, 75, h);
  ctx.fillStyle = 'rgba(' + color + ',.052)';
  for (let j = 0; j < h; j += 13) ctx.fillRect(0, j, w + 500, 2);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 ' + (tall ? 710 : 1010) + 'px "Barlow Condensed",Impact,sans-serif';
  const id = String(number).padStart(2, '0');
  ctx.fillStyle = 'rgba(' + color + ',.057)';
  ctx.strokeStyle = 'rgba(' + color + ',.25)';
  ctx.lineWidth = 2;
  ctx.fillText(id, x - 22, h * 0.4, w * 0.84);
  ctx.strokeText(id, x - 22, h * 0.4, w * 0.84);
  if (!close) {
    const bottom = (tall ? 0.817 : 0.852) * h;
    const center = ctx.createRadialGradient(0, 0, 10, 0, 0, 440);
    center.addColorStop(0, 'rgba(' + color + ',.57)');
    center.addColorStop(1, 'rgba(' + color + ',0)');
    ctx.save();
    ctx.translate(x, bottom);
    ctx.scale(1, 0.116);
    ctx.fillStyle = center;
    ctx.fillRect(-450, -450, 900, 900);
    for (const r of [265, 279]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.strokeStyle = 'rgba(' + color + ',.58)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    const contact = ctx.createRadialGradient(0, 0, 25, 0, 0, 209);
    contact.addColorStop(0, 'rgba(0,4,13,.92)');
    contact.addColorStop(1, 'rgba(0,4,13,0)');
    ctx.fillStyle = contact;
    ctx.fillRect(-211, -211, 422, 422);
    ctx.restore();
  }
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
}
