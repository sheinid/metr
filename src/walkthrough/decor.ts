import {
  CanvasTexture, Color, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import type { Group } from 'three';
import { pointInPolygon } from '../geometry';
import type { Point } from '../geometry';
import type { Plan, Room } from '../model';
import { furnitureStyle, wallStyle } from '../interior';
import type { InteriorStyle } from '../interior';
import type { WalkthroughGeometry } from './geometry';
import type { AddSolid } from './furniture';
import type { Resources } from './materials';

function artwork(style: InteriorStyle, variant: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { accent, linen, wood, metal, fabric } = style;
  ctx.fillStyle = linen;
  ctx.fillRect(0, 0, 600, 400);
  ctx.beginPath();
  ctx.rect(22, 22, 556, 356);
  ctx.clip();
  const circle = (x: number, y: number, radius: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * Math.PI); ctx.fill();
  };
  if (style.id === 'deco' || style.id === 'loft' || variant === 1) {
    ctx.fillStyle = style.id === 'deco' ? fabric : '#e5cdb1';
    ctx.fillRect(0, 0, 600, 400);
    circle(255, 170, 125, accent);
    ctx.fillStyle = style.id === 'deco' ? '#082932' : metal;
    ctx.fillRect(220, 230, 380, 170);
    ctx.strokeStyle = style.id === 'deco' ? metal : linen;
    ctx.lineWidth = 6;
    for (let i = 0; i < 7; i++) {
      const r = 62 + i * 14;
      ctx.beginPath();
      ctx.arc(385, 208, r, -Math.PI, 0);
      ctx.lineTo(385 + r, 400); ctx.stroke();
    }
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(35, 348); ctx.lineTo(255, 127); ctx.lineTo(255, 398); ctx.stroke();
  } else {
    const sea = style.id === 'coastal', ink = style.id === 'japandi';
    ctx.fillStyle = sea ? '#d0e0df' : ink ? '#e5dac4' : '#f1e4ce';
    ctx.fillRect(0, 0, 600, 400);
    circle(399, 131, 79, ink ? '#b54e34' : accent);
    const hills = sea ? ['#6cabb5', '#32829a', '#ebd4a9', '#245265'] : ink
      ? ['#baa991', '#87846a', accent, '#313e3c'] : ['#d3af83', fabric, '#487163', '#1d4940'];
    for (let i = 0; i < 4; i++) {
      const y = 165 + i * 48;
      ctx.fillStyle = hills[i];
      ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(180, y + (i % 2 ? 110 : -88), 340, y + 50, 440, y + 10);
      ctx.quadraticCurveTo(550, y - 45, 600, y + 14);
      ctx.lineTo(600, 400); ctx.lineTo(0, 400); ctx.fill();
    }
    if (sea) {
      ctx.fillStyle = linen;
      ctx.beginPath(); ctx.moveTo(218, 228); ctx.lineTo(218, 110); ctx.lineTo(153, 228); ctx.fill();
      ctx.fillStyle = wood;
      ctx.beginPath(); ctx.moveTo(138, 236); ctx.lineTo(253, 236); ctx.lineTo(226, 251); ctx.lineTo(155, 251); ctx.fill();
    } else {
      ctx.strokeStyle = '#283b30';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(115, 392); ctx.quadraticCurveTo(150, 265, 120, 98); ctx.stroke();
      for (let i = 0; i < 9; i++) {
        const s = i % 2 ? 1 : -1;
        ctx.fillStyle = i % 3 ? '#2b4736' : '#617754';
        ctx.beginPath();
        ctx.ellipse(130 + s * 31, 82 + i * 26, 13, 48, s * .85, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  return new CanvasTexture(canvas);
}

function rug(style: InteriorStyle) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = style.id === 'deco' ? style.fabric : style.linen;
  ctx.fillRect(0, 0, 512, 320);
  const border = style.id === 'deco' ? style.metal : style.id === 'japandi' ? style.wood : style.id === 'loft' ? style.accent : style.fabric;
  ctx.strokeStyle = border;
  for (const n of [10, 16, 29]) {
    ctx.lineWidth = n === 16 ? 4 : 2;
    ctx.strokeRect(n, n, 512 - n * 2, 320 - n * 2);
  }
  ctx.globalAlpha = .68;
  ctx.lineWidth = 3;
  if (style.id === 'scandi' || style.id === 'original') {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const x = 76 + i * 72, y = 84 + j * 76;
        ctx.beginPath();
        ctx.moveTo(x, y - 30); ctx.lineTo(x + 27, y); ctx.lineTo(x, y + 30); ctx.lineTo(x - 27, y);
        ctx.closePath(); ctx.stroke();
        if ((i + j) % 2 === 0) { ctx.fillStyle = style.accent; ctx.fillRect(x - 4, y - 4, 8, 8); }
      }
    }
  } else if (style.id === 'deco') {
    ctx.save();
    ctx.beginPath(); ctx.rect(29, 29, 454, 262); ctx.clip();
    for (const x of [29, 483]) for (const y of [29, 291]) {
      for (const r of [45, 54, 80, 148, 157]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  } else {
    ctx.fillStyle = border;
    const bands = style.id === 'coastal' ? [19, 3, 5, 3, 19] : style.id === 'loft' ? [52, 4, 14] : [3, 3, 7];
    let x = 40;
    for (const width of bands) {
      ctx.fillRect(x, 30, width, 260); ctx.fillRect(512 - x - width, 30, width, 260);
      x += width + 7;
    }
  }
  ctx.globalAlpha = .1;
  ctx.fillStyle = '#614a32';
  for (let i = 0; i < 320; i += 3) ctx.fillRect(0, i, 512, 1);
  return new CanvasTexture(canvas);
}

type Span = WalkthroughGeometry['wallSpans'][number];
function insideRoom(room: Room, span: Span, side: number) {
  const d = (span.depth / 2 + 5) * side;
  return pointInPolygon({ x: span.x - Math.sin(span.angle) * d, y: span.y + Math.cos(span.angle) * d }, room.vertices);
}

export function decorate(plan: Plan, layout: WalkthroughGeometry, group: Group, centerX: number, centerY: number,
                         place: (p: Point, angle: number) => void, add: AddSolid, resources: Resources, shadow: CanvasTexture | null) {
  const walls = new Map(plan.walls.map(wall => [wall.id, wall]));
  const hang = (p: Point, angle: number, offset: number, y: number, w: number, h: number,
                map: CanvasTexture | null, horizontal = false) => {
    if (!map) return;
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    const geometry = new PlaneGeometry(w / 100, h / 100);
    const material = new MeshStandardMaterial({ map, aoMap: horizontal ? shadow : null, roughness: .92 });
    const panel = new Mesh(geometry, material);
    panel.position.set((p.x - centerX - Math.sin(angle) * offset) / 100, y / 100,
      (p.y - centerY + Math.cos(angle) * offset) / 100);
    panel.rotation.set(horizontal ? -Math.PI / 2 : 0, -angle, 0, 'YXZ');
    if (horizontal) {
      panel.updateMatrix();
      const position = geometry.getAttribute('position').clone().applyMatrix4(panel.matrix);
      const uv = geometry.getAttribute('uv').clone();
      for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), -position.getZ(i));
      geometry.setAttribute('uv1', uv);
    }
    panel.receiveShadow = true;
    group.add(panel);
    resources.push(map, material, geometry);
  };

  let artCount = 0, rugCount = 0;
  for (const room of layout.rooms) {
    const items = plan.furniture.filter(f => pointInPolygon(f, room.vertices));
    const sofa = items.find(f => f.kind === 'sofa');
    const dining = items.find(f => f.kind === 'dining');
    const bed = items.find(f => f.kind === 'bed');
    if (!sofa && !dining && !bed) continue;
    const anchor = (sofa ?? dining ?? bed)!;
    const style = furnitureStyle(plan, anchor);
    const wallIds = new Set(room.nodeIds);
    const boundary = layout.wallSpans.filter(span => {
      const wall = walls.get(span.wallId)!;
      return wallIds.has(wall.a) && wallIds.has(wall.b);
    });
    let best: Span | undefined;
    for (const span of boundary) {
      if (span.kind === 'door') continue;
      const wall = wallStyle(plan, walls.get(span.wallId));
      if (span.kind === 'window') {
        if (wall.id === 'original' || span.width < 65) continue;
        const sign = insideRoom(room, span, 1) ? 1 : -1;
        const z = sign * (span.depth / 2 + 7);
        const width = Math.min(33, span.width * .16);
        place(span, span.angle);
        add(0, 238, z, span.width + width + 10, 2.5, 2.5, wall.metal, 'brass');
        if (wall.id === 'loft' || wall.id === 'japandi') {
          for (let i = 0; i < 6; i++) add(0, 236 - i * 4.2, z, span.width + 4, 4, 2, wall.wood, 'timber', 0, .35 * sign);
          continue;
        }
        for (const edge of [-1, 1]) {
          for (let i = 0; i < 6; i++) {
            const x = edge * (span.width / 2 + (i - 2.8) * width / 6);
            const color = wall.id === 'deco' ? wall.accent : wall.linen;
            add(x, 6, z + sign * (i % 2) * 2, width / 4.2, 232, 5,
              new Color(color).multiplyScalar(i % 2 ? 1 : .78), 'fabric');
          }
        }
        continue;
      }
      if (span.width < 165 || (best && span.width <= best.width)) continue;
      const blocked = items.some(item => {
        if (!['wardrobe', 'fridge', 'shelf', 'kitchen'].includes(item.kind)) return false;
        const dx = item.x - span.x, dy = item.y - span.y;
        const across = Math.abs(dx * Math.cos(span.angle) + dy * Math.sin(span.angle));
        const away = Math.abs(dy * Math.cos(span.angle) - dx * Math.sin(span.angle));
        return across < 75 + Math.max(item.width, item.depth) / 2 && away < 95;
      });
      if (!blocked) best = span;
    }
    if (best && artCount < 8) {
      const wall = wallStyle(plan, walls.get(best.wallId));
      const angle = best.angle + (insideRoom(room, best, 1) ? 0 : Math.PI);
      const width = Math.min(158, best.width * .58);
      const height = width / 1.5;
      const offset = best.depth / 2 + 2.3;
      place(best, angle);
      add(0, 155 - height / 2 - 3, offset, width + 6, height + 6, 4, wall.id === 'deco' ? wall.metal : wall.wood, 'timber');
      hang(best, angle, offset + 2.2, 155, width, height, artwork(wall, artCount++ % 2));
    }
    if (sofa && rugCount < 6) {
      const angle = sofa.rotation * Math.PI / 180;
      const d = sofa.depth / 2 + 58;
      const width = Math.min(290, sofa.width * 1.15), length = width * .625;
      const cornersInside = [-1, 1].every(s => [-1, 1].every(t => pointInPolygon({
        x: sofa.x + Math.cos(angle) * s * width / 2 - Math.sin(angle) * (d + t * length / 2),
        y: sofa.y + Math.sin(angle) * s * width / 2 + Math.cos(angle) * (d + t * length / 2),
      }, room.vertices)));
      if (cornersInside) {
        hang(sofa, angle, d, .65, width, length, rug(style), true);
        rugCount++;
      }
    }
    const lamp = dining ?? room.center;
    place(lamp, 0);
    const bottom = dining ? 193 : 223;
    const size = style.id === 'japandi' ? 55 : 42;
    add(0, bottom + 12, 0, 1.4, 258 - bottom, 1.4, style.metal, 'cylinder');
    add(0, 266, 0, 14, 4, 14, style.metal, 'cylinder');
    add(0, bottom, 0, size, style.id === 'japandi' ? 29 : 16, size, style.id === 'loft' ? style.metal : style.linen,
      style.id === 'japandi' ? 'sphere' : 'cylinder');
    add(0, bottom - 1, 0, size * .82, 2, size * .82, '#ffebc1', 'cylinder');
  }
}
