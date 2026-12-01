import test from 'node:test';
import assert from 'node:assert/strict';
import type { Furniture, Plan } from '../src/model.ts';
import { isPassage, measurePassage, pickPassageEdge } from '../src/passages.ts';
import type { Passage } from '../src/passages.ts';

function table(x: number, y: number, overrides: Partial<Furniture> = {}): Furniture {
  return {
    id: 'table', kind: 'table', name: 'Стол', x, y,
    width: 56, depth: 60, rotation: 0, color: '#d7bda0', url: '', ...overrides,
  };
}

function planWithWall(...furniture: Furniture[]): Plan {
  return {
    id: 'plan',
    name: 'План',
    nodes: { a: { x: -200, y: 0 }, b: { x: 0, y: 0 } },
    walls: [{ id: 'wall', a: 'a', b: 'b', thickness: 20 }],
    openings: [],
    furniture,
    labels: [],
  };
}

const wallToTable: Passage = {
  a: { kind: 'wall', id: 'wall', t: 0.5 },
  b: { kind: 'furniture', id: 'table' },
};

for (const [centerY, width] of [[99, 59], [100, 60]]) {
  test(`clearance is ${width} cm between the wall face and the table`, () => {
    const plan = planWithWall(table(-100, centerY));
    const result = measurePassage(plan, wallToTable);
    assert.ok(result);
    assert.equal(result.width, width);
    assert.equal(result.blocked, false);
    assert.equal(result.start.y, 10);
    assert.equal(result.end.y, centerY - 30);
  });
}

test('clearance is 72 cm between a diagonal wall and a rotated table', () => {
  const rotation = Math.atan2(3, 4) * 180 / Math.PI;
  const plan = planWithWall(table(88, 66, { rotation }));
  plan.nodes = { a: { x: -60, y: 80 }, b: { x: 60, y: -80 } };

  // Along the wall normal (4/5, 3/5), the facing edges are at 10 and 110 - 28 cm.
  const result = measurePassage(plan, wallToTable);
  assert.ok(result);
  assert.ok(Math.abs(result.width - 72) < 1e-8, `Expected 72 cm, got ${result.width} cm`);
  assert.equal(result.blocked, false);
});

test('a third object crossing the measurement line blocks the passage', () => {
  const plan = planWithWall(
    table(-100, 100),
    table(-100, 40, { id: 'obstacle', width: 80, depth: 20 }),
  );
  const result = measurePassage(plan, wallToTable);
  assert.ok(result);
  assert.equal(result.width, 60);
  assert.equal(result.blocked, true);
});

for (const [contact, centerY] of [['touching', 40], ['overlapping', 35]] as const) {
  test(`the clearance is zero when the table is ${contact} the wall`, () => {
    const result = measurePassage(planWithWall(table(-100, centerY)), wallToTable);
    assert.ok(result);
    assert.equal(result.width, 0);
  });
}

test('opposite sections of the same wall measure the width of a doorway', () => {
  const plan = planWithWall();
  plan.openings = [{ id: 'door', wallId: 'wall', kind: 'door', t: 0.5, width: 80, swing: 1 }];
  const left = pickPassageEdge(plan, 'wall', 'wall', { x: -150, y: 0 });
  const right = pickPassageEdge(plan, 'wall', 'wall', { x: -50, y: 0 });
  assert.ok(left && right);
  const result = measurePassage(plan, { a: left, b: right });
  assert.ok(result);
  assert.equal(result.width, 80);
  assert.equal(result.blocked, false);
});

test('missing objects and repeated wall sections have no measurement', () => {
  const plan = planWithWall();
  assert.equal(measurePassage(plan, wallToTable), undefined);
  assert.equal(measurePassage(plan, {
    a: wallToTable.a,
    b: { kind: 'wall', id: 'wall', t: 0.75 },
  }), undefined);
});

test('saved wall references require a finite position from 0 to 1', () => {
  for (const t of [0, 0.5, 1]) {
    assert.equal(isPassage({ ...wallToTable, a: { kind: 'wall', id: 'wall', t } }), true);
  }
  for (const t of [-0.01, 1.01, NaN]) {
    assert.equal(isPassage({ ...wallToTable, a: { kind: 'wall', id: 'wall', t } }), false);
  }
});
