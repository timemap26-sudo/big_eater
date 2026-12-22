// 畫鏡頭上面的所有東西：手上的食物、腮紅、屑屑、桌子、盤子塔。
const PLATES = ['#9FD8C0', '#FFC93C', '#FFF6E3'];
const PLATE_RIM = ['#5FA88C', '#D99A12', '#D9C7A0'];
const TENTH = ['#D2341F', '#8E1C0E'];             // 每第十盤換紅色，一眼就能數
const INK = '#2B1410', CREAM = '#FFF6E3';
const FONT = '"Chiron GoRound", "PingFang TC", "Noto Sans TC", sans-serif';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Stage {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d');
    this.bits = [];
    this.pops = [];
    this.eaten = [];      // 每位選手面前那份食物的快取
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }
  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = this.canvas.clientWidth || innerWidth;
    this.H = this.canvas.clientHeight || innerHeight;
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  /** 影像座標 → 螢幕座標（object-fit: cover ＋ 鏡像） */
  map(p) {
    const vw = this.video.videoWidth || 1, vh = this.video.videoHeight || 1;
    const k = Math.max(this.W / vw, this.H / vh);
    return { x: this.W / 2 - (p.x - vw / 2) * k, y: this.H / 2 + (p.y - vh / 2) * k, k };
  }
  reset() { this.bits = []; this.pops = []; this.eaten = []; }

  burst(at, food, size, gain, label) {
    const n = calm.matches ? 4 : 8 + gain * 5;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = size * (1.2 + Math.random() * 2.6);
      this.bits.push({
        x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - size * 1.6,
        r: size * (0.03 + Math.random() * 0.06), life: 0.7, c: food.crumbs[i % food.crumbs.length],
      });
    }
    if (label) {
      this.pops.push({ x: at.x + (Math.random() - 0.5) * size, y: at.y - size * 0.7, t: 0, text: label, size: size * (0.3 + gain * 0.1) });
    }
  }

  draw({ mode, players, rivals, slots, now, dt }) {
    const { ctx, W, H } = this;
    ctx.clearRect(0, 0, W, H);
    if (mode === 'idle') return;
    slots.forEach((s, i) => s.pose && this.drawPerson(s, players[i], now));
    if (mode !== 'checkin') this.drawTable(players, rivals, now);
    this.drawBits(dt);
  }

  drawPerson(slot, player, now) {
    const { ctx } = this, p = slot.pose;
    const k = this.map(p.mouth).k, face = p.face * k;
    const chew = Math.max(0, 1 - (now - player.lastBite) / 220);
    const full = player.gearNow ?? 0;
    for (const c of p.cheeks) {
      const q = this.map(c), r = face * (0.13 + full * 0.045 + chew * 0.05);
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, 7);
      ctx.fillStyle = `rgba(233,76,60,${0.28 + full * 0.12})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(q.x - r * 0.3, q.y - r * 0.35, r * 0.22, 0, 7);
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.fill();
    }
    for (const h of p.hands) {
      if (!h.holding) continue;
      const q = this.map(h), s = face * 0.8, f = player.food;
      if (f.keepBelow) {   // 飯：只拿碗裡的料，不拿碗
        const sh = f.keepBelow * 2;
        ctx.drawImage(f.img, 0, 0, 400, sh, q.x - s / 2, q.y - s / 4, s, s * sh / 400);
      } else ctx.drawImage(f.img, q.x - s / 2, q.y - s / 2, s, s);
    }
  }

  drawTable(players, rivals, now) {
    const { ctx, W, H } = this;
    const th = Math.max(76, H * 0.13), top = H - th, base = top + th * 0.42;
    ctx.fillStyle = '#D2341F';
    ctx.fillRect(0, top, W, th);
    ctx.fillStyle = CREAM;                          // 桌布的格子邊
    const sq = th * 0.09;
    for (let r = 0; r < 2; r++) for (let x = (r % 2) * sq; x < W; x += sq * 2) ctx.fillRect(x, top + r * sq, sq, sq);

    const duo = players.length === 2;
    const s = Math.min(W * (duo ? 0.2 : 0.25), H * 0.27);
    const pw = Math.min(W * 0.17, 170);
    const seats = duo ? [[0.11, 0.31], [0.89, 0.69]] : [[0.13, 0.42]];
    players.forEach((p, i) => {
      this.drawDish(p, i, W * seats[i][1], base, s, now);
      this.drawTower(p, W * seats[i][0], base, pw, now, H * (duo ? 0.3 : 0.5), Math.min(W * 0.1, 92), p.name, th);
    });
    rivals.forEach((r, i) => this.drawTower(r, W * (0.68 + i * 0.12), base, W * 0.095, now, H * 0.5, Math.min(W * 0.042, 38), r.name, th));
  }

  drawDish(p, i, x, base, s, now) {
    const { ctx } = this;
    this.plate(x, base, s * 1.12, s * 0.12, 2);
    const into = p.mouths % p.food.bites;
    let e = this.eaten[i];
    if (!e) { e = this.eaten[i] = { c: document.createElement('canvas'), into: -1 }; e.c.width = e.c.height = 400; }
    if (e.into !== into || e.food !== p.food) { e.into = into; e.food = p.food; carve(e.c, p.food, into / p.food.bites); }
    const hit = calm.matches ? 0 : Math.max(0, 1 - (now - p.lastBite) / 130);
    ctx.save();
    ctx.translate(x, base - s * 0.1);
    ctx.scale(1 + hit * 0.06, 1 - hit * 0.1);
    ctx.drawImage(e.c, -s / 2, -s * 0.86, s, s);    // 食物底在 y=172/200
    ctx.restore();
  }

  plate(x, y, w, h, i, tenth) {
    const { ctx } = this;
    ctx.fillStyle = tenth ? TENTH[1] : PLATE_RIM[i % 3];
    ctx.beginPath();
    ctx.moveTo(x - w * 0.42, y - h * 0.6); ctx.lineTo(x + w * 0.42, y - h * 0.6);
    ctx.lineTo(x + w * 0.24, y); ctx.lineTo(x - w * 0.24, y);
    ctx.fill();
    ctx.fillStyle = tenth ? TENTH[0] : PLATES[i % 3];
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h, w, h * 0.56, h * 0.28);
    ctx.fill();
  }

  drawTower(p, x, base, w, now, maxH, fs, name, th) {
    const { ctx } = this;
    const n = p.count, h = w * 0.15;
    p.pitch = (p.pitch ?? h * 0.8) + (Math.min(h * 0.8, maxH / Math.max(1, n)) - (p.pitch ?? h * 0.8)) * 0.15;
    if (p.shownCount !== n) { p.shownCount = n; p.plateAt = now; }
    const drop = calm.matches ? 0 : Math.max(0, 1 - (now - (p.plateAt ?? 0)) / 160);
    for (let i = 0; i < n; i++) {
      const y = base - i * p.pitch - (i === n - 1 ? drop * drop * 60 : 0);
      this.plate(x, y, w, h, i, (i + 1) % 10 === 0);
    }
    const topY = base - Math.max(0, n - 1) * p.pitch - (n ? h : 0) - fs * 0.2;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = `900 ${fs * (1 + drop * 0.12)}px ${FONT}`;
    ctx.lineWidth = fs * 0.2;
    ctx.strokeStyle = INK;
    ctx.strokeText(n, x, topY);
    ctx.fillStyle = CREAM;
    ctx.fillText(n, x, topY);
    ctx.font = `800 ${Math.max(13, Math.min(22, w * 0.2))}px ${FONT}`;
    ctx.fillText(name, x, base + th * 0.32);
  }

  drawBits(dt) {
    const { ctx } = this, g = this.H * 1.8;
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.vy += g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      ctx.fillStyle = b.c;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    }
    this.pops = this.pops.filter((p) => (p.t += dt) < 0.55);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const p of this.pops) {
      ctx.globalAlpha = Math.min(1, (0.55 - p.t) * 5);
      ctx.font = `900 ${p.size}px ${FONT}`;
      ctx.lineWidth = p.size * 0.22;
      ctx.strokeStyle = INK; ctx.strokeText(p.text, p.x, p.y - p.t * 120);
      ctx.fillStyle = '#FFC93C'; ctx.fillText(p.text, p.x, p.y - p.t * 120);
    }
    ctx.globalAlpha = 1;
  }

  /** 連鏡頭畫面一起拍下來（留在記憶體裡，不上傳） */
  snap() {
    const { W, H } = this, k = Math.min(1, 900 / W), c = document.createElement('canvas');
    c.width = W * k; c.height = H * k;
    const x = c.getContext('2d'), v = this.video;
    const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
    x.save();
    x.translate(c.width / 2, c.height / 2); x.scale(-s, s);
    x.drawImage(v, -v.videoWidth / 2, -v.videoHeight / 2);
    x.restore();
    x.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c;
  }
}

/** 從右邊一口一口咬掉，邊緣是齒痕 */
function carve(c, food, eaten) {
  const x = c.getContext('2d');
  x.globalCompositeOperation = 'source-over';
  x.clearRect(0, 0, 400, 400);
  x.drawImage(food.img, 0, 0);
  if (eaten <= 0) return;
  x.save();
  if (food.keepBelow) { x.beginPath(); x.rect(0, 0, 400, food.keepBelow * 2); x.clip(); }
  x.globalCompositeOperation = 'destination-out';
  const edge = 400 - 400 * eaten * 0.92;
  x.fillRect(edge, 0, 400, 400);
  for (let y = 20, i = 0; y < 400; y += 58, i++) {
    x.beginPath(); x.arc(edge + (i % 2) * 10, y, 34, 0, 7); x.fill();
  }
  x.restore();
}
