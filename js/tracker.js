// 用 MediaPipe Pose 找出每位選手的嘴巴和雙手。全部在裝置上算，影像不會離開瀏覽器。
import { HandCounter } from './bite.js';

const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;
const WASM = { url: `${BASE}wasm/vision_wasm_internal.wasm`, size: 13793926 };
const MODEL = { url: `${BASE}pose_landmarker_lite.task`, size: 5777746 };

async function download({ url }, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下載失敗 ${res.status}`);
  if (!res.body) { const b = await res.arrayBuffer(); onBytes(b.byteLength); return new Uint8Array(b); }
  const reader = res.body.getReader();
  const parts = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(value.length);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

const avg = (lm, ids) => {
  let x = 0, y = 0, v = 0;
  for (const i of ids) { x += lm[i].x; y += lm[i].y; v += lm[i].visibility ?? 1; }
  return { x: x / ids.length, y: y / ids.length, v: v / ids.length };
};

class Slot {
  constructor() {
    this.hands = [new HandCounter(), new HandCounter()];
    this.pose = null;
    this.scale = 0;
    this.seenAt = -Infinity;
  }
}

export class Tracker {
  constructor() {
    this.progress = 0;
    this.slots = [new Slot()];
    this.lastFrame = -1;
    this.nextAt = 0;
    this.inferMs = 0;
    this.input = document.createElement('canvas');
    this.inputCtx = this.input.getContext('2d', { alpha: false });
  }

  load() {
    // 失敗的話清掉，讓下一次可以重試
    this.loading ??= this._load().catch((e) => { this.loading = null; throw e; });
    return this.loading;
  }

  async _load() {
    let got = 0;
    this.progress = 0;
    const onBytes = (n) => { got += n; this.progress = Math.min(1, got / (WASM.size + MODEL.size)); };
    const [lib, wasm, model] = await Promise.all([
      import('../vendor/mediapipe/vision_bundle.mjs'), download(WASM, onBytes), download(MODEL, onBytes),
    ]);
    const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    // 預設用 CPU：在各代 iPad 的 Safari 上結果最穩定。要試 GPU 可在網址加 ?delegate=gpu
    const delegate = new URLSearchParams(location.search).get('delegate') === 'gpu' ? 'GPU' : 'CPU';
    this.landmarker = await lib.PoseLandmarker.createFromOptions(
      { wasmLoaderPath: `${BASE}wasm/vision_wasm_internal.js`, wasmBinaryPath: wasmUrl },
      { baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'VIDEO', numPoses: this.slots.length },
    );
    URL.revokeObjectURL(wasmUrl);
    this.peopleSet = this.slots.length;
  }

  async setPlayers(n) {
    this.slots = Array.from({ length: n }, () => new Slot());
    if (this.landmarker && this.peopleSet !== n) {
      this.peopleSet = n;
      await this.landmarker.setOptions({ numPoses: n });
    }
  }

  /** 有新畫面就辨識一次。onBite(slotIndex, pose, handIndex) */
  update(video, now, onBite) {
    if (!this.landmarker || video.readyState < 2 || !video.videoWidth) return;
    if (video.currentTime === this.lastFrame || now < this.nextAt) return;
    this.lastFrame = video.currentTime;

    const vw = video.videoWidth, vh = video.videoHeight;
    const k = Math.min(1, 480 / Math.max(vw, vh));
    const w = Math.round(vw * k), h = Math.round(vh * k);
    if (this.input.width !== w || this.input.height !== h) { this.input.width = w; this.input.height = h; }
    this.inputCtx.drawImage(video, 0, 0, w, h);

    const t0 = performance.now();
    const { landmarks } = this.landmarker.detectForVideo(this.input, t0);
    const cost = performance.now() - t0;
    this.inferMs = this.inferMs ? this.inferMs * 0.9 + cost * 0.1 : cost;
    this.nextAt = performance.now() + cost * 0.15;  // 留時間給畫面

    const people = landmarks.map((lm) => readPose(lm, vw, vh));
    this.slots.forEach((slot, i) => {
      // 兩人對戰：畫面是鏡像，所以影像右半邊的人出現在螢幕左邊（一號選手）
      const mine = people.filter((p) => this.slots.length === 1 || (p.mouth.x > vw / 2 ? 0 : 1) === i);
      const p = mine.sort((a, b) => b.rawScale - a.rawScale)[0];
      if (!p) { if (now - slot.seenAt > 500) slot.pose = null; return; }
      slot.scale = slot.pose ? slot.scale * 0.85 + p.rawScale * 0.15 : p.rawScale;
      slot.seenAt = now;
      slot.pose = p;
      p.hands.forEach((hand, j) => {
        const d = Math.hypot(hand.x - p.mouth.x, hand.y - p.mouth.y) / slot.scale;
        hand.d = d;
        const bit = slot.hands[j].update(d, now, hand.v > 0.5);
        hand.holding = slot.hands[j].armed;
        if (bit) onBite(i, p, j);
      });
    });
  }
}

function readPose(lm, vw, vh) {
  const px = (p) => ({ x: p.x * vw, y: p.y * vh, v: p.v ?? p.visibility ?? 1 });
  const dist = (a, b) => Math.hypot((lm[a].x - lm[b].x) * vw, (lm[a].y - lm[b].y) * vh);
  const ears = dist(7, 8);
  const cheek = (mouth, ear) => px({
    x: lm[mouth].x * 0.5 + lm[ear].x * 0.5, y: lm[mouth].y * 0.6 + lm[ear].y * 0.4,
  });
  return {
    mouth: px(avg(lm, [9, 10])),
    // 側身時肩膀看起來變窄，用臉寬補
    rawScale: Math.max(dist(11, 12), ears * 2.1, 1),
    face: Math.max(ears, dist(11, 12) * 0.4),
    cheeks: [cheek(9, 7), cheek(10, 8)],
    hands: [px(avg(lm, [15, 17, 19, 21])), px(avg(lm, [16, 18, 20, 22]))],
  };
}
