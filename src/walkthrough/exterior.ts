import {
  BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  Fog, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, RepeatWrapping,
  SphereGeometry, SRGBColorSpace,
} from 'three';
import type { Material, Matrix4, Scene } from 'three';

const HAZE = '#e0edf0';
const TAU = Math.PI * 2;
const GROUND = -0.035;
const LAWN_MARGIN = 21;
const GATES = [0.65, -2.45, -1.8, 1.1];
type Brush = CanvasRenderingContext2D;
type Instance = { matrix: Matrix4; color: Color };

function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function canvas(width: number, height = width) {
  if (typeof document === 'undefined') return null;
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  return image.getContext('2d');
}

function sky() {
  const ctx = canvas(1536, 384);
  if (!ctx) return null;
  const gradient = ctx.createLinearGradient(0, 0, 0, 192);
  gradient.addColorStop(0, '#559bd5');
  gradient.addColorStop(0.65, '#86c6ed');
  gradient.addColorStop(0.9, '#b8dff2');
  gradient.addColorStop(1, HAZE);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1536, 384);

  const random = seeded(41);
  for (let i = 0; i < 39; i++) {
    const x = 68 + random() * 1400;
    const y = 102 + random() * 74;
    const r = 15 + random() * 21;
    for (let j = 0; j < 20; j++) {
      ctx.save();
      const t = random() * 2 - 1;
      ctx.translate(x + r * t, y + 2.4 * random() + t * 1.8);
      ctx.scale(r * (0.25 + random() * 0.44), (1.16 - t * t) * (1.1 + random() * 4.2));
      const wisp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      wisp.addColorStop(0, '#fffdf65e');
      wisp.addColorStop(1, '#fffdf600');
      ctx.fillStyle = wisp;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }
  return ctx;
}

function stone() {
  const ctx = canvas(256);
  if (!ctx) return null;
  const random = seeded(351);
  ctx.fillStyle = '#b7ac97';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = -(y % 64); x < 256; x += 64) {
      ctx.fillStyle = ['#d4cbb9', '#ddd3c1', '#d7cdbb', '#d9cfbf'][Math.floor(random() * 4)];
      ctx.fillRect(x, y, 63, 31);
      ctx.fillStyle = '#fff9ee66';
      ctx.fillRect(x, y, 63, 1);
    }
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 2 ? '#75593b10' : '#fffdf426';
    ctx.fillRect(random() * 256, random() * 256, 1.4, 1);
  }
  return ctx;
}

function glazing() {
  const ctx = canvas(128, 192);
  if (!ctx) return null;
  ctx.fillStyle = '#585b5c';
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#efecdc';
  ctx.fillRect(6, 10, 118, 182);
  const glass = ctx.createLinearGradient(0, 0, 0, 192);
  glass.addColorStop(0, '#acc7d4');
  glass.addColorStop(0.56, '#7393a3');
  glass.addColorStop(1, '#455f68');
  ctx.fillStyle = glass;
  ctx.fillRect(10, 14, 110, 173);
  ctx.fillStyle = '#d4e5e940';
  ctx.beginPath();
  ctx.moveTo(10, 83);
  ctx.lineTo(120, 25);
  ctx.lineTo(120, 55);
  ctx.lineTo(10, 113);
  ctx.fill();
  ctx.fillStyle = '#e8e4d35c';
  ctx.fillRect(15, 14, 14, 173);
  ctx.fillRect(107, 14, 11, 173);
  ctx.fillStyle = '#ebeddf';
  ctx.fillRect(75, 12, 4, 177);
  ctx.fillRect(8, 58, 114, 4);
  ctx.fillStyle = '#2c393d4a';
  ctx.fillRect(6, 10, 118, 14);
  ctx.fillRect(6, 24, 8, 168);
  return ctx;
}

