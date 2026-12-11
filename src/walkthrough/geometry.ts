import { clamp, distance, openingRange, pointInPolygon } from '../geometry.ts';
import type { Point } from '../geometry.ts';
import { findRooms } from '../model.ts';
import type { Opening, Plan, Room } from '../model.ts';

export const WALKER_RADIUS = 20;
const FLOOR_MARGIN = 120;

interface Footprint extends Point {
  width: number;
  depth: number;
  angle: number;
}

interface WallSpan extends Footprint {
  kind: 'wall' | Opening['kind'];
}

interface Collider extends Footprint {
  cos: number;
  sin: number;
  halfX: number;
  halfY: number;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface WalkthroughStart extends Point {
  angle: number;
}

export interface WalkthroughGeometry {
  wallSpans: WallSpan[];
  colliders: Collider[];
  bounds: Bounds;
  rooms: Room[];
  start: WalkthroughStart | null;
}

function wallSpans(a: Point, b: Point, depth: number, openings: Opening[]): WallSpan[] {
  const length = distance(a, b);
  const x = (b.x - a.x) / length;
  const y = (b.y - a.y) / length;
  const angle = Math.atan2(y, x);
  const events = openings.flatMap(opening => {
    const { from, to } = openingRange(length, opening);
    const doors = Number(opening.kind === 'door');
    const windows = Number(opening.kind === 'window');
    return [
      { at: clamp(from, 0, length), doors, windows },
      { at: clamp(to, 0, length), doors: -doors, windows: -windows },
    ];
  });
  events.push({ at: length + depth / 2, doors: 0, windows: 0 });
  events.sort((first, second) => first.at - second.at);

  const spans: { from: number; to: number; kind: WallSpan['kind'] }[] = [];
  let from = -depth / 2;
  let doors = 0;
  let windows = 0;
  for (const event of events) {
    if (event.at - from > 1e-8) {
      const kind = doors > 0 ? 'door' : windows > 0 ? 'window' : 'wall';
      const last = spans.at(-1);
      if (last?.kind === kind) last.to = event.at;
      else spans.push({ from, to: event.at, kind });
    }
    from = event.at;
    doors += event.doors;
    windows += event.windows;
  }

  return spans.map(({ from, to, kind }) => {
    const middle = (from + to) / 2;
    return { kind, x: a.x + x * middle, y: a.y + y * middle, width: to - from, depth, angle };
  });
}

function boundsOf(points: Point[]): Bounds {
  const first = points[0] ?? { x: 0, y: 0 };
  const bounds = { minX: first.x, minY: first.y, maxX: first.x, maxY: first.y };
  for (const { x, y } of points) {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.maxY = Math.max(bounds.maxY, y);
  }
  return bounds;
}

function canStand({ bounds, colliders }: Pick<WalkthroughGeometry, 'bounds' | 'colliders'>, point: Point): boolean {
  const { x, y } = point;
  if (x < bounds.minX + WALKER_RADIUS || x > bounds.maxX - WALKER_RADIUS ||
      y < bounds.minY + WALKER_RADIUS || y > bounds.maxY - WALKER_RADIUS) return false;

  for (const body of colliders) {
    const dx = x - body.x;
    const dy = y - body.y;
    if (Math.abs(dx) >= body.halfX + WALKER_RADIUS || Math.abs(dy) >= body.halfY + WALKER_RADIUS) continue;
    const gapX = Math.max(0, Math.abs(dx * body.cos + dy * body.sin) - body.width / 2);
    const gapY = Math.max(0, Math.abs(-dx * body.sin + dy * body.cos) - body.depth / 2);
    if (gapX ** 2 + gapY ** 2 < WALKER_RADIUS ** 2) return false;
  }
  return true;
}

function startAlongObstacle(colliders: Collider[], isAvailable: (point: Point) => boolean): Point | undefined {
  const clearance = WALKER_RADIUS + 0.1;
  for (const body of colliders) {
    const pastWidth = body.width / 2 + clearance;
    const pastDepth = body.depth / 2 + clearance;
    for (const fraction of [0, -0.25, 0.25]) {
      const alongWidth = body.width * fraction;
      const alongDepth = body.depth * fraction;
      const samples = [
        { x: alongWidth, y: -pastDepth }, { x: alongWidth, y: pastDepth },
        { x: -pastWidth, y: alongDepth }, { x: pastWidth, y: alongDepth },
      ];
      for (const { x, y } of samples) {
        const point = { x: body.x + x * body.cos - y * body.sin, y: body.y + x * body.sin + y * body.cos };
        if (isAvailable(point)) return point;
      }
    }
  }
}

function startPosition(layout: WalkthroughGeometry): WalkthroughStart | null {
  if (!layout.colliders.length) return null;

  for (const room of [...layout.rooms].sort((a, b) => b.area - a.area)) {
    const { minX, minY, maxX, maxY } = boundsOf(room.vertices);
    const at = (x: number, y: number) => ({ x: minX + (maxX - minX) * x, y: minY + (maxY - minY) * y });
    const samples = [0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9];
    const candidates = [at(0.78, 0.83), room.center, ...samples.flatMap(y => samples.map(x => at(x, y)))];
    const isAvailable = (candidate: Point) => pointInPolygon(candidate, room.vertices) && canStand(layout, candidate);
    const point = candidates.find(isAvailable) ?? startAlongObstacle(layout.colliders, isAvailable);
    if (point) {
      const angle = distance(point, room.center) > 40
        ? Math.atan2(room.center.y - point.y, room.center.x - point.x)
        : -Math.PI * 0.65;
      return { ...point, angle };
    }
  }

  const { minX, maxY, maxX, minY } = layout.bounds;
  const x = minX + 40;
  const y = maxY - 40;
  return { x, y, angle: Math.atan2((minY + maxY) / 2 - y, (minX + maxX) / 2 - x) };
}

export function buildWalkthrough(plan: Plan): WalkthroughGeometry {
  const openingsByWall = new Map<string, Opening[]>();
  for (const opening of plan.openings) {
    const openings = openingsByWall.get(opening.wallId);
    if (openings) openings.push(opening);
    else openingsByWall.set(opening.wallId, [opening]);
  }
  const spans = plan.walls.flatMap(wall =>
    wallSpans(plan.nodes[wall.a], plan.nodes[wall.b], wall.thickness, openingsByWall.get(wall.id) ?? []));
  const footprints: Footprint[] = [
    ...spans.filter(span => span.kind !== 'door'),
    ...plan.furniture.map(({ x, y, width, depth, rotation }) => ({ x, y, width, depth, angle: rotation * Math.PI / 180 })),
  ];
  const colliders = footprints.map(box => {
    const cos = Math.cos(box.angle);
    const sin = Math.sin(box.angle);
    const halfX = (Math.abs(cos) * box.width + Math.abs(sin) * box.depth) / 2;
    const halfY = (Math.abs(sin) * box.width + Math.abs(cos) * box.depth) / 2;
    return { ...box, cos, sin, halfX, halfY };
  });
  const bounds = boundsOf(colliders.flatMap(({ x, y, halfX, halfY }) => [
    { x: x - halfX - FLOOR_MARGIN, y: y - halfY - FLOOR_MARGIN },
    { x: x + halfX + FLOOR_MARGIN, y: y + halfY + FLOOR_MARGIN },
  ]));
  const layout = { wallSpans: spans, colliders, bounds, rooms: findRooms(plan), start: null };
  return { ...layout, start: startPosition(layout) };
}

export function moveWalkthrough(layout: WalkthroughGeometry, start: Point, delta: Point): Point {
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.y) / 8));
  const dx = delta.x / steps;
  const dy = delta.y / steps;
  let { x, y } = start;
  for (let step = 0; step < steps; step++) {
    if (canStand(layout, { x: x + dx, y: y + dy })) {
      x += dx;
      y += dy;
    } else {
      if (dx && canStand(layout, { x: x + dx, y })) x += dx;
      if (dy && canStand(layout, { x, y: y + dy })) y += dy;
    }
  }
  return { x, y };
}
