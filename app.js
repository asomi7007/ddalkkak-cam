// 딸깍 · 앵글 가이드 카메라 (2차: 장소 → 컷 → 설정 → 촬영, 사람 실루엣 가이드)
// 포즈 인식: MediaPipe Pose Landmarker (Apache-2.0)
const TV = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const LITE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const MODEL = LITE.replaceAll('_lite', '_full');

// ───────── 사람 실루엣(머리 끝 y=.4, 발끝 y=99.6, 가로 중심 0) ─────────
const LEFT = [[-2.4,14],[-3.4,16.2],[-9,17.4],[-11.4,20.4],[-12.2,28],[-12.7,38],[-12.9,46.5],[-12.2,50.6],[-10.5,50.6],[-10.1,46],[-9.7,37],[-9.2,28.5],[-7.8,34],[-7.6,40],[-8.6,47],[-8.8,53],[-8.1,63],[-6.9,73],[-6.7,82],[-5.1,93.4],[-7,97.6],[-6.2,99.6],[-1.9,99.6],[-1.5,95.5],[-2.1,84],[-1.7,73],[-1.2,61],[0,55.5]];
const BODY_D = (() => {
  const P = LEFT.concat(LEFT.slice(0, -1).reverse().map(([x, y]) => [-x, y])), n = P.length, f = v => +v.toFixed(2);
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z M-6.2 6.6a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0Z';
})();
const BODY = new Path2D(BODY_D);
const HEAD_Y = .4;
const UNIT = { feet: 99.6, hips: 51, chest: 25.5 };     // 몸 부위의 실루엣 높이
const LAB = { feet: '발끝', hips: '허리', chest: '가슴' };
const CUT = { feet: 100.5, hips: 54, sit: 35, chest: 30 }; // 실루엣을 자르는 높이
const STEP_M = .7, HEIGHT_M = 1.62;

// ───────── 컷(구도) ─────────
// top/bottom: 실루엣 머리 끝과 잘리는 선의 화면 높이(0=위, 1=아래), pitch: 카메라가 아래를 향하는 각도 범위(°, 음수=위를 향함)
const HALF = { sil: 'hips', bot: 'hips', h: '눈높이', zoom: 1.2, top: .12, bottom: .94, cx: .5, pitch: [-4, 10] };
const SHOTS = {
  longleg: { name: '롱다리 전신', sil: 'feet', bot: 'feet', h: '무릎 높이', zoom: 1, top: .08, bottom: .96, cx: .5, pitch: [-18, -4], key: '발끝을 맨 아래 선에', pose: '몸을 45도 돌리고 한쪽 다리를 앞으로 내밀어요' },
  wide:    { name: '풍경 속 전신', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1.5, top: .44, bottom: .90, cx: 'thirds', pitch: [-6, 8], key: '3걸음 뒤 + 1.5배', pose: '풍경 쪽을 바라보며 천천히 걸어요' },
  sky:     { name: '하늘 반', sil: 'feet', bot: 'feet', h: '발목 높이', zoom: 1, top: .36, bottom: .95, cx: .5, pitch: [-32, -12], horizon: .70, key: '하늘을 크게', pose: '팔을 살짝 벌리고 하늘을 올려다봐요' },
  story:   { name: '스토리 컷', sil: 'feet', bot: 'feet', h: '허리 높이', zoom: 1, top: .30, bottom: .84, cx: 'thirds', pitch: [-6, 6], horizon: .62, key: '한쪽 + 수평선', pose: '바다를 보며 옆으로 서요' },
  back:    { name: '뒷모습', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 2, top: .22, bottom: .90, cx: 'thirds', pitch: [-6, 8], key: '2배 줌', pose: '뒤돌아 풍경을 바라봐요' },
  alley:   { name: '골목 반반', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1.5, top: .12, bottom: .95, cx: .27, pitch: [-6, 8], key: '한쪽 벽에 붙어 서기', pose: '벽에 어깨를 살짝 기대요' },
  leaf:    { name: '잎 걸치기 2배', sil: 'feet', bot: 'feet', h: '쪼그려 앉은 허리 높이', zoom: 2, top: .14, bottom: .95, cx: .5, pitch: [-14, 2], key: '앞에 잎을 걸치기', pose: '나무 옆에서 잎을 하나 잡아요' },
  half:    { ...HALF, name: '상반신', key: '허리에서 자르기', pose: '어깨를 45도 돌리고 턱을 살짝 당겨요' },
  window:  { ...HALF, name: '창가 반신', cx: 'thirds', key: '창 쪽 빛 받기', pose: '창밖을 보며 턱을 살짝 들어요' },
  night:   { ...HALF, name: '밤 반신', key: '야간 모드 끄고 플래시', pose: '가로등 불빛 쪽을 바라봐요' },
  sit:     { name: '앉은 컷', sil: 'sit', bot: 'chest', h: '이마 높이', zoom: 1.5, top: .30, bottom: .93, cx: 'thirds', pitch: [2, 16], key: '머리 위 한 칸 비우기', pose: '테이블에 팔을 올리고 컵을 잡아요' },
  close:   { name: '클로즈업', sil: 'chest', bot: 'chest', h: '눈보다 조금 위', zoom: 2, top: .14, bottom: .95, cx: .5, pitch: [2, 16], key: '살짝 위에서', pose: '아래를 보다가 눈만 들어 카메라를 봐요' },
  // 인스타 일본 감성 앵글(지하철·자판기·편의점·건널목·소품 가게·거리)
  pillar:   { name: '기둥 기대기', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .14, bottom: .97, cx: 'thirds', pitch: [-4, 8], key: '승강장 길게 + 한쪽', pose: '기둥에 어깨를 기대고 폰을 가볍게 들어요' },
  train:    { name: '열차 옆모습', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .30, bottom: .98, cx: .56, pitch: [-4, 8], key: '열차 들어올 때 찰칵', pose: '열차 쪽을 보며 옆으로 서서 음료를 들어요' },
  payphone: { name: '공중전화', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .12, bottom: .97, cx: .45, pitch: [-4, 8], key: '수화기 들고 빈티지하게', pose: '수화기를 귀에 대고 전화기에 팔을 올려요' },
  lookback: { name: '쳐다보기', sil: 'chest', bot: 'chest', h: '눈높이', zoom: 2, top: .16, bottom: .97, cx: .42, pitch: [-2, 10], key: '부른 순간 돌아보기', pose: '걷다가 이름을 부르면 고개만 돌려요' },
  vendback: { name: '고르는 뒷모습', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1, top: .28, bottom: .93, cx: .5, pitch: [-6, 8], key: '자판기를 가운데에', pose: '자판기를 보며 음료를 고르는 척 손을 뻗어요' },
  vendreach:{ name: '손 뻗기 옆모습', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1.2, top: .32, bottom: .98, cx: 'thirds', pitch: [-4, 8], key: '버튼 누르는 손이 보이게', pose: '몸을 옆으로 두고 버튼을 손가락으로 눌러요' },
  venddrink:{ name: '마시는 척', sil: 'hips', bot: 'hips', h: '눈높이', zoom: 1, top: .26, bottom: .98, cx: 'thirds', pitch: [-4, 8], key: '자판기 불빛을 배경으로', pose: '뽑은 음료를 마시는 척 입에 대요' },
  vendfull: { name: '코디 전신', sil: 'feet', bot: 'feet', h: '허리 높이', zoom: 1, top: .30, bottom: .93, cx: 'thirds', pitch: [-6, 6], key: '자판기 옆 전신 코디', pose: '자판기 옆에 서서 길 쪽을 바라봐요' },
  aisle:    { name: '진열대 옆모습', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .22, bottom: .98, cx: .38, pitch: [-4, 8], key: '통로를 길게', pose: '진열대를 보며 손으로 입을 살짝 가려요' },
  bigfood:  { name: '음식 크게 사람 작게', sil: 'feet', bot: 'feet', h: '무릎 높이', zoom: 1, top: .36, bottom: .86, cx: 'thirds', pitch: [-12, 2], key: '과자는 폰 바로 앞에', pose: '큰 과자나 빵을 껴안듯 잡고 놀란 표정을 지어요', fg: '<rect x="56" y="50" width="30" height="52" rx="5" fill="#f6e7a8" stroke="#fff" stroke-width="1.2"/><rect x="56" y="58" width="30" height="10" fill="#7cc36b" opacity=".85"/><text x="71" y="84" font-size="7" font-weight="900" text-anchor="middle" fill="#c0392b">SNACK</text>' },
  fridge:   { name: '냉장고 문 전신', sil: 'feet', bot: 'feet', h: '허리 높이', zoom: 1, top: .16, bottom: .95, cx: .55, pitch: [-6, 6], key: '냉장고 문을 열고', pose: '냉장고 문을 잡고 음료를 들어 올려요' },
  umbrella: { name: '건널목 우산', sil: 'hips', bot: 'hips', h: '허리 높이', zoom: 1, top: .42, bottom: .98, cx: 'thirds', pitch: [-16, -3], key: '위에 신호등·하늘 크게', pose: '투명 우산을 쓰고 옆을 바라봐요' },
  crossfull:{ name: '철길 전신', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1.2, top: .34, bottom: .92, cx: 'thirds', pitch: [-6, 8], key: '철길과 차단기를 함께', pose: '차단기 옆에서 철길 쪽을 보며 서요' },
  browse:   { name: '구경샷', sil: 'hips', bot: 'hips', h: '눈보다 조금 위', zoom: 1, top: .06, bottom: .98, cx: 'thirds', pitch: [2, 16], key: '물건 보며 고개 숙이기', pose: '물건을 손에 들고 내려다보며 손끝을 입에 대요' },
  algi:     { name: '돌아보는 알지샷', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .40, bottom: .98, cx: .38, pitch: [-12, 0], key: '위쪽은 건물과 하늘', pose: '걸어가다 어깨 너머로 돌아보며 웃어요' },
  snack:    { name: '간식 들고 정면', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .38, bottom: .98, cx: .48, pitch: [-10, 2], key: '길과 건물을 배경으로', pose: '간식을 입에 대고 카메라를 봐요' },
  // Lê Chi 장소별 촬영 앵글 시리즈(카페·거리·호수·꽃·산·전통건축·공항)
  prop:     { name: '소품 얼굴 옆', sil: 'chest', bot: 'chest', h: '눈높이', zoom: 2, top: .16, bottom: .97, cx: .40, pitch: [-2, 10], key: '케이크·꽃은 얼굴 옆에 비스듬히', pose: '소품을 얼굴 옆에 비스듬히 들고 몸을 살짝 틀어요', fg: '<g transform="translate(62 62)"><path d="M0 34L8 4h14l8 30z" fill="#f6d6e0" stroke="#fff" stroke-width="1"/><circle cx="9" cy="4" r="6" fill="#ff8fb1"/><circle cx="20" cy="3" r="6" fill="#ffd166"/><circle cx="15" cy="-5" r="6" fill="#ff6f91"/></g>' },
  treegap:  { name: '트리 사이로', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 2, top: .18, bottom: .98, cx: .5, pitch: [-4, 8], key: '양옆 트리를 앞에 걸치기', pose: '트리 두 그루 사이로 얼굴을 내밀어요', fg: '<path d="M0 30L16 120H0z" fill="#2f6b3f" opacity=".9"/><path d="M90 20L72 120h18z" fill="#2f6b3f" opacity=".9"/><g fill="#ffd166"><circle cx="6" cy="70" r="2"/><circle cx="84" cy="60" r="2"/><circle cx="80" cy="96" r="2"/></g>' },
  landmark: { name: '랜드마크 한쪽', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1, top: .50, bottom: .90, cx: .28, pitch: [-6, 8], key: '건물은 반대쪽에 크게', pose: '랜드마크 반대쪽에서 걸어 들어오며 고개를 돌려요' },
  lakeedge: { name: '물 여백 크게', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1.5, top: .52, bottom: .84, cx: .28, pitch: [-6, 6], horizon: .62, key: '물과 하늘을 크게, 사람은 작게', pose: '난간에 기대어 물 쪽을 바라봐요' },
  flowerfg: { name: '꽃 사이로', sil: 'hips', bot: 'hips', h: '쪼그려 앉은 허리 높이', zoom: 2, top: .20, bottom: .98, cx: 'thirds', pitch: [-10, 4], key: '꽃 한 송이를 렌즈 앞에', pose: '꽃을 향해 손을 뻗어요', fg: '<g opacity=".92"><circle cx="10" cy="104" r="12" fill="#ff8fb1"/><circle cx="26" cy="112" r="10" fill="#ffb3c7"/><circle cx="80" cy="108" r="13" fill="#ffd166"/><circle cx="66" cy="116" r="9" fill="#ff8fb1"/></g>' },
  flowerlow:{ name: '꽃 아래 올려 찍기', sil: 'hips', bot: 'hips', h: '무릎 높이', zoom: 1, top: .34, bottom: .98, cx: 'thirds', pitch: [-24, -8], key: '꽃 아래에서 위로', pose: '고개를 들어 꽃을 올려다봐요', fg: '<g opacity=".92"><circle cx="8" cy="8" r="12" fill="#ffd166"/><circle cx="26" cy="2" r="10" fill="#ff8fb1"/><circle cx="78" cy="6" r="13" fill="#ffd166"/><circle cx="62" cy="0" r="8" fill="#ffb3c7"/></g>' },
  sun30:    { name: '햇빛 30도', sil: 'chest', bot: 'chest', h: '눈높이', zoom: 2, top: .16, bottom: .97, cx: 'thirds', pitch: [-2, 10], key: '해를 30도 비스듬히 받기', pose: '해 쪽으로 몸을 30도 돌리고 어깨 너머로 돌아봐요' },
  peak:     { name: '바위 끝 작게', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1, top: .56, bottom: .76, cx: .66, pitch: [-6, 6], key: '사람은 작게, 산과 하늘은 크게', pose: '바위 끝에 서서 팔을 살짝 벌려요' },
  lonetree: { name: '홀로 선 나무 옆', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1.5, top: .48, bottom: .84, cx: .36, pitch: [-6, 6], key: '나무 옆에 작게', pose: '나무 옆에 서서 능선 쪽을 바라봐요' },
  trailback:{ name: '오솔길 뒷모습', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1.5, top: .46, bottom: .78, cx: .5, pitch: [-6, 6], key: '멀어지며 걷는 뒷모습', pose: '길을 따라 천천히 걸어가요' },
  doorframe:{ name: '문틀 액자', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1, top: .36, bottom: .84, cx: .5, pitch: [-4, 6], key: '문틀을 액자처럼', pose: '문틀 안에서 몸을 비스듬히 돌려 서요', fg: '<path d="M0 0h90v120H0zM20 18v102h50V18z" fill="#5a2f22" fill-rule="evenodd" opacity=".88"/>' },
  corridor: { name: '복도 가운데', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1, top: .42, bottom: .84, cx: .5, pitch: [-4, 6], key: '복도 가운데에 대칭으로', pose: '복도 가운데에서 천천히 걸어 나와요' },
  stairsdown:{ name: '계단 내려오기', sil: 'feet', bot: 'feet', h: '가슴 높이', zoom: 1, top: .20, bottom: .92, cx: .5, pitch: [-4, 8], key: '정중앙에서 한 계단씩', pose: '옷자락을 잡고 몸을 비스듬히 틀어 한 계단씩 내려와요' },
  colonnade:{ name: '기둥 사이 기대기', sil: 'hips', bot: 'hips', h: '가슴 높이', zoom: 1, top: .16, bottom: .97, cx: 'thirds', pitch: [-4, 8], key: '기둥이 반복되게 한쪽에', pose: '기둥에 어깨만 가볍게 대고 한쪽 다리를 굽혀요' },
  ticket:   { name: '티켓 원근', sil: 'feet', bot: 'feet', h: '머리 위', zoom: 1, top: .26, bottom: .80, cx: .44, pitch: [10, 26], key: '티켓을 렌즈 가까이', pose: '티켓을 카메라 쪽으로 내밀고 웃어요', fg: '<g transform="rotate(-12 70 92)"><rect x="50" y="78" width="40" height="26" rx="3" fill="#fff" stroke="#c9d6e3"/><rect x="50" y="78" width="40" height="7" rx="3" fill="#4a90d9"/><path d="M78 88v14" stroke="#c9d6e3" stroke-dasharray="2 2"/></g>' },
  carrier:  { name: '캐리어 끌며 걷기', sil: 'feet', bot: 'feet', h: '허리 높이', zoom: 1, top: .26, bottom: .92, cx: 'thirds', pitch: [-6, 6], key: '전광판 정면 말고 옆으로', pose: '캐리어를 끌고 옆으로 걸어가며 고개를 돌려요' },
};
for (const [id, s] of Object.entries(SHOTS)) s.id = id;

