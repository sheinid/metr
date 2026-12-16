import test from 'node:test';
import assert from 'node:assert/strict';
import { activePlan, demoProject, duplicateVariant, findRooms, newFurniture, updatePlan } from '../src/model.ts';
import { applyStyle, currentStyle, floorColor, floorStyle, furnitureColor, furnitureStyle, STYLE_IDS, wallStyle } from '../src/interior.ts';
import { parseProject } from '../src/storage.ts';
import { buildWalkthrough } from '../src/walkthrough/geometry.ts';

test('old projects keep their colours and can return to their exact unstyled state', () => {
  const project = demoProject();
  const original = activePlan(project);
  delete original.interior;
  original.furniture[0].color = '#112233';
  original.furniture[0].url = 'https://example.com/sofa';
  original.labels[0].color = '#ffeedd';
  const restored = activePlan(parseProject(JSON.stringify(project)));
  assert.equal(currentStyle(restored, 'all'), 'original');
  assert.equal(furnitureColor(furnitureStyle(restored), restored.furniture[0]), '#112233');
  assert.equal(floorColor(floorStyle(restored), restored.labels[0]), '#ffeedd');
  for (const id of STYLE_IDS) {
    const changed = applyStyle(restored, 'all', id);
    assert.equal(currentStyle(changed, 'all'), id);
    assert.deepEqual(buildWalkthrough(changed), buildWalkthrough(original));
    assert.deepEqual(changed.furniture, original.furniture);
    assert.deepEqual(changed.openings, original.openings);
    assert.deepEqual(applyStyle(changed, 'all', 'original'), original);
    assert.equal(applyStyle(changed, 'all', id), changed);
  }
});

test('each layer and each variant can use its own finish, including newly placed items', () => {
  const initial = demoProject();
  const copy = duplicateVariant(initial, 'Другой интерьер');
  const styled = updatePlan(copy, plan => applyStyle(applyStyle(plan, 'walls', 'loft'), 'floor', 'coastal'));
  const plan = activePlan(styled);
  assert.equal(wallStyle(plan).id, 'loft');
  assert.equal(floorStyle(plan).id, 'coastal');
  assert.equal(furnitureStyle(plan).id, 'scandi');
  assert.equal(currentStyle(plan, 'all'), undefined);
  const added = newFurniture('chair', { x: 30, y: 30 });
  assert.equal(furnitureColor(furnitureStyle(plan, added), added), furnitureStyle(plan).accent);
  assert.deepEqual(styled.variants[0], activePlan(initial));
  assert.deepEqual(parseProject(JSON.stringify(styled)), styled);
});

test('local overrides survive file import and only reset with their own layer', () => {
  const project = demoProject();
  const base = activePlan(project);
  const target = { kind: 'furniture' as const, id: base.furniture[0].id };
  let plan = applyStyle(base, target, 'japandi');
  plan = applyStyle(plan, { kind: 'wall', id: 'w0' }, 'loft');
  plan = applyStyle(plan, { kind: 'room', room: findRooms(plan)[0] }, 'deco');
  const item = plan.furniture[0];
  item.styleColor = '#bada55';
  assert.equal(currentStyle(plan, 'furniture'), undefined);
  assert.equal(furnitureColor(furnitureStyle(plan, item), item), '#bada55');
  assert.equal(furnitureStyle(plan, plan.furniture[1]).id, 'scandi');
  assert.equal(floorStyle(plan, findRooms(plan)[0].label).id, 'deco');
  assert.equal(wallStyle(plan, plan.walls[0]).id, 'loft');
  assert.equal(wallStyle(plan, plan.walls[1]).id, 'scandi');
  assert.deepEqual(parseProject(JSON.stringify({ ...project, variants: [plan] })).variants[0], plan);
  const reset = applyStyle(plan, 'furniture', 'scandi');
  assert.deepEqual(reset.furniture, base.furniture);
  assert.equal(reset.labels, plan.labels);
  assert.equal(reset.walls, plan.walls);
  assert.deepEqual(applyStyle(reset, 'all', 'scandi'), base);
});

test('styled window and door spans keep their source wall identifiers', () => {
  const plan = activePlan(demoProject());
  const layout = buildWalkthrough(plan);
  for (const opening of plan.openings) {
    assert.ok(layout.wallSpans.some(span => span.wallId === opening.wallId && span.kind === opening.kind));
  }
});

test('invalid preset names, targets and tints are rejected on import', () => {
  for (const value of ['constructor', '__proto__', 'future-style', 2, null, ['scandi']]) {
    const project = demoProject();
    const plan = activePlan(project);
    for (const patch of [
      { interior: { furniture: value } }, { interior: { ceiling: 'loft' } },
      { furniture: [{ ...plan.furniture[0], style: value }] },
      { walls: [{ ...plan.walls[0], style: value }, ...plan.walls.slice(1)] },
      { labels: [{ ...plan.labels[0], styleColor: value }] },
    ]) {
      assert.throws(() => parseProject(JSON.stringify({ ...project, variants: [{ ...plan, ...patch }] })));
    }
  }
});
