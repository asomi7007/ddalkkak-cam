// 딸깍 · 앵글 가이드 카메라
// 포즈 인식: MediaPipe Pose Landmarker (Apache-2.0)
const TV = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// ───────── 구도 모드 ─────────
// top/bottom: 화면 높이 대비 목표 위치(0=위, 1=아래), pitch: 카메라가 아래를 향하는 각도 범위(°, 음수=위를 향함)
const MODES = [
  { id:'sky',    name:'하늘 반',     h:'발목 높이', tip:'폰을 바닥 가까이 내리고 하늘을 넉넉히 담아요',        bot:'feet',  botLabel:'발끝', top:.36, bottom:.95, cx:.5,       pitch:[-32,-12], aspect:.30, horizon:.70, key:'하늘을 크게',   col:'#2f7bff' },
  { id:'longleg',name:'롱다리 전신', h:'무릎 높이', tip:'폰을 무릎 높이로 내리고 위로 살짝 기울여요',           bot:'feet',  botLabel:'발끝', top:.08, bottom:.955,cx:.5,       pitch:[-18,-4],  aspect:.30, key:'발끝을 맨 아래', col:'#ff3b30' },
  { id:'story',  name:'스토리 컷',   h:'허리 높이', tip:'딸을 한쪽 삼분할 선에 작게 두고 수평선을 맞춰요',       bot:'feet',  botLabel:'발끝', top:.30, bottom:.84, cx:'thirds', pitch:[-6,6],    aspect:.30, horizon:.62, key:'한쪽 + 수평선', col:'#ffd60a' },
  { id:'back',   name:'뒷모습',      h:'가슴 높이', tip:'2배 줌으로 바다나 풍경을 보는 뒷모습을 담아요',          bot:'feet',  botLabel:'발끝', top:.22, bottom:.90, cx:'thirds', pitch:[-6,8],    aspect:.30, zoom:2, key:'2배 줌',      col:'#2f7bff' },
  { id:'half',   name:'상반신',      h:'가슴 높이', tip:'눈을 위쪽 삼분할 선 근처에 두고 허리에서 잘라요',       bot:'hips',  botLabel:'허리', top:.10, bottom:.93, cx:.5,       pitch:[-2,12],   aspect:.75, key:'허리에서 자르기', col:'#ffd60a' },
  { id:'close',  name:'클로즈업',    h:'눈높이 위', tip:'눈높이보다 살짝 위에서 내려다보듯 찍어요',               bot:'chest', botLabel:'가슴', top:.14, bottom:.92, cx:.5,       pitch:[2,16],    aspect:.95, key:'살짝 위에서',  col:'#ffd60a', dash:true },
];

// ───────── DOM ─────────
const $ = s => document.querySelector(s);
const video = $('#video'), cv = $('#ov'), ctx = cv.getContext('2d');
const vf = $('#vf'), wrap = $('#vfWrap');
const cueEl = $('#cue'), cueT = $('#cueT'), cueS = $('#cueS'), cueIc = cueEl.querySelector('.ic');
const edges = { left:$('#eL'), right:$('#eR'), up:$('#eU'), down:$('#eD') };
const zc = $('#zc'), hc = $('#hc'), rc = $('#rc'), tg = $('#tg'), tgDot = tg.querySelector('.dot'), tgBand = tg.querySelector('.band');
const ring = $('#ring'), shutter = $('#shutter');
const ARROW = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 24h30M26 12l12 12-12 12"/></svg>';
for (const e of Object.values(edges)) e.innerHTML = '<i>' + ARROW + '</i>';

