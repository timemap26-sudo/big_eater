import { FOODS, loadFoodImages } from './foods.js';
import { GEARS, SpeedMeter } from './bite.js';
import { Tracker } from './tracker.js';
import { Stage } from './stage.js';
import * as audio from './audio.js';
const { sfx } = audio;

const $ = (id) => document.getElementById(id);
const video = $('cam');
const stage = new Stage($('fx'), video);
const tracker = new Tracker();
const PRACTICE = 2;          // 報到要塞幾口
const METER_MAX = 6;         // 速度條滿格：每秒六次
const RIVALS = [             // pace：平均每秒吃幾口
  { name: '巷口阿嬤', pace: 1.8 },
  { name: '體育生', pace: 4.5 },
  { name: '衛冕冠軍', pace: 9 },
];

let screen = 'home';
let game = null;
let tapOnly = false;
let session = 0;             // 每次換場加一，讓還在等待的舊流程自己停下
let stream = null, wakeLock = null;

const show = (s) => { screen = s; document.body.dataset.screen = s; };
const chosen = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── 菜單 ─────────────────────────────── */
$('foods').innerHTML = FOODS.map((f, i) => `
  <label class="food"><input type="radio" name="food" value="${f.id}" ${i === 1 ? 'checked' : ''}>
  <span><img src="assets/food/${f.id}.svg" alt=""><b>${f.name}</b><small>${f.bites} 口一${f.unit}</small></span></label>`).join('');
const imagesReady = loadFoodImages();
tracker.load().catch(() => {});        // 先在背景下載，真的失敗時按開始會再試

/* ── 鏡頭 ─────────────────────────────── */
async function openCamera() {
  if (stream?.getVideoTracks()[0]?.readyState === 'live') { await video.play(); return; }
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCamera' });
  const s = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } },
  });
  stream = s;
  video.srcObject = s;
  await video.play();
}
function closeCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
}
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* 沒有也能玩 */ }
}

function trouble(err) {
  console.error(err);
  closeCamera();
  const denied = err?.name === 'NotAllowedError';
  const none = ['NoCamera', 'NotFoundError', 'OverconstrainedError'].includes(err?.name);
  const busy = err?.name === 'NotReadableError';
  $('t-title').textContent = denied ? '鏡頭沒有開' : none ? '找不到鏡頭' : busy ? '鏡頭正在被別的 App 使用' : '辨識模型沒有載入成功';
  $('t-body').textContent = denied
    ? '到 iPad「設定」裡找到 Safari 的「相機」，改成「允許」，回來再試一次。'
    : none ? '請用 Safari 開啟這個網頁，並確認裝置有前鏡頭。'
      : busy ? '關掉正在用鏡頭的 App，再試一次。' : '檢查一下網路，再試一次。';
  show('trouble');
}

/* ── 開一場 ───────────────────────────── */
function newGame() {
  const n = tapOnly || !game ? +chosen('players') : game.players.length;
  const food = FOODS.find((f) => f.id === chosen('food'));
  const secs = +chosen('secs');
  const eater = (name) => ({ name, food, mouths: 0, count: 0, lastBite: -1e9, meter: new SpeedMeter(), practice: 0 });
  game = {
    food, secs, left: secs, shownSec: secs, bestRate: 0, photo: null,
    players: n === 2 ? [eater('左邊選手'), eater('右邊選手')] : [eater('你')],
    rivals: n === 2 ? [] : RIVALS.map((r) => ({ ...r, food, mouths: 0, count: 0, phase: Math.random() * 6 })),
  };
  stage.reset();
  $('meters').innerHTML = game.players.map(() => '<div class="meter" data-gear="0"><b></b><span></span><i></i></div>').join('');
  $('seats').innerHTML = game.players.map(() => '<div class="seat"></div>').join('');
}

async function start() {
  audio.unlock();
  const me = ++session;
  game = null;
  newGame();
  $('checkin-hint').textContent = '請允許使用鏡頭。';
  $('load').hidden = true;
  $('seats').hidden = true;
  show('checkin');
  try {
    await Promise.all([openCamera(), imagesReady]);
    if (me !== session) return leaveCameraIfHome();
    keepAwake();
    $('load').hidden = false;
    await tracker.load();
    if (me !== session) return leaveCameraIfHome();
    await tracker.setPlayers(game.players.length);
  } catch (e) { if (me === session) trouble(e); return; }
  if (me !== session) return;
  $('load').hidden = true;
  $('seats').hidden = false;
  $('checkin-hint').textContent = `先練習：手從桌上往嘴裡塞，塞 ${PRACTICE} 口就開始。`
    + (game.players.length === 2 && innerHeight > innerWidth ? '兩個人比的時候，把 iPad 打橫比較坐得下。' : '');
  game.checkin = true;
}
const leaveCameraIfHome = () => { if (screen === 'home') closeCamera(); };

