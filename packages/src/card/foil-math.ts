// 两种箔面共用固定的切面噪声。光向变化不会重新抽样。
export function noise(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ seed;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 高刷动画中每帧有数十万次周期函数采样。查表误差远小于 8 位色道的步长。
const size = 65536;
const toIndex = size / (2 * Math.PI);
const wave = new Float32Array(size);
for (let i = 0; i < size; i++) wave[i] = Math.cos(i / toIndex);

export const cosine = (angle: number) => wave[Math.floor(angle * toIndex + .5) & (size - 1)];
export const sine = (angle: number) => cosine(angle - Math.PI / 2);
