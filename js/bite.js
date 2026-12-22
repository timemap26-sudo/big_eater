// 一口的判定：純邏輯，沒有 DOM，方便用 node 測試。
//
// 每隻手各有一個 HandCounter。距離 d 是「手到嘴巴」除以身體比例尺（約一個肩寬），
// 所以站近站遠、大人小孩都用同一組門檻。
export const NEAR = 0.46;        // 手進到這個距離內 = 送進嘴裡
export const AWAY = 0.56;        // 至少離開到這麼遠才算去拿下一口
export const TRAVEL = 0.2;       // 而且要比最靠近嘴巴時多移動這麼多，避免在嘴邊抖動洗分
export const MIN_GAP_MS = 110;   // 同一隻手兩口之間的最短時間

export class HandCounter {
  constructor() { this.reset(); }
  reset() {
    this.armed = false;          // 手裡有沒有食物（離開過嘴邊）
    this.closest = Infinity;
    this.lastBite = -Infinity;
    this.recent = [NaN, NaN];    // 前兩格的距離
  }
  /**
   * @param {boolean} clear 手看得清不清楚。只在「拿食物」時要求：手擋在臉前面時模型本來就
   *   沒把握，那時再要求會漏算；而藏在畫面外、用猜的手永遠拿不到食物，也就不會誤算。
   * @returns {boolean} 這一格畫面是不是剛好咬下一口
   */
  update(d, t, clear = true) {
    if (!Number.isFinite(d)) return false;
    const [d0, d1] = this.recent;
    this.recent = [d1, d];
    if (this.armed && t - this.lastBite >= MIN_GAP_MS) {
      // 影格太少時，最靠近嘴巴的那一瞬間會落在兩格中間。看到手折返，
      // 就用前後的移動量推算實際到多近；動得越快，兩格之間能藏的距離越多。
      const turned = d1 < d0 && d1 < d;
      const reached = turned ? d1 - Math.min(d0 - d1, d - d1) / 2 : d;
      if (Math.min(d, reached) < NEAR) {
        this.armed = false;
        this.closest = turned ? Math.min(d1, d) : d;
        this.lastBite = t;
        this.rearm(d, clear);
        return true;
      }
    }
    if (!this.armed) this.rearm(d, clear);
    return false;
  }
  rearm(d, clear) {
    this.closest = Math.min(this.closest, d);
    if (clear && d > AWAY && (d - this.closest > TRAVEL || this.closest > NEAR)) this.armed = true;
  }
}

// 速度越快，一次塞進去的口數越多。
export const GEARS = [
  { min: 0,   gain: 1, name: '細嚼慢嚥' },
  { min: 2,   gain: 2, name: '大口吃' },
  { min: 3.5, gain: 3, name: '狂塞' },
];
export const RATE_WINDOW_MS = 1500;

export class SpeedMeter {
  constructor() { this.times = []; this.top = 0; }
  add(t) { this.times.push(t); this.top = Math.max(this.top, this.rate(t)); }
  /** 最近 1.5 秒，每秒往嘴裡送幾次 */
  rate(t) {
    while (this.times.length && t - this.times[0] >= RATE_WINDOW_MS) this.times.shift();
    return this.times.length / (RATE_WINDOW_MS / 1000);
  }
  gear(t) {
    const r = this.rate(t);
    let g = 0;
    GEARS.forEach((x, i) => { if (r >= x.min) g = i; });
    return g;
  }
}