const ICONS = {
  person:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="6" r="3"/><path d="M12 9v7M8 21l4-5 4 5M7 12h10"/></svg>',
  out:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  in:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  left:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  right:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  phone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/></svg>',
  roll:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 14a7 7 0 1 0 2-6"/><path d="M4 4v5h5"/></svg>',
  ok:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

// ───────── 상태 ─────────
const store = {
  get(k, d) { try { const v = localStorage.getItem('dk.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dk.' + k, JSON.stringify(v)); } catch {} },
};
const S = {
  mode: MODES.findIndex(m => m.id === store.get('mode', 'longleg')),
  ar: store.get('ar', '9:16'), grid: store.get('grid', true), voice: store.get('voice', false), auto: store.get('auto', false),
  facing: 'environment', stream: null, track: null, zoomCaps: null, zoom: 1, autoZoomed: false,
  landmarker: null, lastDetect: 0, lastSeen: 0,
  P: null,               // 스무딩된 인물 정보(프레임 좌표 0~1)
  rawLm: null,           // 화면 좌표로 바꾼 랜드마크
  D: null, Dv: null,     // 화면에 그리는 가이드 박스와 속도(스프링)
  thirdsSide: 1/3,
  grav: null, motionSeen: false,
  ev: null, shown: null, shownK: null, pendK: null, pendSince: 0, scoreS: 0, Ts: null, arw: null, okSince: 0, lastShot: 0, lastSpeak: 0, lastSpoken: '', cueKey: '',
  shots: [], cur: -1, cw: 0, ch: 0, dpr: 1,
};
if (S.mode < 0) S.mode = 1;

// ───────── 레이아웃 ─────────
function arNum() { const [a, b] = S.ar.split(':').map(Number); return a / b; }
function layout() {
  const r = wrap.getBoundingClientRect();
  const ar = arNum();
  let w = r.width - 12, h = w / ar;
  if (h > r.height - 4) { h = r.height - 4; w = h * ar; }
  vf.style.width = w + 'px'; vf.style.height = h + 'px';
  S.cw = w; S.ch = h; S.dpr = Math.min(devicePixelRatio || 1, 2.5);
  cv.width = Math.round(w * S.dpr); cv.height = Math.round(h * S.dpr);
  S.D = null;
}
addEventListener('resize', layout);

// 비디오 → 화면(object-fit: cover) 매핑
function coverMap() {
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  const sc = Math.max(S.cw / vw, S.ch / vh);
  return { sc, ox: (S.cw - vw * sc) / 2, oy: (S.ch - vh * sc) / 2, vw, vh };
}
function toFrame(lm, m) {
  let x = (m.ox + lm.x * m.vw * m.sc) / S.cw;
  const y = (m.oy + lm.y * m.vh * m.sc) / S.ch;
  if (S.facing === 'user') x = 1 - x;
  return { x, y, v: lm.visibility ?? 1 };
}

// ───────── UI 구성 ─────────
const modesEl = $('#modes');
function diagram(m) {
  const W = 44, H = 70, cx = (m.cx === 'thirds' ? 1 / 3 : m.cx) * W;
  const zy = m.top * H, zh = (m.bottom - m.top) * H, zw = Math.max(10, Math.min(W * .86, zh * m.aspect * 1.25));
  const zx = Math.max(1.5, Math.min(W - zw - 1.5, cx - zw / 2)), pc = zx + zw / 2;
  const r = Math.max(2.4, Math.min(zw * .2, zh * .11));
  const g = [W / 3, 2 * W / 3].map(x => `<path d="M${x} 0V${H}"/>`).join('') + [H / 3, 2 * H / 3].map(y => `<path d="M0 ${y}H${W}"/>`).join('');
  const hz = m.horizon != null ? `<path d="M0 ${m.horizon * H}H${W}" stroke="#fff" stroke-width="1.4" stroke-dasharray="3 2"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}"><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.35)"/>`
    + `<g stroke="rgba(255,255,255,.28)" stroke-width=".8">${g}</g>${hz}`
    + `<rect x="${zx}" y="${zy}" width="${zw}" height="${zh}" rx="3" fill="${m.col}" fill-opacity=".38" stroke="${m.col}" stroke-width="1.6" ${m.dash ? 'stroke-dasharray="3 2"' : ''}/>`
    + `<circle cx="${pc}" cy="${zy + r + 1.2}" r="${r}" fill="#fff"/><rect x="${pc - r * .85}" y="${zy + 2 * r + 2}" width="${r * 1.7}" height="${Math.max(2, zh - 2 * r - 3)}" rx="${r * .8}" fill="#fff"/></svg>`;
}
modesEl.innerHTML = MODES.map((m, i) => `<button class="mc" data-i="${i}">${diagram(m)}<b>${m.name}</b><small>${m.h}</small></button>`).join('');
modesEl.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(+b.dataset.i); });
let snapT, progScrollUntil = 0;
modesEl.addEventListener('scroll', () => {
  clearTimeout(snapT);
  if (performance.now() < progScrollUntil) return;
  snapT = setTimeout(() => {
    const c = modesEl.getBoundingClientRect(), mid = c.left + c.width / 2;
    let best = S.mode, bd = 1e9;
    modesEl.querySelectorAll('button').forEach((b, i) => { const r = b.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; best = i; } });
    if (best !== S.mode) setMode(best, true);
  }, 120);
}, { passive: true });

function setMode(i, fromScroll) {
  S.mode = i; store.set('mode', MODES[i].id);
  const m = MODES[i];
  modesEl.querySelectorAll('button').forEach((b, j) => b.classList.toggle('on', j === i));
  if (!fromScroll) progScrollUntil = performance.now() + 700, modesEl.children[i].scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
  const stk = $('#stk'); stk.classList.add('hide');
  setTimeout(() => { $('#stkA').textContent = m.name; $('#stkB').textContent = m.key; stk.classList.remove('hide'); }, 220);
  S.D = null; S.Ts = null; S.arw = null; S.okSince = 0; S.cueKey = ''; S.shownK = null; S.pendK = null;
  if (m.zoom && S.zoomCaps && S.zoomCaps.max >= m.zoom) { setZoom(m.zoom); S.autoZoomed = true; toast(`${m.zoom}배 줌으로 바꿨어요`); }
  else if (S.autoZoomed) { setZoom(1); S.autoZoomed = false; }
  markZoom();
  if (navigator.vibrate) navigator.vibrate(8);
}

