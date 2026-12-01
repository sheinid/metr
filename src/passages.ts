import { clamp, distance, intersection, pointInPolygon, projectPoint } from './geometry.ts';
import type { Point, Segment } from './geometry.ts';
import type { Furniture, Opening, Plan, Wall } from './model.ts';
import { itemPolygon } from './planner/validation.ts';

export type PassageEdge = { kind: 'wall'; id: string; t: number } | { kind: 'furniture'; id: string };
export interface Passage { a: PassageEdge; b: PassageEdge }
export interface PassageResult { start: Point; end: Point; width: number; blocked: boolean }

interface Range { from: number; to: number }
interface WallPart { kind: 'wall'; id: string; range: Range; polygon: Point[] }
interface FurniturePart { kind: 'furniture'; id: string; polygon: Point[] }
type Solid = WallPart | FurniturePart;

const EPSILON = 1e-8;
const T_EPSILON = 8 * Number.EPSILON;
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const isWallPosition = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
const positive = (value: number) => Number.isFinite(value) && value > 0;
const offset = (p: Point, axis: Point, amount: number): Point => ({ x: p.x + axis.x * amount, y: p.y + axis.y * amount });
const component = (p: Point, origin: Point, axis: Point) => (p.x - origin.x) * axis.x + (p.y - origin.y) * axis.y;
const sides = (polygon: Point[]): Segment[] => polygon.map((a, i) => ({ a, b: polygon[(i + 1) % polygon.length] }));

function isEdge(value: unknown): value is PassageEdge {
  return object(value) && typeof value.id === 'string' &&
    (value.kind === 'furniture' || (value.kind === 'wall' && isWallPosition(value.t)));
}

export function isPassage(value: unknown): value is Passage {
  return object(value) && isEdge(value.a) && isEdge(value.b);
}

function wallParts(plan: Plan, wall: Wall, doors: Opening[]) {
  const a = plan.nodes[wall.a], b = plan.nodes[wall.b];
  if (!a || !b || !positive(wall.thickness)) return;
  const length = distance(a, b);
  if (!positive(length)) return;

  const half = wall.thickness / 2;
  const axis = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const normal = { x: -axis.y, y: axis.x };
  const parts: WallPart[] = [];
  const addPart = (from: number, to: number) => {
    if (to - from <= EPSILON) return;
    const start = offset(a, axis, from), end = offset(a, axis, to);
    parts.push({
      kind: 'wall', id: wall.id,
      range: { from: clamp(from / length, 0, 1), to: clamp(to / length, 0, 1) },
      polygon: [offset(start, normal, -half), offset(end, normal, -half), offset(end, normal, half), offset(start, normal, half)],
    });
  };

  // Квадратный торец выходит за узел на половину толщины стены. Границы проёма задаёт ширина двери.
  const openings = doors.filter(o => isWallPosition(o.t) && positive(o.width))
    .map(o => ({ from: o.t * length - o.width / 2, to: o.t * length + o.width / 2 }))
    .sort((a, b) => a.from - b.from);
  let from = -half;
  for (const opening of openings) {
    addPart(from, opening.from);
    from = Math.max(from, opening.to);
  }
  addPart(from, length + half);
  return { a, b, parts };
}

function furniturePart(item: Furniture): FurniturePart | undefined {
  if (!positive(item.width) || !positive(item.depth) || ![item.x, item.y, item.rotation].every(Number.isFinite)) return;
  return { kind: 'furniture', id: item.id, polygon: itemPolygon(item) };
}

function containsPosition(part: WallPart, t: number): boolean {
  return t >= part.range.from - T_EPSILON && t <= part.range.to + T_EPSILON;
}