async function countdown() {
  const me = ++session;
  game.checkin = false;
  stage.reset();
  show('count');
  const el = $('count-num');
  for (const n of ['3', '2', '1']) {
    el.textContent = n;
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
    sfx.count();
    await wait(800);
    if (me !== session) return;
  }
  sfx.go();
  show('play');
}

function bite(i, at, size, now) {
  const p = game.players[i];
  if (screen === 'checkin' && game.checkin) {
    p.lastBite = now;
    p.practice++;
    stage.burst(at, game.food, size, 1);
    sfx.chomp(0);
    if (game.players.every((x) => x.practice >= PRACTICE)) countdown();
    return;
  }
  if (screen !== 'play') return;
  p.lastBite = now;
  p.meter.add(now);
  const gear = p.meter.gear(now), gain = GEARS[gear].gain;
  p.mouths += gain;
  stage.burst(at, game.food, size, gain, gain > 1 ? `×${gain}` : '');
  sfx.chomp(gear);
  const count = Math.floor(p.mouths / game.food.bites);
  if (count > p.count) { p.count = count; sfx.plate(); }
  const rate = p.meter.rate(now);
  if (rate > game.bestRate) { game.bestRate = rate; game.wantPhoto = !tapOnly; }
}

/* ── 主迴圈 ───────────────────────────── */
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game || screen === 'home' || screen === 'result' || screen === 'trouble') return;

  if (!tapOnly && screen !== 'paused') {
    try {
      tracker.update(video, now, (i, pose) => {
        const m = stage.map(pose.mouth);
        bite(i, m, pose.face * m.k, now);
      });
    } catch (e) { session++; tracker.loading = tracker.landmarker = null; return trouble(e); }
  }
  if (screen === 'checkin') drawCheckin();
  if (screen === 'play') tickPlay(now, dt);

  stage.draw({
    mode: screen === 'checkin' ? 'checkin' : 'play',
    players: game.players, rivals: game.rivals, slots: tapOnly ? [] : tracker.slots, now, dt,
  });
  if (game.wantPhoto && screen === 'play') { game.wantPhoto = false; game.photo = stage.snap(); }
  if (screen === 'play' && game.left <= 0) finish();
}

function drawCheckin() {
  if (!$('load').hidden) {
    $('load').value = tracker.progress;
    $('checkin-hint').textContent = tracker.progress < 1
      ? `第一次要下載辨識模型，${Math.round(tracker.progress * 100)}%` : '快好了，正在啟動辨識。';
    return;
  }
  if (!game.checkin) return;
  game.players.forEach((p, i) => {
    const seat = $('seats').children[i], seen = !!tracker.slots[i]?.pose;
    const who = game.players.length === 2 ? `${p.name}：` : '';
    const ready = p.practice >= PRACTICE;
    const text = who + (ready ? '準備好了' : seen ? `看到你了，再塞 ${PRACTICE - p.practice} 口` : '還沒看到人，坐到鏡頭前面');
    const cls = `seat ${ready ? 'ready' : seen ? 'found' : ''}`;
    if (seat.textContent !== text) seat.textContent = text;
    if (seat.className !== cls) seat.className = cls;
  });
}

function tickPlay(now, dt) {
  game.left -= dt;
  const elapsed = game.secs - game.left;
  for (const r of game.rivals) {
    const wobble = 1 + 0.4 * Math.sin(elapsed * 0.9 + r.phase);
    r.mouths += r.pace * wobble * dt;
    r.count = Math.floor(r.mouths / game.food.bites);
  }
  const sec = Math.max(0, Math.ceil(game.left));
  if (sec !== game.shownSec) {
    game.shownSec = sec;
    if (sec <= 5 && sec > 0) sfx.tick();
  }
  $('timer').textContent = sec;
  $('timer').className = sec <= 5 ? 'last' : '';
  game.players.forEach((p, i) => {
    const el = $('meters').children[i], r = p.meter.rate(now), g = p.gearNow = p.meter.gear(now);
    el.dataset.gear = g;
    el.children[0].textContent = `${GEARS[g].name} ×${GEARS[g].gain}`;
    el.children[1].textContent = `每秒 ${r.toFixed(1)} 次`;
    el.style.setProperty('--r', Math.min(1, r / METER_MAX));
  });
}