function syncTools() {
  $('#btnAr').textContent = S.ar;
  $('#btnGrid').classList.toggle('on', S.grid);
  $('#btnVoice').classList.toggle('on', S.voice);
  $('#btnAuto').classList.toggle('on', S.auto);
}
$('#btnAr').onclick = () => { S.ar = S.ar === '9:16' ? '3:4' : S.ar === '3:4' ? '1:1' : '9:16'; store.set('ar', S.ar); syncTools(); layout(); toast(`화면 비율 ${S.ar}`); };
$('#btnGrid').onclick = () => { S.grid = !S.grid; store.set('grid', S.grid); syncTools(); };
$('#btnVoice').onclick = () => { S.voice = !S.voice; store.set('voice', S.voice); syncTools(); toast(S.voice ? '음성 안내를 켰어요' : '음성 안내를 껐어요'); if (S.voice) speak('음성 안내를 시작할게요', true); };
$('#btnAuto').onclick = () => { S.auto = !S.auto; store.set('auto', S.auto); syncTools(); toast(S.auto ? '구도가 맞으면 자동으로 찍어요' : '자동 촬영을 껐어요'); };

let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1800); }

// ───────── 카메라 ─────────
async function startCamera() {
  if (S.stream) S.stream.getTracks().forEach(t => t.stop());
  const cons = { audio: false, video: { facingMode: { ideal: S.facing }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } };
  S.stream = await navigator.mediaDevices.getUserMedia(cons);
  video.srcObject = S.stream;
  video.classList.toggle('mirror', S.facing === 'user');
  await video.play().catch(() => {});
  await new Promise(r => video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true }));
  S.track = S.stream.getVideoTracks()[0];
  S.zoomCaps = null; S.zoom = 1;
  try { const c = S.track.getCapabilities?.(); if (c && c.zoom) S.zoomCaps = c.zoom; } catch {}
  try { const s = S.track.getSettings?.(); if (s && s.zoom) S.zoom = s.zoom; } catch {}
  buildZoom();
  S.D = null;
}
function buildZoom() {
  const z = $('#zoom');
  if (!S.zoomCaps) { z.innerHTML = ''; return; }
  const { min, max } = S.zoomCaps;
  const vals = [min < 1 ? min : null, 1, 2, 3, 5].filter(v => v != null && v >= min - 1e-6 && v <= max + 1e-6);
  z.innerHTML = vals.map(v => `<button data-z="${v}">${v < 1 ? (+v.toFixed(1)).toString().replace(/^0/, '') : v}×</button>`).join('');
  z.querySelectorAll('button').forEach(b => b.onclick = () => { S.autoZoomed = false; setZoom(+b.dataset.z); });
  markZoom();
}
function markZoom() {
  const want = MODES[S.mode].zoom;
  $('#zoom').querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', Math.abs(+b.dataset.z - S.zoom) < .05);
    b.classList.toggle('hint', !!want && Math.abs(+b.dataset.z - want) < .05 && Math.abs(S.zoom - want) > .05); // 눌러야 할 줌 버튼에 빨간 원
  });
}
async function setZoom(v) {
  if (!S.track || !S.zoomCaps) return;
  try { await S.track.applyConstraints({ advanced: [{ zoom: v }] }); S.zoom = v; markZoom(); } catch {}
}
$('#flip').onclick = async () => {
  S.facing = S.facing === 'environment' ? 'user' : 'environment';
  try { await startCamera(); } catch (e) { toast('카메라를 바꾸지 못했어요'); }
};

// ───────── 기울기 센서 ─────────
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  S.motionSeen = true;
  const k = 0.18;
  if (!S.grav) S.grav = { x: a.x, y: a.y, z: a.z };
  else { S.grav.x += (a.x - S.grav.x) * k; S.grav.y += (a.y - S.grav.y) * k; S.grav.z += (a.z - S.grav.z) * k; }
}
function attitude() {
  if (!S.grav) return null;
  const { x, y, z } = S.grav, g = Math.hypot(x, y, z) || 9.8;
  const down = Math.asin(Math.max(-1, Math.min(1, z / g))) * 180 / Math.PI; // +: 카메라가 아래를 향함
  const roll = Math.atan2(-x, y) * 180 / Math.PI;                              // +: 시계 방향으로 기울어짐
  return { down, roll };
}

// ───────── 포즈 모델 ─────────
async function loadModel(status) {
  status('인물 인식 모델을 불러오는 중이에요');
  const { FilesetResolver, PoseLandmarker } = await import(`${TV}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${TV}/wasm`);
  const mk = delegate => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5,
  });
  try { S.landmarker = await mk('GPU'); } catch { S.landmarker = await mk('CPU'); }
}

