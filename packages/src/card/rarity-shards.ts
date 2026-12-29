import { noise } from './foil-math.ts';
import {
  ambientLight, clamp, cycle, diffractionEnergy, diffractionLoss, diffractionOrder, diffractionPitch, diffractionWhite,
  facetMap, front, gapWhite, lightLane, palette, patternScale, smooth, spot, textureFill, whiteBand, type Film,
} from './rarity-math.ts';
import { filmSampling, filmSpectra } from './rarity-presets.ts';

interface Point {
  x: number;
  y: number;
}
interface Vertex extends Point {
  id: number;
}
interface Facet {
  lane: number;
  bias: number;
  echo: number;
  width: number;
  key: number;
  depth: number;
  bend: number;
}

const norm = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const orient = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function triangle(a: Vertex, b: Vertex, c: Vertex) {
  const ax = a.x - c.x,
    ay = a.y - c.y,
    bx = b.x - c.x,
    by = b.y - c.y;
  const den = 2 * (ax * by - ay * bx);
  const u = ax * ax + ay * ay,
    v = bx * bx + by * by;
  const dx = (u * by - v * ay) / den,
    dy = (v * ax - u * bx) / den;
  return { a, b, c, x: c.x + dx, y: c.y + dy, rr: dx * dx + dy * dy };
}

// 用固定种子的散点做 Delaunay 三角剖分。沿 y 排序后，外接圆完全落在扫描线之上的三角形可以定稿。
function pattern(w: number, h: number) {
  const { pitch, jitter, extraPoint } = filmSampling.shard;
  const points: Vertex[] = [];
  let id = 0;
  const point = (x: number, y: number) => ({ id: id++, x, y });
  for (let j = -3; j < 4 + h / pitch; j++) {
    for (let i = -3; i < 4 + w / pitch; i++) {
      const x = (i + jitter * noise(i, j, 772) + 0.12 * Math.sin(j * 0.57)) * pitch;
      const y = (j + jitter * noise(i, j, 796) + 0.12 * Math.cos(i * 0.48)) * pitch;
      points.push(point(x, y));
      if (noise(i, j, 524) < extraPoint) points.push(point(x + pitch * 0.42, y + (0.8 * noise(i, j, 849) - 0.4) * pitch));
    }
  }
  points.sort((a, b) => a.y - b.y);
  const span = 10 * Math.max(w, h, pitch);
  const superA = point(-span, -span), superB = point(span, -span), superC = point(0, span);
  const vertexCount = id;
  let active = [triangle(superA, superB, superC)];
  const final: typeof active = [];
  for (const v of points) {
    const rest: typeof active = [],
      edgeMap = new Map<number, [Vertex, Vertex]>();
    const edge = (i: Vertex, j: Vertex) => {
      const k = Math.min(i.id, j.id) * vertexCount + Math.max(i.id, j.id);
      if (edgeMap.has(k)) edgeMap.delete(k);
      else edgeMap.set(k, [i, j]);
    };
    for (const t of active) {
      const dx = v.x - t.x,
        dy = v.y - t.y;
      if (dy > 0 && dy * dy > t.rr) {
        final.push(t);
        continue;
      }
      if (dx * dx + dy * dy >= t.rr) {
        rest.push(t);
        continue;
      }
      edge(t.a, t.b);
      edge(t.b, t.c);
      edge(t.c, t.a);
    }
    for (const [i, j] of edgeMap.values()) {
      if (Math.abs(orient(i, j, v)) > 1e-6) rest.push(triangle(i, j, v));
    }
    active = rest;
  }
  return final.concat(active).filter(t => t.a.id < superA.id && t.b.id < superA.id && t.c.id < superA.id);
}

