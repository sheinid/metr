import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from 'three';
import type { InteriorStyle } from '../interior.ts';

type Brush = CanvasRenderingContext2D;

function texture(width: number, height: number, metresX: number, metresY: number,
                 paint: (ctx: Brush) => void, wall = false): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) return null;
  paint(ctx);
  const map = new CanvasTexture(canvas);
  map.wrapS = RepeatWrapping;
  // У стены один рисунок от пола до потолка. Линейная фильтрация не должна смешивать их края.
  if (!wall) map.wrapT = RepeatWrapping;
  map.repeat.set(1 / metresX, 1 / metresY);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function random(seed: number) {
  let state = Math.imul(seed + 1, 0x9e3779b1);
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function mix(a: string, b: string, amount: number) {
  return new Color(a).lerp(new Color(b), amount).getStyle();
}

// Размеры холстов с неоднородной окраской кратны 64. Интерполируем периодические поля
// построчно, чтобы не хранить три полноразмерные карты шума.
function grain(ctx: Brush, fine: number, mottling = 0) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = image.data;
  const roll = random(5731);
  const line = new Float32Array(width);
  const layers = mottling ? [64, 16, 4].map((step, index) => {
    const cols = width / step;
    const field = new Float32Array(cols * height / step);
    for (let i = 0; i < field.length; i++) field[i] = (roll() - 0.5) * mottling * (1 - index * 0.2);
    return { step, cols, field };
  }) : [];
  for (let y = 0, p = 0; y < height; y++) {
    line.fill(0);
    for (const { step, cols, field } of layers) {
      const top = Math.floor(y / step) * cols, bottom = (top + cols) % field.length;
      const v = (y % step) / step;
      let left = field[top] + (field[bottom] - field[top]) * v;
      for (let i = 0, x = 0; i < cols; i++) {
        const next = (i + 1) % cols;
        const right = field[top + next] + (field[bottom + next] - field[top + next]) * v;
        const delta = (right - left) / step;
        for (let j = 0; j < step; j++) line[x++] += left + j * delta;
        left = right;
      }
    }
    for (let x = 0; x < width; x++, p += 4) {
      const value = (roll() - 0.5) * fine + line[x];
      pixels[p] += value;
      pixels[p + 1] += value;
      pixels[p + 2] += value;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function originalBoards(ctx: Brush, style: InteriorStyle) {
  const shades = [style.floor, '#e3c6a5', '#dabb97', '#dfc09d', '#d9b791'];
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    for (let board = -1; board < 2; board++) {
      const x = board * 128 + (row * 47) % 128;
      ctx.fillStyle = shades[(row * 2 + Math.abs(board) + 1) % shades.length];
      ctx.fillRect(x, y, 128, 32);
      ctx.fillStyle = '#81614036';
      ctx.fillRect(x, y, 128, 1);
      ctx.fillRect(x, y, 1, 32);
    }
    for (let line = 1; line <= 5; line++) {
      ctx.strokeStyle = line % 2 ? '#f6dfbd33' : '#9a795124';
      const level = y + line * 5;
      ctx.beginPath();
      ctx.moveTo(0, level);
      ctx.bezierCurveTo(72, level + line, 156, level - line, 256, level);
      ctx.stroke();
    }
  }
}

// У каждой доски собственный рисунок волокон, в том числе у двух частей доски на краях текстуры.
function plank(ctx: Brush, color: string, length: number, width: number, seed: number) {
  const roll = random(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, length, width);
  ctx.fillStyle = roll() < 0.5 ? '#482619' : '#fff3ce';
  ctx.globalAlpha = roll() * 0.12;
  ctx.fillRect(0, 0, length, width);
  ctx.globalAlpha = 1;
  const wash = ctx.createLinearGradient(0, 0, 0, width);
  wash.addColorStop(0, '#4b260e1f');
  wash.addColorStop(0.06, '#ffefc521');
  wash.addColorStop(0.25 + 0.5 * roll(), '#59300b0d');
  wash.addColorStop(0.92, '#ffefc50d');
  wash.addColorStop(1, '#3319081f');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, length, width);

  // Ограничиваем контрольные точки кривых вместо отсечения каждой плашки по повёрнутому контуру.
  const inside = (y: number) => Math.max(0.6, Math.min(width - 0.6, y));
  const bend = (roll() - 0.5) * width * 0.42;
  const knot = width > 20 && roll() < 0.32;
  const cx = length * (0.18 + roll() * 0.64), cy = width * (0.2 + roll() * 0.6);
  for (const ink of ['#512a151e', '#ffedcb1f', '#62270f13']) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.5 + roll() * 0.65;
    ctx.beginPath();
    for (let i = 0; i < width / 4; i++) {
      const y = inside(roll() * width);
      const arc = bend + (roll() - 0.5) * 3;
      const rise = knot ? Math.sign(y - cy) * Math.max(0, 4 - Math.abs(y - cy) * 0.4) : arc;
      const middle = inside(y + rise);
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(cx * 0.46, inside(y - arc), cx - length * 0.1, middle, cx, middle);
      ctx.bezierCurveTo(cx + length * 0.1, middle, length * 0.85, inside(y + arc), length, inside(y - arc * 0.5));
    }
    ctx.stroke();
  }
  if (knot) {
    ctx.fillStyle = '#54311e60';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 3.4, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#66331136';
    for (const r of [2.4, 3.5]) {
      ctx.beginPath();
      ctx.ellipse(cx - r, cy, r * r * 1.3, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#33190558';
  ctx.fillRect(0, 0, length, 1);
  ctx.fillRect(0, 0, 1, width);
  ctx.fillStyle = '#ffefcc36';
  ctx.fillRect(1, 1, length - 1, 0.8);
}

function boards(ctx: Brush, style: InteriorStyle) {
  const width = style.id === 'scandi' ? 32 : 48;
  const length = ctx.canvas.width / 2;
  const roll = random(width);
  for (let row = 0; row < ctx.canvas.height / width; row++) {
    const offset = (row * 149 + Math.floor(roll() * 70)) % length;
    for (let board = -1; board < 2; board++) {
      ctx.save();
      ctx.translate(board * length + offset, row * width);
      plank(ctx, style.floor, length, width, row * 2 + Math.abs(board));
      ctx.restore();
    }
  }
  grain(ctx, 10);
}

function parquet(ctx: Brush, style: InteriorStyle) {
  // Две перпендикулярные плашки 6:1 образуют шаг ёлочки. После поворота шаг равен диагонали торца.
  const step = ctx.canvas.width / 12;
  const width = step / Math.SQRT2;
  const along = mix(style.floor, style.wood, 0.7);
  const across = mix(style.floor, '#21171a', 0.52);
  ctx.fillStyle = mix(style.floor, '#000000', 0.66);
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let row = -1; row < 2; row++) {
    // Слева и сверху дорисовываем выступающие части соседних повторов.
    for (let i = -3; i < 12; i++) {
      const seed = ((row + 2) % 2 * 12 + (i + 12) % 12) * 2;
      ctx.save();
      ctx.translate((i + 0.5) * step, row * step * 6);
      ctx.rotate(Math.PI / 4);
      if (row >= 0) plank(ctx, along, 6 * width, width, seed);
      ctx.translate(7 * width, 0);
      ctx.rotate(Math.PI / 2);
      plank(ctx, across, 6 * width, width, seed + 1);
      ctx.restore();
    }
  }
  grain(ctx, 12);
}

function masonry(ctx: Brush, style: InteriorStyle, kind: 'brick' | 'concrete' | 'terracotta') {
  const brick = kind === 'brick', concrete = kind === 'concrete';
  const w = brick ? 64 : concrete ? 192 : 96, h = brick ? 20 : w;
  const columns = ctx.canvas.width / w;
  const base = brick ? style.wall : style.floor;
  const variation = brick ? 0.36 : concrete ? 0.1 : 0.19;
  ctx.fillStyle = concrete ? mix(base, style.metal, 0.62) : mix(style.stone, style.linen, brick ? 0.27 : 0.2);
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let row = 0; row < ctx.canvas.height / h; row++) {
    const shift = brick && row % 2 ? 0.5 : 0;
    for (let col = 0; col < columns + shift; col++) {
      const roll = random(row * columns + col % columns);
      ctx.save();
      ctx.translate((col - shift) * w, row * h);
      ctx.beginPath();
      if (brick) {
        ctx.moveTo(1 + roll(), 2 + roll());
        for (let x = 4; x < w - 2; x += 6) ctx.lineTo(x, 0.4 + roll() * 1.6);
        ctx.lineTo(w - 1 - roll(), 2);
        ctx.lineTo(w - 0.6 - roll(), h - 2 - roll());
        for (let x = w - 4; x > 2; x -= 6) ctx.lineTo(x, h - 0.4 - roll() * 1.6);
        ctx.lineTo(1, h - 2 - roll());
        ctx.closePath();
      } else {
        const gap = concrete ? 0.7 : 1.3;
        ctx.roundRect(gap, gap, w - 2 * gap, h - 2 * gap, concrete ? 1 : 2 + roll() * 2);
      }
      const light = roll() < 0.48;
      ctx.fillStyle = mix(base, light ? style.linen : '#361e17', roll() * variation * (light ? 0.5 : 1));
      ctx.fill();

      const bevel = ctx.createLinearGradient(0, 0, 0, h);
      bevel.addColorStop(0, '#fff3d990');
      bevel.addColorStop(3 / h, '#ffefd214');
      bevel.addColorStop(1 - 4 / h, '#40261b04');
      bevel.addColorStop(1, '#35160899');
      ctx.fillStyle = bevel;
      ctx.fill();
      ctx.strokeStyle = '#572c152f';
      ctx.lineWidth = concrete ? 0.7 : 1;
      ctx.stroke();
      for (let i = 0; i < w * h / 135; i++) {
        ctx.fillStyle = roll() < 0.6 ? '#30161340' : '#fff1cb4a';
        ctx.fillRect(2 + roll() * (w - 8), 3 + roll() * (h - 7), 0.6 + roll() * (brick ? 4 : 1.6), 0.6 + roll());
      }
      ctx.restore();
    }
  }
}

// Керамическая вставка на стыках плиток и на фризе.
function rosette(ctx: Brush, style: InteriorStyle, x: number, y: number, radius: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = style.stone;
  ctx.fillRect(-0.75, -0.75, 1.5, 1.5);
  ctx.fillStyle = style.trim;
  ctx.fillRect(-0.67, -0.67, 1.34, 1.34);
  ctx.fillStyle = style.linen;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0.06, 0.06);
    ctx.quadraticCurveTo(0.49, 0, 0.52, 0.52);
    ctx.quadraticCurveTo(0, 0.49, 0.06, 0.06);
    ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.fillStyle = style.accent;
  ctx.fillRect(-0.12, -0.12, 0.24, 0.24);
  ctx.restore();
}