// ───────── 인물 추출 ─────────
const vis = (p, t = .5) => p && p.v > t;
const inF = (p, t = .5) => vis(p, t) && p.x > -.01 && p.x < 1.01 && p.y > -.01 && p.y < .995;
function extract(L) {
  const sL = L[11], sR = L[12];
  if (!vis(sL, .4) || !vis(sR, .4)) return null;
  const ARx = S.cw / S.ch; // x단위 → y단위 변환 비율
  const sMid = { x: (sL.x + sR.x) / 2, y: (sL.y + sR.y) / 2 };
  const sW = Math.hypot((sL.x - sR.x) * ARx, sL.y - sR.y); // y단위
  const eyes = [L[2], L[5]].filter(p => vis(p, .5));
  const ears = [L[7], L[8]].filter(p => vis(p, .4));
  let top, faceBox = null;
  if (eyes.length) {
    const eyeY = eyes.reduce((s, p) => s + p.y, 0) / eyes.length;
    top = eyeY - 0.68 * Math.max(sMid.y - eyeY, sW * .3);
  } else if (ears.length) {
    const earY = ears.reduce((s, p) => s + p.y, 0) / ears.length;
    top = earY - 0.72 * Math.max(sMid.y - earY, sW * .3);
  } else {
    top = sMid.y - 0.95 * sW;
  }
  const headPts = [L[0], L[2], L[5], L[7], L[8]].filter(p => vis(p, .5));
  if (headPts.length >= 3) {
    const xs = headPts.map(p => p.x), ys = headPts.map(p => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2 + .06 * (sMid.y - top);
    const s = Math.max((Math.max(...xs) - Math.min(...xs)) * ARx * 1.6, (sMid.y - top) * .62);
    faceBox = { cx, cy, s };
  }
  const hips = [L[23], L[24]].filter(p => vis(p, .4));
  const hipY = hips.length ? hips.reduce((s, p) => s + p.y, 0) / hips.length : sMid.y + sW * 1.4;
  const feetIdx = [27, 28, 29, 30, 31, 32];
  const feetPts = feetIdx.map(i => L[i]).filter(p => vis(p, .35));
  const anklesIn = [L[27], L[28]].some(p => inF(p, .35)) && feetPts.every(p => p.y < 1.0);
  const feetY = feetPts.length ? Math.max(...feetPts.map(p => p.y)) + .008 : hipY + (hipY - sMid.y) * 1.9;
  const chestY = sMid.y + 0.45 * (sMid.y - top);
  const xsAll = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].map(i => L[i]).filter(p => vis(p, .5)).map(p => p.x);
  const xmin = Math.min(...xsAll), xmax = Math.max(...xsAll);
  const torsoX = hips.length ? (sMid.x + hips.reduce((s, p) => s + p.x, 0) / hips.length) / 2 : sMid.x;
  return {
    top, hipY, feetY, chestY, faceBox,
    feetIn: anklesIn, hipsIn: hips.some(p => inF(p, .4)), chestIn: sL.y < .99 && sR.y < .99,
    w: Math.max((xmax - xmin) * 1.15, sW / ARx * 1.2), cx: torsoX,
  };
}
function smooth(prev, cur, a) {
  if (!prev) return { ...cur };
  const o = { ...cur };
  for (const k of ['top', 'hipY', 'feetY', 'chestY', 'w', 'cx']) o[k] = prev[k] + (cur[k] - prev[k]) * a;
  if (cur.faceBox && prev.faceBox) o.faceBox = { cx: prev.faceBox.cx + (cur.faceBox.cx - prev.faceBox.cx) * a, cy: prev.faceBox.cy + (cur.faceBox.cy - prev.faceBox.cy) * a, s: prev.faceBox.s + (cur.faceBox.s - prev.faceBox.s) * a };
  return o;
}
function bodyBox(P, m) {
  const bottom = m.bot === 'feet' ? P.feetY : m.bot === 'hips' ? P.hipY : P.chestY;
  const visible = m.bot === 'feet' ? P.feetIn : m.bot === 'hips' ? P.hipsIn : P.chestIn;
  return { top: P.top, bottom, cx: P.cx, w: P.w, visible };
}

// ───────── 목표 구도와 판정 ─────────
function targetBox(m, B) {
  let cx = m.cx;
  if (cx === 'thirds') {
    if (B) { if (B.cx > .5 + .06) S.thirdsSide = 2 / 3; else if (B.cx < .5 - .06) S.thirdsSide = 1 / 3; }
    cx = S.thirdsSide;
  }
  const h = m.bottom - m.top;
  const ratio = B && B.bottom > B.top ? B.w / (B.bottom - B.top) : m.aspect * (S.ch / S.cw);
  const w = Math.min(.96, h * Math.max(.2, Math.min(2.2, ratio)));
  return { x: cx - w / 2, y: m.top, w, h, cx, top: m.top, bottom: m.bottom };
}

