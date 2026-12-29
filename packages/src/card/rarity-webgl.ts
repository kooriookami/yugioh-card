import type { ICanvasContext2D } from '@leafer-ui/interface';
import { crossGlint } from './rarity-diffraction.ts';
import { hologramMix } from './rarity-hologram.ts';
import { crossScale, inkThreshold, patternScale, steps, stockAttenuation, whitePeak, type FilmMap, type LightTable } from './rarity-math.ts';
import { millenniumMix } from './rarity-millennium.ts';
import { rainbowBaseSize, rainbowSize, type makeRainbowBase } from './rarity-rainbow.ts';
import { reliefLightRow, reliefMix } from './rarity-relief.ts';
import { crossStride } from './rarity-parallel.ts';

const diffractionModes = { cross: 1, rainbow: 2, pattern: 3, rush: 4 };
// 将 CPU 参数写入着色器常量，整数也按浮点数参与 GLSL 运算。
const real = (value: number) => Number.isInteger(value) ? `${value}.` : String(value);

// 只在动画时加速最后的查色与混合。蒙版、切面和当前光向的颜色表与静态绘制共用。
const vertex = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp usampler2D facets;
uniform highp sampler2D coverage;
uniform highp sampler2D tone;
uniform highp sampler2D detail;
uniform highp sampler2D palette;
uniform highp sampler2D baseCoverage;
uniform highp sampler2D basePalette;
uniform float baseStrength;
uniform int hologramEntries;
uniform bool embossed;
uniform bool fullCard;
uniform int diffraction;
uniform bool dualReflection;
uniform bool millennium;
uniform bool rainbowGrid;
out vec4 outputColor;

vec3 rainbowBase(ivec2 p) {
  if (baseStrength == 0.) return vec3(0.);
  float amount = texelFetch(baseCoverage, p, 0).r * baseStrength;
  if (amount == 0.) return vec3(0.);
  return texelFetch(basePalette, p / ${rainbowBaseSize}, 0).rgb * amount;
}

vec3 illuminate(vec3 stock, float white, vec3 energy) {
  vec3 paper = mix(stock, vec3(1.), white);
  vec3 ray = energy * (1. - ${real(stockAttenuation)} * stock);
  return min(vec3(1.), sqrt(paper * paper + ray * ray));
}

vec4 writeLit(vec3 stock, vec3 lit, float alpha, float limit, bool keepHighlights) {
  if (keepHighlights && alpha < limit) {
    vec3 needed = (lit - stock) / max(vec3(1. / 255.), 1. - stock);
    alpha = max(alpha, max(needed.r, max(needed.g, needed.b)));
  }
  alpha = min(limit, alpha);
  return vec4(clamp(lit - stock * (1. - alpha), vec3(0.), vec3(alpha)), alpha);
}

