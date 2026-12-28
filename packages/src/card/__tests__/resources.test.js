import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Text, Rect, useCanvas } from 'leafer-unified';
import skia from 'skia-canvas';
import { collectFonts, collectResources, registerImageSample } from '../resources.ts';

useCanvas('skia', skia);

test('image samples follow the visible surface and share the paint request without adding a paint target', () => {
  const root = new Group();
  const surface = new Rect();
  const url = 'resource-test:pattern';
  registerImageSample(surface, url);
  root.add(surface);
  const images = () => collectResources({ leafer: root }).images;
  try {
    assert.deepEqual(images().get(url), { paint: { type: 'image', url }, targets: [] });
    surface.visible = false;
    assert.equal(images().size, 0);
    surface.visible = true;
    const panel = new Rect({ fill: { type: 'image', url } });
    root.add(panel);
    assert.equal(images().size, 1);
    assert.deepEqual(images().get(url).targets, [{ node: panel, attr: 'fill' }]);
    surface.destroy();
    assert.deepEqual(images().get(url).targets, [{ node: panel, attr: 'fill' }]);
  } finally { root.destroy(); }
});

test('combined resource discovery preserves visible fonts, image paints and all referring targets', () => {
  const root = new Group();
  const hidden = new Group({ visible: false });
  const text = new Text({ text: 'A', fontFamily: '"MiXeD", serif' });
  const first = new Rect({ fill: { type: 'image', url: 'resource-test:shared' }, stroke: { type: 'image', url: 'resource-test:stroke' } });
  const second = new Rect({ fill: [{ type: 'image', url: 'resource-test:shared' }, { type: 'image', url: 'resource-test:disabled', visible: false }] });
  hidden.add(new Text({ text: 'hidden', fontFamily: 'ignored' }));
  hidden.add(new Rect({ fill: { type: 'image', url: 'resource-test:hidden' } }));
  root.addMany(text, first, second, hidden, new Text({ text: 'transparent', fontFamily: 'ignored', opacity: 0 }));
  try {
    const card = { leafer: root };
    const result = collectResources(card);
    assert.deepEqual(result.fonts, collectFonts(card));
    assert.deepEqual([...result.fonts], ['MiXeD', 'serif']);
    assert.deepEqual([...result.images.keys()], ['resource-test:shared', 'resource-test:stroke']);
    assert.deepEqual(result.images.get('resource-test:shared').targets, [{ node: first, attr: 'fill' }, { node: second, attr: 'fill' }]);
    assert.deepEqual(result.images.get('resource-test:stroke').targets, [{ node: first, attr: 'stroke' }]);
  } finally { root.destroy(); }
});