function evaluate(m, B, T, att) {
  const front = S.facing === 'user';
  if (!B) return { cue: { k: 'find', t: '딸을 화면 안에 담아 주세요', s: '머리부터 몸까지 보이면 바로 안내해요' }, chips: [], score: 0, ok: false };
  const errs = [];
  if (!B.visible) {
    errs.push({ e: 9, c: { k: 'out', t: '한 걸음 뒤로 가 주세요', s: `${m.botLabel}까지 화면에 들어오게` } });
  }
  const bh = B.bottom - B.top, th = T.bottom - T.top;
  const sc = bh / th - 1;
  const midErr = (B.top + B.bottom) / 2 - (T.top + T.bottom) / 2;
  const dx = B.cx - T.cx;
  if (B.visible) {
    errs.push({ e: Math.abs(sc) / .075 * 1.15, c: sc > 0 ? { k: 'out', t: '한 걸음 뒤로', s: '딸이 박스보다 커요' } : { k: 'in', t: '한 걸음 앞으로', s: '딸이 박스보다 작아요' } });
  }
  // 수직 위치: 화면에서 딸이 아래에 있으면(midErr>0) 카메라를 아래로 기울여야 위로 올라옴
  {
    const e = Math.abs(midErr) / .035;
    const pitchLo = att ? att.down < m.pitch[0] + 2 : false, pitchHi = att ? att.down > m.pitch[1] - 2 : false;
    let c;
    // 폰을 낮추면 인물이 화면에서 위로, 높이면 아래로 움직인다
    if (midErr > 0) c = (att && pitchHi) ? { k: 'lower', t: '폰을 조금 더 낮게', s: '기울이지 말고 높이만' } : { k: 'down', t: '카메라를 아래로 살짝', s: '화면을 아래쪽으로 기울여요' };
    else c = (att && pitchLo) ? { k: 'raise', t: '폰을 조금 더 높이', s: '기울이지 말고 높이만' } : { k: 'up', t: '카메라를 위로 살짝', s: '화면을 위쪽으로 기울여요' };
    errs.push({ e, c });
  }
  {
    const e = Math.abs(dx) / .04;
    const dir = (dx > 0) !== front ? 'right' : 'left';
    errs.push({ e, c: front ? { k: dir, t: dir === 'right' ? '오른쪽으로 한 걸음' : '왼쪽으로 한 걸음', s: '딸이 움직여 주세요' } : { k: dir, t: dir === 'right' ? '카메라를 오른쪽으로' : '카메라를 왼쪽으로', s: '폰을 그 방향으로 돌려요' } });
  }
  if (att && !front) {
    const [lo, hi] = m.pitch;
    if (att.down > hi) errs.push({ e: (att.down - hi) / 4 * .9, c: { k: 'lower', t: `폰을 ${m.h}로 낮춰요`, s: '그리고 위쪽으로 살짝 기울여요' } });
    else if (att.down < lo) errs.push({ e: (lo - att.down) / 4 * .9, c: { k: 'raise', t: `폰을 ${m.h}로 올려요`, s: '그리고 아래쪽으로 살짝 기울여요' } });
    const r = att.roll;
    if (Math.abs(r) > 2.5) errs.push({ e: Math.abs(r) / 3 * .8, c: { k: r > 0 ? 'ccw' : 'cw', t: '수평을 맞춰요', s: r > 0 ? '왼쪽으로 살짝 돌려요' : '오른쪽으로 살짝 돌려요' } });
  }
  const cur = S.shownK, lim = cur === 'ok' ? 1.35 : 1;
  const w = x => x.e * (x.c.k === cur ? 1.4 : 1);
  const bad = errs.filter(x => x.e > lim || (x.c.k === cur && x.e > .65)).sort((a, b) => w(b) - w(a));
  const total = errs.reduce((s, x) => s + Math.min(x.e, 4), 0) / Math.max(errs.length, 1);
  const score = Math.round(Math.max(0, Math.min(100, 100 - total * 18)));
  if (!bad.length) return { cue: { k: 'ok', t: '지금이에요! 찍으세요', s: '구도가 딱 맞아요' }, chips: [], score: Math.max(score, 90), ok: true };
  return { cue: bad[0].c, chips: bad.slice(1, 3).map(x => x.c.t), score: Math.min(score, 85), ok: false };
}

// ───────── 큐 표시 ─────────
function showCue(ev) {
  const c = ev.cue;
  const key = c.k + c.t;
  if (key !== S.cueKey) {
    S.cueKey = key;
    cueEl.classList.add('fade');
    clearTimeout(S.fadeT);
    S.fadeT = setTimeout(() => { cueT.textContent = c.t; cueS.textContent = c.s || ''; cueEl.classList.remove('fade'); }, 200);
    const icon = { find: 'person', out: 'out', in: 'in', left: 'left', right: 'right', up: 'up', down: 'down', lower: 'phone', raise: 'phone', ccw: 'roll', cw: 'roll', ok: 'ok' }[c.k] || 'person';
    cueIc.innerHTML = ICONS[icon];
    cueEl.classList.toggle('ok', c.k === 'ok');
    for (const [k, el] of Object.entries(edges)) el.classList.toggle('show', c.k === k);
    zc.className = (c.k === 'out' || c.k === 'in') ? 'show ' + c.k : '';
    hc.className = c.k === 'lower' ? 'show down' : c.k === 'raise' ? 'show up' : '';
    rc.className = c.k === 'ccw' ? 'show ccw' : c.k === 'cw' ? 'show cw' : '';
    if (c.k === 'ok' && navigator.vibrate) navigator.vibrate([18, 40, 18]);
  }
  S.scoreS += (ev.score - S.scoreS) * .06;
  ring.style.strokeDashoffset = String(232.5 * (1 - S.scoreS / 100));
  ring.style.stroke = ev.ok ? '#3ddc84' : S.scoreS > 60 ? '#ffd60a' : '#fff';
  shutter.classList.toggle('ok', ev.ok);
  // 음성
  if (S.voice) {
    const now = performance.now();
    const say = c.k === 'ok' ? '좋아요, 지금 찍으세요' : c.t;
    if (say !== S.lastSpoken && now - S.lastSpeak > 2200) speak(say);
  }
}
function speak(t, force) {
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; u.rate = 1.1;
    speechSynthesis.speak(u);
    S.lastSpoken = t; S.lastSpeak = performance.now();
  } catch {}
}