// ───────── 장소 ─────────
let uid = 0;
const SCENES = [
  { id: 'cafe', name: '카페', sub: '창가·테이블', shots: ['sit', 'prop', 'treegap', 'window', 'close'], bg: () =>
    `<rect width="90" height="120" fill="#7a5644"/><rect width="90" height="82" fill="#a3765c"/>
     <rect x="50" y="12" width="32" height="48" rx="2" fill="#ffe6b5"/><path d="M66 12v48M50 36h32" stroke="#8b6248" stroke-width="2"/>
     <path d="M22 0v18" stroke="#3a2a22"/><circle cx="22" cy="27" r="12" fill="#ffcf70" opacity=".22"/><path d="M14 26a8 8 0 0 1 16 0z" fill="#ffcf70"/>`,
    fg: `<rect y="90" width="90" height="6" fill="#3d2a20"/><rect y="96" width="90" height="24" fill="#5a3d2f"/><rect x="62" y="82" width="8" height="8" rx="1.5" fill="#fff"/><path d="M70 84.5h2.5v3H70" fill="none" stroke="#fff" stroke-width="1.2"/>` },
  { id: 'park', name: '숲·공원', sub: '나무·산책길', shots: ['longleg', 'wide', 'back'], bg: () => { const g = 'g' + (++uid); return (
    `<defs><linearGradient id="${g}" x2="0" y2="1"><stop offset="0" stop-color="#93cdee"/><stop offset="1" stop-color="#e1f2f9"/></linearGradient></defs>
     <rect width="90" height="70" fill="url(#${g})"/><rect y="62" width="90" height="58" fill="#6fae5f"/><path d="M40 62h10l26 58H14z" fill="#e2d2a6"/>
     <g fill="#6b4a2e"><rect x="9" y="50" width="3" height="16"/><rect x="77" y="48" width="3" height="18"/><rect x="28" y="52" width="2" height="12"/></g>
     <g fill="#3f8a4a"><circle cx="10" cy="42" r="13"/><circle cx="26" cy="44" r="9"/><circle cx="78" cy="38" r="14"/><circle cx="88" cy="52" r="9"/><circle cx="62" cy="50" r="7"/></g>`); } },
  { id: 'street', name: '거리·골목', sub: '건물·랜드마크', shots: ['algi', 'landmark', 'snack', 'alley', 'longleg'], bg: () =>
    `<rect width="90" height="120" fill="#f3d6bd"/><path d="M0 0h28l12 66H0z" fill="#8f817a"/><path d="M90 0H62L50 66h40z" fill="#a39189"/>
     <g fill="#e9dccd" opacity=".8"><rect x="4" y="10" width="7" height="9"/><rect x="15" y="10" width="7" height="9"/><rect x="4" y="28" width="7" height="9"/><rect x="15" y="28" width="7" height="9"/><rect x="68" y="10" width="7" height="9"/><rect x="79" y="10" width="7" height="9"/><rect x="68" y="28" width="7" height="9"/><rect x="79" y="28" width="7" height="9"/></g>
     <path d="M40 66h10l40 54H0z" fill="#6c6461"/><path d="M45 72v5M45 84v8M45 100v14" stroke="#f5e6a8" stroke-width="1.4"/>
     <path d="M72 120V48" stroke="#333" stroke-width="1.4"/><circle cx="72" cy="47" r="2.6" fill="#ffe08a"/>` },
  { id: 'beach', name: '바닷가·호수', sub: '하늘·물 여백', shots: ['lakeedge', 'sky', 'story', 'back'], bg: () => { const g = 'g' + (++uid); return (
    `<defs><linearGradient id="${g}" x2="0" y2="1"><stop offset="0" stop-color="#6fb7ea"/><stop offset="1" stop-color="#d9effb"/></linearGradient></defs>
     <rect width="90" height="84" fill="url(#${g})"/><circle cx="70" cy="28" r="8" fill="#fff4c2"/><rect y="78" width="90" height="14" fill="#2f86c4"/>
     <path d="M0 90q11-3 22 0t23 0t22 0t23 0v30H0z" fill="#ead7a9"/>`); } },
  { id: 'tree', name: '은행나무·트리', sub: '노란 잎·앞 걸치기', shots: ['leaf', 'wide', 'close'], bg: () =>
    `<rect width="90" height="120" fill="#fdf0c2"/><rect y="78" width="90" height="42" fill="#e3bf6a"/>
     <g fill="#7a5a3a"><rect x="12" y="44" width="4" height="40"/><rect x="72" y="40" width="4" height="44"/></g>
     <g fill="#f2c230"><circle cx="14" cy="32" r="16"/><circle cx="74" cy="28" r="17"/><circle cx="46" cy="48" r="9"/></g>
     <g fill="#e9a91b"><circle cx="6" cy="40" r="8"/><circle cx="84" cy="38" r="8"/></g>
     <g fill="#f2c230"><ellipse cx="30" cy="96" rx="2.6" ry="1.4"/><ellipse cx="60" cy="104" rx="2.6" ry="1.4"/><ellipse cx="20" cy="110" rx="2.6" ry="1.4"/><ellipse cx="78" cy="94" rx="2.6" ry="1.4"/></g>` },
  { id: 'night', name: '밤거리', sub: '불빛·빛망울', shots: ['night', 'longleg', 'close'], bg: () =>
    `<rect width="90" height="120" fill="#121833"/><g fill="#1f2850"><rect x="0" y="20" width="24" height="76"/><rect x="62" y="10" width="28" height="86"/><rect x="28" y="40" width="20" height="56"/></g>
     <g fill="#ffd77a"><rect x="4" y="28" width="4" height="4"/><rect x="14" y="36" width="4" height="4"/><rect x="68" y="20" width="4" height="4"/><rect x="80" y="32" width="4" height="4"/><rect x="34" y="50" width="4" height="4"/><rect x="72" y="50" width="4" height="4"/></g>
     <g opacity=".4"><circle cx="20" cy="70" r="6" fill="#ff8fb1"/><circle cx="70" cy="66" r="7" fill="#ffd77a"/><circle cx="50" cy="30" r="4" fill="#8fd3ff"/><circle cx="82" cy="80" r="5" fill="#ffb36b"/></g>
     <rect y="96" width="90" height="24" fill="#0a0e22"/>` },
  { id: 'subway', name: '지하철', sub: '승강장·공중전화', shots: ['pillar', 'train', 'payphone', 'lookback'],
    bg: () => `<rect width="90" height="120" fill="#cfd3d6"/><rect width="90" height="14" fill="#7d8389"/><rect x="0" y="14" width="90" height="4" fill="#f2c94c"/>
      <rect x="0" y="26" width="58" height="62" fill="#b9bfc4"/><rect x="0" y="40" width="58" height="4" fill="#d9583b"/><rect x="6" y="48" width="20" height="16" rx="2" fill="#f4e6a6"/><rect x="32" y="48" width="20" height="16" rx="2" fill="#f4e6a6"/>
      <rect x="64" y="18" width="10" height="80" fill="#4a4f55"/><rect y="88" width="90" height="32" fill="#a9adb1"/><path d="M0 92h90" stroke="#f2c94c" stroke-width="5"/>
      <g stroke="#8e9398" stroke-width=".6"><path d="M0 104h90M0 114h90"/></g>` },
  { id: 'vending', name: '자판기', sub: '음료 고르기·코디', shots: ['vendback', 'vendreach', 'venddrink', 'vendfull'],
    bg: () => `<rect width="90" height="120" fill="#e8e3dc"/><g fill="#d8d2ca"><rect y="20" width="90" height="1"/><rect y="40" width="90" height="1"/><rect y="60" width="90" height="1"/></g>
      <rect x="20" y="14" width="44" height="78" rx="3" fill="#d6312c"/><rect x="24" y="18" width="36" height="42" fill="#eaf6ff"/>
      <g fill="#4aa3e0"><rect x="27" y="21" width="4" height="9"/><rect x="34" y="21" width="4" height="9"/><rect x="41" y="21" width="4" height="9"/><rect x="48" y="21" width="4" height="9"/></g>
      <g fill="#f2a43a"><rect x="27" y="34" width="4" height="9"/><rect x="34" y="34" width="4" height="9"/><rect x="41" y="34" width="4" height="9"/><rect x="48" y="34" width="4" height="9"/></g>
      <g fill="#6bbf59"><rect x="27" y="47" width="4" height="9"/><rect x="34" y="47" width="4" height="9"/><rect x="41" y="47" width="4" height="9"/><rect x="48" y="47" width="4" height="9"/></g>
      <rect x="26" y="74" width="32" height="10" rx="1.5" fill="#fff"/><rect y="92" width="90" height="28" fill="#9a958e"/>` },
  { id: 'conv', name: '편의점', sub: '진열대·간식 소품', shots: ['aisle', 'bigfood', 'fridge'],
    bg: () => `<rect width="90" height="120" fill="#f6f6f2"/><rect width="90" height="10" fill="#e9ecef"/><path d="M0 12h90" stroke="#2f9e5b" stroke-width="3"/>
      <path d="M0 18l30 20v52L0 118z" fill="#dfe6ea"/><g fill="#e57373"><rect x="2" y="30" width="6" height="5"/><rect x="10" y="36" width="6" height="5"/></g><g fill="#64b5f6"><rect x="2" y="52" width="6" height="5"/><rect x="12" y="58" width="6" height="5"/></g><g fill="#ffd54f"><rect x="4" y="78" width="6" height="5"/><rect x="14" y="80" width="6" height="5"/></g>
      <path d="M90 18L60 38v52l30 28z" fill="#e8dccb"/><g fill="#f0a35e"><rect x="78" y="34" width="7" height="5"/><rect x="68" y="44" width="7" height="5"/><rect x="80" y="62" width="7" height="5"/><rect x="68" y="72" width="7" height="5"/></g>
      <path d="M30 90h30l30 30H0z" fill="#d9cdb8"/>` },
  { id: 'crossing', name: '철도 건널목', sub: '신호등·우산', shots: ['umbrella', 'crossfull', 'back'],
    bg: () => `<rect width="90" height="120" fill="#c9d3dc"/><path d="M0 34h90M0 40h90" stroke="#555" stroke-width=".5"/>
      <rect x="0" y="54" width="32" height="40" fill="#e9e6e0"/><rect x="58" y="50" width="32" height="44" fill="#dedad3"/><g fill="#b7c3cc"><rect x="4" y="60" width="6" height="6"/><rect x="16" y="60" width="6" height="6"/><rect x="64" y="58" width="6" height="6"/><rect x="76" y="58" width="6" height="6"/></g>
      <rect x="70" y="10" width="3" height="84" fill="#333"/><path d="M60 12l22 10M82 12L60 22" stroke="#f2c94c" stroke-width="3.4"/><path d="M60 12l22 10M82 12L60 22" stroke="#222" stroke-width="3.4" stroke-dasharray="3 3"/>
      <circle cx="64" cy="30" r="8" fill="#ff3b30" opacity=".25"/><circle cx="64" cy="30" r="4.4" fill="#ff3b30"/>
      <rect y="94" width="90" height="26" fill="#8d8a84"/><g stroke="#5a4a3a" stroke-width="2"><path d="M0 100h90M0 112h90"/></g><path d="M0 92l90 2" stroke="#f2c94c" stroke-width="2.4" stroke-dasharray="5 4"/>` },
  { id: 'shop', name: '소품 가게', sub: '구경샷·서점', shots: ['browse', 'close', 'window'],
    bg: () => `<rect width="90" height="120" fill="#efe4d3"/><rect width="90" height="10" fill="#e3d5bf"/>
      <rect x="4" y="16" width="40" height="44" fill="#fdfaf3"/><text x="24" y="30" font-size="9" font-weight="900" text-anchor="middle" fill="#222">BOOK</text><g fill="#c9b79a"><rect x="8" y="38" width="12" height="16"/><rect x="24" y="38" width="16" height="16"/></g>
      <g fill="#8d6e4f"><rect x="52" y="20" width="34" height="3"/><rect x="52" y="38" width="34" height="3"/><rect x="52" y="56" width="34" height="3"/></g>
      <g fill="#d86b6b"><rect x="54" y="12" width="5" height="8"/><rect x="62" y="30" width="5" height="8"/></g><g fill="#6b9bd8"><rect x="72" y="13" width="5" height="7"/><rect x="78" y="48" width="5" height="8"/></g>
      <rect y="80" width="90" height="40" fill="#c99a62"/><rect y="80" width="90" height="3" fill="#a77b48"/><circle cx="14" cy="76" r="8" fill="#4f8a4f"/><rect x="11" y="78" width="6" height="8" fill="#9b8a7a"/>` },
  { id: 'flower', name: '꽃밭', sub: '꽃 전경·햇빛 30도', shots: ['flowerfg', 'flowerlow', 'sun30', 'wide'], bg: () => { const g = 'g' + (++uid); return (
    `<defs><linearGradient id="${g}" x2="0" y2="1"><stop offset="0" stop-color="#a8d8f0"/><stop offset="1" stop-color="#eaf6fb"/></linearGradient></defs>
     <rect width="90" height="70" fill="url(#${g})"/><circle cx="18" cy="18" r="7" fill="#fff4c2"/><rect y="64" width="90" height="56" fill="#7fbf6a"/><path d="M38 64h14l26 56H12z" fill="#d9c89a"/>
     <g fill="#ffd166"><circle cx="6" cy="72" r="4"/><circle cx="16" cy="80" r="4"/><circle cx="8" cy="94" r="5"/><circle cx="84" cy="74" r="4"/><circle cx="76" cy="86" r="5"/><circle cx="86" cy="100" r="5"/></g>
     <g fill="#ff8fb1"><circle cx="24" cy="70" r="3"/><circle cx="20" cy="104" r="5"/><circle cx="68" cy="72" r="3"/><circle cx="72" cy="108" r="5"/></g>`); } },
  { id: 'mountain', name: '산·전망', sub: '풍경 크게·사람 작게', shots: ['peak', 'lonetree', 'trailback', 'back'], bg: () => { const g = 'g' + (++uid); return (
    `<defs><linearGradient id="${g}" x2="0" y2="1"><stop offset="0" stop-color="#8ec5e8"/><stop offset="1" stop-color="#eef6fb"/></linearGradient></defs>
     <rect width="90" height="120" fill="url(#${g})"/><path d="M0 70l22-26 18 16 22-30 28 34v56H0z" fill="#8aa6b8"/>
     <g fill="#fff" opacity=".85"><ellipse cx="20" cy="74" rx="24" ry="6"/><ellipse cx="66" cy="70" rx="26" ry="6"/></g>
     <path d="M0 92q30-12 60-4t30 0v32H0z" fill="#6fa35c"/><path d="M50 92l22-4 10 4" fill="#7d7468"/><rect x="22" y="70" width="2.4" height="20" fill="#5b4632"/><circle cx="23" cy="66" r="7" fill="#3f7a45"/>`); } },
  { id: 'hanok', name: '전통건축', sub: '문틀 액자·복도', shots: ['doorframe', 'corridor', 'stairsdown', 'colonnade'], bg: () =>
    `<rect width="90" height="120" fill="#efe2cc"/><path d="M0 0h90v14H0z" fill="#3b3b3b"/><path d="M0 14h90l-6 8H6z" fill="#8a3324"/>
     <g fill="#9c3b28"><rect x="6" y="22" width="6" height="74"/><rect x="78" y="22" width="6" height="74"/><rect x="26" y="34" width="4" height="54"/><rect x="60" y="34" width="4" height="54"/></g>
     <rect x="30" y="34" width="30" height="54" fill="#d9c7a7"/><g stroke="#b59a74" stroke-width=".8"><path d="M30 52h30M30 70h30M45 34v54"/></g>
     <path d="M0 96h90v24H0z" fill="#b8a98f"/><path d="M12 96h66l12 24H0z" fill="#c9bba2"/><g stroke="#a3947b" stroke-width=".7"><path d="M8 104h74M4 112h82"/></g>` },
  { id: 'airport', name: '공항', sub: '티켓 원근·캐리어', shots: ['ticket', 'carrier', 'back'], bg: () =>
    `<rect width="90" height="120" fill="#e9eef3"/><rect width="90" height="12" fill="#d3dbe3"/><rect x="0" y="16" width="90" height="52" fill="#bfd9ee"/><g stroke="#fff" stroke-width="2"><path d="M22 16v52M45 16v52M68 16v52"/></g>
     <path d="M54 40l14-4 6 2-12 6z" fill="#fff"/><rect x="8" y="72" width="30" height="12" rx="1.5" fill="#1f2a36"/><g fill="#ffd166"><rect x="11" y="75" width="10" height="2"/><rect x="11" y="79" width="16" height="2"/></g>
     <rect y="92" width="90" height="28" fill="#cfd6dd"/><path d="M0 100h90M0 110h90" stroke="#b9c2cb" stroke-width=".7"/>
     <rect x="70" y="80" width="10" height="14" rx="2" fill="#4a90d9"/><path d="M73 80v-5h4v5" fill="none" stroke="#333" stroke-width=".8"/>` },
];


// 카드 안 실루엣 (90×120 기준)
function silSvg(cx, top, s, cut, attrs) {
  const id = 'c' + (++uid);
  return `<g transform="translate(${cx} ${top}) scale(${s}) translate(0 ${-HEAD_Y})"><clipPath id="${id}"><rect x="-40" y="-2" width="80" height="${cut + 2}"/></clipPath>`
    + `<path d="${BODY_D}" clip-path="url(#${id})" vector-effect="non-scaling-stroke" ${attrs}/></g>`;
}
function targetOf(m, side) {
  const cx = m.cx === 'thirds' ? (side ?? 1 / 3) : m.cx;
  const s = (m.bottom - m.top) / (CUT[m.sil] - HEAD_Y);
  return { cx, top: m.top, s, mb: m.top + (UNIT[m.bot] - HEAD_Y) * s, cut: CUT[m.sil] };
}
function sceneCard(sc) {
  return `<svg viewBox="0 0 90 120">${sc.bg()}${silSvg(45, 24, .62, CUT.feet, 'fill="#fff" fill-opacity=".92"')}${sc.fg || ''}</svg>`;
}
function svgUrl(svg) { return `url("data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" '))}")`; }