// 与 reflectDiffraction 共用切面、底色和珠点权重。直接输出预乘颜色。
vec4 diffract(ivec2 p, ivec2 cell, vec4 light, float opacity) {
  vec4 stock = texelFetch(detail, p, 0);
  bool isCross = diffraction == ${diffractionModes.cross};
  vec3 energy = light.rgb * opacity;
  if (isCross) energy = light.rgb * (${real(255 / crossScale)} * opacity) + rainbowBase(p);
  bool pattern = diffraction == ${diffractionModes.pattern};
  bool rush = diffraction == ${diffractionModes.rush};
  if (pattern || rush) energy *= 255. / ${real(patternScale)};
  float shadow = rush ? texelFetch(palette, cell + ivec2(1, 0), 0).r * opacity : 0.;
  float white = light.a * opacity;
  vec3 glow = vec3(0.);
  if (isCross && stock.a > 0.) {
    const int stride = ${crossStride};
    int x = cell.x - cell.x % stride + stride - 1;
    vec3 pearl = texelFetch(palette, ivec2(x, cell.y), 0).rgb * ${real(255 / crossScale)};
    float peak = max(pearl.r, max(pearl.g, pearl.b)) * 255. * opacity;
    float amount = clamp((peak - ${real(crossGlint.threshold)}) * ${real(crossGlint.gain)}, 0., ${real(crossGlint.limit)});
    glow = pearl * amount * (stock.a * 255. / ${real(crossGlint.weightScale)});
  }
  vec3 lit = illuminate(stock.rgb * (1. - shadow), white, energy);
  vec3 total = energy + glow;
  float alpha = max(shadow, white + max(total.r, max(total.g, total.b)));
  return writeLit(stock.rgb, mix(lit, vec3(1.), glow), alpha, fullCard ? opacity : 1., !isCross);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  p.y = textureSize(coverage, 0).y - 1 - p.y;
  float opacity = texelFetch(coverage, p, 0).r;
  if (opacity == 0.) { outputColor = vec4(0.); return; }
  float lightness = embossed ? texelFetch(tone, p, 0).r : 0.0;
  uint pairIndex = rainbowGrid ? 0u : texelFetch(facets, p, 0).r;
  int w = textureSize(palette, 0).x;
  if (millennium) {
    const int mask = ${steps - 1};
    int lane = int(pairIndex & uint(mask));
    int local = int((pairIndex >> 12u) & uint(mask));
    int hue = (2 * local - lane) & mask;
    int flash = (lane + int(pairIndex >> 24u) - 128) & mask;
    vec4 ground = texelFetch(detail, p, 0);
    vec4 light = texelFetch(palette, ivec2(lane, 1), 0);
    float gloss = opacity * light.r;
    if (lightness == 0. && ground.a == 0.) { outputColor = vec4(gloss); return; }
    const float inkFloor = ${real(millenniumMix.inkFloor)};
    float protect = inkFloor + (1. - inkFloor) * min(1., dot(ground.rgb, vec3(1., 2., 1.)) * (255. / ${real(inkThreshold)}));
    float ink = protect * lightness * (255. / ${real(millenniumMix.inkScale)}) * (1. + ${real(millenniumMix.inkBoost)} * (1. - lightness));
    float sparkle = protect * ground.a * 2. * texelFetch(palette, ivec2(flash, 1), 0).g;
    float inkWhite = ${real(millenniumMix.direct)} * light.b + ${real(millenniumMix.ambient)} * light.a;
    float white = min(${real(whitePeak)}, gloss + ink * inkWhite) + ${real(millenniumMix.sparkle)} * sparkle;
    float pigment = ink * (texelFetch(palette, ivec2(lane, 0), 0).a + ${real(millenniumMix.pigment)} * light.a);
    vec3 energy = (pigment * texelFetch(palette, ivec2(hue, 0), 0).rgb
      + ${real(millenniumMix.grain)} * sparkle * texelFetch(palette, ivec2(flash, 2), 0).rgb) * (255. / ${real(patternScale)});
    float alpha = white + max(energy.r, max(energy.g, energy.b));
    outputColor = writeLit(ground.rgb, illuminate(ground.rgb, white, energy), alpha, ${real(millenniumMix.opacity)}, true);
    return;
  }
  if (dualReflection) {
    int a = int(pairIndex & 65535u), b = int(pairIndex >> 16u);
    vec4 paper = texelFetch(detail, p, 0);
    vec4 baseLight = texelFetch(palette, ivec2(a % w, a / w), 0);
    vec3 lane = texelFetch(palette, ivec2(a % w, ${reliefLightRow}), 0).rgb;
    const float scale = ${real(255 / reliefMix.scale)};
    float depth = scale * paper.a;
    float room = lane.g * min(1., depth * ${real(reliefMix.ambientDepth)});
    float white = lightness * lane.b + ${real(reliefMix.ambientWhite)} * room;
    vec3 energy = scale * (baseLight.rgb * lightness
      + texelFetch(palette, ivec2(b % w, b / w), 0).rgb * depth * lane.r) + room;
    outputColor = vec4(illuminate(paper.rgb, white, energy) * opacity, opacity);
    return;
  }
  int i = int(pairIndex);
  ivec2 cell = rainbowGrid ? p / ${rainbowSize} : ivec2(i % w, i / w);
  vec4 color = texelFetch(palette, cell, 0);
  if (lightness > 0.0 && i >= hologramEntries) {
    color.rgb = clamp(color.rgb + lightness - 128. / 255., 0., 1.);
  } else if (lightness > 0.0) {
    vec4 art = texelFetch(detail, p, 0);
    vec4 base = texelFetch(palette, cell + ivec2(1, 0), 0);
    vec4 spectrum = texelFetch(palette, cell + ivec2(2, 0), 0);
    float middle = 4. * lightness * (1. - lightness);
    float relief = (art.a - 128. / 255.) * (${real(hologramMix.relief)} + ${real(hologramMix.reliefGain)} * base.a);
    float white = color.a * (${real(hologramMix.white)} + ${real(hologramMix.whiteLight)} * lightness + ${real(hologramMix.whiteMid)} * middle);
    vec3 energy = spectrum.rgb * (${real(hologramMix.energyMid)} * middle + ${real(hologramMix.energyLight)} * lightness);
    vec3 silver = mix(vec3(${hologramMix.silver.map(real).join(', ')}) / 255., base.rgb, lightness);
    vec3 plate = max(vec3(0.), mix(silver, art.rgb, spectrum.a) + relief);
    color = vec4(illuminate(plate, white, energy), 1.);
  } else if (diffraction != 0) {
    outputColor = diffract(p, cell, color, opacity);
    return;
  }
  color.a *= opacity;
  outputColor = vec4(color.rgb * color.a, color.a);
}`;

function setup(width: number, height: number) {
  const view = document.createElement('canvas');
  view.width = width;
  view.height = height;
  const gl = view.getContext('webgl2', { antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.disable(gl.DITHER);
  ['facets', 'coverage', 'tone', 'detail', 'palette'].forEach((name, i) => gl.uniform1i(gl.getUniformLocation(program, name), i));
  return {
    view, gl, limit: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    hologramEntries: gl.getUniformLocation(program, 'hologramEntries'),
    embossed: gl.getUniformLocation(program, 'embossed'),
    fullCard: gl.getUniformLocation(program, 'fullCard'),
    diffraction: gl.getUniformLocation(program, 'diffraction'),
    dualReflection: gl.getUniformLocation(program, 'dualReflection'),
    millennium: gl.getUniformLocation(program, 'millennium'),
    rainbowGrid: gl.getUniformLocation(program, 'rainbowGrid'),
    baseCoverage: gl.getUniformLocation(program, 'baseCoverage'),
    basePalette: gl.getUniformLocation(program, 'basePalette'),
    baseStrength: gl.getUniformLocation(program, 'baseStrength'),
  };
}

// 同一页的多张卡共用一个离屏上下文。单次调用同步复制到各自的 Leafer 画布。
let shared: ReturnType<typeof setup> | undefined;

export function createProjector(width: number, height: number, map: FilmMap | null, coverage: Uint8ClampedArray,
  tone: Uint8ClampedArray | null, detail: Uint8ClampedArray | undefined, film: LightTable,
  base: ReturnType<typeof makeRainbowBase> | null, coating: boolean) {
  if (shared === undefined) shared = setup(width, height);
  if (!shared) return null;
  const { view, gl, hologramEntries, embossed, fullCard, diffraction, dualReflection, millennium,
    rainbowGrid, baseCoverage, basePalette, baseStrength, limit } = shared;
  if (view.width !== width || view.height !== height || gl.isContextLost()) return null;
  const inputs = [map, coverage, tone, detail ?? null, film];
  if (base) inputs.push(base.coverage, base.film);
  const rows = (f: LightTable) => f.table.length / (4 * f.columns);
  const fits = (f: LightTable) => f.columns <= limit && rows(f) <= limit;
  if (!fits(film) || (base && !fits(base.film))) return null;
  const textures: WebGLTexture[] = [];
  function bind(i: number) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, textures[i]);
  }
  function destroy() {
    for (const texture of textures) gl.deleteTexture(texture);
    textures.length = 0;
  }
  for (const [i, data] of inputs.entries()) {
    const texture = gl.createTexture();
    if (!texture) {
      destroy();
      return null;
    }
    textures.push(texture);
    bind(i);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    if (data && 'table' in data) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, data.columns, rows(data));
    else if (data instanceof Uint32Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, width, height, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, data);
    // 无索引的彩虹膜也给 usampler2D 绑定同类型的 1 × 1 占位纹理。
    else if (i === 0) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, data ? width : 1, data ? height : 1, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, data);
    else if (i === 3) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, data ? width : 1, data ? height : 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, data ? width : 1, data ? height : 1, 0, gl.RED, gl.UNSIGNED_BYTE, data);
  }
  if (gl.getError() !== gl.NO_ERROR) {
    destroy();
    return null;
  }
  return {
    destroy,
    updateDetail(pixels: Uint8ClampedArray) {
      if (!inputs[3] || gl.isContextLost()) return false;
      // 其他卡片可能已占用同一个纹理单元。只替换当前卡的底色，保留所有几何与遮罩。
      bind(3);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== gl.NO_ERROR) return false;
      inputs[3] = pixels;
      return true;
    },
    draw(context: ICanvasContext2D) {
      if (gl.isContextLost()) return false;
      for (const [i, data] of inputs.entries()) {
        bind(i);
        if (data && 'table' in data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, data.columns, rows(data), gl.RGBA, gl.UNSIGNED_BYTE, data.table);
      }
      gl.uniform1i(hologramEntries, film.hologramEntries ?? 0);
      gl.uniform1i(embossed, tone ? 1 : 0);
      gl.uniform1i(fullCard, coating ? 1 : 0);
      gl.uniform1i(diffraction, film.diffraction ? diffractionModes[film.diffraction] : 0);
      gl.uniform1i(dualReflection, film.dualReflection ? 1 : 0);
      gl.uniform1i(millennium, film.millennium ? 1 : 0);
      gl.uniform1i(rainbowGrid, map ? 0 : 1);
      // 单膜复用已有的同类型采样器，不分配额外纹理。
      gl.uniform1i(baseCoverage, base ? 5 : 1);
      gl.uniform1i(basePalette, base ? 6 : 4);
      gl.uniform1f(baseStrength, base?.strength ?? 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      context.save();
      context.globalCompositeOperation = 'copy';
      context.drawImage(view, 0, 0);
      context.restore();
      return true;
    },
  };
}