function showGauge(m, att) {
  if (!att || S.facing === 'user') { tg.classList.remove('on'); return; }
  tg.classList.add('on');
  const R = 40; // -40°(위) ~ +40°(아래)
  const pos = d => (Math.max(-R, Math.min(R, d)) + R) / (2 * R) * 100;
  const [lo, hi] = m.pitch;
  tgBand.style.top = pos(lo) + '%'; tgBand.style.height = (pos(hi) - pos(lo)) + '%';
  tgDot.style.top = pos(att.down) + '%';
  tgDot.classList.toggle('ok', att.down >= lo && att.down <= hi);
}

// ───────── 그리기 ─────────
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function draw(m, B, T, ev, att, t) {
  const W = cv.width, H = cv.height, d = S.dpr;
  ctx.clearRect(0, 0, W, H);
  // 격자
  if (S.grid) {
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 1.3 * d;
    ctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f); }
    ctx.stroke();
  }
  // 수평선 추정(기울기 센서 기반)
  if (att && S.facing !== 'user') {
    const vfovFull = 66 * Math.PI / 180; // 세로 화각(1배, 대략)
    const mp = coverMap();
    const frac = S.ch / (mp.vh * mp.sc); // 화면이 비디오 세로를 차지하는 비율
    const half = Math.atan(Math.tan(vfovFull / 2) * frac / (S.zoom || 1));
    const hy = .5 - Math.tan(att.down * Math.PI / 180) / (2 * Math.tan(half));
    if (hy > .02 && hy < .98) {
      const near = m.horizon != null && Math.abs(hy - m.horizon) < .05;
      ctx.save();
      ctx.translate(W / 2, hy * H); ctx.rotate(-att.roll * Math.PI / 180);
      ctx.setLineDash([16 * d, 10 * d]); ctx.lineWidth = 3 * d;
      ctx.strokeStyle = near ? 'rgba(61,220,132,.95)' : 'rgba(255,255,255,.75)';
      ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 6 * d;
      ctx.beginPath(); ctx.moveTo(-W, 0); ctx.lineTo(W, 0); ctx.stroke();
      ctx.restore();
      ctx.font = `700 ${13 * d}px Pretendard Variable, sans-serif`; ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText('수평선', 10 * d, hy * H - 8 * d);
    }
    if (m.horizon != null) {
      ctx.fillStyle = 'rgba(61,220,132,.9)';
      for (const x of [0, W - 10 * d]) ctx.fillRect(x, m.horizon * H - 1.5 * d, 10 * d, 3 * d);
    }
  }
  // 가이드 박스: 목표를 부드럽게 따라가고(흔들림 억제), 출렁임 없이 천천히 조여 들어옴
  if (!S.Ts) S.Ts = [T.x, T.y, T.w, T.h];
  for (let i = 0; i < 4; i++) S.Ts[i] += ([T.x, T.y, T.w, T.h][i] - S.Ts[i]) * .06;
  if (!S.D) { S.D = [.03, .03, .94, .94]; S.Dv = [0, 0, 0, 0]; }
  const dt = Math.min(.05, (t - (S.lastT || t)) / 1000); S.lastT = t;
  const k = 24, c = 2 * Math.sqrt(k);
  for (let i = 0; i < 4; i++) { const a = k * (S.Ts[i] - S.D[i]) - c * S.Dv[i]; S.Dv[i] += a * dt; S.D[i] += S.Dv[i] * dt; }
  const [gx, gy, gw, gh] = [S.D[0] * W, S.D[1] * H, S.D[2] * W, S.D[3] * H];
  const ok = ev.ok;
  const col = ok ? '#3ddc84' : m.col;
  const rad = 16 * d;
  // 박스 바깥은 살짝 어둡게, 안쪽은 모드 색으로 채움(참고 가이드의 색 박스 방식)
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.rect(0, 0, W, H);
  if (ctx.roundRect) ctx.roundRect(gx, gy, gw, gh, rad); else ctx.rect(gx, gy, gw, gh);
  ctx.fill('evenodd');
  ctx.globalAlpha = ok ? .2 : .22; ctx.fillStyle = col;
  rr(gx, gy, gw, gh, rad); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = col; ctx.lineWidth = 3 * d;
  if (m.dash) ctx.setLineDash([12 * d, 9 * d]);
  rr(gx, gy, gw, gh, rad); ctx.stroke();
  ctx.restore();
  // 코너 브래킷(굵게)
  const L0 = Math.min(gw, gh) * .22, r = rad;
  ctx.save();
  ctx.strokeStyle = ok ? '#3ddc84' : '#fff'; ctx.lineWidth = 7 * d; ctx.lineCap = 'round';
  ctx.shadowColor = ok ? 'rgba(61,220,132,.9)' : 'rgba(0,0,0,.45)'; ctx.shadowBlur = (ok ? 18 : 8) * d;
  const corner = (x, y, sx, sy) => { ctx.beginPath(); ctx.moveTo(x, y + sy * L0); ctx.lineTo(x, y + sy * r); ctx.arcTo(x, y, x + sx * r, y, r); ctx.lineTo(x + sx * L0, y); ctx.stroke(); };
  corner(gx, gy, 1, 1); corner(gx + gw, gy, -1, 1); corner(gx, gy + gh, 1, -1); corner(gx + gw, gy + gh, -1, -1);
  ctx.restore();
  // 목표 라벨
  ctx.font = `800 ${13 * d}px Pretendard Variable, sans-serif`;
  const pill = (txt, x, y) => {
    const tw = ctx.measureText(txt).width + 18 * d, ph = 26 * d;
    ctx.fillStyle = ok ? 'rgba(30,160,90,.92)' : 'rgba(0,0,0,.6)'; rr(x - tw / 2, y - ph / 2, tw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + .5 * d);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  };
  pill('머리 끝', gx + gw / 2, Math.max(15 * d, gy - 17 * d));
  pill(m.botLabel, gx + gw / 2, Math.min(H - 15 * d, gy + gh + 17 * d));
  // 지금 위치 → 목표 위치: 굵은 화살표 하나(끝점도 부드럽게 따라감)
  if (B && !ok) {
    const from = [B.cx, (B.top + Math.min(B.bottom, 1.1)) / 2], to = [T.cx, (T.top + T.bottom) / 2];
    if (!S.arw) S.arw = [...from, ...to];
    const goal = [...from, ...to];
    for (let i = 0; i < 4; i++) S.arw[i] += (goal[i] - S.arw[i]) * .08;
    const ax = S.arw[0] * W, ay = S.arw[1] * H, bx = S.arw[2] * W, by = S.arw[3] * H;
    const len = Math.hypot(bx - ax, by - ay);
    if (len > 40 * d) {
      const ang = Math.atan2(by - ay, bx - ax), hl = 22 * d;
      const ex = bx - Math.cos(ang) * 6 * d, ey = by - Math.sin(ang) * 6 * d;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (len - 40 * d) / (60 * d)) * (.75 + .25 * Math.sin(t / 900));
      ctx.strokeStyle = '#ffd60a'; ctx.fillStyle = '#ffd60a'; ctx.lineWidth = 7 * d; ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 8 * d;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex - Math.cos(ang) * hl * .6, ey - Math.sin(ang) * hl * .6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - .5) * hl, ey - Math.sin(ang - .5) * hl);
      ctx.lineTo(ex - Math.cos(ang + .5) * hl, ey - Math.sin(ang + .5) * hl);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(ax, ay, 9 * d, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else S.arw = null;
  // 얼굴 초점 박스
  if (S.P && S.P.faceBox) {
    const f = S.P.faceBox, s = f.s * H;
    const pulse = 1 + Math.sin(t / 700) * .02;
    ctx.save();
    ctx.strokeStyle = ok ? '#3ddc84' : '#ffd60a'; ctx.lineWidth = 3 * d;
    rr(f.cx * W - s / 2 * pulse, f.cy * H - s / 2 * pulse, s * pulse, s * pulse, 10 * d); ctx.stroke();
    ctx.restore();
  }
}

