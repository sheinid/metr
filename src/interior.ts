import type { Furniture, Plan, Room, RoomLabel, Wall } from './model.ts';
import { uid } from './geometry.ts';

export const STYLE_IDS = ['scandi', 'japandi', 'loft', 'deco', 'coastal', 'original'] as const;
export type StyleId = typeof STYLE_IDS[number];
export type StyleLayer = 'furniture' | 'walls' | 'floor';
export type Interior = Partial<Record<StyleLayer, StyleId>>;
export type StyleScope = 'all' | StyleLayer;
export type StyleTarget = StyleScope | { kind: 'furniture' | 'wall'; id: string } | { kind: 'room'; room: Room };

export interface InteriorStyle {
  id: StyleId;
  name: string;
  description: string;
  wall: string;
  trim: string;
  wood: string;
  metal: string;
  fabric: string;
  accent: string;
  linen: string;
  stone: string;
  floor: string;
  planWall: string;
  planFloor: string;
}

export const STYLES: Record<StyleId, InteriorStyle> = {
  scandi: {
    id: 'scandi', name: 'Скандинавский', description: 'Светлый дуб, шалфей и лён',
    wall: '#f0eee6', trim: '#faf8f2', wood: '#cda476', metal: '#404741', fabric: '#769789',
    accent: '#ce7442', linen: '#fff7ea', stone: '#e5ddd1', floor: '#dbbd97',
    planWall: '#42504c', planFloor: '#f2eade',
  },
  japandi: {
    id: 'japandi', name: 'Джапанди', description: 'Ясень, глина и рельефные рейки',
    wall: '#e1d3bc', trim: '#997658', wood: '#966743', metal: '#3e352d', fabric: '#c8b397',
    accent: '#606d4b', linen: '#f6eddb', stone: '#b7ab92', floor: '#ae8059',
    planWall: '#605143', planFloor: '#e9d8bd',
  },
  loft: {
    id: 'loft', name: 'Лофт', description: 'Кирпич, тёмная сталь и кожа',
    wall: '#aa6046', trim: '#484442', wood: '#8b5334', metal: '#292f32', fabric: '#ac572b',
    accent: '#426374', linen: '#e4d8c5', stone: '#73797d', floor: '#90918e',
    planWall: '#833f32', planFloor: '#d9dad8',
  },
  deco: {
    id: 'deco', name: 'Ар-деко', description: 'Изумруд, латунь и паркет',
    wall: '#285655', trim: '#d3ac69', wood: '#69412d', metal: '#d5a35a', fabric: '#194e58',
    accent: '#bd6775', linen: '#fff1db', stone: '#efe4d4', floor: '#855334',
    planWall: '#17494b', planFloor: '#dfc6a9',
  },
  coastal: {
    id: 'coastal', name: 'Средиземноморский', description: 'Лазурь, известь и терракота',
    wall: '#fbf4df', trim: '#386988', wood: '#bd8a55', metal: '#466279', fabric: '#347ea1',
    accent: '#d97447', linen: '#fff8e9', stone: '#e8d2af', floor: '#c47952',
    planWall: '#345f81', planFloor: '#f0d4c2',
  },
  original: {
    id: 'original', name: 'Исходный', description: 'Цвета из проекта',
    wall: '#e9e3d8', trim: '#c9baaa', wood: '#8d6a53', metal: '#717777', fabric: '#b7c9b4',
    accent: '#b98260', linen: '#f9f4e9', stone: '#f5f7f4', floor: '#d4b28e',
    planWall: '#464a43', planFloor: '#efeee8',
  },
};

export function isStyleId(value: unknown): value is StyleId {
  return typeof value === 'string' && Object.hasOwn(STYLES, value);
}

export function furnitureStyle(plan: Plan, item?: Furniture) {
  return STYLES[item?.style ?? plan.interior?.furniture ?? 'original'];
}
export function wallStyle(plan: Plan, wall?: Wall) {
  return STYLES[wall?.style ?? plan.interior?.walls ?? 'original'];
}
export function floorStyle(plan: Plan, label?: RoomLabel) {
  return STYLES[label?.style ?? plan.interior?.floor ?? 'original'];
}