// Пятна света и отдельные листья по краям читаются даже в маленьком проёме.
function foliage() {
  const ctx = canvas(256);
  if (!ctx) return null;
  ctx.fillStyle = '#69944703';
  ctx.fillRect(0, 0, 256, 256);
  const random = seeded(79);
  for (let i = 0; i < 132; i++) {
    const a = i * 2.4;
    const r = 99 * Math.sqrt(random());
    const x = 128 + r * Math.cos(a);
    const y = 128 + r * Math.sin(a);
    const tone = 77 - y * 0.24 + random() * 22;
    for (let j = 0; j < 31; j++) {
      const t = random() * TAU;
      const d = 22 * Math.sqrt(random());
      const light = tone + random() * 17 - Math.sin(t) * 5;
      ctx.fillStyle = `hsl(${120 - light * 0.9} 41% ${light}%)`;
      ctx.beginPath();
      ctx.ellipse(x + d * Math.cos(t), y + d * Math.sin(t), 4 + random() * 4, 2.4 + random() * 3, t, 0, TAU);
      ctx.fill();
    }
  }
  return ctx;
}

function crownGeometry() {
  const geometry = new BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];
  // Выгнутые пучки с наклоном в разные стороны дают объём и неровный контур вблизи.
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4;
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        const r = 0.43 - x * x * 0.26 - y * y * 0.22;
        const n = positions.length / 3;
        positions.push(Math.sin(a) * r + 0.55 * x * Math.cos(a), y * 0.54 + 0.08 * Math.cos(i * 3 + x), Math.cos(a) * r - 0.55 * x * Math.sin(a));
        uvs.push(0.5 + x * 0.5, 0.5 + y * 0.5);
        if (x < 1 && y < 1) indices.push(n, n + 1, n + 3, n + 3, n + 1, n + 4);
      }
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

