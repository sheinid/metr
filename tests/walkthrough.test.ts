import test from 'node:test';
import assert from 'node:assert/strict';
import { pointInPolygon } from '../src/geometry.ts';
import { activePlan, demoProject } from '../src/model.ts';
import type { Furniture, Plan } from '../src/model.ts';
import { buildWalkthrough, courtyardStart, moveWalkthrough, roomStart } from '../src/walkthrough/geometry.ts';

const table: Furniture = {
  id: 'table', kind: 'table', name: 'Стол', x: 0, y: 120,
  width: 120, depth: 40, rotation: 90, color: '#d7bda0', url: '',
};
function planWithWall(): Plan {
  return {
    id: 'plan', name: 'План',
    nodes: { a: { x: -200, y: 0 }, b: { x: 200, y: 0 } },
    walls: [{ id: 'wall', a: 'a', b: 'b', thickness: 20 }],
    openings: [{ id: 'door', wallId: 'wall', kind: 'door', width: 80, t: 0.5, swing: 1 }],
    furniture: [], labels: [],
  };
}

test('the walker passes through the door and stops at the wall and door jamb', () => {
  const layout = buildWalkthrough(planWithWall());
  const step = { x: 0, y: 200 };
  assert.deepEqual(moveWalkthrough(layout, { x: 0, y: -100 }, step), { x: 0, y: 100 });
  for (const x of [36, 100]) {
    const stopped = moveWalkthrough(layout, { x, y: -100 }, step);
    assert.ok(stopped.y < -10 && stopped.y > -50);
  }
});

test('overlapping openings keep the door passable and the window solid', () => {
  const plan = planWithWall();
  plan.openings.push({ id: 'window', wallId: 'wall', kind: 'window', width: 80, t: 0.6, swing: 1 });
  const layout = buildWalkthrough(plan);
  assert.deepEqual(layout.wallSpans.map(({ kind, width }) => [kind, width]), [
    ['wall', 170], ['door', 80], ['window', 40], ['wall', 130],
  ]);
  assert.equal(moveWalkthrough(layout, { x: 0, y: -100 }, { x: 0, y: 200 }).y, 100);
  assert.ok(moveWalkthrough(layout, { x: 60, y: -100 }, { x: 0, y: 200 }).y < 0);
});

test('the door and the wall retain their geometry when diagonal', () => {
  const plan = planWithWall();
  plan.nodes.a.y = -200;
  plan.nodes.b.y = 200;
  const layout = buildWalkthrough(plan);
  const end = moveWalkthrough(layout, { x: -80, y: 80 }, { x: 160, y: -160 });
  assert.ok(Math.abs(end.x - 80) < 1e-6 && Math.abs(end.y + 80) < 1e-6);
  const stopped = moveWalkthrough(layout, { x: 20, y: 180 }, { x: 160, y: -160 });
  assert.ok(stopped.y > stopped.x);
});

test('rotated furniture stops the walker using the rotated footprint', () => {
  const plan = planWithWall();
  plan.furniture.push(table);
  const layout = buildWalkthrough(plan);
  assert.ok(moveWalkthrough(layout, { x: 0, y: 35 }, { x: 0, y: 200 }).y < 60);
  assert.equal(moveWalkthrough(layout, { x: 65, y: 35 }, { x: 0, y: 200 }).y, 235);
});

test('a furnished room gets a free start inside its outline', () => {
  const plan = planWithWall();
  plan.nodes.c = { x: 200, y: 400 };
  plan.nodes.d = { x: -200, y: 400 };
  plan.walls.push(
    { id: 'right', a: 'b', b: 'c', thickness: 20 },
    { id: 'back', a: 'c', b: 'd', thickness: 20 },
    { id: 'left', a: 'd', b: 'a', thickness: 20 },
  );
  plan.furniture = [{ ...table, x: 70, y: 270, width: 220, depth: 240, rotation: 0 }];
  const layout = buildWalkthrough(plan);
  assert.ok(layout.start);
  assert.ok(pointInPolygon(layout.start, layout.rooms[0].vertices));
  assert.ok(layout.start.x < -50 || layout.start.x > 190 || layout.start.y < 150 || layout.start.y > 390);
});

test('the camera can start in a narrow strip alongside the bed', () => {
  const plan: Plan = {
    ...planWithWall(),
    nodes: { a: { x: 0, y: 0 }, b: { x: 235, y: 0 }, c: { x: 235, y: 220 }, d: { x: 0, y: 220 } },
    walls: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a']]
      .map(([a, b], i) => ({ id: String(i), a, b, thickness: 14 })),
    openings: [],
    furniture: [{ ...table, kind: 'bed', x: 145, y: 110, width: 160, depth: 200, rotation: 0 }],
  };
  const layout = buildWalkthrough(plan);
  assert.ok(layout.start);
  assert.ok(pointInPolygon(layout.start, layout.rooms[0].vertices));
  assert.ok(layout.start.x >= 27 && layout.start.x <= 45);
});

test('an unfinished plan can be explored but an empty plan has no start', () => {
  const plan = planWithWall();
  plan.walls = [];
  plan.nodes = {};
  plan.openings = [];
  assert.equal(buildWalkthrough(plan).start, null);
  const layout = buildWalkthrough({ ...plan, furniture: [table] });
  assert.ok(layout.start);
  const end = moveWalkthrough(layout, layout.start, { x: 0, y: 1000 });
  assert.ok(end.y < layout.bounds.maxY);
});

test('the demo has a free camera position in every room and a courtyard view just beyond its entrance', () => {
  const layout = buildWalkthrough(activePlan(demoProject()));
  for (const room of layout.rooms) {
    const start = roomStart(layout, room);
    assert.ok(start && pointInPolygon(start, room.vertices), room.label?.name);
    assert.notEqual(moveWalkthrough(layout, start, { x: .001, y: 0 }).x, start.x);
  }
  const outside = courtyardStart(layout);
  assert.ok(outside.y > 700 && Math.abs(outside.x - 630) < 1);
  assert.ok(!layout.rooms.some(room => pointInPolygon(outside, room.vertices)));
  const hall = moveWalkthrough(layout, outside, { x: 0, y: -160 });
  assert.equal(layout.rooms.find(room => pointInPolygon(hall, room.vertices))?.label?.id, 'hall');
});

test('the 3D view opens facing a selected object in the right room', () => {
  const plan = activePlan(demoProject());
  const item = plan.furniture.find(f => f.kind === 'bed')!;
  const bed = buildWalkthrough(plan, { kind: 'furniture', id: item.id });
  const room = bed.rooms.find(r => r.label?.id === 'bedroom')!;
  assert.ok(bed.start && pointInPolygon(bed.start, room.vertices));
  const direction = Math.atan2(item.y - bed.start.y, item.x - bed.start.x);
  assert.ok(Math.cos(direction - bed.start.angle) > .9999);
  assert.ok((bed.start.pitch ?? 0) < 0);
  const wall = buildWalkthrough(plan, { kind: 'wall', id: 'w1' });
  assert.ok(wall.start && pointInPolygon(wall.start, room.vertices));
  const focus = buildWalkthrough(plan, { kind: 'room', id: room.id });
  assert.deepEqual(focus.start, roomStart(focus, room));
});
