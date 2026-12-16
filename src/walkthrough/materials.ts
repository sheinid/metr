import {
  BoxGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
} from 'three';
import type { Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { InteriorStyle } from '../interior';
import type { WalkthroughGeometry } from './geometry';
import { wallTexture } from './finishes';

export type Resources = { dispose(): void }[];
type Span = WalkthroughGeometry['wallSpans'][number];

// UV в метрах. Рисунок продолжается над и под проёмом, без растяжения на коротких простенках.
export function wallSurfaces(group: Group, resources: Resources, centerX: number, centerY: number) {
  const batches = new Map<InteriorStyle, BoxGeometry[]>();
  function add(span: Span, style: InteriorStyle, bottom: number, height: number) {
    const { angle, width, depth } = span;
    const x = (span.x - centerX) / 100, z = (span.y - centerY) / 100;
    const section = new BoxGeometry(width / 100, height / 100, depth / 100, 1, 4, 1);
    const { position, normal, uv } = section.attributes;
    const colors: number[] = [];
    const offset = x * Math.cos(angle) + z * Math.sin(angle);
    for (let i = 0; i < position.count; i++) {
      const along = normal.getX(i) === 0 ? position.getX(i) : position.getZ(i);
      const y = position.getY(i) + (bottom + height / 2) / 100;
      uv.setXY(i, along + offset, y);
      const light = 1 - .24 * Math.exp(-y * 5) - .16 * Math.exp((y - 2.7) * 5);
      colors.push(light, light, light);
    }
    section.setAttribute('color', new Float32BufferAttribute(colors, 3));
    section.rotateY(-angle).translate(x, (bottom + height / 2) / 100, z);
    const batch = batches.get(style) ?? [];
    batch.push(section);
    batches.set(style, batch);
  }
  function finish() {
    for (const [style, parts] of batches) {
      const geometry = mergeGeometries(parts);
      parts.forEach(part => part.dispose());
      const map = wallTexture(style);
      const material = new MeshStandardMaterial({ color: map ? '#ffffff' : style.wall, map, vertexColors: true, roughness: .94 });
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      if (map) resources.push(map);
      resources.push(geometry, material);
    }
    batches.clear();
  }
  return { add, finish };
}

export function grainTexture(kind: 'fabric' | 'wood') {
  const image = document.createElement('canvas');
  image.width = image.height = 256;
  const ctx = image.getContext('2d');
  if (!ctx) return null;
  const pixels = ctx.createImageData(256, 256);
  const wood = kind === 'wood';
  let seed = 43;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      const phase = Math.PI * x / 128;
      const wave = Math.PI / 128 * (y + Math.sin(phase + Math.sin(y / 16)) * 1.65 + Math.cos(phase * 2) * 1.05);
      const v = wood ? 239 + 6 * Math.sin(wave * 33) + 6 * Math.cos(wave * 12) + seed % 9
        : 234 + seed % 15 + ((x + y) % 2) * 8;
      const i = (y * 256 + x) * 4;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(image);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.repeat.set(wood ? 1 : 2, wood ? 1 : 2);
  texture.anisotropy = 4;
  return texture;
}

// Один статический слой мягких теней для пола всей квартиры, без расчёта на каждом кадре.
export function floorOcclusion(layout: WalkthroughGeometry) {
  const { minX, minY, maxX, maxY } = layout.bounds;
  const width = maxX - minX, depth = maxY - minY;
  const scale = 768 / Math.max(width, depth);
  const mask = document.createElement('canvas');
  mask.width = Math.max(1, Math.ceil(width * scale));
  mask.height = Math.max(1, Math.ceil(depth * scale));
  const ctx = mask.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);
  ctx.fillStyle = '#000';
  for (const item of layout.colliders) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.fillRect(-item.width / 2, -item.depth / 2, item.width, item.depth);
    ctx.restore();
  }
  const canvas = document.createElement('canvas');
  canvas.width = mask.width;
  canvas.height = mask.height;
  const paint = canvas.getContext('2d');
  if (!paint) return null;
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  for (const [blur, opacity] of [[22, .38], [6, .5]]) {
    paint.globalAlpha = opacity;
    paint.filter = `blur(${Math.min(28, blur * scale)}px)`;
    paint.drawImage(mask, 0, 0);
  }
  const map = new CanvasTexture(canvas);
  map.repeat.set(100 / width, 100 / depth);
  map.offset.set(.5, .5);
  return map;
}
