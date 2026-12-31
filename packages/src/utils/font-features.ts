/** OpenType 标签区分大小写。未指定的标签沿用字体和排版引擎的默认值。 */
export type FontFeatures = Readonly<Record<string, boolean>>;

// 字体特性会复用于整段文字的叶节点。只缓存自己的不可变副本，调用方可修改原对象后再次 set。
const settings = new WeakMap<FontFeatures, string>();

export function normalizeFeatures(features?: FontFeatures): FontFeatures | undefined {
  if (!features || typeof features !== 'object') return;
  if (settings.has(features)) return features;
  const entries = Object.entries(features).filter(([tag, value]) => /^[ -~]{4}$/.test(tag) && typeof value === 'boolean');
  if (!entries.length) return;
  entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const snapshot = Object.freeze(Object.fromEntries(entries));
  settings.set(snapshot, entries.map(([tag, enabled]) => `${JSON.stringify(tag)} ${enabled ? 1 : 0}`).join(', '));
  return snapshot;
}

/** 浏览器 FontFace 与 Skia 共用 CSS 特性串，同时作为字体内的缓存键。 */
export function featureSettings(features?: FontFeatures) {
  const snapshot = normalizeFeatures(features);
  return snapshot ? settings.get(snapshot)! : '';
}