// ───────── DOM ─────────
const $ = s => document.querySelector(s);
const video = $('#video'), cv = $('#ov'), ctx = cv.getContext('2d');
const vf = $('#vf'), wrap = $('#vfWrap');
const cueEl = $('#cue'), cueT = $('#cueT'), cueS = $('#cueS'), cueIc = cueEl.querySelector('.ic');
const edges = { left: $('#eL'), right: $('#eR'), up: $('#eU'), down: $('#eD') };
const hc = $('#hc'), rc = $('#rc'), tg = $('#tg'), tgDot = tg.querySelector('.dot'), tgBand = tg.querySelector('.band');
const ring = $('#ring'), shutter = $('#shutter');
const RING = 226.2;
const ARROW = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 24h30M26 12l12 12-12 12"/></svg>';
for (const e of Object.values(edges)) e.innerHTML = '<i>' + ARROW + '</i>';
const sv = (p, w = 2.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICONS = {
  person: sv('<circle cx="12" cy="5.5" r="3"/><path d="M12 9v7M8 21l4-5 4 5M7 12h10"/>', 2.4),
  out: sv('<path d="M6 4l6 6 6-6M6 12l6 6 6-6"/>', 3),     // 뒤로(아래로 흐름)
  in: sv('<path d="M6 12l6-6 6 6M6 20l6-6 6 6"/>', 3),      // 앞으로(위로 흐름)
  left: sv('<path d="M19 12H5M11 6l-6 6 6 6"/>'), right: sv('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  up: sv('<path d="M12 19V5M6 11l6-6 6 6"/>'), down: sv('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  phone: sv('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>', 2.4),
  roll: sv('<path d="M5 14a7 7 0 1 0 2-6"/><path d="M4 4v5h5"/>', 2.6),
  ok: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 3),
};

// ───────── 폰 기종(환경설정) ─────────
// mm는 35mm 환산 초점거리. 렌즈별로 따로 적은 값이 없으면 기본(1×) 렌즈 mm × 배율로 계산합니다.
// 새 기종은 이 목록에 한 줄씩 더하면 됩니다.
const PHONES = {
  s26u: {
    name: '갤럭시 S26 울트라', short: 'S26 울트라', model: /SM-S948/i, main: 23, front: 23, ratio: '3:4',
    src: 'GSMArena·DXOMARK 사양표',
    lenses: [
      { z: .6, mm: 12.5, name: '초광각', note: '50MP · 대각 120°' },
      { z: 1, mm: 23, name: '광각', note: '200MP' },
      { z: 2, name: '광각 2배', note: '200MP 가운데를 잘라 씀' },
      { z: 3, mm: 67, name: '망원', note: '10MP' },
      { z: 5, mm: 111, name: '망원', note: '50MP' },
      { z: 10, name: '망원 10배', note: '50MP 가운데를 잘라 씀' },
    ],
  },
  generic: {
    name: '기타 폰(일반값)', short: '기타 폰', model: null, main: 26, front: 26, ratio: '3:4',
    src: '흔한 폰 기본 렌즈 값',
    lenses: [{ z: 1, name: '기본' }, { z: 1.2 }, { z: 1.5 }, { z: 2 }, { z: 3 }],
  },
};
const LONG_HALF = 17.31;   // 35mm 환산 4:3 화면 긴 변의 절반(mm): 대각 43.27mm × 0.8 ÷ 2
const phone = () => PHONES[S.phone] || PHONES.s26u;
const lensOf = z => phone().lenses.find(l => Math.abs(l.z - z) < .01);
// 렌즈 mm가 적힌 배율이면 그 값, 아니면 그보다 낮은 배율 중 가장 가까운 실제 렌즈를 가운데만 잘라 쓴다고 보고 계산
function lensMm(z, forFront = S.facing === 'user') {
  const P = phone();
  if (forFront) return P.front * z;
  const base = P.lenses.filter(l => l.mm && l.z <= z + .01).sort((a, b) => b.z - a.z)[0];
  return base ? base.mm * z / base.z : P.main * z;
}
const fovDeg = (mm, half) => Math.round(2 * Math.atan(half / mm) * 180 / Math.PI);
function lensText(z) {
  const l = lensOf(z), mm = Math.round(lensMm(z));
  return `${fmtZ(z)} ${l && l.name ? l.name : '디지털 줌'} · ${mm}mm 환산 · 세로 화각 약 ${fovDeg(mm, LONG_HALF)}°`;
}
const phoneZooms = extra => [...new Set([...phone().lenses.map(l => l.z), ...(extra != null ? [extra] : [])])].sort((a, b) => a - b);

// ───────── 상태 ─────────
const store = {
  get(k, d) { try { const v = localStorage.getItem('dk.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dk.' + k, JSON.stringify(v)); } catch {} },
};
const S = {
  autoMode: store.get('autoMode', false),
  scene: SCENES.find(s => s.id === store.get('scene', 'park')) || SCENES[1],
  shot: SHOTS[store.get('shot2', 'longleg')] || SHOTS.longleg,
  zoomWant: store.get('zoomWant', null),
  phone: store.get('phone', 's26u'),
  ar: store.get('ar', null), grid: store.get('grid', true), voice: store.get('voice', false), auto: store.get('auto', false), mute: store.get('mute', true), vib: store.get('vib', true),
  facing: store.get('facing', 'environment'), stream: null, track: null, zoomCaps: null, zoom: 1,
  landmarker: null, lastDetect: 0, lastSeen: 0, detectErrors: 0, joints: null, frameTime: -1, P: null, screen: '',
  D: null, Dv: null, Bs: null, thirdsSide: 1 / 3, grav: null, motionSeen: false,
  ev: null, shown: null, shownK: null, shownSt: 0, pendK: null, pendSince: 0, scoreS: 0, okSince: 0, lastShot: 0,
  lastSpeak: 0, lastSpoken: '', cueKey: '', distSteps: null,
  shots: [], cur: -1, cw: 0, ch: 0, dpr: 1, looping: false, preview: false, sim: null,
};
// 주소 끝에 ?sim을 붙이면 카메라 없이 샘플 장면과 샘플 인물로 연습하는 시뮬레이션 모드
const SIM = /[?&]sim(=|&|$)/.test(location.search);
if (!S.ar) S.ar = phone().ratio;   // 비율을 직접 고른 적이 없으면 폰 기본 사진 비율(3:4)

// ───────── 화면 전환 ─────────
function go(id) {
  if (SIM && (id==='sShot' || id==='sScene') && S.screen) forgetPractice();
  if (id !== 'shoot' && S.screen === 'shoot' && !SIM && S.stream) {
    S.stream.getTracks().forEach(track => track.stop());
    video.srcObject = null; S.stream = S.track = null; clearPose();
  }
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  S.screen = id;
  if (id === 'sShot') $('#sShot .body').scrollTop = 0;
  if (id === 'shoot') { layout(); resetGuide(); explainLevel(S.shot); }
}

// 1단계: 장소
// 정사각형 원본의 백분율 좌표: 몸 중심, 정수리, 기준 부위, 선택적으로 턱·머리 중심·머리 폭.
// 사진 윤곽선을 따지 않고 구도별 머리와 몸통의 상대 비율만 사용한다.
const PHOTO_ANCHORS = {
  'airport-back': [70, 23, 92],
  'airport-carrier': [52, 22, 90],
  'airport-ticket': [51, 13, 99],
  'beach-back': [52, 32, 93],
  'beach-lakeedge': [22, 50, 85],
  'beach-sky': [48, 8, 94],
  'beach-story': [59, 9, 96],
  'cafe-close': [53, 0, 84, 63, 56, 53],
  'cafe-prop': [60, 6, 82, 52, 60, 47],
  'cafe-sit': [53, 15, 68, 48, 50, 31],
  'cafe-treegap': [51, 14, 84, 42, 52, 23],
  'cafe-window': [62, 14, 82, 39, 61, 22],
  'conv-aisle': [56, 9, 72, 35, 51, 22],
  'conv-bigfood': [57, 9, 98],
  'conv-fridge': [53, 11, 95],
  'crossing-back': [48, 20, 97],
  'crossing-crossfull': [52, 26, 89],
  'crossing-umbrella': [63, 27, 77, 45, 63, 18],
  'flower-flowerfg': [54, 9, 68, 32, 54, 20],
  'flower-flowerlow': [48, 14, 69, 34, 51, 20],
  'flower-sun30': [55, 4, 89, 59, 56, 46],
  'flower-wide': [74, 39, 77],
  'hanok-colonnade': [56, 8, 78, 39, 55, 25],
  'hanok-corridor': [50, 39, 82],
  'hanok-doorframe': [51, 38, 87],
  'hanok-stairsdown': [50, 17, 89],
  'mountain-back': [78, 31, 91],
  'mountain-lonetree': [39, 36, 87],
  'mountain-peak': [82, 36, 85],
  'mountain-trailback': [51, 45, 90],
  'night-close': [56, 7, 87, 53, 54, 45],
  'night-longleg': [52, 20, 96],
  'night-night': [54, 10, 74, 34, 52, 20],
  'park-back': [74, 33, 93],
  'park-longleg': [49, 10, 95],
  'park-wide': [82, 50, 79],
  'shop-browse': [72, 13, 90, 41, 70, 26],
  'shop-close': [55, 3, 80, 50, 57, 43],
  'shop-window': [43, 8, 79, 34, 44, 23],
  'street-algi': [47, 20, 78, 41, 46, 20],
  'street-alley': [39, 10, 95],
  'street-landmark': [29, 61, 93],
  'street-longleg': [49, 5, 98],
  'street-snack': [49, 18, 86, 44, 52, 22],
  'subway-lookback': [55, 2, 87, 55, 54, 48],
  'subway-payphone': [55, 10, 78, 38, 53, 25],
  'subway-pillar': [67, 12, 84, 37, 67, 22],
  'subway-train': [43, 14, 90, 41, 43, 24],
  'tree-close': [49, 9, 83, 53, 49, 40],
  'tree-leaf': [51, 14, 95],
  'tree-wide': [75, 52, 88],
  'vending-vendback': [46, 17, 93],
  'vending-venddrink': [53, 10, 69, 32, 54, 20],
  'vending-vendfull': [51, 6, 95],
  'vending-vendreach': [57, 11, 74, 35, 59, 23],
};
function initialSide(sc, m) {
  const x = PHOTO_ANCHORS[sc.id + '-' + m.id]?.[0] ?? 50;
  return x < 50 ? 1/3 : 2/3;
}
function example(sc, m) {
  const name = sc.id + '-' + m.id;
  return `<span class="example" style="--ratio:${arNum()}">
    <canvas class="framing" aria-hidden="true"></canvas>
    <img src="examples/${name}.webp" alt="" decoding="async">
    <canvas class="photoGuide" data-shot="${m.id}" role="img" aria-label="촬영 미리보기 · 빨간 점선: ${LAB[m.bot]} 높이"></canvas>
  </span>`;
}
// 상하좌우의 빈 영역은 가까운 배경을 사용한다. 머리부터 기준 부위까지는 하나의 등비 변환으로 그린다.
function paintFrame(g, photo, W,H, anchors, cx,top,bottom,roll=0) {
  const [x, crown, line, , , width] = anchors;
  const size = H*(bottom-top)*100/(line-crown);
  if (!(size>0) || !photo?.naturalWidth) return;
  const w=photo.naturalWidth,h=photo.naturalHeight, widthPx=size*w/h;
  const left = cx*W-widthPx*x/100, above=top*H-size*crown/100;
  const margin=Math.max(W,H)*Math.abs(Math.sin(roll*DEG));
  const padX=Math.min(.34, Math.max(.11,(line-crown)*.0022,(width||0)*.008));
  const stop=(value,hi)=>Math.min(hi,Math.max(0,value));
  function spans(offset, limit, pixels, low, high, size) {
    const a=offset>-margin?stop(low,.47):0;
    const b=offset+size<limit+margin?1-stop(1-high,.47):1;
    return [[0,Math.min(-margin,offset)],[a*pixels,offset+size*a],
      [b*pixels,offset+size*b],[pixels,Math.max(limit+margin,offset+size)]];
  }
  const X=spans(left,W,w,Math.max(.035,x/100-padX),Math.min(.965,x/100+padX),widthPx);
  const Y=spans(above,H,h,Math.max(.024,crown/100-.018),Math.min(.975,line/100+.07),size);
  g.save();g.fillStyle='#17181b';g.fillRect(0,0,W,H);
  g.translate(cx*W,(top+bottom)*H/2);g.rotate(-roll*DEG);g.translate(-cx*W,-(top+bottom)*H/2);
  for(const i of [0,2,1]) for(const j of [0,2,1]) {
    const [sx,dx]=X[i], [sy,dy]=Y[j], [ex,rx]=X[i+1], [ey,ry]=Y[j+1];
    if(ex<=sx || ey<=sy || rx<=dx || ry<=dy) continue;
    g.drawImage(photo,sx,sy,ex-sx,ey-sy,dx-(i===2?1:0),dy-(j===2?1:0),rx-dx+(i===1?0:1),ry-dy+(j===1?0:1));
  }
  g.restore();
}
function renderExample(canvas, sc) {
  const m = SHOTS[canvas.dataset.shot];
  const T = targetOf(m, initialSide(sc, m));
  const H = 640, W = Math.round(H*arNum());
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const photo = canvas.previousElementSibling;
  const local = selectedPractice(sc,m);
  if (local) photo.src=local.url;
  const paint = () => {
    if (!photo.naturalWidth || !canvas.isConnected) return;
    const layer = canvas.parentElement.querySelector('.framing');
    layer.width = W; layer.height = H;
    paintFrame(layer.getContext('2d'),photo,W,H,local?.anchors || PHOTO_ANCHORS[sc.id+'-'+m.id],T.cx,T.top,T.mb);
    canvas.parentElement.classList.add('framed');
  };
  if (photo.complete) paint(); else photo.addEventListener('load',paint,{once:true});
  const d = Math.max(1.4, W/350);
  drawGrid(g,W,H,d);
  drawTarget(g,W,H,d,m,T,false,[T.cx,T.top,T.s],Math.max(d,W/202),sc);
}
function renderExamples(root, sc) {
  for (const canvas of root.querySelectorAll('.photoGuide')) renderExample(canvas, sc);
}
function explainLevel(m) {
  const part = {feet:'발끝을', hips:'허리를', chest:'가슴을'}[m.bot];
  if (SIM) $('#legend .ly').lastChild.textContent='노란 선: 현재 머리와 기준 부위';
  $('#lgRed').textContent = '빨간 점선에 ' + part + ' 맞춰요.';
}
document.addEventListener('error', e => {
  const img = e.target;
  if (!img.matches?.('.example img, #scenes img')) return;
  if (img.closest('#scenes')) img.outerHTML = sceneCard(SCENES[img.closest('button').dataset.i]);
  else { img.parentElement.classList.add('fallback'); img.hidden = true; }
}, true);
$('#shotView').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const guide = b === $('#shotView').lastElementChild;
  $('#sShot').classList.toggle('showGuide', guide);
  for (const item of $('#shotView').children) item.setAttribute('aria-pressed', item === b);
  $('#shotTip').hidden = guide;
  $('#guideTip').hidden = !guide;
  $('#sShot .body').scrollTop = 0;
};
const filters = { '전체': null, '자연': ['park','beach','tree','flower','mountain'], '도심': ['street','night','vending','crossing','hanok'], '실내': ['cafe','subway','conv','shop','airport'] };
function filterScenes(label) {
  const ids = filters[label];
  let count = 0;
  for (const b of $('#scenes').children) {
    b.hidden = !!ids && !ids.includes(SCENES[b.dataset.i].id);
    if (!b.hidden) count++;
  }
  $('#sceneCount').textContent = count + '곳';
  for (const b of $('#filters').children) b.setAttribute('aria-pressed', b.textContent === label);
}
$('#filters').innerHTML = Object.keys(filters).map(t => '<button>' + t + '</button>').join('');
$('#filters').onclick = e => { if (e.target.matches('button')) filterScenes(e.target.textContent); };
$('#scenes').innerHTML = SCENES.map((sc, i) =>   `<button class="card" data-i="${i}"><img loading="lazy" decoding="async" alt="" src="examples/${sc.id}-${sc.id === 'airport' ? 'carrier' : sc.shots[0]}.webp"><span class="count">${sc.shots.length}컷</span><span class="lb"><b>${sc.name}</b><small>${sc.sub}</small></span></button>`).join('');
filterScenes('전체');
$('#autoPick').onclick = () => {
  S.autoMode = true; store.set('autoMode', true); S.zoomWant = null; buildSetup(); go('sSet');
};
$('#scenes').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  S.autoMode = false; store.set('autoMode', false);
  S.scene = SCENES[+b.dataset.i]; store.set('scene', S.scene.id);
  buildShots(); go('sShot');
};
function buildShots() {
  const sc = S.scene;
  $('#shotTitle').textContent = `${sc.name} · 구도 선택`;
  $('#shots').innerHTML = sc.shots.map(id => { const m = SHOTS[id]; return `<button class="card sh${m === S.shot ? ' on' : ''}" data-id="${id}">${example(sc, m)}<span class="zb">${m.zoom}×</span><div class="lb"><b>${m.name}</b><small>폰은 ${m.h}<br>${m.key}</small></div></button>`; }).join('');
  renderExamples($('#shots'), sc);
}
$('#shots').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  S.shot = SHOTS[b.dataset.id]; store.set('shot2', S.shot.id);
  S.zoomWant = S.shot.zoom; store.set('zoomWant', S.zoomWant);
  buildSetup(); go('sSet');
};
$('#shotBack').onclick = () => go('sScene');

