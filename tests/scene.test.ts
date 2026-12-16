import assert from 'node:assert/strict';
import test from 'node:test';
import { InstancedMesh, Matrix4, Scene, Vector3 } from 'three';
import { CATALOG, newFurniture } from '../src/model.ts';
import { furnitureColor, STYLES, STYLE_IDS } from '../src/interior.ts';
import { furnish } from '../src/walkthrough/furniture.ts';
import { addExterior } from '../src/walkthrough/exterior.ts';

test('all catalogue models have finite solids with positive dimensions in each style', () => {
  for (const { kind } of CATALOG) {
    for (const id of STYLE_IDS) {
      const item = newFurniture(kind, { x: 0, y: 0 });
      const style = STYLES[id];
      item.color = furnitureColor(style, item);
      for (const resized of [item, { ...item, width: 10, depth: 10 }]) {
        let count = 0;
        furnish(resized, (x, y, z, width, height, depth, _color, _kind, ry = 0, rx = 0, rz = 0) => {
          assert.ok([x, y, z, width, height, depth, ry, rx, rz].every(Number.isFinite), kind + ' ' + id);
          assert.ok(Math.min(width, height, depth) > 0, kind + ' ' + id);
          count++;
        }, style);
        assert.ok(count > 0, kind + ' ' + id);
      }
    }
  }
});

test('the five interiors differ in the shape of the sofa even with identical upholstery', () => {
  const sofa = newFurniture('sofa', { x: 0, y: 0 });
  const models = new Set<string>();
  for (const id of STYLE_IDS.filter(id => id !== 'original')) {
    const parts: unknown[] = [];
    furnish(sofa, (x, bottom, z, w, h, d, _color, ...geometry) => {
      parts.push([x, bottom, z, w, h, d, ...geometry]);
    }, STYLES[id]);
    models.add(JSON.stringify(parts));
  }
  assert.equal(models.size, 5);
});

test('the courtyard stays outside the walkable area of small, large and elongated plans', () => {
  for (const [width, depth] of [[11.58, 9.58], [3, 4], [22, 7], [8, 24]]) {
    const scene = new Scene();
    const resources: { dispose(): void }[] = [];
    const far = addExterior(scene, width, depth, resources);
    const batches = scene.children.filter(object => object instanceof InstancedMesh);
    assert.ok(batches.length > 0 && far > Math.hypot(width, depth));
    const matrix = new Matrix4(), point = new Vector3();
    for (const batch of batches) {
      const position = batch.geometry.getAttribute('position');
      assert.ok(resources.includes(batch));
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, matrix);
        for (let j = 0; j < position.count; j++) {
          point.fromBufferAttribute(position, j).applyMatrix4(matrix);
          assert.ok(Math.abs(point.x) >= width / 2 || Math.abs(point.z) >= depth / 2);
        }
      }
    }
    for (const resource of resources) resource.dispose();
  }
});