export function furnitureColor(style: InteriorStyle, item: Pick<Furniture, 'kind' | 'color' | 'styleColor'>) {
  if (style.id === 'original') return item.color;
  if (item.styleColor) return item.styleColor;
  switch (item.kind) {
    case 'sofa': case 'bed': return style.fabric;
    case 'chair': case 'lamp': return style.accent;
    case 'desk': case 'dining': case 'table': case 'wardrobe': case 'shelf': return style.wood;
    case 'kitchen': return style.id === 'loft' ? style.metal : style.fabric;
    case 'plant': return style.id === 'japandi' ? '#6d8248' : '#497755';
    case 'fridge': return style.id === 'loft' || style.id === 'deco' ? '#636769' : style.stone;
    default: return style.linen;
  }
}
export function floorColor(style: InteriorStyle, label?: RoomLabel) {
  if (style.id === 'original') return label?.color ?? style.planFloor;
  return label?.styleColor ?? style.planFloor;
}

const layers = ['furniture', 'walls', 'floor'] as const;
export function currentStyle(plan: Plan, target: StyleTarget): StyleId | undefined {
  if (typeof target !== 'string') {
    if (target.kind === 'room') return floorStyle(plan, target.room.label).id;
    if (target.kind === 'wall') return wallStyle(plan, plan.walls.find(w => w.id === target.id)).id;
    return furnitureStyle(plan, plan.furniture.find(f => f.id === target.id)).id;
  }
  if (target === 'all') {
    const id = currentStyle(plan, 'furniture');
    return layers.every(layer => currentStyle(plan, layer) === id) ? id : undefined;
  }
  const id = plan.interior?.[target] ?? 'original';
  const items = target === 'furniture' ? plan.furniture : target === 'walls' ? plan.walls : plan.labels;
  return items.some(item => item.style && item.style !== id) ? undefined : id;
}

function withStyle<T extends { style?: StyleId; styleColor?: string }>(item: T, style?: StyleId): T {
  if (item.style === style && !item.styleColor) return item;
  const next = { ...item };
  delete next.styleColor;
  if (style) next.style = style;
  else delete next.style;
  return next;
}

// Presets are layered over the project's own colours, so removing one is reversible.
export function applyStyle(plan: Plan, target: StyleTarget, id: StyleId): Plan {
  if (typeof target !== 'string') {
    const layer = target.kind === 'wall' ? 'walls' : target.kind === 'room' ? 'floor' : 'furniture';
    const override = id === (plan.interior?.[layer] ?? 'original') ? undefined : id;
    if (target.kind === 'room') {
      const room = target.room;
      if (!room.label) {
        if (!override) return plan;
        const label = { ...room.center, name: '', id: uid(), color: STYLES.original.planFloor, style: override };
        return { ...plan, labels: [...plan.labels, label] };
      }
      const labels = plan.labels.map(l => l.id === room.label?.id ? withStyle(l, override) : l);
      return labels.some((l, i) => l !== plan.labels[i]) ? { ...plan, labels } : plan;
    }
    if (target.kind === 'wall') {
      const walls = plan.walls.map(w => w.id === target.id ? withStyle(w, override) : w);
      return walls.some((w, i) => w !== plan.walls[i]) ? { ...plan, walls } : plan;
    }
    const furniture = plan.furniture.map(f => f.id === target.id ? withStyle(f, override) : f);
    return furniture.some((f, i) => f !== plan.furniture[i]) ? { ...plan, furniture } : plan;
  }
  const next = { ...plan };
  const interior = { ...plan.interior };
  let changed = false;
  for (const layer of layers) {
    if (target !== 'all' && layer !== target) continue;
    if ((interior[layer] ?? 'original') !== id) changed = true;
    if (id === 'original') delete interior[layer];
    else interior[layer] = id;
    if (layer === 'furniture' && plan.furniture.some(f => f.style || f.styleColor)) {
      next.furniture = plan.furniture.map(f => withStyle(f));
      changed = true;
    }
    if (layer === 'walls' && plan.walls.some(w => w.style)) {
      next.walls = plan.walls.map(w => withStyle(w));
      changed = true;
    }
    if (layer === 'floor' && plan.labels.some(l => l.style || l.styleColor)) {
      next.labels = plan.labels.map(l => withStyle(l));
      changed = true;
    }
  }
  if (!changed) return plan;
  if (Object.keys(interior).length) next.interior = interior;
  else delete next.interior;
  return next;
}
