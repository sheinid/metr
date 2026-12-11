import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Fog,
  HemisphereLight, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  RepeatWrapping, Scene, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, Vector2, WebGLRenderer,
} from 'three';
import type { ColorRepresentation, Matrix4 } from 'three';
import type { Point } from '../geometry';
import type { Furniture, Plan } from '../model';
import type { WalkthroughGeometry } from './geometry';

const SCALE = 0.01;
const WALL_HEIGHT = 270;
const DOOR_HEIGHT = 210;
const WINDOW_SILL = 87;
const WINDOW_TOP = 220;
const EYE_HEIGHT = 1.6;

const plaster = '#e9e3d8';
const trim = '#c9baaa';
const wood = '#8d6a53';
const linen = '#f9f4e9';
const porcelain = '#f5f7f4';

type BatchKind = 'box' | 'cylinder' | 'sphere' | 'finish';
type AddSolid = (x: number, bottom: number, z: number, width: number, height: number, depth: number,
                 color: ColorRepresentation, kind?: BatchKind) => void;

function furnish(item: Furniture, add: AddSolid) {
  const { width: w, depth: d, color } = item;
  const slab = (bottom: number, height: number, width = w, depth = d, shade: ColorRepresentation = color) =>
    add(0, bottom, 0, width, height, depth, shade);
  switch (item.kind) {
    case 'sofa':
    case 'chair': {
      const arm = Math.min(18, w * 0.14);
      const back = Math.min(20, d * 0.22);
      slab(5, 28);
      add(0, 25, -d / 2 + back / 2, w, 62, back, color);
      for (const side of [-1, 1]) {
        add(side * (w - arm) / 2, 30, back / 2, arm, 32, d - back, color);
      }
      const cushionWidth = w - arm * 2;
      const cushions = item.kind === 'sofa' ? Math.min(3, Math.max(2, Math.round(w / 75))) : 1;
      const cushionColor = new Color(color).lerp(new Color(linen), 0.18);
      for (let i = 0; i < cushions; i++) {
        const width = cushionWidth / cushions;
        add(-cushionWidth / 2 + width * (i + 0.5), 33, back / 2, width * 0.98, 11, (d - back) * 0.99, cushionColor);
      }
      break;
    }
    case 'bed':
      slab(4, 25, w, d, wood);
      slab(29, 21, w * 0.96, d * 0.96, linen);
      add(0, 0, -d * 0.465, w, 98, d * 0.07, wood);
      add(0, 50, d * 0.13, w * 0.96, 7, d * 0.68, color);
      for (const side of [-1, 1]) add(side * w * 0.23, 48, -d * 0.29, w * 0.4, 14, d * 0.22, linen, 'sphere');
      break;
    case 'table':
    case 'desk':
    case 'dining': {
      const top = item.kind === 'table' ? 45 : 75;
      const leg = Math.min(w * 0.13, d * 0.16, 5);
      slab(top - 4, 4);
      for (const x of [-w * 0.41, w * 0.41]) {
        for (const z of [-d * 0.4, d * 0.4]) add(x, 0, z, leg, top - 4, leg, wood);
      }
      break;
    }
    case 'wardrobe': {
      const height = d < 42 ? 65 : 214;
      const panels = Math.min(5, Math.max(1, Math.round(w / 60)));
      slab(5, height - 5, w, d * 0.96);
      for (let i = 0; i < panels; i++) {
        const panel = w / panels;
        const x = -w / 2 + panel * (i + 0.5);
        add(x, 6, d * 0.49, panel * 0.98, height - 8, d * 0.02, color);
        add(x + panel * 0.3, height * 0.48, d * 0.49, panel * 0.04, 13, d * 0.02, wood, 'finish');
      }
      break;
    }
    case 'shelf': {
      const side = Math.min(3, w * 0.1);
      for (const x of [-(w - side) / 2, (w - side) / 2]) add(x, 0, 0, side, 155, d, color);
      for (const bottom of [6, 43, 80, 117, 152]) slab(bottom, 3);
      break;
    }
    case 'kitchen': {
      slab(5, 80);
      slab(85, 5, w, d, linen);
      const sink = Math.min(45, w * 0.3);
      add(-w * 0.27, 90, 0, sink, 1, d * 0.64, '#889a99');
      add(-w * 0.27, 91, -d * 0.23, sink * 0.12, 12, d * 0.12, '#aab4b1', 'cylinder');
      if (w > 100) {
        const stove = Math.min(52, w * 0.24);
        add(w * 0.23, 90, 0, stove, 1, d * 0.75, '#3d4244');
        for (const x of [-0.23, 0.23]) {
          for (const z of [-0.19, 0.19]) add(w * 0.23 + stove * x, 91, d * z, stove * 0.28, 1, d * 0.24, '#666d6b', 'cylinder');
        }
      }
      break;
    }
    case 'fridge':
      slab(0, 176, w, d * 0.97);
      add(0, 3, d * 0.485, w * 0.99, 111, d * 0.03, color);
      add(0, 115, d * 0.485, w * 0.99, 59, d * 0.03, color);
      add(w * 0.32, 96, d * 0.48, w * 0.05, 14, d * 0.04, '#717777', 'finish');
      add(w * 0.32, 121, d * 0.48, w * 0.05, 14, d * 0.04, '#717777', 'finish');
      break;
    case 'bath':
      slab(2, 43);
      for (const side of [-1, 1]) {
        add(side * w * 0.46, 45, 0, w * 0.08, 12, d, porcelain);
        add(0, 45, side * d * 0.45, w * 0.84, 12, d * 0.1, porcelain);
      }
      slab(45, 2, w * 0.84, d * 0.8, porcelain);
      break;
    case 'sink':
      slab(0, 79, w * 0.86, d * 0.85);
      add(0, 79, 0, w, 9, d, porcelain, 'sphere');
      add(0, 87, -d * 0.24, w * 0.09, 10, d * 0.13, '#889a99', 'cylinder');
      break;
    case 'toilet':
      add(0, 0, d * 0.05, w * 0.62, 33, d * 0.56, color, 'cylinder');
      add(0, 24, d * 0.12, w * 0.96, 20, d * 0.73, porcelain, 'sphere');
      add(0, 20, -d * 0.36, w, 58, d * 0.28, porcelain);
      break;
    case 'plant':
      add(0, 0, 0, w * 0.55, 33, d * 0.55, '#a47256', 'cylinder');
      add(0, 26, 0, w * 0.1, 55, d * 0.1, wood, 'cylinder');
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        add(Math.cos(angle) * w * 0.22, 52 + i * 5, Math.sin(angle) * d * 0.22, w * 0.52, 26, d * 0.52,
          i % 2 ? color : '#688268', 'sphere');
      }
      break;
    case 'lamp':
      add(0, 0, 0, w * 0.73, 4, d * 0.73, wood, 'cylinder');
      add(0, 4, 0, w * 0.09, 132, d * 0.09, wood, 'cylinder');
      add(0, 131, 0, w, 26, d, color, 'cylinder');
      break;
  }
}

function floorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const shades = ['#d4b28e', '#e3c6a5', '#dabb97', '#dfc09d', '#d9b791'];
  for (let row = 0; row < 8; row++) {
    for (let board = -1; board < 2; board++) {
      const x = board * 128 + (row * 47) % 128;
      const y = row * 32;
      context.fillStyle = shades[(row * 2 + board + 1) % shades.length];
      context.fillRect(x, y, 128, 32);
      context.fillStyle = '#81614036';
      context.fillRect(x, y, 128, 1);
      context.fillRect(x, y, 1, 32);
    }
    for (let grain = 1; grain <= 5; grain++) {
      context.strokeStyle = grain % 2 ? '#f6dfbd33' : '#9a795124';
      const y = row * 32 + grain * 5;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(72, y + grain, 156, y - grain, 256, y);
      context.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.55, 0.78);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createWalkthroughScene(plan: Plan, layout: WalkthroughGeometry) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context });
  const pixelRatioLimit = window.matchMedia('(pointer: coarse)').matches ? 1.25 : 1.6;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioLimit));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.23;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const { minX, minY, maxX, maxY } = layout.bounds;
  const width = (maxX - minX) * SCALE;
  const depth = (maxY - minY) * SCALE;
  const extent = Math.max(width, depth);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const scene = new Scene();
  const sky = new Color('#dbe8ed');
  scene.background = sky;
  scene.fog = new Fog(sky, Math.max(11, extent * 0.9), Math.max(27, extent * 1.8));

  const camera = new PerspectiveCamera(65, 1, 0.035, Math.max(35, extent * 3));
  scene.add(new HemisphereLight('#fff8e9', '#b0b4b1', 2.0));
  const sun = new DirectionalLight('#fff1db', 2.1);
  sun.position.set(-extent * 0.5, 5 + extent * 0.65, -extent * 0.43);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const shadowSize = Math.max(5, extent * 0.75);
  Object.assign(sun.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, far: extent * 2 + 10 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.012;
  scene.add(sun);

  const geometries = {
    box: new BoxGeometry(),
    cylinder: new CylinderGeometry(0.5, 0.5, 1, 20),
    sphere: new SphereGeometry(0.5, 16, 12),
  };
  const resources: { dispose: () => void }[] = [sun.shadow, ...Object.values(geometries)];
  const solids = new MeshStandardMaterial({ roughness: 0.82 });
  // Отделка совпадает с плоскостями стен и фасадов. Смещаем только её глубину при отрисовке.
  const finishMaterial = new MeshStandardMaterial({
    roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const glass = new MeshStandardMaterial({ color: '#b8d5e0', transparent: true, opacity: 0.27, roughness: 0.2, depthWrite: false });
  const instances: Record<BatchKind, { matrix: Matrix4; color: Color }[]> = { box: [], cylinder: [], sphere: [], finish: [] };
  const assembly = new Object3D();
  const part = new Object3D();
  const place = (p: Point, angle: number) => {
    assembly.position.set((p.x - centerX) * SCALE, 0, (p.y - centerY) * SCALE);
    assembly.rotation.y = -angle;
    assembly.updateMatrix();
  };
  const add: AddSolid = (x, bottom, z, w, h, d, color, kind = 'box') => {
    part.position.set(x * SCALE, (bottom + h / 2) * SCALE, z * SCALE);
    part.scale.set(w * SCALE, h * SCALE, d * SCALE);
    part.updateMatrix();
    instances[kind].push({ matrix: assembly.matrix.clone().multiply(part.matrix), color: new Color(color) });
  };
  resources.push(solids, finishMaterial, glass);

  for (const span of layout.wallSpans) {
    place(span, span.angle);
    const { width: w, depth: d } = span;
    if (span.kind === 'wall') {
      add(0, 0, 0, w, WALL_HEIGHT, d, plaster);
      add(0, 0, 0, w, 7, d + 2.4, trim);
    } else if (span.kind === 'door') {
      add(0, DOOR_HEIGHT, 0, w, WALL_HEIGHT - DOOR_HEIGHT, d, plaster);
      const frame = Math.min(w / 4, 4);
      add(0, DOOR_HEIGHT, 0, w + frame * 2, frame, d + 2.5, wood, 'finish');
      for (const side of [-1, 1]) add(side * (w + frame) / 2, 0, 0, frame, DOOR_HEIGHT, d + 2.5, wood, 'finish');
    } else {
      const h = WINDOW_TOP - WINDOW_SILL;
      const frame = Math.min(w / 4, 4);
      add(0, 0, 0, w, WINDOW_SILL, d, plaster);
      add(0, 0, 0, w, 7, d + 2.4, trim);
      add(0, WINDOW_TOP, 0, w, WALL_HEIGHT - WINDOW_TOP, d, plaster);
      add(0, WINDOW_SILL, 0, w, 3, d + 5, linen);
      add(0, WINDOW_TOP - 3, 0, w, 3, d, linen);
      for (const x of [-(w - frame) / 2, 0, (w - frame) / 2]) add(x, WINDOW_SILL + 3, 0, frame, h - 6, Math.min(6, d), linen);
      const pane = new Mesh(geometries.box, glass);
      pane.position.set(assembly.position.x, (WINDOW_SILL + h / 2) * SCALE, assembly.position.z);
      pane.scale.set(w * SCALE, (h - 6) * SCALE, 0.012);
      pane.rotation.y = assembly.rotation.y;
      scene.add(pane);
    }
  }
  for (const item of plan.furniture) {
    place(item, item.rotation * Math.PI / 180);
    furnish(item, add);
  }
  for (const kind of Object.keys(instances) as BatchKind[]) {
    const batch = instances[kind];
    if (!batch.length) continue;
    const geometry = kind === 'finish' ? geometries.box : geometries[kind];
    const material = kind === 'finish' ? finishMaterial : solids;
    const mesh = new InstancedMesh(geometry, material, batch.length);
    batch.forEach(({ matrix, color }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color); });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    resources.push(mesh);
  }

  const groundGeometry = new PlaneGeometry(width + 20, depth + 20);
  const groundMaterial = new MeshStandardMaterial({ color: '#c4c3b9', roughness: 1 });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.024;
  ground.receiveShadow = true;
  scene.add(ground);
  resources.push(groundGeometry, groundMaterial);

  const texture = floorTexture();
  const ceiling = new MeshStandardMaterial({ color: '#eee9df', roughness: 1, side: BackSide });
  resources.push(ceiling);
  if (texture) resources.push(texture);
  for (const room of layout.rooms) {
    const polygon = new Shape(room.vertices.map(p => new Vector2((p.x - centerX) * SCALE, (centerY - p.y) * SCALE)));
    const surface = new ShapeGeometry(polygon);
    const finish = new Color(room.label?.color ?? '#eee5d9').lerp(new Color('#fff9ec'), 0.36);
    const floor = new MeshStandardMaterial({ color: finish, map: texture, roughness: 0.92 });
    const deck = new Mesh(surface, floor);
    deck.rotation.x = -Math.PI / 2;
    deck.receiveShadow = true;
    const lid = new Mesh(surface, ceiling);
    lid.rotation.x = -Math.PI / 2;
    lid.position.y = WALL_HEIGHT * SCALE;
    scene.add(deck, lid);
    resources.push(surface, floor);
  }

  renderer.shadowMap.needsUpdate = true;
  return {
    canvas,
    resize(w: number, h: number) {
      camera.fov = w < h ? 76 : 65;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    },
    draw(position: Point, angle: number, pitch: number) {
      camera.position.set((position.x - centerX) * SCALE, EYE_HEIGHT, (position.y - centerY) * SCALE);
      const reach = Math.cos(pitch);
      camera.lookAt(camera.position.x + Math.cos(angle) * reach, EYE_HEIGHT + Math.sin(pitch),
        camera.position.z + Math.sin(angle) * reach);
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
      for (const resource of resources) resource.dispose();
      canvas.remove();
    },
  };
}

export type WalkthroughScene = NonNullable<ReturnType<typeof createWalkthroughScene>>;