// 2단계: 카메라 설정
const fmtZ = v => (Math.round(v * 10) / 10) + '×';
function seg(el, items, cur, on) {
  el.innerHTML = items.map(([v, t, rec]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}" class="${String(v) === String(cur) ? 'on' : ''}${rec ? ' rec' : ''}">${t}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (b) { on(b.dataset.v); if (el.closest("#sSet")) buildSetup(); } };
}
// 사용자가 직접 고른 사진은 브라우저 메모리에만 보관한다. 이미지 파일의 원본 메타데이터는 저장하지 않는다.
let ownPhoto = null, editingPhoto = null, marks = [];
const calibration = $('#calibrate');
const selectedPractice = (sc,m) => SIM && !S.autoMode && ownPhoto?.key === sc.id+'-'+m.id ? ownPhoto : null;
function forgetPractice() {
  if (!ownPhoto) return;
  if (S.sim?.photo?.src === ownPhoto.url) { S.sim = S.simHome = null; sctx.clearRect(0,0,simcv.width,simcv.height); }
  URL.revokeObjectURL(ownPhoto.url); ownPhoto = null;
}
function markPhoto() {
  const c=$('#tapPhoto'),g=c.getContext('2d'),w=c.width,h=c.height;
  g.drawImage(editingPhoto,0,0,w,h);
  const radius=Math.max(w,h)*.014;
  marks.forEach(({x,y},i)=>{
    g.save();g.lineWidth=radius*.35;g.strokeStyle='#08080a';g.fillStyle=i?'#ff3b30':'#ffe16a';
    g.beginPath();g.arc(x*w,y*h,radius,0,Math.PI*2);g.fill();g.stroke();
    g.setLineDash([radius,radius*.6]);g.strokeStyle=g.fillStyle;g.beginPath();g.moveTo(0,y*h);g.lineTo(w,y*h);g.stroke();g.restore();
  });
  $('#tapHelp').textContent=marks.length===0?'1. 사진 속 인물의 정수리를 눌러 주세요.':marks.length===1?
    '2. '+({feet:'양발의 발끝 사이를',hips:'허리 중앙을',chest:'가슴 중앙을'})[S.shot.bot]+' 눌러 주세요.':
    '두 점이 맞으면 적용을 누르세요.';
  $('#useCal').disabled=marks.length!==2;
}
$('#choosePractice').onclick=()=>$('#practiceFile').click();
$('#practiceFile').onchange=async e=>{
  const f=e.target.files?.[0];e.target.value=''; if (!f) return;
  const url=URL.createObjectURL(f);
  try {
    const photo=new Image();photo.src=url;await photo.decode();
    if(S.screen!=='sSet'||S.autoMode) return;
    const ratio=Math.min(1,1600/Math.max(photo.naturalWidth,photo.naturalHeight));
    const c=$('#tapPhoto');c.width=Math.round(photo.naturalWidth*ratio);c.height=Math.round(photo.naturalHeight*ratio);
    editingPhoto=photo;marks=[];markPhoto();calibration.showModal();
  } catch {status('사진을 열지 못했어요. JPG 또는 PNG 사진을 선택해 주세요.');}
  finally {URL.revokeObjectURL(url);}
};
$('#tapPhoto').onclick=e=>{
  if(marks.length===2) return;
  const r=e.currentTarget.getBoundingClientRect();const p={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
  if(marks.length && p.y-marks[0].y<.08){$('#tapHelp').textContent='정수리보다 아래에 있는 기준 부위를 눌러 주세요.';return;}
  marks.push(p);markPhoto();
};
$('#resetCal').onclick=()=>{marks=[];markPhoto();};
$('#cancelCal').onclick=()=>calibration.close();
calibration.onclose=()=>{marks=[];editingPhoto=null;$('#tapPhoto').width=1;$('#useCal').disabled=true;};
$('#useCal').onclick=()=>{
  if(!editingPhoto||marks.length!==2)return;
  const [head,line]=marks, m=S.shot, key=S.scene.id+'-'+m.id;
  const c=document.createElement('canvas');c.width=$('#tapPhoto').width;c.height=$('#tapPhoto').height;
  c.getContext('2d').drawImage(editingPhoto,0,0,c.width,c.height);
  const anchors=[(head.x+line.x)*50,head.y*100,line.y*100];
  const photo=editingPhoto;$('#useCal').disabled=true;
  c.toBlob(blob=>{
    if (!calibration.open||editingPhoto!==photo) return;
    if (!blob) {$('#tapHelp').textContent='사진을 준비하지 못했어요. 다시 지정해 주세요.';return;}
    forgetPractice(); const url=URL.createObjectURL(blob);
    ownPhoto={key,anchors,url};calibration.close();buildSetup();status('내 사진을 적용했어요.');
  },'image/jpeg',.94);
};
$('#useSample').onclick=()=>{forgetPractice();buildSetup();status('');};
function buildSetup() {
  $('#photoTools').hidden=!SIM||S.autoMode;
  $('#useSample').hidden=!selectedPractice(S.scene,S.shot);
  $('#choosePractice').textContent=selectedPractice(S.scene,S.shot)?'내 사진 변경':'내 사진 선택';
  if (S.screen !== 'sSet') { $('#sSet .body').scrollTop = 0; $('#status').textContent = ''; }
  const m = S.shot, sc = S.scene;
  if (S.autoMode) {
    $('#setPv').innerHTML = `<div class="card"><img src="examples/cover.webp" alt=""></div><div><span>장면 인식</span><b>자동 추천</b><span class="key">좌우로 밀어 컷 바꾸기</span>`
      + `<div class="tipl"><em>아빠</em> 딸과 배경이 함께 보이게 비춰요.<br><em>딸</em> 찍고 싶은 자리에 서요.</div></div>`;
    $('#segZoom').innerHTML = '<button class="on" disabled>컷마다 자동</button>';
    $('#segZoom').onclick = null;
    $('#lensInfo').textContent = '고른 컷의 추천 배율로 자동으로 바꿔요.';
  } else {
  $('#setPv').innerHTML = `<div class="card">${example(sc, m)}</div><div><span style="opacity:.7;font-weight:700">${sc.name}</span><b>${m.name}</b><span class="key">${m.key}</span>`
    + `<div class="tipl"><em>아빠</em> 폰을 ${m.h}로 맞춰요.<br><em>딸</em> ${m.pose}.</div></div>`;
  renderExamples($('#setPv'), sc);
  if (S.zoomWant == null) S.zoomWant = m.zoom;
  seg($('#segZoom'), phoneZooms(m.zoom).map(z => [z, fmtZ(z), z === m.zoom]), S.zoomWant, v => { S.zoomWant = +v; store.set('zoomWant', S.zoomWant); });
  $('#lensInfo').textContent = lensText(S.zoomWant);
  }
  $('#phoneLine').innerHTML = `<b>${phone().name}</b>`;
  seg($('#segAr'), [['9:16', '9:16'], ['3:4', '3:4'], ['1:1', '1:1']], S.ar, v => { S.ar = v; store.set('ar', v); });
  seg($('#segCam'), [['environment', '후면'], ['user', '전면(셀카)']], S.facing, v => { S.facing = v; store.set('facing', v); });
  const opt = $('#segOpt');
  if (S.mute && S.voice) { S.voice = false; store.set('voice', false); }
  renderOptions(opt);
  if (SIM) {
    $('#segCam').innerHTML = '<button class="on" disabled>사진 연습 · 카메라 사용 안 함</button>';
    $('#segCam').onclick = null;
  }
}
const options = [['mute', '무음'], ['grid', '격자'], ['voice', '음성 안내'], ['vib', '진동'], ['auto', '자동 촬영']];
function renderOptions(el) {
  el.innerHTML = options.map(([k, t]) => `<button data-k="${k}" aria-pressed="${S[k]}" class="${S[k] ? 'on' : ''}">${t}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    toggleOpt(b.dataset.k);
    for (const item of el.children) {
      const active = S[item.dataset.k];
      item.classList.toggle('on', active); item.setAttribute('aria-pressed', active);
    }
  };
}
// 무음: 소리가 나는 것은 음성 안내뿐이라, 무음을 켜면 음성 안내를 끄고 반대로 음성 안내를 켜면 무음을 끕니다.
function toggleOpt(k) {
  S[k] = !S[k]; store.set(k, S[k]);
  if (k === 'mute' && S.mute && S.voice) { S.voice = false; store.set('voice', false); }
  if (k === 'voice' && S.voice && S.mute) { S.mute = false; store.set('mute', false); }
  if (S.mute && 'speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch {} }
  markMute();
  document.body.classList.toggle('autoShutter', S.auto);
}
function markMute() { const m = $('#muteChip'); if (m) { m.textContent = S.mute ? '무음' : '소리'; m.classList.toggle('off', !S.mute); m.setAttribute('aria-pressed', S.mute); } }
const buzz = p => { if (S.vib && navigator.vibrate) navigator.vibrate(p); };
$('#muteChip').onclick = () => toggleOpt('mute');
markMute();
document.body.classList.toggle('autoShutter', S.auto);
$('#setBack').onclick = () => { if (S.autoMode) { go('sScene'); return; } buildShots(); go('sShot'); };

// ───────── 환경설정 ─────────
let prefFrom = 'sScene';
function openPref() { prefFrom = S.screen && S.screen !== 'sPref' ? S.screen : 'sScene'; buildPref(); go('sPref'); }
$('#prefBtn').onclick = openPref;
$('#phoneChange').onclick = openPref;
$('#prefBack').onclick = () => { if (prefFrom === 'sSet') buildSetup(); go(prefFrom); };
function buildPref() {
  seg($('#segPhone'), Object.entries(PHONES).map(([k, p]) => [k, p.name]), S.phone, v => {
    S.phone = v; store.set('phone', v);
    if (S.zoomWant != null && !phoneZooms(S.shot?.zoom).includes(S.zoomWant)) { S.zoomWant = null; store.set('zoomWant', null); }
    buildPref();
  });
  const P = phone();
  $('#lensTbl').innerHTML = '<tr><th>배율</th><th>렌즈</th><th>35mm 환산</th><th>세로 화각</th></tr>' +
    P.lenses.map(l => { const mm = Math.round(lensMm(l.z, false));
      return `<tr><td><b>${fmtZ(l.z)}</b></td><td>${l.name || '디지털 줌'}${l.note ? `<br><small style="opacity:.6">${l.note}</small>` : ''}</td><td>${mm}mm${l.mm ? '' : ' (계산)'}</td><td>약 ${fovDeg(mm, LONG_HALF)}°</td></tr>`; }).join('');
  $('#lensSrc').textContent = `출처: ${P.src}. 세로 화각은 4:3 사진의 긴 변 기준이에요. 셀카는 ${P.front}mm로 계산해요.`;
  showDevInfo();
}
async function showDevInfo() {
  const rows = [];
  let model = '';
  try { model = (await navigator.userAgentData?.getHighEntropyValues?.(['model']))?.model || ''; } catch {}
  if (model) {
    const hit = Object.entries(PHONES).find(([, p]) => p.model && p.model.test(model));
    rows.push(`기종 이름: <b>${model}</b>${hit ? ` (${hit[1].name}와 맞아요)` : ''}`);
  } else rows.push('기종 이름: 브라우저가 알려 주지 않았어요.');
  if (SIM) rows.push('지금은 시뮬레이션이라 카메라 값이 없어요.');
  else if (!S.stream) rows.push('카메라를 한 번 켜면 줌 범위와 영상 크기가 여기에 나와요.');
  else {
    const z = S.zoomCaps;
    rows.push(z ? `줌 범위: ${fmtZ(z.min)} ~ ${fmtZ(z.max)}${z.min > .99 ? ' (0.6× 초광각은 이 브라우저에서 못 써요)' : ''}` : '줌: 브라우저가 줌 조절을 지원하지 않아요.');
    rows.push(`카메라 영상: ${video.videoWidth}×${video.videoHeight}`);
  }
  rows.push('화각 값은 브라우저가 알려 주지 않아서 위 사양표 값을 써요.');
  $('#devInfo').innerHTML = rows.join('<br>');
}
// 처음 실행이고 기종을 고른 적이 없으면, 브라우저가 알려 준 기종으로 맞춰 둠
if (store.get('phone', null) == null) {
  navigator.userAgentData?.getHighEntropyValues?.(['model']).then(r => {
    const hit = Object.entries(PHONES).find(([, p]) => p.model && p.model.test(r.model || ''));
    if (hit) { S.phone = hit[0]; store.set('phone', hit[0]); }
  }).catch(() => {});
}
const status = t => { $('#status').textContent = t; };
$('#startBtn').onclick = async () => {
  const btn = $('#startBtn');
  if (SIM) { S.facing = 'environment'; enterShoot(); simStart(); if (S.autoMode) { autoStart(); if (DBG && /sweep/.test(location.search)) autoSweep(); } else autoStop(); return; }
  btn.disabled = true;
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  addEventListener('devicemotion', onMotion);
  try {
    status('카메라를 켜는 중이에요');
    const want = S.facing;
    if (!S.stream || S.streamFacing !== want || S.streamAr !== S.ar) await startCamera();
  } catch (e) {
    btn.disabled = false;
    status(location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'https 주소에서만 카메라를 쓸 수 있어요' : '카메라 권한을 허용해 주세요. 주소창 왼쪽 자물쇠에서 바꿀 수 있어요');
    return;
  }
  btn.disabled = false; status('');
  enterShoot();
  if (S.autoMode) autoStart(); else autoStop();
  await applyWantedZoom();
  if (!S.landmarker && !S.loadingModel) {
    S.loadingModel = true;
    try { await loadModel(t => { cueT.textContent = t; }); }
    catch (e) { S.modelErr = '인물 인식을 불러오지 못했어요'; toast('인물 인식을 불러오지 못했어요. 인터넷 연결을 확인해 주세요'); }
    finally { S.loadingModel = false; }
  }
  try { await screen.orientation?.lock?.('portrait'); } catch {}
};
function enterShoot() {
  const m = S.shot;
  S.thirdsSide = initialSide(S.scene, m);
  $('#chipA').textContent = `${S.scene.name} · ${m.name}`;
  $('#chipB').textContent = m.key;
  document.body.classList.toggle('auto', S.autoMode);
  go('shoot');
  if (!S.looping) { S.looping = true; requestAnimationFrame(loop); }
}
$('#shotChip').onclick = () => go('sScene');
$('#setChip').onclick = () => { buildSetup(); go('sSet'); };

// ───────── 촬영 화면 레이아웃: 뷰파인더를 최대한 크게 ─────────
function arNum() { const [a, b] = S.ar.split(':').map(Number); return a / b; }
function layout() {
  const r = wrap.getBoundingClientRect();
  if (!r.width) return;
  const ar = arNum();
  let w = r.width - 6, h = w / ar;
  if (h > r.height - 4) { h = r.height - 4; w = h * ar; }
  vf.style.width = w + 'px'; vf.style.height = h + 'px';
  S.cw = w; S.ch = h; S.dpr = Math.min(devicePixelRatio || 1, 2.5);
  cv.width = Math.round(w * S.dpr); cv.height = Math.round(h * S.dpr);
  if (SIM) { simcv.width = cv.width; simcv.height = cv.height; S.simFrame = null; }
}
addEventListener('resize', () => { if (S.screen === 'shoot') layout(); });
new ResizeObserver(() => { if (S.screen === 'shoot') layout(); }).observe(wrap);
function resetGuide() { if (!SIM) clearPose(); S.ev = null; S.lastSt = -1; S.D = null; S.Bs = null; S.okSince = 0; S.cueKey = ''; S.shownK = null; S.shownSt = 0; S.pendK = null; S.distSteps = null; S.lastBox = null; }

function coverMap() {
  // 카메라 영상이 없으면(시뮬레이션) 브라우저가 실제로 주는 세로 영상 모양을 가정: 9:16이면 1080×1920, 그 밖은 1440×1920
  const vw = video.videoWidth || (S.ar === '9:16' ? 1080 : 1440), vh = video.videoHeight || 1920;
  const sc = Math.max(S.cw / vw, S.ch / vh);
  return { sc, ox: (S.cw - vw * sc) / 2, oy: (S.ch - vh * sc) / 2, vw, vh };
}
// 화면 세로 화각의 절반(라디안): 환경설정의 폰 기종과 지금 배율의 렌즈(35mm 환산)로 계산하고, 화면 비율로 잘린 만큼을 반영
// 브라우저는 화각을 알려 주지 않아서 기종 사양값을 쓰고, 배율은 카메라가 알려 준 값(S.zoom)을 씁니다.
function halfFov() {
  const mp = coverMap();
  const frac = S.ch / (mp.vh * mp.sc);
  return Math.atan(LONG_HALF / lensMm(S.zoom || 1) * frac);
}

let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2000); }

// ───────── 카메라 ─────────
async function startCamera() {
  clearPose(); S.frameTime = -1;
  if (S.stream) S.stream.getTracks().forEach(t => t.stop());
  const wide = S.ar === '9:16';   // 9:16은 16:9 영상, 3:4·1:1은 센서 전체인 4:3 영상을 요청해 화각을 덜 잃게 함
  const cons = { audio: false, video: { facingMode: { ideal: S.facing }, width: { ideal: 1920 }, height: { ideal: wide ? 1080 : 1440 }, aspectRatio: { ideal: wide ? 16 / 9 : 4 / 3 }, frameRate: { ideal: 30 } } };
  S.stream = await navigator.mediaDevices.getUserMedia(cons);
  S.streamFacing = S.facing; S.streamAr = S.ar;
  video.srcObject = S.stream;
  video.classList.toggle('mirror', S.facing === 'user');
  await video.play().catch(() => {});
  await new Promise(r => video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true }));
  S.track = S.stream.getVideoTracks()[0];
  S.zoomCaps = null; S.zoom = 1;
  try { const c = S.track.getCapabilities?.(); if (c && c.zoom) S.zoomCaps = c.zoom; } catch {}
  try { const s = S.track.getSettings?.(); if (s && s.zoom) S.zoom = s.zoom; } catch {}
  markZoom();
}
function zoomList() {
  if (SIM) return phoneZooms(S.shot.zoom);
  if (!S.zoomCaps) return [1];
  const { min, max } = S.zoomCaps;
  return phoneZooms(S.shot.zoom).filter(v => v >= min - 1e-6 && v <= max + 1e-6);
}
async function setZoom(v) {
  if (SIM) { S.zoom = v; markZoom(); return true; }
  if (!S.track || !S.zoomCaps) return false;
  v = Math.max(S.zoomCaps.min, Math.min(S.zoomCaps.max, v));
  try { await S.track.applyConstraints({ advanced: [{ zoom: v }] }); S.zoom = v; markZoom(); return true; } catch { return false; }
}
async function applyWantedZoom() {
  const want = S.zoomWant ?? S.shot.zoom;
  if (Math.abs(want - S.zoom) < .05) return;
  if (!S.zoomCaps) { if (want > 1) toast(`이 폰은 화면 줌을 지원하지 않아요. ${fmtZ(want)} 대신 한 걸음 더 다가가요`); return; }
  await setZoom(want);
  if (Math.abs(want - S.zoom) > .05) toast(`${fmtZ(want)}이 안 돼서 ${fmtZ(S.zoom)}로 맞췄어요`);
}
function markZoom() { $('#zoomChip').textContent = fmtZ(S.zoom); $('#zoomChip').setAttribute('aria-label', '줌 및 빠른 설정, 현재 ' + fmtZ(S.zoom)); }
const quick = $('#quick');
function openQuick() {
  const el = $('#liveZoom'), values = zoomList();
  $('#zoomNote').textContent = values.length < 2 ? '현재 카메라에서는 줌을 바꿀 수 없어요.' : '';
  seg(el, values.map(z => [z, fmtZ(z)]), S.zoom, async v => {
    if (el.hasAttribute('aria-busy')) return;
    el.setAttribute('aria-busy', 'true');
    try {
      if (await setZoom(+v)) {
        S.zoomWant = S.zoom;
        if (!S.autoMode) store.set('zoomWant', S.zoom);
        resetGuide(); $('#zoomNote').textContent = '';
        for (const b of el.children) {
          const on = Math.abs(+b.dataset.v - S.zoom) < .05;
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
        }
      } else $('#zoomNote').textContent = '이 배율을 적용하지 못했어요.';
    } finally { el.removeAttribute('aria-busy'); }
  });
  if (values.length < 2) for (const b of el.children) b.disabled = true;
  renderOptions($('#liveOpt')); S.okSince = 0; quick.showModal();
}
$('#zoomChip').onclick = $('#guideInfo').onclick = openQuick;
$('#dismiss').onclick = $('#doneQuick').onclick = () => quick.close();
quick.onclick = e => { if (e.target === quick && e.clientY < quick.getBoundingClientRect().top) quick.close(); };
quick.onclose = () => { S.okSince = 0; };
$('#flip').onclick = async () => {
  if (SIM) {
    const collapsed = document.body.classList.toggle('foldPad');
    $('#flip').setAttribute('aria-expanded', !collapsed);
    $('#flip').setAttribute('aria-label', collapsed ? '연습 도구 펼치기' : '연습 도구 접기');
    layout(); return;
  }
  S.facing = S.facing === 'environment' ? 'user' : 'environment'; store.set('facing', S.facing);
  try { await startCamera(); await applyWantedZoom(); resetGuide(); } catch (e) { toast('카메라를 바꾸지 못했어요'); }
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
  return { down: Math.asin(Math.max(-1, Math.min(1, z / g))) * 180 / Math.PI, roll: Math.atan2(-x, y) * 180 / Math.PI };
}

// ───────── 포즈 모델 ─────────
async function loadModel(st) {
  st('인물 인식 모델을 불러오는 중이에요');
  const { FilesetResolver, PoseLandmarker } = await import(`${TV}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${TV}/wasm`);
  const mk = (delegate, modelAssetPath, outputSegmentationMasks) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .6,
    outputSegmentationMasks,
  });
  let error;
  for (const [url, masks] of [[MODEL, true], [LITE, false]]) {
    for (const delegate of ['GPU', 'CPU']) {
      try {
        S.landmarker = await mk(delegate, url, masks);
        S.modelErr = ''; S.modelName = masks ? 'Full' : 'Lite';
        if (!masks) toast('가벼운 인식 모델로 전환했어요.');
        return;
      } catch (e) { error = e; }
    }
  }
  throw error;
}

// ───────── 인물 추출 ─────────
const vis = (p, t = .5) => p && p.v > t;
const inF = (p, t = .5) => vis(p, t) && p.x > -.01 && p.x < 1.01 && p.y > -.01 && p.y < .995;
function chestLevel(shoulder, crown, hip, reliable) {
  // 양쪽 골반이 보이면 어깨와 골반 사이에서 가슴 높이를 추정하고, 잘린 화면에서는 머리 길이를 쓴다.
  const head = Math.max(.015,shoulder-crown);
  const torso = hip-shoulder;
  return shoulder + (reliable && torso > .65*head && torso < 2.6*head ? .23*torso : .31*head);
}
function extract(L) {
  const sL = L[11], sR = L[12];
  if (!vis(sL, .4) || !vis(sR, .4)) return null;
  const ARx = S.cw / S.ch;
  const sMid = { x: (sL.x + sR.x) / 2, y: (sL.y + sR.y) / 2 };
  const sW = Math.hypot((sL.x - sR.x) * ARx, sL.y - sR.y);
  const eyes = [L[2], L[5]].filter(p => vis(p, .5)), ears = [L[7], L[8]].filter(p => vis(p, .4));
  let top;
  if (eyes.length) {
    const eyeY=eyes.reduce((s,p)=>s+p.y,0)/eyes.length;
    const eyeSpan=eyes.length===2?Math.abs(eyes[0].x-eyes[1].x)*ARx:0;
    top=eyeY-Math.max(.68*(sMid.y-eyeY),sW*.204,eyeSpan*1.65);
  }
  else if (ears.length) { const earY = ears.reduce((s, p) => s + p.y, 0) / ears.length; top = earY - 0.72 * Math.max(sMid.y - earY, sW * .3); }
  else top = sMid.y - 0.95 * sW;
  const hips = [L[23], L[24]].filter(p => vis(p, .4));
  const hipY = hips.length ? hips.reduce((s,p)=>s+p.y,0)/hips.length : sMid.y+1.25*(sMid.y-top);
  const feetPts = [27, 28, 29, 30, 31, 32].map(i => L[i]).filter(p => vis(p, .35));
  const feetIn = [L[27], L[28]].some(p => inF(p, .35)) && feetPts.every(p => p.y < 1.0);
  const feetY = feetPts.length ? Math.max(...feetPts.map(p => p.y)) + .008 : hipY + (hipY - sMid.y) * 1.9;
  const chestY = chestLevel(sMid.y,top,hipY,hips.length === 2 && hips.every(p=>vis(p,.62)));
  const bodyX = hips.length ? (sMid.x + hips.reduce((s,p)=>s+p.x,0)/hips.length)/2 : sMid.x;
  const face = ears.length === 2 ? ears : eyes;
  const faceX = face.length ? face.reduce((n,p)=>n+p.x,0)/face.length : sMid.x;
  const cx = S.shot.bot === 'chest' ? .6*sMid.x + .4*faceX : bodyX;
  // 골반 관절점보다 위에 있는 허리 높이를 사용한다. 보이지 않는 골반을 완료로 판정하지 않는다.
  const waistY = sMid.y + (hipY-sMid.y)*.84;
  return { top, hipY:waistY, feetY, chestY, cx, feetIn, hipsIn:hips.some(p=>inF(p,.4)), chestIn:chestY>.01 && chestY<.995 };
}
// 영상 전체가 아니라 저장할 사진과 동일한 영역을 추적한다. 좌우 반전은 결과에 한 번만 적용한다.
const poseInput = document.createElement('canvas');
const poseCtx = poseInput.getContext('2d', { alpha: false });
function poseFrame(source, mp) {
  const sw = S.cw / mp.sc, sh = S.ch / mp.sc;
  const scale = Math.min(1, 576 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale));
  if (poseInput.width !== w || poseInput.height !== h) { poseInput.width = w; poseInput.height = h; }
  poseCtx.drawImage(source, -mp.ox / mp.sc, -mp.oy / mp.sc, sw, sh, 0, 0, w, h);
  return poseInput;
}
// 눈 위의 좁은 구간과 신발 근처만 검사해 든 팔, 가방, 배경을 키로 세지 않는다.
function maskBounds(mask, L, P) {
  if (!mask) return;
  const { width: w, height: h } = mask;
  const pixels = mask.getAsFloat32Array();
  function edge(x, radius, from, to, dir) {
    const l = Math.max(0, Math.floor((x - radius) * w)), r = Math.min(w - 1, Math.ceil((x + radius) * w));
    const start = Math.max(0, Math.min(h - 1, Math.floor(from * h)));
    const end = Math.max(0, Math.min(h - 1, Math.floor(to * h)));
    const min = Math.max(2, Math.ceil((r - l) * .12));
    let rows = 0;
    for (let y = start; (end - y) * dir >= 0; y += dir) {
      let n = 0;
      for (let i = l; i <= r; i++) if (pixels[y*w+i] > .62) n++;
      rows = n >= min ? rows + 1 : 0;
      if (rows === 2) return (y - dir + .5) / h;
    }
    return null;
  }
  const face = [L[2], L[5], L[7], L[8], L[0]].filter(p => inF(p, .45));
  if (face.length >= 2) {
    const x = face.reduce((n,p) => n+p.x, 0) / face.length;
    const y = face.reduce((n,p) => n+p.y, 0) / face.length;
    const size = Math.max(.016, Math.min(.38, y - P.top));
    const crown = edge(x, .52*size*h/w, y - size*1.65, y - size*.22, 1);
    if (crown != null && crown > .001 && Math.abs(crown-P.top) < size*.68) {
      P.top = crown;
      const shoulder = (L[11].y + L[12].y) / 2;
      P.chestY = chestLevel(shoulder, crown, (L[23].y+L[24].y)/2, vis(L[23],.62) && vis(L[24],.62));
      P.chestIn = P.chestY > .01 && P.chestY < .995;
    }
  }
  if (!P.feetIn) return;
  const footBand = Math.max(.014, Math.min(.055, (P.feetY-P.top)*.055));
  const soles = [29,30,31,32].map(i => L[i]).filter(p => inF(p, .45) && p.y > P.feetY - .12)
    .map(p => edge(p.x, .8*footBand*h/w, p.y + footBand, p.y - footBand, -1)).filter(v => v != null);
  if (soles.length) {
    const bottom = Math.max(...soles);
    if (Math.abs(bottom-P.feetY) < footBand) P.feetY = bottom;
    if (bottom > .995) P.feetIn = false;
  }
}
function trackPose(result, t) {
  const lm = result.landmarks?.[0];
  if (!lm || lm.length < 33) return false;
  const L = lm.map(p => ({x:p.x, y:p.y, v:p.visibility ?? 1}));
  const cur = extract(L);
  if (!cur) return false;
  try { maskBounds(result.segmentationMasks?.[0], L, cur); } catch { /* 마스크가 없으면 관절로 계산 */ }
  if (S.facing === 'user') { for (const p of L) p.x = 1-p.x; cur.cx = 1-cur.cx; }
  const dt = t-S.lastSeen, prev = dt > 220 ? null : S.P;
  const shift = prev ? Math.max(Math.abs(cur.cx-prev.cx), Math.abs(cur.top-prev.top),
    cur.feetIn && prev.feetIn ? Math.abs(cur.feetY-prev.feetY) : 0) : 1;
  // 정지 중 작은 흔들림만 줄이고, 빠른 이동과 재인식 때에는 최신 프레임을 우선한다.
  const a = Math.min(1, Math.max(.32, 1-Math.exp(-dt/90)) + shift*10);
  if (prev && S.joints) L.forEach((p, i) => {
    const q = S.joints[i]; if (!vis(q,.42) || !vis(p,.42)) return;
    const f = Math.min(1, a + Math.hypot(p.x-q.x,p.y-q.y)*8);
    p.x = q.x + (p.x-q.x)*f; p.y = q.y + (p.y-q.y)*f;
  });
  S.P = smooth(prev, cur, a); S.joints = L; S.lastSeen = t;
  return true;
}
function clearPose() {
  S.P = null; S.joints = null; S.lastSeen = 0; S.okSince = 0; S.Bs = null; S.distSteps = null;
}
const BONES = [[11,12],[11,13],[13,15],[15,19],[12,14],[14,16],[16,20],
  [11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28],[27,29],[28,30],[29,31],[30,32]];
function drawWire(L, W, H, d, ok) {
  const color = ok ? '#63f5a5' : '#ffdc54';
  const good = p => inF(p,.48);
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.25*d;
  ctx.lineJoin = ctx.lineCap = 'round'; ctx.shadowColor = '#000a'; ctx.shadowBlur = 3*d;
  ctx.beginPath();
  for (const [i,j] of BONES) {
    if (!good(L[i]) || !good(L[j])) continue;
    ctx.moveTo(L[i].x*W,L[i].y*H); ctx.lineTo(L[j].x*W,L[j].y*H);
  }
  ctx.stroke();
  for (const i of [11,12,13,14,15,16,23,24,25,26,27,28]) {
    if (!good(L[i])) continue;
    ctx.beginPath(); ctx.arc(L[i].x*W,L[i].y*H,3.3*d,0,Math.PI*2); ctx.fill();
  }
  ctx.restore();
}
function smooth(prev, cur, a) {
  if (!prev) return { ...cur };
  const o = { ...cur };
  for (const k of ['top', 'hipY', 'feetY', 'chestY', 'cx']) o[k] = prev[k] + (cur[k] - prev[k]) * a;
  return o;
}
// 화면에 보이는 가장 아래 부위로 크기(실루엣 단위당 화면 높이)를 잰다
function bodyBox(P, m) {
  const parts = [['feet', P.feetY, P.feetIn], ['hips', P.hipY, P.hipsIn], ['chest', P.chestY, P.chestIn]];
  const want = parts.find(p => p[0] === m.bot);
  const use = want[2] ? want : parts.find(p => p[2] && UNIT[p[0]] <= UNIT[m.bot] + 1) || parts.find(p => p[2]) || want;
  const s = Math.max(.0005, (use[1] - P.top) / (UNIT[use[0]] - HEAD_Y));
  return { top: P.top, s, bottom: P.top + (UNIT[m.bot] - HEAD_Y) * s, cx: P.cx, visible: want[2] };
}
function targetBox(m, B) {
  if (m.cx === 'thirds' && B) { if (B.cx > .5 + .06) S.thirdsSide = 2 / 3; else if (B.cx < .5 - .06) S.thirdsSide = 1 / 3; }
  return targetOf(m, S.thirdsSide);
}

// ───────── 판정: ① 거리 → ② 높이·좌우 → ③ 기울기 ─────────
function distText(B, sc) {
  const p = B.s * (99.6 - HEAD_Y);                       // 전신 키가 화면 높이에서 차지하는 비율
  const d = HEIGHT_M / (2 * Math.max(.02, p) * Math.tan(halfFov()));
  const move = Math.abs(d * sc), raw = move / STEP_M;
  if (S.distSteps == null || Math.abs(raw - S.distSteps) > .8) S.distSteps = Math.max(0, Math.round(raw));
  return S.distSteps < 1 ? '반 걸음' : `약 ${S.distSteps}걸음`;
}
function evaluate(m, B, T, att) {
  const front = S.facing === 'user';
  if (!B) {
    // 놓치기 직전 위치로 방향을 알려 줘요(머리가 위로 나갔으면 위로, 옆으로 나갔으면 그쪽으로)
    const L = S.lastBox;
    if (L && !front) {
      if (L.cx > .82 || L.cx < .18) { const r = L.cx > .5; return { cue: { k: r ? 'right' : 'left', st: 0, t: r ? '카메라를 오른쪽으로' : '카메라를 왼쪽으로', s: '딸이 그쪽으로 화면을 벗어났어요' }, score: 0, ok: false }; }
      if (L.top < .1) return { cue: { k: 'up', st: 0, t: '카메라를 위로 기울여요', s: '딸 머리가 화면 위로 나갔어요' }, score: 0, ok: false };
      if (L.top > .6) return { cue: { k: 'down', st: 0, t: '카메라를 아래로 기울여요', s: '딸이 화면 아래로 나갔어요' }, score: 0, ok: false };
    }
    return { cue: { k: 'find', st: 0, t: '딸을 화면 안에 담아 주세요', s: '머리부터 어깨까지 보이면 바로 안내해요' }, score: 0, ok: false };
  }
  S.lastBox = { cx: B.cx, top: B.top };
  const errs = [];
  const sc = B.s / T.s - 1;
  // ① 거리: 노란 선과 흰 실루엣의 크기
  if (!B.visible) {
    // 기준 부위가 화면 밖: 딸이 이미 너무 크면 뒤로, 크기가 맞거나 작으면 화면이 위를 보고 있어서 잘린 것이라 아래로 기울이기
    if (sc > .2 || front) errs.push({ st: 1, e: 9, c: { k: 'out', t: sc > .08 ? `뒤로 ${distText(B, sc)}` : '뒤로 물러나요', s: `${LAB[m.bot]}까지 화면에 들어오게` } });
    else errs.push({ st: 1, e: 9, c: { k: 'down', t: '카메라를 아래로 기울여요', s: `${LAB[m.bot]}까지 화면에 들어오게` } });
  }
  else errs.push({ st: 1, e: Math.abs(sc) / .09 * 1.15, c: sc > 0 ? { k: 'out', t: `뒤로 ${distText(B, sc)}`, s: '노란 선이 흰 실루엣보다 커요' } : { k: 'in', t: `앞으로 ${distText(B, sc)}`, s: '노란 선이 흰 실루엣보다 작아요' } });
  const midErr = (B.top + B.bottom) / 2 - (T.top + T.mb) / 2;
  const dx = B.cx - T.cx;
  // ② 위치: 노란 선을 흰 실루엣 위에 겹치기(좌우는 방향, 위아래는 기울기)
  {
    const dir = (dx > 0) !== front ? 'right' : 'left';
    errs.push({ st: 2, e: Math.abs(dx) / .035, c: front ? { k: dir, t: dir === 'right' ? '오른쪽으로 한 걸음' : '왼쪽으로 한 걸음', s: '딸이 움직여 주세요' } : { k: dir, t: dir === 'right' ? '카메라를 오른쪽으로' : '카메라를 왼쪽으로', s: '노란 선이 흰 실루엣 쪽으로 가게 폰을 돌려요' } });
  }
  const tilt = midErr > 0
    ? { k: 'down', t: '카메라를 아래로 살짝 기울여요', s: '노란 선이 흰 실루엣보다 아래에 있어요' }
    : { k: 'up', t: '카메라를 위로 살짝 기울여요', s: '노란 선이 흰 실루엣보다 위에 있어요' };
  // 기울기가 이미 이 앵글 범위를 10도 넘게 벗어났는데 같은 쪽으로 더 기울여야 하면, 기울이는 대신 폰 높이를 바꾸게 해요
  if (att && !front) {
    const [lo, hi] = m.pitch;
    if (midErr < 0 && att.down < lo - 10) Object.assign(tilt, { k: 'raise', t: `폰을 ${m.h}로 올려요`, s: '노란 선이 흰 실루엣보다 위에 있어요. 기울이지 말고 높이만' });
    if (midErr > 0 && att.down > hi + 10) Object.assign(tilt, { k: 'lower', t: `폰을 ${m.h}로 내려요`, s: '노란 선이 흰 실루엣보다 아래에 있어요. 기울이지 말고 높이만' });
  }
  errs.push({ st: 2, e: Math.abs(midErr) / .035, c: tilt });
  // ③ 높이와 수평: 겹친 상태에서 폰 기울기가 이 앵글 범위를 벗어나면 폰 높이가 틀린 것
  if (att && !front) {
    const [lo, hi] = m.pitch;
    if (att.down > hi) errs.push({ st: 3, e: (att.down - hi) / 4, c: { k: 'lower', t: `폰을 ${m.h}로 내려요`, s: '내린 뒤 노란 선이 다시 흰 실루엣에 겹치게 기울여요' } });
    else if (att.down < lo) errs.push({ st: 3, e: (lo - att.down) / 4, c: { k: 'raise', t: `폰을 ${m.h}로 올려요`, s: '올린 뒤 노란 선이 다시 흰 실루엣에 겹치게 기울여요' } });
    const r = att.roll;
    if (Math.abs(r) > 2.5) errs.push({ st: 3, e: Math.abs(r) / 3 * .8, c: { k: r > 0 ? 'ccw' : 'cw', t: '수평을 맞춰요', s: r > 0 ? '왼쪽으로 살짝 돌려요' : '오른쪽으로 살짝 돌려요' } });
  }
  const cur = S.shownK, curSt = S.shownSt || 0;
  const thr = x => x.c.k === cur ? .65 : cur === 'ok' ? 1.35 : x.st < curSt ? 1.4 : 1;
  const bad = errs.filter(x => x.e > thr(x));
  const total = errs.reduce((s, x) => s + Math.min(x.e, 4), 0) / errs.length;
  const score = Math.round(Math.max(0, Math.min(100, 100 - total * 18)));
  if (!bad.length) return { cue: { k: 'ok', st: 4, t: '지금이에요! 찍으세요', s: '구도가 딱 맞아요' }, score: Math.max(score, 90), ok: true };
  const st = Math.min(...bad.map(x => x.st));
  const w = x => x.e * (x.c.k === cur ? 1.4 : 1);
  const pick = bad.filter(x => x.st === st).sort((a, b) => w(b) - w(a))[0];
  return { cue: { ...pick.c, st }, score: Math.min(score, 85), ok: false };
}

// ───────── 안내 표시 ─────────
const stageEls = [...document.querySelectorAll('#stage span')];
function showCue(ev) {
  const c = ev.cue, key = c.k + c.t;
  if (key !== S.cueKey) {
    const kindChanged = !S.cueKey || S.cueKey.split(/[가-힣]/)[0] !== c.k;
    S.cueKey = key;
    if (kindChanged) {
      cueEl.classList.add('fade'); clearTimeout(S.fadeT);
      S.fadeT = setTimeout(() => { cueT.textContent = c.t; cueS.textContent = c.s || ''; cueEl.classList.remove('fade'); }, 200);
      const icon = { find: 'person', out: 'out', in: 'in', left: 'left', right: 'right', up: 'up', down: 'down', lower: 'phone', raise: 'phone', ccw: 'roll', cw: 'roll', ok: 'ok' }[c.k] || 'person';
      cueIc.innerHTML = ICONS[icon];
      cueIc.className = 'ic' + (c.k === 'out' || c.k === 'in' ? ' dist ' + c.k : '');
      cueEl.classList.toggle('ok', c.k === 'ok');
      for (const [k, el] of Object.entries(edges)) el.classList.toggle('show', c.k === k);
      hc.className = c.k === 'lower' ? 'show down' : c.k === 'raise' ? 'show up' : '';
      rc.className = c.k === 'ccw' ? 'show ccw' : c.k === 'cw' ? 'show cw' : '';
      if (c.k === 'ok') buzz([18, 40, 18]);
    } else { cueT.textContent = c.t; cueS.textContent = c.s || ''; }
  }
  if (c.st !== S.lastSt) { S.lastSt = c.st; stageEls.forEach(el => { const n = +el.dataset.s; el.className = c.st > n ? 'done' : c.st === n ? 'now' : ''; }); }
  S.scoreS += (ev.score - S.scoreS) * .06;
  ring.style.strokeDashoffset = String(RING * (1 - S.scoreS / 100));
  ring.style.stroke = ev.ok ? '#3ddc84' : S.scoreS > 60 ? '#ffd60a' : '#fff';
  shutter.classList.toggle('ok', ev.ok);
  if (S.voice && !S.mute) {
    const say = c.k === 'ok' ? '좋아요, 지금 찍으세요' : c.t;
    if (say !== S.lastSpoken && performance.now() - S.lastSpeak > 2200) speak(say);
  }
}
function speak(t) {
  if (S.mute || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; u.rate = 1.1; speechSynthesis.speak(u); S.lastSpoken = t; S.lastSpeak = performance.now(); } catch {}
}
function showGauge(m, att, st) {
  if (!att || S.facing === 'user' || st < 2 || st > 3) { tg.classList.remove('on'); return; }
  tg.classList.add('on');
  const R = 40, pos = d => (Math.max(-R, Math.min(R, d)) + R) / (2 * R) * 100, [lo, hi] = m.pitch;
  tgBand.style.top = pos(lo) + '%'; tgBand.style.height = (pos(hi) - pos(lo)) + '%';
  tgDot.style.top = pos(att.down) + '%';
  tgDot.classList.toggle('ok', att.down >= lo && att.down <= hi);
}

// ───────── 그리기: 격자, 수평선, 목표 실루엣(흰 점선), 지금 딸(노란 선), 빨간 기준선 ─────────
// 예시, 설정 미리보기와 실제 촬영이 같은 BODY, 기준점, 길이 및 자르기 규칙을 사용한다.
function silhouette(ctx, cx, top, s, cut, o) {
  ctx.save();
  ctx.translate(cx, top - HEAD_Y * s); ctx.scale(s, s);
  ctx.beginPath(); ctx.rect(-40, -2, 80, cut + 2); ctx.clip();
  if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(BODY); }
  if (o.stroke) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.blur || 8; }
    ctx.lineWidth = o.lw / s; ctx.setLineDash(o.dash ? o.dash.map(v => v / s) : []);
    ctx.strokeStyle = o.stroke; ctx.stroke(BODY);
  }
  ctx.restore();
}

function drawGrid(ctx,W,H,d) {
  if (S.grid) {
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 1.3 * d; ctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f); }
    ctx.stroke();
  }
}
// 반신·앉은 컷에서는 팔이나 다리 윤곽이 얼굴과 상체를 가리지 않게 한다.
function portraitGuide(g, W, H, d, m, scene, x, top, base, ok) {
  const [bx, crown, line, chin, hx, width] = PHOTO_ANCHORS[scene.id+'-'+m.id] || [];
  const span = base-top, unit = span/(line-crown);
  const r = m.bot === 'chest' ? [.51,.75] : [.28,.46];
  const headH = span * Math.min(r[1], Math.max(r[0], chin ? (chin-crown)/(line-crown) : (m.bot==='chest'?.61:.36)));
  const headW = headH * Math.max(.72,Math.min(.96,width ? width/(chin-crown) : .81));
  const shift = hx == null ? 0 : Math.max(-.18*headW, Math.min(.18*headW,(hx-bx)*unit));
  const headX = x + shift, neckY = top + headH*.91;
  const shoulder = top + headH + Math.max(.05*span, headH*.10);
  const half = headW * (m.sil==='sit' ? .96 : 1.08);
  const end = Math.min(H,base + .035*H);
  g.save(); g.strokeStyle=ok?'#3ddc84':'#fff'; g.fillStyle=ok?'#3ddc8424':'#ffffff0d';
  g.lineWidth=(ok?4:3.4)*d; g.setLineDash(ok?[]:[12*d,8*d]);g.lineCap='round';g.lineJoin='round';
  g.shadowColor='#000b';g.shadowBlur=5*d;
  g.beginPath();g.ellipse(headX,top+headH/2,headW/2,headH/2,0,0,Math.PI*2);g.fill();g.stroke();
  for (const sign of [-1,1]) {
    const neck=headX+sign*headW*.23, side=x+sign*half;
    g.beginPath();g.moveTo(neck,neckY);
    g.bezierCurveTo(neck,shoulder,side-sign*.1*headW,shoulder-.08*headH,side,shoulder+.24*headH);
    g.quadraticCurveTo(side+sign*.07*headW,Math.max(shoulder+.24*headH,end-.14*span),side+sign*.1*headW,end);
    g.stroke();
  }
  g.restore();
}
function drawTarget(ctx, W, H, d, m, T, ok, pos, labelScale = d, scene = S.scene) {
  const [tcx, ttop, ts] = pos;
  const by = (ttop + (UNIT[m.bot] - HEAD_Y) * ts) * H, hw = 30 * ts * H;
  if (m.bot !== 'feet') portraitGuide(ctx,W,H,d,m,scene,tcx*W,ttop*H,by,ok);
  else silhouette(ctx, tcx * W, ttop * H, ts * H, T.cut, ok
    ? { fill: 'rgba(61,220,132,.30)', stroke: '#3ddc84', lw: 5 * d, shadow: 'rgba(61,220,132,.9)', blur: 18 * d }
    : { fill: 'rgba(255,255,255,.16)', stroke: 'rgba(255,255,255,.95)', lw: 4 * d, dash: [14 * d, 9 * d], shadow: 'rgba(0,0,0,.5)', blur: 8 * d });
  // 빨간 기준선(발끝·허리·가슴)
  ctx.save();
  ctx.strokeStyle = ok ? '#3ddc84' : '#ff3b30'; ctx.lineWidth = 3.5 * d; ctx.setLineDash([12 * d, 8 * d]);
  ctx.beginPath(); ctx.moveTo(Math.max(0, tcx * W - hw), by); ctx.lineTo(Math.min(W, tcx * W + hw), by); ctx.stroke();
  d = labelScale;
  ctx.font = `800 ${13 * d}px Pretendard Variable, sans-serif`;
  const lab = LAB[m.bot], tw = ctx.measureText(lab).width + 14 * d, lx = Math.min(W - tw - 4 * d, tcx * W + hw + 6 * d), ly = Math.min(H - 14 * d, Math.max(14 * d, by));
  ctx.setLineDash([]); ctx.fillStyle = ok ? '#1ea05a' : '#ff3b30';
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx, ly - 12 * d, tw, 24 * d, 12 * d) : ctx.rect(lx, ly - 12 * d, tw, 24 * d); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(lab, lx + 7 * d, ly + d);
  ctx.restore();
}
function draw(m, B, T, ev, att, t) {
  const W = cv.width, H = cv.height, d = S.dpr;
  ctx.clearRect(0, 0, W, H);
  drawGrid(ctx,W,H,d);
  if (att && S.facing !== 'user') {
    const half = halfFov();
    const hy = .5 - Math.tan(att.down * Math.PI / 180) / (2 * Math.tan(half));
    if (hy > .02 && hy < .98) {
      const near = m.horizon != null && Math.abs(hy - m.horizon) < .05;
      ctx.save(); ctx.translate(W / 2, hy * H); ctx.rotate(-att.roll * Math.PI / 180);
      ctx.setLineDash([16 * d, 10 * d]); ctx.lineWidth = 3 * d;
      ctx.strokeStyle = near ? 'rgba(61,220,132,.95)' : 'rgba(255,255,255,.7)';
      ctx.beginPath(); ctx.moveTo(-W, 0); ctx.lineTo(W, 0); ctx.stroke(); ctx.restore();
    }
  }
  if (m.horizon != null) { ctx.fillStyle = 'rgba(61,220,132,.9)'; for (const x of [0, W - 12 * d]) ctx.fillRect(x, m.horizon * H - 2 * d, 12 * d, 4 * d); }
  // 목표 실루엣: 천천히 따라가는 스프링
  const goal = [T.cx, T.top, T.s];
  if (!S.D) { S.D = goal.slice(); S.Dv = [0, 0, 0]; }
  const dt = Math.min(.05, (t - (S.lastT || t)) / 1000); S.lastT = t;
  const k = 14, c = 2 * Math.sqrt(k);
  for (let i = 0; i < 3; i++) { const a = k * (goal[i] - S.D[i]) - c * S.Dv[i]; S.Dv[i] += a * dt; S.D[i] += S.Dv[i] * dt; }
  const ok = ev.ok;
  drawTarget(ctx,W,H,d,m,T,ok,S.D);
  // 실촬영에서만 관절을 표시한다. 사진 연습에서는 노란 두 선으로 현재 위치를 표시한다.
  if (B && (SIM || (S.joints && !S.preview))) {
    if (!SIM) drawWire(S.joints, W, H, d, ok && ev.ok);
    const x = B.cx*W, y = B.bottom*H, half = Math.min(W*.15, 13*B.s*H);
    ctx.save(); ctx.lineWidth = 3*d; ctx.lineCap='round'; ctx.strokeStyle = ok ? '#63f5a5' : '#ffdc54';
    ctx.shadowColor='#0008'; ctx.shadowBlur=3*d; ctx.beginPath();
    for (const v of [B.top*H, ...(B.visible ? [y] : [])]) { ctx.moveTo(x-half,v); ctx.lineTo(x+half,v); }
    ctx.stroke(); ctx.restore();
  } else if (B && !ok) {
    const g = [B.cx, B.top, B.s];
    if (!S.Bs) S.Bs = g.slice();
    for (let i = 0; i < 3; i++) S.Bs[i] += (g[i] - S.Bs[i]) * .25;
    silhouette(ctx, S.Bs[0] * W, S.Bs[1] * H, S.Bs[2] * H, CUT[m.sil], { stroke: '#ffd60a', lw: 4 * d, shadow: 'rgba(0,0,0,.55)', blur: 6 * d });
    // 노란 선의 기준 부위(발끝·허리·가슴)에도 짧은 노란 줄: 이 줄을 빨간 선에 얹으면 돼요
    const yb = (S.Bs[1] + (UNIT[m.bot] - HEAD_Y) * S.Bs[2]) * H, yw = 22 * S.Bs[2] * H;
    ctx.save(); ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 4 * d; ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 6 * d;
    ctx.beginPath(); ctx.moveTo(S.Bs[0] * W - yw, yb); ctx.lineTo(S.Bs[0] * W + yw, yb); ctx.stroke(); ctx.restore();
  } else if (!B) S.Bs = null;
}

// ───────── 메인 루프 ─────────
function loop(t) {
  requestAnimationFrame(loop);
  if (S.screen !== 'shoot' || !S.cw || quick.open || sheetOpen() || document.hidden) return;
  const m = S.shot;
  let B = null;
  if (S.preview) B = S.fakeB;
  else if (SIM) {
    if (!S.sim?.photo.naturalWidth) {
      sctx.clearRect(0,0,simcv.width,simcv.height); ctx.clearRect(0,0,cv.width,cv.height);
      showCue({cue:{k:'find',st:0,t:S.sim?.failed?'사진을 다시 불러 주세요':'연습 사진 준비 중',s:S.sim?.failed?'다시 버튼을 누르세요.':''},score:0});return;
    }
    S.P=simPose(); B=bodyBox(S.P,m); simDraw();
  }
  else {
    if (video.readyState < 2) return;
    if (S.landmarker && t - S.lastDetect >= 32 && !document.hidden && video.currentTime !== S.frameTime) {
      S.lastDetect = t; S.frameTime = video.currentTime;
      let result;
      try {
        result = S.landmarker.detectForVideo(poseFrame(video, coverMap()), t);
        if (!trackPose(result,t)) S.okSince = 0;
        S.detectErrors = 0;
      } catch {
        S.okSince = 0;
        if (++S.detectErrors === 3) toast('인물 추적이 끊겼어요. 카메라를 다시 열어 주세요.');
      } finally { result?.close?.(); }
    }
    if (S.P && t - S.lastSeen > 220) clearPose();
    B = S.P ? bodyBox(S.P, m) : null;
  }
  if (A.on) {
    autoTick(t, B); if (S.shot !== m) return;
    if (!A.cur) {   // 컷을 고르기 전에는 가이드 없이 장면만 봄
      ctx.clearRect(0, 0, cv.width, cv.height); S.okSince = 0;
      showCue({ cue: { k: 'find', st: 0, t: '장면 보는 중', s: '딸과 배경이 함께 보이게 비춰 주세요' }, score: 0 });
      return;
    }
  }
  const T = targetBox(m, B);
  const att = SIM ? { down: S.sim.pitch, roll: S.sim.roll } : S.motionSeen ? attitude() : null;
  const ev = (S.landmarker || S.preview || SIM) ? evaluate(m, B, T, att)
    : { cue: { k: 'find', st: 0, t: S.modelErr ? '실루엣만 보고 찍어 주세요' : '인물 인식 준비 중', s: S.modelErr || '잠시만 기다려 주세요' }, score: 0, ok: false };
  S.ev = ev;
  const k2 = ev.cue.k;
  if (k2 === S.shownK || S.shownK == null) { S.shown = ev; S.shownK = k2; S.shownSt = ev.cue.st; S.pendK = null; }
  else {
    if (S.pendK !== k2) { S.pendK = k2; S.pendSince = t; }
    const need = k2 === 'ok' ? 350 : S.shownK === 'ok' ? 600 : S.shownK === 'find' ? 150 : 800;
    if (t - S.pendSince > need) { S.shown = ev; S.shownK = k2; S.shownSt = ev.cue.st; S.pendK = null; }
    else S.shown = { ...S.shown, score: ev.score };
  }
  const shown = S.shown;
  if (SIM && shown.cue.st===1 && B?.visible) {
    const closer=shown.cue.k==='in';
    if (closer || shown.cue.k==='out') {
      const steps=Math.max(1,Math.round(Math.abs(Math.log(B.s/T.s)/Math.log(1.04))));
      shown.cue={...shown.cue,t:(closer?'앞으로 ':'뒤로 ')+steps+'번',s:'노란 선을 머리 위와 빨간 점선에 맞춰요.'};
    }
  }
  draw(m, B, T, shown, att, t);
  showCue(shown);
  showGauge(m, att, shown.cue.st);
  if (shown.ok && ev.ok && (SIM || t-S.lastSeen < 130)) { if (!S.okSince) S.okSince = t; } else S.okSince = 0;
  if (S.auto && !S.preview && !document.hidden && S.okSince && t - S.okSince > 650 && t - S.lastShot > 3000 && !sheetOpen()) {
    const cd = $('#cd'); cd.textContent = '딸깍'; cd.classList.remove('go'); void cd.offsetWidth; cd.classList.add('go');
    capture();
  }
}

// ───────── 촬영과 저장 ─────────
function capture() {
  const c = document.createElement('canvas');
  if (SIM) {
    if (!S.sim?.photo.naturalWidth || !S.simFrame || (A.on && !A.cur)) return;
    c.width = simcv.width; c.height = simcv.height; c.getContext('2d').drawImage(simcv, 0, 0);
  } else {
    if (!video.videoWidth) return;
    const mp = coverMap();
    const sx = -mp.ox / mp.sc, sy = -mp.oy / mp.sc, sw = S.cw / mp.sc, sh = S.ch / mp.sc;
    c.width = Math.round(sw); c.height = Math.round(sh);
    const g = c.getContext('2d');
    if (S.facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  }
  S.lastShot = performance.now();
  const score = S.ev ? S.ev.score : 0, mode = `${S.scene.name} · ${S.shot.name}`;
  $('#flash').classList.remove('go'); void $('#flash').offsetWidth; $('#flash').classList.add('go');
  buzz(30);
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
addEventListener('keydown', e => { if (S.screen === 'shoot' && !quick.open && !sheetOpen() && !(e.key === ' ' && e.target.closest?.('button')) && (e.key === 'AudioVolumeUp' || e.key === 'AudioVolumeDown' || e.key === ' ')) { e.preventDefault(); capture(); } });

const sheet = $('#sheet');
const sheetOpen = () => sheet.classList.contains('open');
function closeSheet() {
  sheet.classList.remove('open'); $('#shoot').inert = false;
  S.okSince = 0; $('#shutter').focus({ preventScroll: true });
}
addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });
addEventListener('visibilitychange', () => { S.okSince = 0; if (!SIM && !S.preview) clearPose(); });
function openSheet(i) {
  if (!S.shots.length) { toast('아직 찍은 사진이 없어요.'); return; }
  S.cur = i; const s = S.shots[i];
  $('#pvImg').src = s.url;
  $('#score').textContent = `${s.mode} · 구도 점수 ${s.score}점 · ${s.w}×${s.h}`;
  $('#strip').innerHTML = S.shots.map((x, j) => `<button aria-label="사진 ${j + 1}" aria-pressed="${j === i}" data-j="${j}"><img src="${x.url}" class="${j === i ? 'on' : ''}" alt=""></button>`).join('');
  sheet.classList.add('open'); $('#shoot').inert = true; $('#bClose').focus({ preventScroll: true });
}
$('#strip').onclick = e => { const im = e.target.closest('[data-j]'); if (im) openSheet(+im.dataset.j); };
$('#thumb').onclick = () => openSheet(0);
$('#bClose').onclick = closeSheet;
sheet.onclick = e => { if (e.target === sheet) closeSheet(); };
$('#bSave').onclick = () => {
  const s = S.shots[S.cur]; if (!s) return;
  const a = document.createElement('a'); a.href = s.url; a.download = s.name; document.body.appendChild(a); a.click(); a.remove();
  toast('사진을 저장했어요 (다운로드 폴더)');
};
$('#bShare').onclick = async () => {
  const s = S.shots[S.cur]; if (!s) return;
  const file = new File([s.blob], s.name, { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch {} }
  else toast('이 브라우저는 공유를 지원하지 않아요. 저장을 눌러 주세요');
};


// ───────── 시뮬레이션: 가상 장면, 샘플 인물, 가상 카메라 ─────────
// 딸은 땅 위 한 자리에 서 있고, 아빠 폰의 거리·높이·방향·기울기·수평을 버튼이나 화면 끌기로 바꿉니다.
// 화면 속 딸의 위치는 실제 카메라처럼 원근으로 계산하고, 안내 판단은 실제 촬영과 같은 함수를 씁니다.
const simcv = $('#simcv'), sctx = simcv.getContext('2d');
const DEG = Math.PI / 180;
const SIM_LIM = { d: [.15, 100], h: [.15, 2.1], pitch: [-45,45], yaw: [-35,35], roll: [-20,20] };
function practiceHome(sc,m) {
  const key=sc.id+'-'+m.id, photo=new Image(), local=selectedPractice(sc,m);
  const T=targetOf(m,initialSide(sc,m));
  const targetPitch=(m.pitch[0]+m.pitch[1])/2;
  const targetHeight=({'무릎 높이':.52,'발목 높이':.22,'허리 높이':.95,'가슴 높이':1.24,'눈높이':1.53,'이마 높이':1.61,'머리 위':1.87,'쪼그려 앉은 허리 높이':.64,'눈보다 조금 위':1.62})[m.h] || 1.32;
  const fit=HEIGHT_M/(2*Math.max(.02,T.s*(UNIT.feet-HEAD_Y))*Math.tan(halfFov()));
  const initial={sc,m,key,photo,anchors:local?.anchors || PHOTO_ANCHORS[key],T,fit,baseZoom:S.zoom,baseFov:halfFov(),targetPitch,targetHeight,
    d:fit*1.04**5,h:targetHeight,pitch:targetPitch+2*simStepA(),yaw:(T.cx>.5?1:-1)*2*simStepA(),roll:4};
  photo.onload=()=>{ if(S.sim?.photo===photo) { S.simFrame=''; resetGuide(); } };
  photo.onerror=()=>{ if(S.sim?.photo===photo){ S.sim.failed=true; toast('사진을 불러오지 못했어요. 다시 버튼을 눌러 주세요.'); } };
  if (local) photo.src=local.url; else photo.src='examples/'+key+'.webp';
  S.simHome={...initial}; S.simFrame=''; S.simKey=key+'/'+S.phone+'/'+S.ar; S.sim=initial;
  S.thirdsSide=T.cx; resetGuide();
}
function simPose() {
  const s=S.sim, T=s.T, focal=.5/Math.tan(halfFov());
  const zoom=Math.tan(s.baseFov)/Math.tan(halfFov());
  const scale=zoom*s.fit/s.d;
  const cx=T.cx-Math.tan(s.yaw*DEG)*focal*S.ch/S.cw;
  const mid=(T.top+T.mb)/2 + focal*((s.h-s.targetHeight)/s.d-Math.tan((s.pitch-s.targetPitch)*DEG));
  const half=(T.mb-T.top)*scale/2, top=mid-half, bottom=mid+half;
  const span=(bottom-top)/(UNIT[s.m.bot]-HEAD_Y);
  const y=u=>top+(u-HEAD_Y)*span;
  const visible=v=>v>=0 && v<.997 && cx>=0 && cx<=1;
  return {cx,top,feetY:y(UNIT.feet),hipY:y(UNIT.hips),chestY:y(UNIT.chest),
    feetIn:visible(y(UNIT.feet)),hipsIn:visible(y(UNIT.hips)),chestIn:visible(y(UNIT.chest)), bottom};
}
function simDraw() {
  const s=S.sim, W=simcv.width,H=simcv.height, P=S.P;
  const frame=[s.key,W,H,P.cx,P.top,P.bottom,s.roll].join(':');
  if(S.simFrame !== frame) {
    paintFrame(sctx,s.photo,W,H,s.anchors,P.cx,P.top,P.bottom,s.roll);
    S.simFrame=frame;
    $('#simRead').textContent=`사진 연습 · ${fmtZ(S.zoom)} · 거리 ${s.d.toFixed(1)}m · 높이 ${s.h.toFixed(2)}m · 기울기 ${Math.round(s.pitch)}° · 수평 ${Math.round(s.roll)}°`;
  }
}
function simStart() {
  S.zoom=S.autoMode?1:S.zoomWant??S.shot.zoom;markZoom();
  if(S.autoMode) {
    if(!A.simScene) A.simScene=SCENES[Math.floor(Math.random()*SCENES.length)];
    practiceHome(A.simScene,SHOTS[A.simScene.shots[0]]);
  } else practiceHome(S.scene,S.shot);
}
// 한 번 누를 때 움직이는 양: 거리는 4%, 방향·기울기는 지금 화각의 5%라서 어느 배율에서도 맞출 자리를 건너뛰지 않아요
const simStepA = () => halfFov() / DEG * .05;
const SIM_ACT = {
  back: s => s.d *= 1.04, fwd: s => s.d /= 1.04, yl: s => s.yaw -= simStepA(), yr: s => s.yaw += simStepA(),
  rl: s => s.roll -= 1, rr: s => s.roll += 1, hd: s => s.h -= .05, hu: s => s.h += .05,
  pd: s => s.pitch += simStepA(), pu: s => s.pitch -= simStepA(),
};
function simAct(a) {
  if (!S.sim) return;
  if (a === 'reset') {
    if(S.sim.failed) {practiceHome(S.sim.sc,S.sim.m);return;}
    S.sim={...S.simHome};S.zoom=S.sim.baseZoom;markZoom();S.simFrame='';S.thirdsSide=S.sim.T.cx;resetGuide();return;
  }
  if (a === 'scene') {   // 자동 모드 연습용: 샘플 장면 바꾸기
    const i = SCENES.indexOf(A.simScene);
    A.simScene = SCENES[(i + 1) % SCENES.length];
    autoRelook();
    toast(`연습 사진: ${A.simScene.name}`); return;
  }
  SIM_ACT[a]?.(S.sim);
  for (const [k, [lo, hi]] of Object.entries(SIM_LIM)) S.sim[k] = Math.min(hi, Math.max(lo, S.sim[k]));
}
if (SIM) {
  document.body.classList.add('sim');
  $('.modeLink').href = './'; $('.modeLink').textContent = '실제 촬영으로';
  $('.hero > span:not(.eyebrow)').innerHTML = '실사풍 예시 사진으로<br>구도를 연습해 보세요.';
  $('#startBtn').textContent = '연습 시작';
  $('#flip').setAttribute('aria-label', '연습 도구 접기'); $('#flip').setAttribute('aria-expanded', 'true');
  $('#flip').innerHTML = sv('<path d="m5 9 7 7 7-7"/>', 2);
  let rep = null;
  const stop = () => { clearTimeout(rep); clearInterval(rep); rep = null; document.querySelectorAll('#simPad .hold').forEach(b => b.classList.remove('hold')); };
  $('#simPad').addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.preventDefault(); stop(); b.classList.add('hold');
    const a = b.dataset.a; simAct(a);
    if (a !== 'reset' && a !== 'scene') rep = setTimeout(() => { rep = setInterval(() => simAct(a), 90); }, 330);
  });
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  $('#simPad').addEventListener('contextmenu', e => e.preventDefault());
  // 화면 끌기: 좌우로 끌면 폰 방향, 위아래로 끌면 폰 기울기(장면을 끄는 느낌)
  let drag = null;
  vf.addEventListener('pointerdown', e => { if (e.target.closest('button') || !S.sim || A.on) return; drag = { x: e.clientX, y: e.clientY }; vf.setPointerCapture?.(e.pointerId); });
  vf.addEventListener('pointermove', e => {
    if (!drag || !S.sim) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
    S.sim.yaw -= dx / S.cw * 30; S.sim.pitch -= dy / S.ch * 28; simAct('');
  });
  vf.addEventListener('pointerup', () => { drag = null; });
}

// ───────── 자동: 장면과 딸을 보고 컷 고르기 ─────────
// 장면은 ① 사물 인식 모델(ImageNet 1000가지, 딸이 있는 자리는 가림)과 ② 색 분포(하늘·물·모래·풀·노란 잎·어두움)로 점수를 내고,
// 컷은 장면 점수와 "지금 딸의 크기·위치가 그 컷의 흰 실루엣과 얼마나 가까운지"를 합쳐 순서를 매긴다.
const CLS_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite';
const LABEL_SCENE = {
  beach: ['seashore', 'sandbar', 'lakeside', 'breakwater', 'pier', 'dock', 'boathouse', 'canoe', 'speedboat', 'catamaran', 'lifeboat', 'yawl', 'schooner', 'paddle', 'wreck'],
  mountain: ['alp', 'volcano', 'valley', 'cliff', 'promontory', 'mountain tent', 'geyser'],
  park: ['park bench', 'picket fence', 'worm fence', 'stone wall', 'swing', 'maze', 'hay'],
  flower: ['daisy', "lady's slipper", 'rapeseed', 'greenhouse', 'pot', 'hip', 'cardoon', 'vase', 'bee'],
  street: ['traffic light', 'street sign', 'cab', 'trolleybus', 'parking meter', 'manhole cover', 'moped', 'motor scooter', 'barbershop', 'cinema', 'mailbox', 'limousine', 'police van'],
  subway: ['passenger car', 'electric locomotive', 'bullet train', 'streetcar', 'pay-phone', 'turnstile', 'steam locomotive'],
  vending: ['vending machine', 'slot'],
  conv: ['grocery store', 'confectionery', 'refrigerator', 'shopping cart', 'shopping basket', 'pop bottle', 'water bottle', 'carton', 'packet'],
  crossing: ['freight car', 'umbrella', 'traffic light'],
  shop: ['bookshop', 'toyshop', 'library', 'bookcase', 'tobacco shop', 'shoe shop', 'comic book', 'book jacket'],
  cafe: ['restaurant', 'coffee mug', 'espresso', 'cup', 'dining table', 'coffeepot', 'espresso maker', 'bakery', 'menu', 'plate', 'teapot', 'eggnog', 'trifle', 'ice cream'],
  hanok: ['palace', 'monastery', 'church', 'bell cote', 'stupa', 'triumphal arch', 'dome', 'castle', 'altar', 'sliding door'],
  airport: ['airliner', 'wing', 'airship', 'warplane'],
  tree: ['acorn', 'buckeye'],
};
const DBG = /dbg/.test(location.search);
const A = { clsFail: 0, n: 0, on: false, cls: null, clsLoading: false, last: 0, sc: {}, list: [], cur: null, touched: false, why: '', want: null, wantN: 0, simScene: null };
const acv = document.createElement('canvas'); acv.width = 168; acv.height = 224;
const actx = acv.getContext('2d', { willReadFrequently: true });
async function loadClassifier() {
  if (A.cls || A.clsLoading) return;
  A.clsLoading = true;
  try {
    const { FilesetResolver, ImageClassifier } = await import(`${TV}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${TV}/wasm`);
    const mk = delegate => ImageClassifier.createFromOptions(files, { canvas: document.createElement('canvas'), baseOptions: { modelAssetPath: CLS_MODEL, delegate }, runningMode: 'IMAGE', maxResults: 20, scoreThreshold: .005 });
    try { A.cls = await mk('GPU'); } catch { A.cls = await mk('CPU'); }
  } catch (e) { A.clsErr = true; }   // 못 불러오면 색 분포만으로 고름
}
// 지금 화면(카메라에서 실제로 보이는 부분, 또는 시뮬레이션 화면)을 작은 그림으로 옮기고 딸 자리를 둘레 색으로 가림
function grabFrame(B) {
  const W = acv.width, H = acv.height;
  if (SIM) actx.drawImage(simcv, 0, 0, W, H);
  else {
    const mp = coverMap();
    actx.drawImage(video, -mp.ox / mp.sc, -mp.oy / mp.sc, S.cw / mp.sc, S.ch / mp.sc, 0, 0, W, H);
  }
  let d = actx.getImageData(0, 0, W, H).data, r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  if (B) {
    const full = (UNIT.feet - HEAD_Y) * B.s, hw = 17 * B.s;
    actx.fillStyle = `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`;
    actx.fillRect((B.cx - hw) * W, (B.top - .02) * H, 2 * hw * W, (full + .04) * H);
    d = actx.getImageData(0, 0, W, H).data;
  }
  return d;
}
// 장면 색 배치 요약: 화면을 4×6칸으로 나눈 칸별 평균색 + 색상 분포(채도 높은 색 8가지, 무채색 밝기 4단계)
function sig(d) {
  const W = acv.width, H = acv.height, GX = 4, GY = 6, g = new Float32Array(GX * GY * 3), c = new Float32Array(GX * GY), h = new Float32Array(12);
  let n = 0, dark = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const k = Math.min(GY - 1, y * GY / H | 0) * GX + Math.min(GX - 1, x * GX / W | 0);
    g[k * 3] += r; g[k * 3 + 1] += gg; g[k * 3 + 2] += b; c[k]++;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0, lum = r * .3 + gg * .59 + b * .11;
    if (sat > .25 && mx > .2) {
      let hu = mx === r ? (gg - b) / (mx - mn) : mx === gg ? 2 + (b - r) / (mx - mn) : 4 + (r - gg) / (mx - mn);
      hu = (hu + 6) % 6; h[Math.min(7, hu / 6 * 8 | 0)]++;
    } else h[8 + (lum < .25 ? 0 : lum < .55 ? 1 : lum < .8 ? 2 : 3)]++;
    if (lum < .22) dark++;
    n++;
  }
  for (let k = 0; k < GX * GY; k++) for (let j = 0; j < 3; j++) g[k * 3 + j] /= Math.max(1, c[k]);
  for (let k = 0; k < 12; k++) h[k] /= n;
  return { g, h, dark: dark / n };
}
function sigDist(a, b) {
  let dg = 0, dh = 0;
  for (let i = 0; i < a.g.length; i++) dg += (a.g[i] - b.g[i]) ** 2;
  for (let i = 0; i < 12; i++) dh += Math.abs(a.h[i] - b.h[i]);
  return .6 * Math.sqrt(dg / a.g.length) / .3 + .4 * dh / 2;
}
// 장면별 기준: 각 장소 샘플 그림의 색 배치. 실제 사진은 비슷한 배치(위 하늘, 아래 모래 등)일수록 점수가 높음
const PROTO = {};
function buildProtos() {
  if (Object.keys(PROTO).length) return;
  for (const sc of SCENES) {
    const im = new Image();
    // 전체 그림과, 그 일부(가운데·아래쪽을 1.5배로 본 모습)를 함께 기준으로 둠: 카메라는 장소의 일부만 보기 때문
    im.onload = () => {
      const W = acv.width, H = acv.height;
      PROTO[sc.id] = [[0, 0, 1], [.5, .5, 1.5], [.5, .68, 1.5], [.3, .6, 1.5], [.7, .6, 1.5]].map(([fx, fy, z]) => {
        const w = W / z, h = H / z, x = Math.min(W - w, Math.max(0, fx * W - w / 2)), y = Math.min(H - h, Math.max(0, fy * H - h / 2));
        actx.clearRect(0, 0, W, H); actx.drawImage(im, x, y, w, h, 0, 0, W, H);
        return sig(actx.getImageData(0, 0, W, H).data);
      });
    };
    im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 120" width="${acv.width}" height="${acv.height}" preserveAspectRatio="xMidYMid slice">${sc.bg()}</svg>`);
  }
}
// 장면 점수: 색 배치가 닮은 정도 + 사물 인식 모델이 본 것(예: seashore → 바닷가)
function sceneScores(sg, cats) {
  const s = {};
  for (const sc of SCENES) { const P = PROTO[sc.id]; s[sc.id] = P ? Math.exp(-2.2 * Math.min(...P.map(q => sigDist(sg, q)))) : 0; }
  if (sg.dark > .45) s.night = (s.night || 0) + (sg.dark - .45);
  for (const { categoryName: nm, score: p } of cats || []) {
    const lb = (nm || '').toLowerCase();
    for (const [id, keys] of Object.entries(LABEL_SCENE)) if (keys.some(k => lb === k || lb.startsWith(k + ',') || lb.includes(k))) s[id] = (s[id] || 0) + p * 3;
  }
  return s;
}
// 컷이 지금 딸과 얼마나 맞는지(0~1): 전신 크기 비율과 좌우 위치
function shotFit(m, P) {
  if (!P) return .5;
  const B = bodyBox(P, m), T = targetOf(m, P.cx > .5 ? 2 / 3 : 1 / 3);
  const r = Math.max(.05, B.s / T.s), dx = Math.abs(B.cx - T.cx);
  let f = 1 / (1 + 1.6 * Math.abs(Math.log(r)) + 2 * dx);
  if (m.bot === 'feet' && !P.feetIn && r > 1.15) f *= .6;       // 발이 잘릴 만큼 가까우면 전신 컷은 덜 맞음
  if (m.bot !== 'feet' && P.feetIn && r < .7) f *= .8;          // 멀리 전신이 보이면 반신·클로즈업은 덜 맞음
  return f;
}
function rankShots() {
  const ent = Object.entries(A.sc).sort((a, b) => b[1] - a[1]);
  const top = ent[0] ? ent[0][1] : 0, out = new Map();
  for (const [id, v] of ent) {
    const sc = SCENES.find(x => x.id === id); if (!sc) continue;
    const sn = top > 0 ? v / top : 0;
    if (sn < .35 && out.size >= 4) continue;
    for (const sid of sc.shots) {
      const m = SHOTS[sid], fit = shotFit(m, S.P), score = .62 * sn + .38 * fit;
      const old = out.get(sid);
      if (!old || old.score < score) out.set(sid, { sc, m, score, fit, sn });
    }
  }
  return [...out.values()].sort((a, b) => b.score - a.score).slice(0, 10);
}
function autoTick(t, B) {
  if (!A.on || t - A.last < (A.cur ? 1100 : 600)) return;
  A.last = t;
  if (!A.cls && !A.clsErr) loadClassifier();
  let cats = null;
  try {
    const d = grabFrame(S.P ? bodyBox(S.P, S.shot) : null);
    const f = sig(d);
    if (A.cls) { try { cats = A.cls.classify(acv).classifications[0].categories; } catch (e) { A.clsMsg = String(e && e.message || e).slice(0, 80); if (++A.clsFail >= 3) { A.cls = null; A.clsErr = true; } } }
    const now = sceneScores(f, cats);
    // 연습은 이미 장소가 알려진 사진이다. 촬영 모드의 장면 인식에는 이 값을 사용하지 않는다.
    if (SIM && A.simScene) now[A.simScene.id] = Math.max(1.1,...Object.values(now))*1.75;
    if (DBG) A.feat = Object.fromEntries(SCENES.map(z => [z.id, PROTO[z.id] ? 1 - Math.min(...PROTO[z.id].map(q => sigDist(f, q))) : 0]).sort((x, y) => y[1] - x[1]).slice(0, 4));
    const w = A.cur ? .15 : .45;   // 컷을 고른 뒤에는 배율이 바뀌어 배경이 덜 보이므로 장면 판단을 천천히 바꿈
    for (const k of Object.keys(now)) A.sc[k] = A.sc[k] == null ? now[k] : A.sc[k] * (1 - w) + now[k] * w;
    A.cats = cats; A.n++;
  } catch (e) { return; }
  // 컷 목록은 고른 순간에 고정해 둠. 배율이 바뀌면 순위가 흔들려 좌우로 넘길 때 순서가 뒤섞이기 때문
  const fresh = rankShots();
  if (!fresh.length) return;
  const best = fresh[0];
  if (!A.cur) { A.list = fresh; if (A.n >= 3 && ((Object.keys(PROTO).length === SCENES.length && (A.cls || A.clsErr)) || A.n >= 8)) applyAuto(best, 'first'); return; }
  // 아빠가 맞추기 시작했거나 직접 넘긴 뒤에는 바꾸지 않음. 그 전에는 2번 연속 1등이 바뀌면 바꿈
  const busy = A.touched || (S.ev && S.ev.cue && S.ev.cue.st >= 1 && S.ev.cue.k !== 'find');
  if (busy || best.m === A.cur.m) { A.want = null; A.wantN = 0; markAuto(); return; }
  if (A.want === best.m) A.wantN++; else { A.want = best.m; A.wantN = 1; }
  if (A.wantN >= 2) { A.list = fresh; applyAuto(best, 'auto'); } else markAuto();
}
function applyAuto(e, how) {
  A.cur = e; A.want = null; A.wantN = 0;
  S.scene = e.sc; S.shot = e.m;
  $('#chipA').textContent = `자동 · ${e.sc.name} · ${e.m.name}`;
  $('#chipB').textContent = e.m.key;
  explainLevel(e.m);
  resetGuide();
  S.zoomWant = e.m.zoom;
  if (SIM) { S.zoom=e.m.zoom; markZoom(); practiceHome(e.sc,e.m); } else applyWantedZoom();
  markAuto(how);
}
function markAuto(how) {
  const el = $('#autoBar'); if (!el || !A.cur) return;
  const i = A.list.findIndex(x => x.m === A.cur.m), n = A.list.length;
  $('#abName').textContent = `${A.cur.sc.name} · ${A.cur.m.name}`;
  $('#abSub').textContent = `${i >= 0 ? i + 1 : 1}/${Math.max(n, 1)} · ${A.touched ? '직접 고름 · 누르면 다시 추천' : '자동 추천 · 좌우로 밀어 바꾸기'}`;
  if (how) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); if (how !== 'first') buzz(15); }
}
function swipeAuto(dir) {
  if (!A.on || !A.list.length) return;
  let i = A.list.findIndex(x => x.m === (A.cur && A.cur.m));
  i = ((i < 0 ? 0 : i) + dir + A.list.length) % A.list.length;
  A.touched = true; applyAuto(A.list[i], 'swipe');
}
// 처음부터 다시 보기: 1배로 돌아가 장면을 새로 봄
function autoRelook() {
  A.cur = null; A.list = []; A.sc = {}; A.touched = false; A.last = 0; A.n = 0; A.want = null; A.wantN = 0;
  if (SIM) { S.zoom = 1; markZoom(); if(A.simScene && (S.sim?.sc!==A.simScene || S.sim?.m.id!==A.simScene.shots[0] || S.sim?.baseZoom!==1)) practiceHome(A.simScene, SHOTS[A.simScene.shots[0]]); } else { S.zoomWant = 1; if (S.screen === 'shoot') applyWantedZoom(); }
  if ($('#abName')) { $('#abName').textContent = '장면 보는 중'; $('#abSub').textContent = '딸과 배경을 함께 비춰 주세요'; }
}
function autoStart() {
  A.on = true; buildProtos(); autoRelook();
  document.body.classList.add('auto');
  $('#chipA').textContent = '자동 · 장면 보는 중'; $('#chipB').textContent = '딸과 배경을 함께 비춰 주세요';
  loadClassifier();
}
function autoStop() { A.on = false; document.body.classList.remove('auto'); }
$('#abPrev').onclick = e => { e.stopPropagation(); swipeAuto(-1); };
$('#abNext').onclick = e => { e.stopPropagation(); swipeAuto(1); };
$('#abMid').onclick = e => { e.stopPropagation(); if (!A.on) return; autoRelook(); $('#chipA').textContent = '자동 · 장면 보는 중'; $('#chipB').textContent = '딸과 배경을 함께 비춰 주세요'; toast('1배로 돌아가 지금 장면을 다시 봐요'); };
// 뷰파인더를 좌우로 빠르게 밀면 다음·이전 컷
{
  let sw = null;
  vf.addEventListener('pointerdown', e => { if (!A.on || e.target.closest('button')) return; sw = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  vf.addEventListener('pointerup', e => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = performance.now() - sw.t; sw = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy) && dt < 700) swipeAuto(dx < 0 ? 1 : -1);
  });
  vf.addEventListener('pointercancel', () => { sw = null; });
}

