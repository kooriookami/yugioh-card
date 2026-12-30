// 输入为本包 data/manifest.json 和本包已验证的 SVG。全部坐标相对裁后卡面左上角。
export const presets = {
  normal: { family: 'modern', frame: 'normal', att: 'light', lang: 'sc', count: 8, copy: 'sc', seal: 1 },
  xyz: { family: 'modern', frame: 'xyz', att: 'water', lang: 'sc', count: 3, copy: 'sc', seal: 1 },
  link: { family: 'modern', frame: 'link', att: 'dark', lang: 'jp', arrows: [3, 5, 7], copy: 'jp', seal: 2 },
  pendulum: { family: 'pendulum', frame: 'effect', att: 'fire', lang: 'jp', count: 4, copy: 'jp', seal: 1 },
  spell: { family: 'modern', frame: 'spell', lang: 'jp', symbol: 'field', copy: 'jp', seal: 2 },
  trap: { family: 'modern', frame: 'trap', lang: 'jp', symbol: 'counter', copy: 'jp', seal: 2 },
  series2: { family: 'series2', frame: 'normal', att: 'light', lang: 'jp', count: 8, copy: 'jp', seal: 2 },
  rush: { family: 'rush', frame: 'normal', att: 'light', lang: 'sc', count: 8, legend: true, copy: '' },
  back: { family: 'back', frame: 'normal', logo: 'ocg', konami: true, registered: true },
  fc: { family: 'field-center', frame: 'standard', lang: 'sc', background: 'silver', center: 'egypt-orange', logo: 'normal' },
};

