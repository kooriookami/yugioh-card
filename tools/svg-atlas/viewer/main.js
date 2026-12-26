import manifest from '../data/manifest.json';
import { startAtlas } from './book.js';

startAtlas(manifest, async path => {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error('素材读取失败 ' + response.status + ' · ' + path);
  const svg = await response.text();
  if (!svg.trimStart().startsWith('<svg')) throw new Error('未收到 SVG · ' + path);
  return svg;
});
