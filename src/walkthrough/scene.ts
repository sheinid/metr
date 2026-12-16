import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, DirectionalLight, Group, HemisphereLight,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Scene, Shape, ShapeGeometry,
  SphereGeometry, Vector2, WebGLRenderer,
} from 'three';
import type { CanvasTexture, Matrix4 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Point } from '../geometry';
import type { Plan } from '../model';
import { floorStyle, furnitureColor, furnitureStyle, wallStyle } from '../interior';
import type { StyleId } from '../interior';
import type { WalkthroughGeometry } from './geometry';
import { addExterior } from './exterior';
import { floorTexture } from './finishes';
import { furnish } from './furniture';
import type { AddSolid, BatchKind } from './furniture';
import { floorOcclusion, grainTexture, wallSurfaces } from './materials';
import type { Resources } from './materials';
import { decorate } from './decor';

const SCALE = 0.01;
const WALL_HEIGHT = 270;
const DOOR_HEIGHT = 210;
const WINDOW_SILL = 87;
const WINDOW_TOP = 220;
const EYE_HEIGHT = 1.6;

function buildApartment(plan: Plan, layout: WalkthroughGeometry, centerX: number, centerY: number, resources: Resources) {
  const group = new Group();
  const box = new BoxGeometry();
  const geometries = {
    box, timber: box, brass: box, finish: box,
    rounded: new RoundedBoxGeometry(1, 1, 1, 2, .07),
    fabric: new RoundedBoxGeometry(1, 1, 1, 2, .14),
    cylinder: new CylinderGeometry(.5, .5, 1, 20),
    sphere: new SphereGeometry(.5, 16, 12),
  };
  const timber = grainTexture('wood'), cloth = grainTexture('fabric');
  if (timber) resources.push(timber);
  if (cloth) resources.push(cloth);
  // Затемнение швов и нижних кромок смягчает плоское рассеянное освещение.
  for (const geometry of [geometries.fabric, geometries.rounded]) {
    const { position, normal } = geometry.attributes;
    const colors = [];
    for (let i = 0; i < position.count; i++) {
      const weight = Math.max(0, .5 - position.getY(i)) * .2 + Math.max(0, -normal.getY(i)) * .1;
      colors.push(1 - weight, 1 - weight, 1 - weight);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  }
  const solid = new MeshStandardMaterial({ roughness: .8 });
  const materials = {
    box: solid, rounded: new MeshStandardMaterial({ vertexColors: true, roughness: .76 }), cylinder: solid, sphere: solid,
    finish: new MeshStandardMaterial({ roughness: .7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    timber: new MeshStandardMaterial({ map: timber, roughness: .62 }),
    fabric: new MeshStandardMaterial({ map: cloth, vertexColors: true, roughness: .99 }),
    brass: new MeshStandardMaterial({ metalness: .38, roughness: .4 }),
  };
  const glass = new MeshStandardMaterial({ color: '#badbe4', transparent: true, opacity: .09, roughness: .15, depthWrite: false });
  resources.push(...new Set(Object.values(geometries)), ...new Set(Object.values(materials)), glass);
  const instances = new Map<BatchKind, { matrix: Matrix4; color: Color }[]>();
  const assembly = new Object3D();
  const part = new Object3D();
  function place(p: Point, angle: number) {
    assembly.position.set((p.x - centerX) * SCALE, 0, (p.y - centerY) * SCALE);
    assembly.rotation.y = -angle;
    assembly.updateMatrix();
  }
  const add: AddSolid = (x, bottom, z, w, h, d, color, kind = 'box', ry = 0, rx = 0, rz = 0) => {
    part.position.set(x * SCALE, (bottom + h / 2) * SCALE, z * SCALE);
    part.scale.set(w * SCALE, h * SCALE, d * SCALE);
    part.rotation.set(rx, ry, rz, 'YXZ');
    part.updateMatrix();
    const batch = instances.get(kind) ?? [];
    batch.push({ matrix: assembly.matrix.clone().multiply(part.matrix), color: new Color(color) });
    instances.set(kind, batch);
  };

  const surfaces = wallSurfaces(group, resources, centerX, centerY);
  const walls = new Map(plan.walls.map(wall => [wall.id, wall]));
  for (const span of layout.wallSpans) {
    place(span, span.angle);
    const { width: w, depth: d } = span;
    const style = wallStyle(plan, walls.get(span.wallId));
    const frameColor = style.id === 'loft' ? style.metal : style.id === 'deco' ? style.trim : style.wood;
    if (span.kind !== 'door') add(0, 0, 0, w, 8, d + 2.4, style.trim);
    if (span.kind === 'wall') {
      surfaces.add(span, style, 0, WALL_HEIGHT);
    } else if (span.kind === 'door') {
      surfaces.add(span, style, DOOR_HEIGHT, WALL_HEIGHT - DOOR_HEIGHT);
      const frame = Math.min(w / 4, 4);
      add(0, DOOR_HEIGHT, 0, w + frame * 2, frame, d + 2.5, frameColor, 'finish');
      for (const side of [-1, 1]) add(side * (w + frame) / 2, 0, 0, frame, DOOR_HEIGHT, d + 2.5, frameColor, 'finish');
    } else {
      const h = WINDOW_TOP - WINDOW_SILL;
      const frame = Math.min(w / 4, 4);
      const sash = style.id === 'loft' ? style.metal : style.linen;
      surfaces.add(span, style, 0, WINDOW_SILL);
      surfaces.add(span, style, WINDOW_TOP, WALL_HEIGHT - WINDOW_TOP);
      add(0, WINDOW_SILL, 0, w, 3, d + 8, style.stone, 'finish');
      add(0, WINDOW_TOP - 3, 0, w, 3, d, sash);
      for (const x of [-(w - frame) / 2, 0, (w - frame) / 2]) add(x, WINDOW_SILL + 3, 0, frame, h - 6, Math.min(6, d), sash);
      if (style.id === 'loft') add(0, WINDOW_SILL + h * .65, 0, w, 3, Math.min(6, d), sash);
      const pane = new Mesh(box, glass);
      pane.position.set(assembly.position.x, (WINDOW_SILL + h / 2) * SCALE, assembly.position.z);
      pane.scale.set(w * SCALE, (h - 6) * SCALE, .012);
      pane.rotation.y = assembly.rotation.y;
      group.add(pane);
    }
    if (style.id === 'deco') add(0, 262, 0, w, 6, d + 3, style.trim, 'finish');
  }
  surfaces.finish();
  for (const item of plan.furniture) {
    const style = furnitureStyle(plan, item);
    place(item, item.rotation * Math.PI / 180);
    furnish({ ...item, color: furnitureColor(style, item) }, add, style);
  }
  const shadow = layout.rooms.length ? floorOcclusion(layout) : null;
  if (shadow) { shadow.channel = 1; resources.push(shadow); }
  decorate(plan, layout, group, centerX, centerY, place, add, resources, shadow);
  for (const [kind, batch] of instances) {
    const mesh = new InstancedMesh(geometries[kind], materials[kind], batch.length);
    batch.forEach(({ matrix, color }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color); });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    resources.push(mesh);
  }

  const textures = new Map<StyleId, CanvasTexture | null>();
  const ceiling = new MeshStandardMaterial({ color: '#faf7f0', roughness: 1, side: BackSide });
  resources.push(ceiling);
  for (const room of layout.rooms) {
    const style = floorStyle(plan, room.label);
    if (!textures.has(style.id)) {
      const texture = floorTexture(style);
      textures.set(style.id, texture);
      if (texture) resources.push(texture);
    }
    const polygon = new Shape(room.vertices.map(p => new Vector2((p.x - centerX) * SCALE, (centerY - p.y) * SCALE)));
    const surface = new ShapeGeometry(polygon);
    surface.setAttribute('uv1', surface.getAttribute('uv'));
    const tint = style.id === 'original' ? room.label?.color : room.label?.styleColor;
    const color = tint ? new Color(tint).lerp(new Color('#fff9ec'), .18) : new Color('#ffffff');
    const floor = new MeshStandardMaterial({ color, map: textures.get(style.id) ?? null, aoMap: shadow, roughness: .9 });
    const deck = new Mesh(surface, floor);
    deck.rotation.x = -Math.PI / 2;
    deck.receiveShadow = true;
    const lid = new Mesh(surface, ceiling);
    lid.rotation.x = -Math.PI / 2;
    lid.position.y = WALL_HEIGHT * SCALE;
    group.add(deck, lid);
    resources.push(surface, floor);
  }
  return group;
}

export function createWalkthroughScene(plan: Plan, layout: WalkthroughGeometry) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context });
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.6));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const { minX, minY, maxX, maxY } = layout.bounds;
  const width = (maxX - minX) * SCALE, depth = (maxY - minY) * SCALE;
  const extent = Math.max(width, depth);
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  const scene = new Scene();
  const resources: Resources = [];
  const finishes: Resources = [];
  const retired: Resources = [];
  let apartment: Group | undefined;
  const camera = new PerspectiveCamera(65, 1, .035, 100);
  function updateInterior(nextPlan: Plan, nextLayout: WalkthroughGeometry) {
    if (apartment) scene.remove(apartment);
    // Освобождаем старые материалы после кадра, чтобы Three.js переиспользовал программы шейдеров.
    retired.push(...finishes.splice(0));
    apartment = buildApartment(nextPlan, nextLayout, centerX, centerY, finishes);
    scene.add(apartment);
    renderer.shadowMap.needsUpdate = true;
  }
  function dispose() {
    for (const resource of [...finishes, ...resources, ...retired]) resource.dispose();
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }
  try {
    camera.far = addExterior(scene, width, depth, resources);
    camera.updateProjectionMatrix();
    scene.add(new HemisphereLight('#fff8eb', '#dfd9cf', 1.9));
    const fill = new DirectionalLight('#dfecff', .62);
    fill.position.set(4, 3, 6);
    scene.add(fill);
    const sun = new DirectionalLight('#fff0d6', 2.15);
    sun.position.set(-extent * .38, 4 + extent * .53, -extent * .58);
    sun.castShadow = true;
    const mapSize = coarse ? 1024 : 2048;
    sun.shadow.mapSize.set(mapSize, mapSize);
    const size = Math.max(5, extent * .74);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, far: extent * 2 + 10 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = .012;
    sun.shadow.radius = 3;
    scene.add(sun);
    resources.push(sun.shadow);
    updateInterior(plan, layout);
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    canvas, updateInterior, dispose,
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
      for (const resource of retired.splice(0)) resource.dispose();
    },
  };
}

export type WalkthroughScene = NonNullable<ReturnType<typeof createWalkthroughScene>>;