export function pickPassageEdge(plan: Plan, kind: PassageEdge['kind'], id: string, point: Point): PassageEdge | undefined {
  if (kind === 'furniture') {
    const item = plan.furniture.find(f => f.id === id);
    if (item && furniturePart(item)) return { kind, id };
    return;
  }
  if (kind !== 'wall' || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;

  const wall = plan.walls.find(w => w.id === id);
  if (!wall) return;
  const geometry = wallParts(plan, wall, plan.openings.filter(o => o.kind === 'door' && o.wallId === id));
  if (!geometry) return;

  const { t } = projectPoint(point, geometry.a, geometry.b);
  if (geometry.parts.some(part => containsPosition(part, t))) return { kind, id, t };
}

function planSolids(plan: Plan): Solid[] {
  const doors = new Map<string, Opening[]>();
  for (const opening of plan.openings) {
    if (opening.kind !== 'door') continue;
    const openings = doors.get(opening.wallId);
    if (openings) openings.push(opening);
    else doors.set(opening.wallId, [opening]);
  }

  const solids: Solid[] = plan.walls.flatMap(wall => wallParts(plan, wall, doors.get(wall.id) ?? [])?.parts ?? []);
  for (const item of plan.furniture) {
    const part = furniturePart(item);
    if (part) solids.push(part);
  }
  return solids;
}

function resolveEdge(solids: Solid[], edge: PassageEdge): Solid | undefined {
  return solids.find(part => part.id === edge.id && (part.kind === 'wall'
    ? edge.kind === 'wall' && containsPosition(part, edge.t)
    : edge.kind === 'furniture'));
}

function closestSegment(first: Point[], second: Point[]): Segment {
  const shared = first.find(p => pointInPolygon(p, second)) ?? second.find(p => pointInPolygon(p, first));
  if (shared) return { a: shared, b: shared };

  let nearest = { a: first[0], b: second[0] };
  let width = distance(nearest.a, nearest.b);
  const secondSides = sides(second);
  for (const a of sides(first)) {
    for (const b of secondSides) {
      const hit = intersection(a.a, a.b, b.a, b.b);
      if (hit && projectPoint(hit, a.a, a.b).distance <= EPSILON && projectPoint(hit, b.a, b.b).distance <= EPSILON) {
        return { a: hit, b: hit };
      }

      const toB = projectPoint(a.a, b.a, b.b);
      if (toB.distance < width) {
        nearest = { a: a.a, b: { x: toB.x, y: toB.y } };
        width = toB.distance;
      }
      const toA = projectPoint(b.a, a.a, a.b);
      if (toA.distance < width) {
        nearest = { a: { x: toA.x, y: toA.y }, b: b.a };
        width = toA.distance;
      }
    }
  }
  return nearest;
}

function parallelSpan(first: Point[], second: Point[], start: Point, end: Point) {
  const firstFaces = sides(first).filter(({ a, b }) => projectPoint(start, a, b).distance <= EPSILON);
  const secondFaces = sides(second).filter(({ a, b }) => projectPoint(end, a, b).distance <= EPSILON);
  for (const a of firstFaces) {
    for (const b of secondFaces) {
      // Направление длинной грани устойчиво к округлению координат при малом зазоре.
      const aLength = distance(a.a, a.b), bLength = distance(b.a, b.b);
      const side = aLength >= bLength ? a : b;
      const length = Math.max(aLength, bLength);
      if (length <= EPSILON) continue;
      const tangent = { x: (side.b.x - side.a.x) / length, y: (side.b.y - side.a.y) / length };
      const perpendicular = { x: -tangent.y, y: tangent.x };
      if (Math.abs(component(a.b, a.a, perpendicular)) > EPSILON ||
          Math.abs(component(b.b, b.a, perpendicular)) > EPSILON ||
          Math.abs(component(end, start, tangent)) > EPSILON) continue;

      const aCoordinates = [component(a.a, start, tangent), component(a.b, start, tangent)];
      const bCoordinates = [component(b.a, start, tangent), component(b.b, start, tangent)];
      const from = Math.max(Math.min(...aCoordinates), Math.min(...bCoordinates));
      const to = Math.min(Math.max(...aCoordinates), Math.max(...bCoordinates));
      if (to - from <= EPSILON) continue;
      const normal = component(end, start, perpendicular) > 0
        ? perpendicular : { x: -perpendicular.x, y: -perpendicular.y };
      return { from, to, normal, tangent };
    }
  }
}

// Проекция части препятствия между гранями задаёт перекрытые положения отрезка замера.
function obstructionRange(polygon: Point[], origin: Point, normal: Point, tangent: Point, width: number): Range | undefined {
  const local = polygon.map(p => ({ x: component(p, origin, tangent), y: component(p, origin, normal) }));
  const offsets: number[] = [];
  const boundaries = [0, width];
  for (const { a, b } of sides(local)) {
    if (a.y >= -EPSILON && a.y <= width + EPSILON) offsets.push(a.x);
    for (const y of boundaries) {
      if (y > Math.min(a.y, b.y) && y < Math.max(a.y, b.y)) {
        offsets.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
      }
    }
  }
  if (offsets.length) {
    return { from: Math.min(...offsets) - EPSILON, to: Math.max(...offsets) + EPSILON };
  }
}

function widestGap(range: Range, blocked: Range[]): number | undefined {
  let cursor = range.from;
  let widest = EPSILON, center: number | undefined;
  blocked.sort((a, b) => a.from - b.from);
  for (const obstacle of blocked) {
    const gap = obstacle.from - cursor;
    if (gap > widest) {
      widest = gap;
      center = cursor + gap / 2;
    }
    cursor = Math.max(cursor, obstacle.to);
  }
  const gap = range.to - cursor;
  return gap > widest ? cursor + gap / 2 : center;
}

export function measurePassage(plan: Plan, passage: Passage): PassageResult | undefined {
  if (!isPassage(passage)) return;
  const solids = planSolids(plan);
  const a = resolveEdge(solids, passage.a), b = resolveEdge(solids, passage.b);
  if (!a || !b || a === b) return;

  const obstacles = solids.filter(part => part !== a && part !== b);
  const { a: start, b: end } = closestSegment(a.polygon, b.polygon);
  const width = distance(start, end);
  if (width <= EPSILON) {
    const blocked = obstacles.some(({ polygon }) => pointInPolygon(start, polygon) ||
      sides(polygon).some(({ a, b }) => projectPoint(start, a, b).distance <= EPSILON));
    return { start, end: start, width: 0, blocked };
  }

  const span = parallelSpan(a.polygon, b.polygon, start, end);
  const normal = span?.normal ?? { x: (end.x - start.x) / width, y: (end.y - start.y) / width };
  const tangent = span?.tangent ?? { x: -normal.y, y: normal.x };

  const blocked: Range[] = [];
  for (const { polygon } of obstacles) {
    const obstruction = obstructionRange(polygon, start, normal, tangent, width);
    if (obstruction) blocked.push(obstruction);
  }

  if (!span) {
    return { start, end, width, blocked: blocked.some(o => o.from <= 0 && o.to >= 0) };
  }

  const withinSpan = blocked.filter(o => o.from <= span.to && o.to >= span.from);
  const gap = widestGap(span, withinSpan);
  const shift = gap ?? (span.from + span.to) / 2;
  return { start: offset(start, tangent, shift), end: offset(end, tangent, shift), width, blocked: gap === undefined };
}