// 확인용: ?sim&dbg&sweep 이면 샘플 장면 15개를 차례로 보며 판단 결과를 화면 아래에 적음
async function autoSweep() {
  const out = document.createElement('pre'); out.id = 'dbgOut';
  out.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:60vh;overflow:auto;background:#000c;color:#fff;font-size:10px;margin:0;padding:6px;z-index:99;white-space:pre-wrap';
  document.body.appendChild(out);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  while (!A.cls && !A.clsErr) await wait(300);
  for (const sc of SCENES) {
    A.simScene = sc; autoRelook();
    await wait(2600);
    const top = Object.entries(A.sc).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([id, v]) => id + ' ' + Math.round(v * 100)).join(',');
    out.textContent += `${sc.id === (A.cur && A.cur.sc.id) ? 'OK ' : 'XX '}${sc.id} → ${A.cur ? A.cur.sc.id + '/' + A.cur.m.id : '-'} | ${top}\n  ${Object.entries(A.feat || {}).map(([k, v]) => k + Math.round(v * 100)).join(' ')}\n  ${(A.cats || []).slice(0, 5).map(c => c.categoryName + ' ' + Math.round(c.score * 100)).join(', ')}${A.clsMsg ? ' ERR ' + A.clsMsg : ''}\n`;
  }
  out.textContent += 'webgl2 ' + !!document.createElement('canvas').getContext('webgl2') + ' webgl ' + !!document.createElement('canvas').getContext('webgl') + '\ndone';
}

