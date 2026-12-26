// 仅描述接入草案中的目标相对路径。图谱编号和原图对照状态都不参与选材。
const referenceOnly = new Set([
  'yugioh/image/card-back.svg',
  'yugioh/image/card-bleed.svg',
  'yugioh/image/card-back-bleed.svg',
  'field-center/image/card-back.svg',
  'field-center/image/card-back-20th.svg',
]);

export function proposedPath(path) {
  const frame = /^frames\/rush\/([\w-]+)\.svg$/.exec(path);
  if (frame) return 'rush-duel/image/card-' + frame[1] + '.svg';
  const back = /^layers\/field-center\/(medallion|crest|crest-20th|frame-edge)\.svg$/.exec(path);
  if (back) return 'field-center/image/' + back[1] + '.svg';
  if (!path.startsWith('assets/')) return null;
  const target = path.slice('assets/'.length);
  if (referenceOnly.has(target) || target.startsWith('rush-duel/image/card-')) return null;
  return target;
}