export function floorTexture(style: InteriorStyle): CanvasTexture | null {
  switch (style.id) {
    case 'original':
      return texture(256, 256, 1 / 0.55, 1 / 0.78, ctx => originalBoards(ctx, style));
    case 'scandi':
      return texture(768, 384, 3.36, 1.68, ctx => boards(ctx, style));
    case 'japandi':
      return texture(768, 384, 4, 2, ctx => boards(ctx, style));
    case 'deco':
      return texture(576, 576, 1.8, 1.8, ctx => parquet(ctx, style));
    case 'loft':
      return texture(576, 576, 2.7, 2.7, ctx => {
        masonry(ctx, style, 'concrete');
        grain(ctx, 19, 24);
      });
    case 'coastal':
      return texture(576, 576, 1.8, 1.8, ctx => {
        masonry(ctx, style, 'terracotta');
        for (const x of [96, 384]) for (const y of [96, 384]) rosette(ctx, style, x, y, 23);
        grain(ctx, 16, 19);
      });
  }
}

function slats(ctx: Brush, style: InteriorStyle) {
  const { width, height } = ctx.canvas;
  const top = height - 200;
  ctx.fillStyle = style.metal;
  ctx.fillRect(0, top, width, height - top);
  const wood = mix(style.wood, style.wall, 0.14);
  for (let x = 0; x < width; x += 16) {
    ctx.save();
    ctx.translate(x + 14, top);
    ctx.rotate(Math.PI / 2);
    plank(ctx, wood, height - top, 14, x / 16);
    ctx.restore();
  }
  const cap = ctx.createLinearGradient(0, top - 4, 0, top + 18);
  cap.addColorStop(0, style.wall);
  cap.addColorStop(0.09, style.trim);
  cap.addColorStop(0.35, style.wood);
  cap.addColorStop(0.36, '#301a10a6');
  cap.addColorStop(1, '#301a1000');
  ctx.fillStyle = cap;
  ctx.fillRect(0, top - 4, width, 22);
}