const arrowOrder = ['up', 'right-up', 'right', 'right-down', 'down', 'left-down', 'left', 'left-up'];
const scope = (s, pre) => s.replace(/(id="|(?:xlink:)?href="#|url\(#)([^")]+)(["\)])/g, (_, lead, key, end) => lead + pre + key + end);
const textSafe = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const numeric = v => Number(Number(v).toFixed(9));

// 所有现代框型共用一套定位。数值详见 manifest.standard.anchors。
export function placementOf(manifest, asset, variant) {
  const { modern, series2, rush, sealBottomRight, back } = manifest.standard.anchors;
  const [x, y, w, h] = variant?.new ?? asset.new;
  const box = (left, top) => [left, top, w, h];
  const centered = (cx, cy) => box(cx - Math.floor(w / 2), cy - Math.floor(h / 2));
  const { group, key, category } = asset;
  if (category === '防伪贴') return box(sealBottomRight[0] - w, sealBottomRight[1] - h);
  if (group === 'yugioh-back' && Object.hasOwn(back, key)) return box(...back[key]);
  if (group === 'yugioh' || group === 'modern') {
    if (category === '连接箭头') return box(...modern.arrows[key.slice(6).replace(/-(on|off)$/, '')]);
    if (category === '属性球') return centered(...modern.attributeCenter);
    if (category === '攻守与连接') return box(...modern.statsOrigin);
    if (category === '版权行') {
      const { right, mid } = modern.copyright;
      const lang = key.split('-')[1];
      return box(right[lang] - w, mid - Math.floor(h / 2));
    }
    if (category === '魔陷图标' || asset.path.startsWith('layers/modern/marks/')) {
      return box(...modern.symbols[variant?.lang ?? 'jp']);
    }
    if (key === 'level' || key === 'rank' || asset.path.startsWith('layers/modern/stars/')) {
      const row = variant?.series?.endsWith('13') ? modern.stars13 : modern.stars12;
      const slot = variant?.slot ?? 1;
      return centered(row[key.startsWith('rank') ? slot - 1 : row.length - slot], modern.starY);
    }
  }
  if (group === 'yugioh-series-2') {
    if (category === '属性球') return box(...series2.attributeOrigin);
    if (key === 'level') {
      const row = variant?.series === 'series2full' ? series2.stars12 : series2.stars11;
      return centered(row.at(-(variant?.slot ?? 1)), series2.starY);
    }
    if (category === '魔陷图标') return box(...series2.symbol);
  }
  if (group === 'rush-duel') {
    if (category === '属性球') return box(...rush.attributeOrigin);
    if (category === '魔陷图标') {
      const tag = variant?.variant ?? asset.variant;
      const label = tag.replace('jp-', 'jp-' + key.slice(5) + '-');
      return box(...(rush.symbols[label] ?? rush.symbols[tag]));
    }
  }
  return box(x, y);
}

export function makePlan(manifest, options) {
  const spec = typeof options === 'string' ? (Object.hasOwn(presets, options) && presets[options]) : options;
  if (!spec) throw new Error('未找到组合');
  const { family, frame, lang = 'jp', count = 0, symbol, seal, copy, att, arrows = [] } = spec;
  const w = family === 'field-center' ? 1488 : 1394;
  const h = family === 'field-center' ? 2079 : 2031;
  const index = new Map([...manifest.assets, ...manifest.additional].map(r => [r.path, r]));
  const layers = [];
  const plan = { w, h, family, frame, layers, title: family + ' / ' + frame };
  function place(path, variant) {
    const r = index.get(path);
    if (!r) throw new Error('无可用部件 ' + path);
    const [x, y, width, height] = placementOf(manifest, r, variant);
    if (![x, y, width, height].every(Number.isInteger)) throw new Error('锚点无效 ' + path);
    layers.push({ path, x, y, w: width, h: height, view: r.viewBox, id: r.id });
  }
  const groups = { modern: 'yugioh', pendulum: 'yugioh', series2: 'yugioh-series-2',
    rush: 'rush-duel', back: 'yugioh-back', 'field-center': 'field-center' };
  if (!Object.hasOwn(groups, family)) throw new Error('系列无效');
  const group = groups[family];
  const asset = k => 'assets/' + group + '/image/' + k + '.svg';
  const put = (k, v) => {
    const path = asset(k);
    const ref = v && manifest.variants.find(m => m.id === index.get(path)?.id && m.variant === v);
    if (v && !ref) throw new Error('缺少变体 ' + k + ' / ' + v);
    place(path, ref);
    if (ref) layers.at(-1).key = ref.variant;
  };
  if (!Number.isInteger(count) || count < 0 || count > (family === 'series2' ? 12 : 13)) throw new Error('超出星标表范围');
  if (!Array.isArray(arrows) || arrows.some(d => !Number.isInteger(d) || d < 1 || d > 8)) throw new Error('连接方向无效');
  if (family === 'back') {
    put('card-' + frame);
    if (spec.konami) put('konami');
    if (spec.registered) put('register');
    if (spec.logo) put('logo-' + spec.logo);
    return plan;
  }
  if (family === 'field-center') {
    if (frame !== 'standard' && frame !== 'back') throw new Error('场地中心卡框型无效');
    const fc = manifest.standard.fieldCenterPSD;
    const bg = spec.background ?? 'silver';
    const background = key => {
      if (!fc.backgrounds.some(z => z.key === key)) throw new Error('场地中心卡底纹无效');
      put(key === 'silver' ? 'card-background' : 'card-background-' + key);
    };
    background(bg);
    if (frame === 'back') {
      const center = spec.center ?? 'egypt-orange';
      const logo = spec.logo ?? 'normal';
      if (center === 'silver') throw new Error('中心只允许 PSD 中的 17 种彩色背景');
      if (!Object.hasOwn(fc.logos, logo)) throw new Error('场地中心卡标志无效');
      background(center);
      layers.at(-1).clip = fc.opening;
      place('layers/field-center/medallion.svg');
      place('layers/field-center/crest' + (logo === 'normal' ? '' : '-20th') + '.svg');
      place('layers/field-center/frame-edge.svg');
      plan.title += ' / ' + [logo, bg, center].join(' / ');
    } else {
      const code = spec.lang ?? 'sc';
      if (!Object.hasOwn(fc.masks, code)) throw new Error('场地中心卡语言无效');
      layers.at(-1).clip = 'M0 0H1488V2079H0Z' + fc.opening;
      put('card-mask-' + code);
      plan.title += ' / ' + [code, bg].join(' / ');
    }
    return plan;
  }
  const s2 = family === 'series2', rush = family === 'rush', pend = family === 'pendulum';
  const combat = !['spell', 'trap'].includes(frame);
  const rank = frame === 'xyz', link = frame === 'link';
  place('frames/' + family + '/' + frame + '.svg');
  if (spec.stamp && !s2 && !rush) {
    put('stamp-' + spec.stamp);
    layers.at(-1).blend = 'multiply';
  }
  const ball = combat ? att : frame;
  if (ball && spec.ball !== false) {
    const code = 'attribute-' + ball;
    if (s2) put(code + '-jp');
    else if (rush) put(code + (lang === 'jp' ? '-jp' : ''));
    else if (lang === 'tc' || lang === 'de') {
      const path = 'extras/attributes/' + lang.toUpperCase() + '/' + ball + '.svg';
      if (!index.has(path)) throw new Error('该语种没有这个属性的预制字形');
      place(path);
    } else put(code + (lang === 'sc' ? '' : '-' + lang));
  }
  if (combat && !link && count > 0) {
    if (!rush) {
      const prefix = s2 ? (count === 12 ? 'series2full' : 'series2') :
        (rank ? 'rank' : 'level') + (count === 13 ? '13' : '');
      for (let i = 1; i <= count; i++) put(rank ? 'rank' : 'level', prefix + '-' + i);
    }
  }
  if (link) {
    arrowOrder.forEach((dir, j) => put('arrow-' + dir + (arrows.includes(j + 1) ? '-on' : '-off')));
  }
  if (!combat && symbol) {
    let tag = lang;
    if (s2) tag = undefined;
    else if (rush && lang === 'jp') tag = 'jp-' + frame;
    put('icon-' + symbol, tag);
  }
  if (combat && !s2 && spec.stats !== false) {
    if (rush && spec.maximum) put('maximum-atk');
    const suffix = lang === 'astral' ? '-astral' : '';
    put((link ? 'atk-link' : 'atk-def') + suffix);
  }
  if (rush && combat && count > 0) place('extras/levels/' + count + '.svg');
  if (rush && spec.legend) put('legend');
  if (rush && copy === 'jp') put('copyright-jp-white');
  if (copy && !rush) {
    const colour = spec.copyColour === 'white' || spec.copyColour === 'black'
      ? spec.copyColour : (rank && !pend ? 'white' : 'black');
    if (s2) put('copyright-jp-black');
    else put('copyright-' + copy + '-' + colour);
  }
  if (seal) put('laser' + seal);
  return plan;
}

// readSvg 接收包内相对路径。仅使用本包生成的、已校验的独立 SVG。
// 同一缩放有两种数学等价的 SVG 表达，按中心展开可保持预制图和分层导出的边缘采样一致。
function contentTransform(plan) {
  const matrix = plan.contentMatrix;
  if (!matrix) return '';
  if (matrix.length !== 6 || !matrix.every(Number.isFinite)) throw new Error('内部矩阵无效');
  const [a, b, c, d, x, y] = matrix;
  const layer = plan.layers[0];
  if (plan.layers.length === 1 && layer.x === 0 && layer.y === 0 &&
      a === d && b === 0 && c === 0 &&
      x === numeric((plan.w - layer.w * a) / 2) && y === numeric((plan.h - layer.h * a) / 2)) {
    return 'translate(' + plan.w / 2 + ' ' + plan.h / 2 + ') scale(' + a +
      ') translate(' + -layer.w / 2 + ' ' + -layer.h / 2 + ')';
  }
  return 'matrix(' + matrix.join(' ') + ')';
}

// 两期共用图标。落版时取整，字形内部的贝塞尔曲线和本地变换保持原精度。
export function sharedIconPlan(manifest, id) {
  const spec = manifest.standard.sharedIcons;
  const find = test => manifest.assets.find(test) || manifest.additional.find(test);
  const target = find(row => row.id === id);
  if (!target) return null;
  const resolve = path => {
    const rec = find(row => row.path === path);
    if (!rec) throw new Error('未找到图标源件 ' + path);
    return rec.id;
  };
  const part = (n, role, x = 0, y = 0, w) => {
    const rec = find(row => row.id === n);
    if (!rec) throw new Error('图标索引不匹配 ' + n);
    const size = w ?? rec.new[2];
    return { id: n, role, path: rec.path, x, y, w: size, h: size, view: rec.viewBox };
  };
  const icon = (layers, extra) => {
    const { name, new: [, , w, h] } = target;
    return { w, h, title: name, layers, ...extra };
  };
  const star = /^assets\/yugioh\/image\/(level|rank)\.svg$/.exec(target.path);
  if (star) {
    const base = 'layers/modern/stars/' + star[1];
    return icon([part(resolve(base + '-disk.svg'), '圆面'), part(resolve(base + '-star.svg'), '星形')]);
  }
  if (target.path === 'assets/yugioh-series-2/image/level.svg') {
    const source = part(resolve('assets/yugioh/image/level.svg'), '等级星');
    const k = spec.levelScale;
    const offset = numeric((target.new[2] - source.w * k) / 2);
    return icon([source], { contentMatrix: [k, 0, 0, k, offset, offset] });
  }
  const whole = /^assets\/yugioh-series-2\/image\/attribute-([a-z]+)-jp\.svg$/.exec(target.path);
  const layer = /^layers\/series2\/(letters|labels)\/([a-z]+)\.svg$/.exec(target.path);
  if (!whole && !layer) return null;
  const file = 'attribute-' + (whole ? whole[1] : layer[2]) + '-jp.svg';
  const modern = resolve('assets/yugioh/image/' + file);
  const series2 = resolve('assets/yugioh-series-2/image/' + file);
  const [face, main, label] = manifest.components[modern].layers;
  const centers = spec.centers[series2];
  // 共用主字与注音两档字级。各字对齐实卡字框，落版时只把图层原点取整。
  const place = (src, center, size) => {
    const [cx, cy] = spec.glyphCenters[src.id];
    const k = size / src.view[2];
    const snap = value => Math.round(value) + 0;
    return part(src.id, src.role, snap(center[0] - cx * k), snap(center[1] - cy * k), size);
  };
  const letter = place(main, centers.main, spec.mainSize);
  const reading = place(label, centers.label, spec.labelSize);
  if (layer) return icon([layer[1] === 'letters' ? letter : reading]);
  return icon([part(face.id, face.role, 0, 0, spec.faceSize), letter, reading]);
}

// 图谱在制作阶段共用源件，下载和交付仍逐件生成独立文件。
const artOf = doc => doc.slice(doc.indexOf('>', doc.indexOf('<svg')) + 1, doc.lastIndexOf('</svg>')).replace(/<title>[\s\S]*?<\/title>/g, '');
const wrapArt = (body, transform) => transform ? '<g transform="' + transform + '">' + body + '</g>' : body;
function recolor(body, paint) {
  let n = 0;
  return body.replace(/((?:stroke|fill|stop-color|flood-color|lighting-color)=")(#[a-fA-F0-9]+|black|white)(?=")/g,
    (_, key, color) => key + (paint[n++] ?? color));
}

function assembleArt(rule, drawings, rim, paths) {
  const [src, word] = drawings;
  switch (rule.op) {
    case 'same': return src;
    case 'chinese': return src.replaceAll('SC-', 'TC-');
    case 'stack': return drawings.join('');
    case 'turn': return wrapArt(src, rule.matrix);
    case 'palette': return recolor(src, rule.paint);
    case 'gem': return wrapArt(recolor(src.replaceAll('sapphire', 'crimson'), rule.paint), rule.matrix);
    case 'rim': {
      const [start, end] = rim[rule.refs[0]];
      return start + src + end;
    }
    case 'astral': {
      // 星光体字层的外层平移同时适用于球面。
      const j = word.indexOf('>') + 1;
      return word.slice(0, j) + src + word.slice(j);
    }
    case 'placed': return drawings.map((part, j) => {
      const [x, y] = rule.at[j], id = rule.refs[j];
      // SVG 内部的命名空间由成品文件固定，与图谱编号无关。
      const path = paths.get(id);
      const prefix = path === 'assets/yugioh-back/image/logo-ocg.svg' ? 'mark-187-' :
        path === 'assets/yugioh-back/image/logo-rd.svg' ? 'mark-188-' : '';
      const body = prefix ? scope(part, prefix) : part;
      return wrapArt(body, x || y ? 'translate(' + x + ' ' + y + ')' : '');
    }).join('');
    case 'glyph': {
      const paths = Array.from(src.matchAll(/ d="([^"]+)"/g), m => m[1]);
      if (paths.length + 1 !== rule.parts.length) throw new Error('字形结构已变更 ' + rule.refs[0]);
      return rule.parts.map((part, i) => part + (paths[i] || '')).join('');
    }
    default: throw new Error('未知的图层组合方式 ' + rule.op);
  }
}

// 预制图和实时拼装使用同一份母版。每个组合只读取一次所需部件。
export function sharedIconReader(manifest, readSvg) {
  const cache = new Map();
  const indices = new Map([...manifest.assets, ...manifest.additional].map(v => [v.path, v.id]));
  const paths = new Map([...indices].map(([path, id]) => [id, path]));
  async function build(path) {
    const id = indices.get(path);
    const rule = manifest.reuse?.rules[id];
    if (rule) {
      const docs = await Promise.all(rule.refs.map(n => read(paths.get(n))));
      const art = assembleArt(rule, docs.map(artOf), manifest.reuse.rim, paths);
      return rule.open + art + '</svg>' + (rule.compact ? '' : '\n');
    }
    const plan = sharedIconPlan(manifest, id);
    if (!plan) return readSvg(path);
    const parts = await Promise.all(plan.layers.map(async l => {
      const doc = await read(l.path);
      const body = artOf(doc);
      if (plan.contentMatrix) return '<g transform="' + contentTransform(plan) + '">' + body + '</g>';
      if (!l.x && !l.y && l.w === l.view[2]) return body;
      return '<g transform="translate(' + l.x + ' ' + l.y + ') scale(' + numeric(l.w / l.view[2]) + ')">' + body + '</g>';
    }));
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + plan.w + '" height="' + plan.h +
      '" viewBox="0 0 ' + plan.w + ' ' + plan.h + '"><title>' + textSafe(plan.title) + '</title>' + parts.join('') + '</svg>' + '\n';
  }
  function read(path) {
    if (!cache.has(path)) cache.set(path, build(path));
    return cache.get(path);
  }
  return read;
}

export async function compose(plan, readSvg) {
  const docs = new Map();
  const unique = new Set(plan.layers.map(l => l.path));
  await Promise.all([...unique].map(async path => docs.set(path, await readSvg(path))));
  const layers = [];
  const defs = [];
  const saved = new Map();
  for (const l of plan.layers) {
    const key = 'tile-' + l.id;
    const [vx, vy, vw, vh] = l.view;
    const xs = l.w / vw, ys = l.h / vh;
    const x = numeric(l.x - vx * xs);
    const y = numeric(l.y - vy * ys);
    const move = 'translate(' + x + ' ' + y + ')' +
      (xs === 1 && ys === 1 ? '' : ' scale(' + numeric(xs) + ' ' + numeric(ys) + ')');
    if (!saved.has(l.id)) {
      const s = docs.get(l.path);
      const raw = s.slice(s.indexOf('>', s.indexOf('<svg')) + 1, s.lastIndexOf('</svg>')).replace(/<title>[\s\S]*?<\/title>/g, '');
      let content = scope(raw, key + '-');
      // 卡背字标本身已限定轮廓。额外的矩形裁剪会改变 Edge 软件渲染的边缘抗锯齿。
      // 上标轮廓位于字层内，和独立属性球一样只使用成品画布的裁剪。
      if (plan.family !== 'back' && l.role !== '上标' && (l.w !== plan.w || l.h !== plan.h)) {
        defs.push('<clipPath id="vp-' + key + '"><rect x="' + vx + '" y="' + vy +
          '" width="' + vw + '" height="' + vh + '"/></clipPath>');
        content = '<g clip-path="url(#vp-' + key + ')">' + content + '</g>';
      }
      const repeated = plan.layers.filter(t => t.id === l.id).length > 1;
      if (repeated) defs.push('<g id="' + key + '">' + content + '</g>');
      saved.set(l.id, repeated ? '<use xlink:href="#' + key + '"/>' : content);
    }
    let tile = saved.get(l.id);
    if (l.clip) {
      if (!/^[MLHVZ0-9 .-]+$/.test(l.clip)) throw new Error('蒙版路径无效');
      const clip = 'cut-' + layers.length;
      defs.push('<clipPath id="' + clip + '"><path clip-rule="evenodd" fill-rule="evenodd" d="' + l.clip + '"/></clipPath>');
      tile = '<g clip-path="url(#' + clip + ')">' + tile + '</g>';
    }
    let blend = '';
    if (l.blend === 'multiply') {
      // 浏览器以 CSS 正片叠底。Skia 的 SVG 解码器忽略混合模式，按灰度把浅灰钢印转成等效黑色透明度。
      const id = 'ink-' + layers.length;
      defs.push('<filter id="' + id + '" color-interpolation-filters="sRGB">' +
        '<feFlood flood-color="white" result="white"/><feComposite in="SourceGraphic" in2="white" operator="over"/>' +
        '<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1 0 0 1"/></filter>');
      blend = ' style="mix-blend-mode:multiply;filter:none" filter="url(#' + id + ')"';
    }
    layers.push('<g transform="' + move + '"' + blend + '>' + tile + '</g>');
  }
  const box = plan.outerView || [0, 0, plan.w, plan.h];
  const transform = contentTransform(plan);
  const art = transform ? '<g transform="' + transform + '">' + layers.join('') + '</g>' : layers.join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
    plan.w + '" height="' + plan.h + '" viewBox="' + box.join(' ') + '"><title>' +
    textSafe(plan.title) + '</title><defs>' + defs.join('') + '</defs>' + art + '</svg>\n';
}