// ───────── 시작 ─────────
go('sScene');
// 확인용: 주소 끝에 #preview(딸이 작게) 또는 #preview-big(딸이 크게)을 붙이면 카메라 없이 촬영 화면을 미리 봄
if (location.hash.startsWith('#preview')) {
  S.preview = true;
  const big = location.hash === '#preview-big';
  const P = big ? { top: .02, hipY: .62, feetY: 1.12, chestY: .27, cx: .45, feetIn: false, hipsIn: true, chestIn: true }
                : { top: .30, hipY: .55, feetY: .78, chestY: .40, cx: .62, feetIn: true, hipsIn: true, chestIn: true };
  const sc = SCENES.find(s => s.shots.includes(S.shot.id)) || S.scene; S.scene = sc;
  enterShoot();
  vf.style.backgroundImage = svgUrl(sceneCard({ ...sc, fg: '' }).replace(/<g transform[\s\S]*?<\/g>/, ''));
  // #preview-ok: 딸이 실루엣에 딱 맞은 상태, #preview-sheet: 찍은 뒤 사진 확인 화면
  const fit = location.hash === '#preview-ok' || location.hash === '#preview-sheet';
  const upd = () => {
    if (fit) { const T = targetBox(S.shot, null); S.fakeB = { top: T.top, s: T.s, bottom: T.mb, cx: T.cx, visible: true }; }
    else S.fakeB = bodyBox(P, S.shot);
  };
  upd(); setInterval(upd, 500);
  if (location.hash === '#preview-sheet') setTimeout(() => {
    const w = Math.round(S.cw * 2), h = Math.round(S.ch * 2), c = document.createElement('canvas'); c.width = w; c.height = h;
    const im = new Image();
    im.onload = () => {
      c.getContext('2d').drawImage(im, 0, 0, w, h);
      c.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        S.shots.unshift({ blob, url, name: 'preview.jpg', score: S.ev ? S.ev.score : 90, mode: `${S.scene.name} · ${S.shot.name}`, w, h });
        const th = $('#thumb'); th.style.backgroundImage = `url(${url})`; th.classList.add('has'); $('#cnt').textContent = S.shots.length;
        openSheet(0);
      }, 'image/jpeg', .9);
    };
    im.src = 'data:image/svg+xml,' + encodeURIComponent(sceneCard(sc).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" `));
  }, 1500);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
