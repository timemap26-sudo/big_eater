import test from 'node:test';
import assert from 'node:assert/strict';
import { HandCounter, SpeedMeter } from '../js/bite.js';

// 手以 hz 的頻率在 lo～hi 之間來回，用 fps 取樣
function swing({ hz, lo, hi, secs = 10, fps = 30, noise = 0 }) {
  const h = new HandCounter();
  let n = 0, seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (let i = 0; i < secs * fps; i++) {
    const t = i / fps;
    const d = (hi + lo) / 2 + ((hi - lo) / 2) * Math.cos(2 * Math.PI * hz * t) + rnd() * noise;
    if (h.update(d, t * 1000)) n++;
  }
  return n;
}
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} 應該接近 ${b}`);

test('每一趟來回算一口，慢到快都一樣', () => {
  for (const hz of [0.5, 1, 2, 3, 4, 5]) near(swing({ hz, lo: 0.25, hi: 1.2 }), hz * 10, 1);
});
test('畫面只有 15fps 也跟得上每秒三口', () => near(swing({ hz: 3, lo: 0.25, hi: 1.2, fps: 15 }), 30, 2));
test('舊 iPad 只有 10fps，每秒三口也不會漏掉太多', () => near(swing({ hz: 3.1, lo: 0.25, hi: 1.4, fps: 10 }), 31, 4));
test('追蹤抖動不會多算', () => near(swing({ hz: 2, lo: 0.25, hi: 1.2, noise: 0.05 }), 20, 1));
test('手停在嘴邊抖不算', () => assert.ok(swing({ hz: 4, lo: 0.38, hi: 0.54, noise: 0.02 }) <= 1));
test('手沒碰到嘴巴不算', () => assert.equal(swing({ hz: 3, lo: 0.6, hi: 1.4 }), 0));
test('沒碰到嘴巴，影格少也不算', () => assert.equal(swing({ hz: 2, lo: 0.65, hi: 1.4, fps: 15 }), 0));
test('一開始手就在嘴邊，不會白送一口', () => {
  const h = new HandCounter();
  assert.equal(h.update(0.2, 0), false);
  assert.equal(h.update(0.9, 100), false);
  assert.equal(h.update(0.2, 300), true);
});
test('手被臉擋到看不清楚，照樣算', () => {
  const h = new HandCounter();
  h.update(1, 0, true);
  assert.equal(h.update(0.2, 100, false), true);
});
test('從頭到尾都看不清楚的手不算', () => {
  const h = new HandCounter();
  let n = 0;
  for (let i = 0; i < 40; i++) n += h.update(i % 2 ? 0.2 : 1.2, i * 200, false);
  assert.equal(n, 0);
});
test('越快檔位越高，停下來會掉回去', () => {
  const run = (hz) => { const m = new SpeedMeter(); for (let i = 0; i < hz * 3; i++) m.add(i * 1000 / hz); return m; };
  assert.equal(run(1).gear(2900), 0);
  assert.equal(run(2.5).gear(2900), 1);
  assert.equal(run(5).gear(2900), 2);
  assert.equal(run(5).gear(9000), 0);
});