function panels(ctx: Brush, style: InteriorStyle) {
  const { width } = ctx.canvas;
  const shadow = mix(style.wall, '#061315', 0.65);
  const light = mix(style.wall, style.linen, 0.1);
  const brass = mix(style.metal, style.linen, 0.24);
  for (const [top, bottom] of [[22, 415], [459, 613]]) {
    const h = bottom - top;
    const inset = ctx.createLinearGradient(0, top, 0, bottom);
    inset.addColorStop(0, shadow);
    inset.addColorStop(0.09, style.wall);
    inset.addColorStop(1, mix(style.wall, '#000000', 0.14));
    ctx.fillStyle = inset;
    ctx.fillRect(14, top, width - 28, h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = shadow;
    ctx.strokeRect(14, top, width - 28, h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = light;
    ctx.strokeRect(16, top + 2, width - 32, h - 4);
    ctx.strokeStyle = shadow;
    ctx.strokeRect(21, top + 7, width - 42, h - 14);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = brass;
    ctx.beginPath();
    for (const side of [1, -1]) {
      const x = side === 1 ? 32 : width - 32;
      const y = side === 1 ? top + 18 : bottom - 18;
      ctx.lineTo(x, y + side * 16);
      ctx.lineTo(x + side * 16, y + side * 16);
      ctx.lineTo(x + side * 16, y);
      ctx.lineTo(width - x - side * 16, y);
      ctx.lineTo(width - x - side * 16, y + side * 16);
      ctx.lineTo(width - x, y + side * 16);
    }
    ctx.closePath();
    ctx.stroke();
  }
  const rail = ctx.createLinearGradient(0, 430, 0, 449);
  rail.addColorStop(0, light);
  rail.addColorStop(0.3, style.wall);
  rail.addColorStop(0.65, shadow);
  rail.addColorStop(1, style.wall);
  ctx.fillStyle = rail;
  ctx.fillRect(0, 430, width, 19);
  ctx.fillStyle = style.metal;
  ctx.fillRect(0, 433, width, 2);
}

function frieze(ctx: Brush, style: InteriorStyle) {
  ctx.fillStyle = style.trim;
  for (const y of [52, 57, 91, 96]) ctx.fillRect(0, y, ctx.canvas.width, y === 57 || y === 91 ? 2 : 1);
  for (let x = 0; x < ctx.canvas.width; x += 64) {
    rosette(ctx, style, x + 32, 75, 14);
    for (const side of [-1, 1]) {
      ctx.fillStyle = style.fabric;
      ctx.beginPath();
      ctx.ellipse(x + 32 + side * 22, 71, 8, 2.5, -side * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = style.trim;
      ctx.beginPath();
      ctx.ellipse(x + 32 + side * 22, 79, 7, 2.5, side * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function wallTexture(style: InteriorStyle): CanvasTexture | null {
  const width = style.id === 'original' ? 1 : style.id === 'deco' ? 256 : 512;
  const height = style.id === 'original' ? 1 : 640;
  // CanvasTexture.flipY по умолчанию направляет нижний край холста к UV.y = 0.
  return texture(width, height, width / height * 2.7, 2.7, ctx => {
    ctx.fillStyle = style.wall;
    ctx.fillRect(0, 0, width, height);
    switch (style.id) {
      case 'original': break;
      case 'scandi': grain(ctx, 13, 5); break;
      case 'japandi': slats(ctx, style); grain(ctx, 11, 10); break;
      case 'loft': masonry(ctx, style, 'brick'); grain(ctx, 32, 30); break;
      case 'deco': panels(ctx, style); grain(ctx, 7, 4); break;
      case 'coastal': frieze(ctx, style); grain(ctx, 15, 15); break;
    }
  }, true);
}