// 一次性把多边形切边、边缘高光和内部渐变写进主索引，动画不再扫描三角形。
export function shardPattern(w: number, h: number, target?: Uint32Array) {
  const faces: Facet[] = [];
  const step = filmSampling.shard.gapSize,
    cols = Math.ceil(w / step),
    rows = Math.ceil(h / step);
  const cells = Array.from({ length: cols * rows }, (_, i) =>
    lightLane((((i % cols) + 0.5) * step) / w, ((Math.floor(i / cols) + 0.5) * step) / h),
  );
  const lutStart = cols * rows, stride = 8;
  const triangles = pattern(w, h);
  // 每个三角形最多占一组表项。CR 在同一张图上继续写入两层压纹，沿用传入的 32 位缓冲区。
  const indices = target ?? facetMap(w * h, lutStart + triangles.length * stride);
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / step) * cols;
    for (let x = 0; x < w; x++) indices[y * w + x] = row + Math.floor(x / step);
  }
  for (const f of triangles) {
    let { a, b, c } = f;
    if (orient(a, b, c) < 0) [a, b] = [b, a];
    const cx = (a.x + b.x + c.x) / 3,
      cy = (a.y + b.y + c.y) / 3;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))),
      x1 = Math.min(w, Math.ceil(Math.max(a.x, b.x, c.x)));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))),
      y1 = Math.min(h, Math.ceil(Math.max(a.y, b.y, c.y)));
    if (x1 <= x0 || y1 <= y0) continue;
    const u = cx / w,
      v = cy / h,
      aa = a.id,
      bb = b.id,
      random = (k: number) => noise(aa, bb, k);
    const theta = Math.atan2(c.y - a.y, c.x - a.x);
    const scale = 0.51 + 0.445 * Math.sqrt(random(47));
    const cut = (p: Vertex, r: number) => ({ id: p.id, x: cx + (p.x - cx) * r, y: cy + (p.y - cy) * r });
    a = cut(a, Math.min(0.99, scale + 0.24 * (random(447) - 0.43)));
    b = cut(b, Math.min(0.99, scale + 0.27 * (random(61) - 0.52)));
    c = cut(c, Math.min(0.99, scale + 0.23 * (random(77) - 0.38)));
    const area = orient(a, b, c);
    if (area < 7) continue;
    const lab = norm(a, b),
      lbc = norm(b, c),
      lca = norm(c, a);
    const slice = random(590),
      cap = slice < 0.28 ? 1.02 : 0.48 + 0.46 * random(595),
      clipB = random(83) < 0.62 ? 1.05 : 0.72 + 0.24 * random(321),
      tilt = 0.35 * (random(159) - 0.5);
    const start = lutStart + faces.length * stride;
    const k = noise(cx | 0, cy | 0, 314),
      m = noise(cy | 0, cx | 0, 541);
    const lane = lightLane(u, v);
    const tint = 0.62 + 1.25 * u + 0.67 * v + 0.28 * (m - 0.5) + 0.074 * Math.sin(theta * 3);
    faces.push({
      lane,
      bias: 0.28 * (k - 0.5) + 0.055 * Math.sin(2 * theta),
      echo: 0.14 + 0.23 * m,
      width: 0.014 + 0.022 * noise(cx | 0, cy | 0, 755),
      key: 0.4 + 0.49 * (tint - 2 * lane),
      depth: 0.32 + 0.68 * noise(cx | 0, cy | 0, 874),
      bend: 0.055 * (k - 0.25) + 0.021 * Math.cos(3 * theta),
    });
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const q = { x: x + 0.5, y: y + 0.5 };
        const p = orient(b, c, q),
          r = orient(c, a, q),
          s = area - p - r;
        const edge = Math.min(
          p / lbc,
          r / lca,
          s / lab,
          (cap * area - p + tilt * (s - r)) / lbc,
          (clipB * area - r) / lca,
        );
        if (edge < -0.24) continue;
        const val = clamp((0.84 * p + 0.06 * r + 0.39 * s) / area);
        indices[y * w + x] = start + (edge < 0.26 ? 0 : edge < 0.81 ? 1 : 2 + Math.floor(val * 5.999));
      }
    }
  }
  return { cells, faces, lutStart, stride, indices };
}

export function shards(w: number, h: number): Film {
  const spectrum = filmSpectra.facet();
  const { cells, faces, lutStart, stride, indices } = shardPattern(w, h);
  const lut = palette(256, lutStart + stride * faces.length);
  const { table } = lut;
  function illuminate(progress: number, exposed = true) {
    // 三角面之间的透明空隙只保留少量表面光。
    for (let i = 0; i < cells.length; i++) {
      const d = cycle(cells[i] - front - progress);
      table[4 * i + 3] = exposed ? 255 * gapWhite * diffractionWhite(d, whiteBand(d), 4) : 0;
    }
    for (let i = 0; i < faces.length; i++) {
      const face = faces[i], d = cycle(face.lane - front - progress);
      const beam = whiteBand(d), sun = beam + textureFill(d);
      const white = exposed ? diffractionWhite(d, beam, 4) : 0;
      const ambient = exposed ? ambientLight(d) : 0;
      const incidence = d + face.bias, tilt = d + face.bias * .62;
      const hit = spot(incidence, face.width);
      const echo = spot(d + face.bias * .67 + face.echo, .035);
      const spec = spot(incidence + .012, .013);
      const pitch = diffractionPitch.facet * (1 + .12 * (face.depth - .57) + face.bend * .86);
      // 正面反射或切面中心的绿光峰对准时，整片一起亮起。环境光和间隙不随切面明灭。
      const direct = spot(incidence, face.width * 1.15);
      const green = diffractionOrder(Math.abs(cycle(tilt)), pitch, 1, .025);
      const gate = .10 + .90 * smooth(.20, .75, Math.max(direct, green));
      const base = gate * face.depth * (.008 + sun * (.57 + .74 * hit + .29 * echo));
      const glint = gate * face.depth * sun * (.195 * spec + .025 + .082 * hit);
      const peak = gate * (.15 + .79 * sun + .25 * hit) * (.24 + .76 * face.depth);
      const phase = face.key + 2 * d + .038 * hit;
      // 前两项是半透明外缘和高亮切边，余下六项沿同一切面的弯曲方向连续分光。
      for (let j = 0; j < stride; j++) {
        const k = 4 * (lutStart + i * stride + j);
        const position = j < 2 ? 0 : (j - 2) / 5 - .5;
        const angle = Math.abs(cycle(tilt + position * face.bend));
        const factor = j === 0 ? .29 : j === 1 ? 1.10 : 1 + .19 * position;
        const density = j === 0 ? .12 : j === 1 ? .98 : face.depth * (.46 + .045 * (j - 2));
        const room = ambient * density;
        const shine = glint * (j === 1 ? 1.56 : j === 0 ? .3 : 1);
        const strength = peak * factor;
        table[k + 3] = 255 * (white * (.18 + .82 * Math.min(1, factor * face.depth) * gate) + shine * .41 + .24 * room);
        for (let c = 0; c < 3; c++) {
          const band = diffractionOrder(angle, pitch, c, .013 + face.width * .18);
          const tint = spectrum(phase + face.bend * position - c / 3);
          const energy = base * factor * (.16 + .88 * tint) + (.32 + .76 * tint) * room;
          table[k + c] = patternScale * (diffractionEnergy(energy, strength, band, diffractionLoss.shard) + .57 * shine);
        }
      }
    }
  }
  const index = (x: number, y: number) => indices[Math.floor(y) * w + Math.floor(x)];
  return { ...lut, indices, index, illuminate, diffraction: 'pattern' };
}