// ───────── 메인 루프 ─────────
function loop(t) {
  requestAnimationFrame(loop);
  if (!S.cw || video.readyState < 2) return;
  const m = MODES[S.mode];
  // 포즈 인식(약 20fps)
  if (S.landmarker && t - S.lastDetect > 45 && !document.hidden) {
    S.lastDetect = t;
    try {
      const res = S.landmarker.detectForVideo(video, t);
      const lm = res.landmarks && res.landmarks[0];
      if (lm) {
        const mp = coverMap();
        const L = lm.map((p, i) => {
          const f = toFrame(p, mp);
          if (res.landmarks[0][i].visibility == null) f.v = 1;
          return f;
        });
        const cur = extract(L);
        if (cur) { S.rawLm = L; S.P = smooth(S.lostLong ? null : S.P, cur, .38); S.lastSeen = t; S.lostLong = false; }
      }
    } catch (e) { /* 프레임 하나 실패는 무시 */ }
  }
  if (S.P && t - S.lastSeen > 700) { S.P = null; S.rawLm = null; S.lostLong = true; S.D = null; }
  const B = S.P ? bodyBox(S.P, m) : null;
  const T = targetBox(m, B);
  const att = S.motionSeen ? attitude() : null;
  const ev = S.landmarker ? evaluate(m, B, T, att) : { cue: { k: 'find', t: S.modelErr ? '구도 박스만 보고 찍어 주세요' : '인물 인식 준비 중', s: S.modelErr || '잠시만 기다려 주세요' }, chips: [], score: 0, ok: false };
  S.ev = ev;
  const k2 = ev.cue.k;
  if (k2 === S.shownK || S.shownK == null) { S.shown = ev; S.shownK = k2; S.pendK = null; }
  else {
    if (S.pendK !== k2) { S.pendK = k2; S.pendSince = t; }
    const need = k2 === 'ok' ? 350 : S.shownK === 'ok' ? 600 : S.shownK === 'find' ? 150 : 800;
    if (t - S.pendSince > need) { S.shown = ev; S.shownK = k2; S.pendK = null; }
    else S.shown = { ...S.shown, score: ev.score };
  }
  const shown = S.shown;
  draw(m, B, T, shown, att, t);
  showCue(shown);
  showGauge(m, att);
  // 자동 촬영
  if (shown.ok) { if (!S.okSince) S.okSince = t; } else S.okSince = 0;
  if (S.auto && S.okSince && t - S.okSince > 650 && t - S.lastShot > 3000 && !sheetOpen()) {
    const cd = $('#cd'); cd.textContent = '딸깍'; cd.style.fontSize = '64px';
    cd.classList.remove('go'); void cd.offsetWidth; cd.classList.add('go');
    capture();
  }
}

