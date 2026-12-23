import type { ICanvasContext2D } from '@leafer-ui/interface';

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
uniform highp sampler2D palette;
uniform bool hologram;
out vec4 outputColor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  p.y = textureSize(facets, 0).y - 1 - p.y;
  float opacity = texelFetch(coverage, p, 0).r;
  float lightness = hologram ? texelFetch(tone, p, 0).r : 0.0;
  int i = int(texelFetch(facets, p, 0).r) + (lightness > 0.0 ? 1 : 0);
  int w = textureSize(palette, 0).x;
  vec4 color = texelFetch(palette, ivec2(i % w, i / w), 0);
  if (lightness > 0.0) color = vec4(vec3(9., 23., 39.) / 255. + lightness * color.rgb, 1.);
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
  ['facets', 'coverage', 'tone', 'palette'].forEach((name, i) => gl.uniform1i(gl.getUniformLocation(program, name), i));
  return { view, gl, hologram: gl.getUniformLocation(program, 'hologram'), limit: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
}

// 同一页的多张卡共用一个离屏上下文。单次调用同步复制到各自的 Leafer 画布。
let shared: ReturnType<typeof setup> | undefined;

export function createProjector(width: number, height: number, map: Uint32Array, coverage: Uint8ClampedArray,
  tone: Uint8ClampedArray | null, table: Uint8ClampedArray, columns: number) {
  if (shared === undefined) shared = setup(width, height);
  if (!shared) return null;
  const { view, gl, hologram, limit } = shared;
  if (view.width !== width || view.height !== height || columns > limit || gl.isContextLost()) return null;
  const rows = table.length / (4 * columns);
  const textures: WebGLTexture[] = [];
  function bind(i: number) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, textures[i]);
  }
  function destroy() {
    for (const texture of textures) gl.deleteTexture(texture);
    textures.length = 0;
  }
  for (const [i, data] of [map, coverage, tone, table].entries()) {
    const texture = gl.createTexture();
    if (!texture) {
      destroy();
      return null;
    }
    textures.push(texture);
    bind(i);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    if (i === 3) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, columns, rows);
    else if (i === 0) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, width, height, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, map);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, data ? width : 1, data ? height : 1, 0, gl.RED, gl.UNSIGNED_BYTE, data);
  }
  if (gl.getError() !== gl.NO_ERROR) {
    destroy();
    return null;
  }
  return {
    destroy,
    draw(context: ICanvasContext2D) {
      if (gl.isContextLost()) return false;
      for (let i = 0; i < textures.length; i++) bind(i);
      gl.uniform1i(hologram, tone ? 1 : 0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, columns, rows, gl.RGBA, gl.UNSIGNED_BYTE, table);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      context.save();
      context.globalCompositeOperation = 'copy';
      context.drawImage(view, 0, 0);
      context.restore();
      return true;
    },
  };
}