function finish() {
  session++;
  sfx.gong();
  const { food, players, rivals, secs } = game, duo = players.length === 2;
  const all = [...players, ...rivals].sort((a, b) => b.mouths - a.mouths);
  // 同分同名次
  const rankOf = (p) => 1 + all.filter((x) => x.mouths > p.mouths).length;
  const amount = (n) => `${n} ${food.unit}`;
  if (duo) {
    const [a, b] = players;
    $('r-title').textContent = a.mouths === b.mouths ? '平手！' : `${all[0].name}贏了！`;
    $('r-sub').textContent = a.mouths === b.mouths ? `兩邊都吃了 ${amount(a.count)}${food.name}` : `${secs} 秒吃了 ${amount(all[0].count)}${food.name}`;
  } else {
    const rank = rankOf(players[0]);
    $('r-title').textContent = rank === 1 ? '新的大胃王！' : `第 ${rank} 名`;
    $('r-sub').textContent = `${secs} 秒吃了 ${amount(players[0].count)}${food.name}`;
  }
  $('r-rank').innerHTML = all.map((p) => `<li class="${!duo && p === players[0] ? 'me' : ''}"><b>${rankOf(p)}</b><span>${p.name}</span><span>${amount(p.count)}</span></li>`).join('');

  const stats = [];
  for (const p of players) stats.push([duo ? `${p.name}最快` : '最快速度', `每秒 ${p.meter.top.toFixed(1)} 次`]);
  if (!duo) {
    const key = `eater.best.${tapOnly ? 'tap.' : ''}${food.id}.${secs}`;
    const old = +localStorage.getItem(key) || 0, mine = players[0].count;
    if (mine > old) localStorage.setItem(key, mine);
    stats.push([`${secs} 秒最佳紀錄`, mine > old ? `${amount(mine)}，剛剛刷新` : amount(old)]);
  }
  $('r-stats').innerHTML = stats.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  $('r-photo').querySelector('canvas')?.remove();
  if (game.photo) $('r-photo').append(game.photo);
  document.querySelector('.slip').classList.toggle('no-photo', !game.photo);
  show('result');
}

function goHome() {
  session++;
  game = null;
  tapOnly = false;
  closeCamera();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  show('home');
}

async function again() {
  audio.unlock();
  if (tapOnly) { newGame(); return countdown(); }
  const me = ++session;
  try {
    await openCamera();
    if (me !== session) return;
    newGame();
    await tracker.setPlayers(game.players.length);
    if (me === session) countdown();
  } catch (e) { if (me === session) trouble(e); }
}

/* ── 按鈕 ─────────────────────────────── */
$('start').onclick = start;
$('retry').onclick = start;
$('again').onclick = again;
$('tapmode').onclick = async () => {
  audio.unlock();
  tapOnly = true;
  await imagesReady;
  newGame();
  countdown();
};
document.querySelectorAll('[data-home]').forEach((b) => { b.onclick = goHome; });
const paintMute = () => { $('mute').textContent = audio.muted ? '聲音關' : '聲音開'; $('mute').setAttribute('aria-pressed', audio.muted); };
$('mute').onclick = () => { audio.unlock(); audio.setMuted(!audio.muted); paintMute(); };
paintMute();

$('fx').addEventListener('pointerdown', (e) => {
  if (!tapOnly || screen !== 'play') return;
  const i = game.players.length === 2 && e.clientX > innerWidth / 2 ? 1 : 0;
  bite(i, { x: e.clientX, y: e.clientY }, 120, performance.now());
});

// 切到別的 App：暫停。回來時 iPad 可能已經把鏡頭收走，要重開。
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { if (stream) { video.play().catch(() => {}); keepAwake(); } return; }
  if (screen === 'play' || screen === 'count') { session++; show('paused'); }
});
$('resume').onclick = async () => {
  audio.unlock();
  const me = ++session;
  try {
    if (!tapOnly) { await openCamera(); keepAwake(); }
    if (me === session) countdown();
  } catch (e) { if (me === session) trouble(e); }
};

requestAnimationFrame(loop);