// ───────── 촬영과 저장 ─────────
function capture() {
  if (!video.videoWidth) return;
  S.lastShot = performance.now();
  const mp = coverMap();
  const sx = -mp.ox / mp.sc, sy = -mp.oy / mp.sc, sw = S.cw / mp.sc, sh = S.ch / mp.sc;
  const c = document.createElement('canvas');
  c.width = Math.round(sw); c.height = Math.round(sh);
  const g = c.getContext('2d');
  if (S.facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const score = S.ev ? S.ev.score : 0, mode = MODES[S.mode].name;
  $('#flash').classList.remove('go'); void $('#flash').offsetWidth; $('#flash').classList.add('go');
  if (navigator.vibrate) navigator.vibrate(30);
  c.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const name = `ddalkkak_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.jpg`;
    S.shots.unshift({ blob, url, name, score, mode, w: c.width, h: c.height });
    if (S.shots.length > 40) URL.revokeObjectURL(S.shots.pop().url);
    const th = $('#thumb'); th.style.backgroundImage = `url(${url})`; th.classList.add('has'); $('#cnt').textContent = S.shots.length;
    if (!S.auto) openSheet(0);
  }, 'image/jpeg', .95);
}
shutter.onclick = () => capture();
addEventListener('keydown', e => { if (e.key === 'AudioVolumeUp' || e.key === 'AudioVolumeDown' || e.key === ' ') { e.preventDefault(); capture(); } });

const sheet = $('#sheet');
const sheetOpen = () => sheet.classList.contains('open');
function openSheet(i) {
  if (!S.shots.length) return;
  S.cur = i; const s = S.shots[i];
  $('#pvImg').src = s.url;
  $('#score').textContent = `${s.mode} · 구도 점수 ${s.score}점 · ${s.w}×${s.h}`;
  $('#strip').innerHTML = S.shots.map((x, j) => `<img src="${x.url}" data-j="${j}" class="${j === i ? 'on' : ''}" alt="">`).join('');
  sheet.classList.add('open');
}
$('#strip').onclick = e => { const im = e.target.closest('img'); if (im) openSheet(+im.dataset.j); };
$('#thumb').onclick = () => openSheet(0);
$('#bClose').onclick = () => sheet.classList.remove('open');
sheet.onclick = e => { if (e.target === sheet) sheet.classList.remove('open'); };
$('#bSave').onclick = () => {
  const s = S.shots[S.cur]; if (!s) return;
  const a = document.createElement('a'); a.href = s.url; a.download = s.name; document.body.appendChild(a); a.click(); a.remove();
  toast('사진을 저장했어요 (다운로드 폴더)');
};
$('#bShare').onclick = async () => {
  const s = S.shots[S.cur]; if (!s) return;
  const file = new File([s.blob], s.name, { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch {}
  } else toast('이 브라우저는 공유를 지원하지 않아요. 저장을 눌러 주세요');
};

// ───────── 시작 ─────────
const status = t => { $('#status').textContent = t; };
$('#go').onclick = async () => {
  const go = $('#go'); go.disabled = true;
  // iOS 등 권한이 필요한 기기용
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  addEventListener('devicemotion', onMotion);
  try {
    status('카메라를 켜는 중이에요');
    await startCamera();
  } catch (e) {
    go.disabled = false;
    status(location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'https 주소에서만 카메라를 쓸 수 있어요' : '카메라 권한을 허용해 주세요. 주소창 왼쪽 자물쇠에서 바꿀 수 있어요');
    return;
  }
  $('#start').style.display = 'none';
  layout(); setMode(S.mode); syncTools();
  requestAnimationFrame(loop);
  try { await loadModel(t => { cueT.textContent = t; }); }
  catch (e) { S.modelErr = '인물 인식을 불러오지 못했어요'; toast('인물 인식을 불러오지 못했어요. 인터넷 연결을 확인해 주세요'); }
  try { await screen.orientation?.lock?.('portrait'); } catch {}
};
syncTools(); layout();
// 주소 끝에 #preview 를 붙이면 카메라 없이 화면 구성만 미리 볼 수 있음(확인용)
if (location.hash === '#preview') {
  $('#start').style.display = 'none'; layout(); setMode(S.mode); syncTools();
  const fake = { top: .3, bottom: .78, cx: .62, w: .16, visible: true };
  const pv = t => {
    requestAnimationFrame(pv);
    const m = MODES[S.mode], T = targetBox(m, fake), ev = evaluate(m, fake, T, null);
    S.shown = ev; S.shownK = ev.cue.k;
    vf.style.background = 'linear-gradient(#7fb6e8 0%,#cfe3f2 55%,#5b88a8 62%,#8a8478 100%)';
    draw(m, fake, T, ev, null, t); showCue(ev);
  };
  requestAnimationFrame(pv);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