// Один объёмный пучок травы с соцветиями используется для всех клумб.
function flowers() {
  const positions: number[] = [];
  const colors: number[] = [];
  const random = seeded(32);
  function vertex(x: number, y: number, z: number, color: string) {
    positions.push(x, y, z);
    new Color(color).toArray(colors, colors.length);
  }
  for (let i = 0; i < 32; i++) {
    const x = (random() - 0.5) * 0.82;
    const z = (random() - 0.5) * 0.64;
    const h = random() * 0.4 + 0.21;
    const a = random() * TAU;
    const dx = Math.cos(a) * 0.062;
    const dz = Math.sin(a) * 0.062;
    vertex(x - dx, 0, z - dz, '#305535');
    vertex(x + dx, 0, z + dz, '#305535');
    vertex(x * 1.55, h, z * 1.45, i % 2 ? '#a6bd6d' : '#dcde87');
    if (i % 5) continue;
    const y = h * 0.7 + 0.31;
    const color = ['#fc9961', '#a16cc8', '#ecc662', '#ee99a1'][i % 4];
    vertex(x - 0.012, 0, z, '#295339');
    vertex(x + 0.012, 0, z, '#295339');
    vertex(x, y, z, '#96b866');
    for (let j = 0; j < 5; j++) {
      const t = j * TAU / 5;
      vertex(x, y - 0.045, z, color);
      vertex(x + Math.sin(t) * 0.063, y + 0.052, z + Math.cos(t) * 0.063, '#fff3cb');
      vertex(x + Math.sin(t + 1.4) * 0.06, y + 0.033, z + Math.cos(t + 1.4) * 0.06, color);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geo;
}

function landscape(halfX: number, halfZ: number) {
  const lawn = canvas(1024);
  if (!lawn) return null;
  const w = 2 * (halfX + LAWN_MARGIN);
  const d = 2 * (halfZ + LAWN_MARGIN);
  lawn.translate(512, 512);
  lawn.scale(1024 / w, 1024 / d);
  lawn.fillStyle = '#98b578';
  lawn.fillRect(-w / 2, -d / 2, w, d);
  const grass = seeded(11);
  for (let i = 0; i < 3800; i++) {
    lawn.fillStyle = i % 2 ? '#5181481a' : '#d6d86e26';
    lawn.beginPath();
    lawn.ellipse((grass() - 0.5) * w, (grass() - 0.5) * d, grass() * 1.3, grass() * 0.9, grass() * TAU, 0, TAU);
    lawn.fill();
  }

  // Дорожки, бордюры и мягкие тени запекаются вместе с газоном, без прохода карты теней.
  const paths = new Path2D();
  for (const margin of [4.6, 16]) {
    paths.roundRect(-halfX - margin, -halfZ - margin, 2 * (halfX + margin), 2 * (halfZ + margin), margin * 0.75);
  }
  for (let side = 0; side < 4; side++) {
    const gate = GATES[side];
    const edge = side % 2 ? halfX : halfZ;
    const branch = new Path2D();
    branch.moveTo(gate, 0.6);
    branch.bezierCurveTo(gate, -7, gate + 2, -9, gate + 2, -16);
    branch.lineTo(gate + 2, -24);
    paths.addPath(branch, new DOMMatrix().rotate(side * 90).translate(0, -edge));
  }
  for (const [size, color] of [[2.28, '#778255'], [2.14, '#f4e3bf'], [1.84, '#d4c2a1']] as const) {
    lawn.lineWidth = size;
    lawn.strokeStyle = color;
    lawn.stroke(paths);
  }

  lawn.lineWidth = 1.81;
  lawn.strokeStyle = '#796d5547';
  lawn.setLineDash([0.03, 0.62]);
  lawn.stroke(paths);
  lawn.setLineDash([]);
  return lawn;
}

export function addExterior(scene: Scene, width: number, depth: number, resources: { dispose(): void }[]): number {
  const halfX = Math.max(3.2, width / 2);
  const halfZ = Math.max(3.2, depth / 2);
  const diagonal = Math.hypot(halfX, halfZ);
  const radius = Math.hypot(halfX + 42, halfZ + 42);
  scene.background = new Color(HAZE);
  scene.fog = new Fog(HAZE, Math.max(12, 2 * diagonal), 32 + 2 * diagonal);

  // Для неба, листвы и газона сохраняем цвета иллюстрации при смене экспозиции интерьера.
  function texture(ctx: Brush | null) {
    if (!ctx) return null;
    const map = new CanvasTexture(ctx.canvas);
    map.colorSpace = SRGBColorSpace;
    resources.push(map);
    return map;
  }
  const skyMap = texture(sky());
  const dome = new Mesh(new SphereGeometry(radius, 48, 24),
    new MeshBasicMaterial({ map: skyMap, color: skyMap ? 0xffffff : HAZE, side: BackSide,
      fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = 2;
  scene.add(dome);
  resources.push(dome.material, dome.geometry);

  function ground(ctx: Brush | null, w: number, d: number, paved = false) {
    const map = texture(ctx);
    if (map && paved) {
      map.wrapS = map.wrapT = RepeatWrapping;
      map.repeat.set(w / 3.2, d / 3.2);
    } else if (map) {
      // За домами достаточно растянуть край газона, сохранив подробности рядом с крыльцом.
      map.repeat.set(w / (halfX + LAWN_MARGIN) / 2, d / (halfZ + LAWN_MARGIN) / 2);
      map.offset.set((1 - map.repeat.x) / 2, (1 - map.repeat.y) / 2);
    }
    if (map) map.anisotropy = 4;
    const material = paved ? new MeshLambertMaterial({ map, color: map ? 0xffffff : '#d7cdbb' })
      : new MeshBasicMaterial({ map, color: map ? 0xffffff : '#98b578', toneMapped: false });
    const deck = new Mesh(new PlaneGeometry(w, d), material);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = GROUND + (paved ? 0.012 : 0);
    deck.receiveShadow = paved;
    scene.add(deck);
    resources.push(deck.material, deck.geometry);
  }

  const lawn = landscape(halfX, halfZ);
  const frame = new Object3D();
  const part = new Object3D();
  const batches: { geometry: BufferGeometry; material: Material; items: Instance[] }[] = [];
  function batch(geometry: BufferGeometry, material: Material) {
    const items: Instance[] = [];
    batches.push({ geometry, material, items });
    return (u: number, y: number, v: number, x: number, h: number, z: number, color: string | Color, yaw = 0, tilt = 0) => {
      part.position.set(u, y, -v);
      part.scale.set(x, h, z);
      part.rotation.set(tilt, yaw, 0, 'YXZ');
      part.updateMatrix();
      items.push({ matrix: frame.matrix.clone().multiply(part.matrix), color: new Color(color) });
    };
  }
  const panel = new PlaneGeometry();
  const block = new BoxGeometry();
  const tapered = new CylinderGeometry(0.56, 1, 1, 7, 1, true);
  const solid = new MeshLambertMaterial();
  const glass = texture(glazing());
  const pane = new MeshBasicMaterial({ map: glass, color: glass ? 0xffffff : '#7094a0', toneMapped: false });
  const crown = crownGeometry();
  const shoots = flowers();
  const leaves = new MeshBasicMaterial({ side: DoubleSide, alphaTest: 0.4, map: texture(foliage()), toneMapped: false });
  const blooms = new MeshBasicMaterial({ side: DoubleSide, vertexColors: true, toneMapped: false });
  resources.push(panel, block, tapered, crown, shoots, solid, pane, leaves, blooms);
  const box = batch(block, solid);
  const stem = batch(tapered, solid);
  const placeWindow = batch(panel, pane);
  const tuft = batch(crown, leaves);
  const bloom = batch(shoots, blooms);

  function shade(u: number, v: number, rx: number, rz: number, color = '#193b28a8') {
    if (!lawn) return;
    lawn.save();
    lawn.translate(u, v);
    lawn.scale(rx, rz);
    const gradient = lawn.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, '#1b402700');
    lawn.fillStyle = gradient;
    lawn.fillRect(-1, -1, 2, 2);
    lawn.restore();
  }

  const random = seeded(9341);
  function cluster(u: number, y: number, v: number, span: number, height: number, color: Color) {
    tuft(u, y, v, span * (0.9 + random() * 0.18), height * 1.06, span, color, random() * TAU, random() * 0.42 - 0.21);
  }

  function tree(u: number, v: number, height: number, radius: number, color: string) {
    const bark = '#746050';
    const fork = height * 0.27;
    const wood = Math.min(0.16, height * 0.021);
    shade(u, v, radius * 1.4, radius * 1.16, '#173d297d');
    const dx = (Math.cos(frame.rotation.y) - Math.sin(frame.rotation.y)) * 0.26 * height;
    const dz = (Math.cos(frame.rotation.y) + Math.sin(frame.rotation.y)) * -0.22 * height;
    for (let i = 0; i < 9; i++) {
      const x = u + dx + radius * Math.cos(i * 2.4) * 0.62;
      const z = v + dz + radius * Math.sin(i * 2.4) * 0.62;
      shade(x, z, radius * 0.81, radius * 0.69, '#193b284c');
    }
    shade(u, v, 0.68, 0.6, '#2f321ede');
    stem(u, GROUND + fork, v, wood, fork * 2, wood, bark);
    const start = random() * TAU;
    for (let i = 0; i < 9; i++) {
      const a = start + i * 2.4;
      const offset = radius * (i < 6 ? 0.56 : 0.28);
      const x = offset * Math.sin(a);
      const z = -offset * Math.cos(a);
      const y = height * (0.49 + 0.04 * i + random() * 0.05);
      const h = y - fork - i * height * 0.022;
      stem(u + x / 2, y - h / 2, v + z / 2, wood * 0.5, Math.hypot(offset, h), wood * 0.5,
        bark, a, Math.atan2(offset, h));
      const tint = new Color(color).multiplyScalar(0.58 + i * 0.08 + random() * 0.34);
      cluster(u + x, y, v + z, radius * (1.25 + random() * 0.34), height * 0.43, tint);
    }
  }

  function flowerBed(u: number, v: number, span: number, size: number) {
    shade(u, v, span * 0.78, size * 1.45);
    if (lawn) {
      lawn.fillStyle = '#637248';
      lawn.beginPath();
      lawn.roundRect(u - span / 2, v - size * 0.72, span, 1.28 * size, size * 0.5);
      lawn.fill();
    }
    const count = Math.ceil(span / (0.62 * size));
    for (let i = 0; i < count; i++) {
      const x = u - span / 2 + span * (i + 0.5) / count;
      const h = (0.62 + 0.42 * random()) * size;
      const shrub = new Color(i % 3 ? '#72a871' : '#a9bd65');
      cluster(x, h * 0.44, v + random() * 0.2, 1.32 * size, h, shrub);
      if (v > 10) continue;
      const x0 = x + random() * 0.12 - 0.06;
      const z0 = v - size * 0.45 + random() * 0.15;
      shade(x0, z0, 0.7, 0.53, '#133322d0');
      bloom(x0, GROUND, z0, 0.84, 0.83 + random() * 0.29, 0.69, '#ffffff', random() * Math.PI);
    }
  }

  function bench(u: number, v: number) {
    const metal = '#394444';
    if (lawn) {
      lawn.fillStyle = '#d4c2a1';
      lawn.fillRect(u - 1.34, v - 0.8, 2.68, 1.34);
    }
    shade(u, v, 1.6, 0.75);
    for (const sign of [-1, 1]) {
      const x = u + sign * 0.73;
      box(x, 0.19, v - 0.17, 0.066, 0.45, 0.065, metal);
      box(x, 0.4, v + 0.22, 0.066, 0.88, 0.065, metal);
      box(x, 0.36, v, 0.065, 0.07, 0.49, metal);
    }
    for (let i = 0; i < 3; i++) {
      box(u, 0.42, v - 0.19 + i * 0.15, 1.92, 0.05, 0.13, '#ae7043');
      box(u, 0.575 + i * 0.12, v + 0.17, 1.92, 0.095, 0.05, '#b77746');
    }
    const post = u + Math.sign(u) * 1.43;
    shade(post, v, 0.4, 0.28);
    box(post, 0.16, v, 0.16, 0.39, 0.16, metal);
    stem(post, 1.41, v, 0.061, 2.89, 0.061, metal);
    box(post, 2.75, v, 0.24, 0.05, 0.24, metal);
    box(post, 2.93, v, 0.19, 0.31, 0.19, '#fff3ce');
    box(post, 3.09, v, 0.31, 0.055, 0.31, metal);
  }

  const facades = ['#e5bf99', '#c67f61', '#bbc8c3', '#e7bf8c', '#dfd6c6'];
  function house(u: number, v: number, span: number, floors: number, style: number, distant = false) {
    const height = floors * 3.12;
    const light = '#e6d9c6';
    const iron = '#49565a';
    const finish = facades[style % facades.length];
    const bays = Math.min(12, Math.max(3, Math.round(span / 3.15)));
    const step = span / bays;
    box(u, height / 2 + GROUND, v + 3.8, span, height, 7.6, finish);
    box(u, height - 0.11, v + 3.8, span + 0.36, 0.25, 7.98, light);
    box(u + span * 0.24, height + 0.47, v + 4.5, 2.2, 1.05, 2.8, iron);
    if (!distant) {
      box(u, 0.26, v - 0.04, span, 0.59, 0.1, '#a08c7d');
      box(u, 3.14, v - 0.08, span, 0.18, 0.25, light);
      box(u, height - 0.4, v - 0.04, span, 0.12, 0.12, iron);
    }
    for (let i = 0; i < bays; i++) {
      const x = u + step * (i + 0.5) - span / 2;
      const balcony = !distant && (i + style) % 3 === 1;
      if (balcony) box(x, height / 2, v - 0.05, 2.45, height - 0.4, 0.12, '#93847a');
      for (let floor = 0; floor < floors; floor++) {
        const base = floor * 3.12;
        const entry = !floor && i === Math.floor(bays / 2);
        const tall = entry || (balcony && floor > 0);
        const tint = ['#e5e9ec', '#ffffff', '#b6c6c8', '#fff1de'][Math.floor(random() * 4)];
        placeWindow(x, base + (tall ? 1.27 : 1.68), v - (entry ? 0.16 : balcony ? 0.135 : 0.028), tall ? 1.78 : 1.44,
          tall ? 2.49 : 1.72, 1, tint);
        if (distant) continue;
        if (entry) {
          if (lawn) {
            lawn.fillStyle = '#d4c2a1';
            lawn.fillRect(x - 1.13, 15.3, 2.26, v - 15.3);
          }
          box(x, 2.67, v - 0.61, 2.6, 0.16, 1.29, iron);
          box(x, 0.045, v - 0.57, 2.4, 0.16, 1.22, light);
        }
        if (balcony && floor) {
          box(x, base, v - 0.57, 2.55, 0.17, 1.3, light);
          box(x, base + 0.94, v - 1.14, 2.44, 0.065, 0.07, iron);
          for (const sign of [-1, 1]) box(x + sign * 1.18, base + 0.94, v - 0.6, 0.05, 0.065, 1.12, iron);
          if ((style + floor) % 2) {
            box(x, base + 0.8, v - 1.25, 1.25, 0.26, 0.24, '#8b4e37');
            for (const j of [-1, 0, 1]) tuft(x + j * 0.42, base + 1.01, v - 1.25, 0.58, 0.42, 0.47, '#76a64c');
          }
          for (let j = -2; j <= 2; j++) box(x + j * 0.59, base + 0.48, v - 1.14, 0.05, 0.9, 0.05, iron);
        } else if (!entry) box(x, base + 0.79, v - 0.12, 1.65, 0.095, 0.29, light);
      }
    }
    if (!distant) {
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          for (let floor = 0; floor < floors; floor++) {
            placeWindow(u + sign * (span / 2 + 0.028), floor * 3.12 + 1.68, v + 2.1 + i * 3.4, 1.35, 1.72, 1,
              '#bac9c9', sign * Math.PI / 2);
          }
        }
      }
    }
  }

  // В каждой четверти u идёт вдоль фасада, а v отсчитывается от края зоны прогулки наружу.
  const greens = ['#98c466', '#63b684', '#c5c666', '#65a585'];
  for (let side = 0; side < 4; side++) {
    const angle = side * Math.PI / 2;
    const edge = side % 2 ? halfX : halfZ;
    const half = side % 2 ? halfZ : halfX;
    frame.position.set(Math.sin(angle) * edge, 0, -Math.cos(angle) * edge);
    frame.rotation.y = -angle;
    frame.updateMatrix();
    lawn?.save();
    lawn?.rotate(angle);
    lawn?.translate(0, -edge);
    lawn?.scale(1, -1);
    const gate = GATES[side];
    const seat = [-3.26, 1.42, 1.85, -3.72][side];
    bench(seat, 5.85);
    for (const sign of [-1, 1]) {
      const i = (side + (sign > 0 ? 1 : 0)) % 4;
      const near = sign * Math.min(half + 0.85, 5.18);
      tree(near, 2.82, sign < 0 ? 4.45 + side * 0.31 : 5.6, 1.7,
        side === 3 && sign < 0 ? '#de9772' : greens[i]);
      const end = gate + sign * 1.48;
      const length = Math.abs(near - end);
      flowerBed((near + end) / 2, 1.62, length, 0.79);
      flowerBed(sign * (half + 1.6), 3.02, 2.65, 1.04);
      tree(sign * (half + 2.7), 8.8 + random() * 1.8, 7.4, 2.74, greens[(i + 1) % 4]);
      tree(gate + sign * 4.85 + 1.5, 12.5 + random(), 7 + random() * 2.3, 1.27, greens[(i + 2) % 4]);
      flowerBed(gate + sign * 4.8 + 1.25, 8.4, 4.7, 1.24);
      flowerBed(sign * (half + 5.3), 13.4, 5, 1.31);
      const extra = Math.max(0, Math.min(5, Math.floor((half - 5) / 6)));
      for (let j = 1; j <= extra; j++) {
        const x = sign * (5 + (half - 5) * j / extra);
        tree(x, 2.9, 4.7 + random(), 1.65, greens[(i + j) % 4]);
        flowerBed(x, 1.57, 3.5, 0.77);
      }
      const span = half + 10;
      house(gate + sign * (3.3 + span / 2), 19 + random() * 3.4, span, 3 + (i + side) % 3, side * 2 + i);
    }
    tree(half + 5.8, 5.8, 6.6, 2.48, '#7aa460');
    tree(half + 11.6, 9.8, 9.4, 2.15, '#568e74');
    tree(-half - 11.35, 16.65, 8.2, 1.68, '#8eac5c');
    tree(gate - 0.73, 19.8, 5.25, 1.42, side % 2 ? '#8bb574' : '#eda18c');
    flowerBed(gate - 1, 18.5, 3.2, 0.85);
    for (let i = -1; i <= 1; i++) {
      const span = (half + 32) * 2 / 3;
      house(i * span, 33 + random() * 1.1, span - 0.9, i ? 4 + (side + i + 2) % 3 : 2 + side % 2, side + i + 1, true);
    }
    lawn?.restore();
  }

  ground(lawn, 2 * (halfX + 39), 2 * (halfZ + 39));
  ground(stone(), halfX * 2, halfZ * 2, true);
  for (const { geometry, material, items } of batches) {
    const mesh = new InstancedMesh(geometry, material, items.length);
    items.forEach(({ matrix, color }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color); });
    scene.add(mesh);
    resources.push(mesh);
  }
  // Даже у дальнего угла плана противоположный край небосвода остаётся в пределах видимости камеры.
  return Math.ceil(radius + diagonal + 3);
}
