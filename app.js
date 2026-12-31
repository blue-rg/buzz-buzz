/* 딩동버저 — 판정은 교사 브라우저가 하고, 학생과는 Firebase Realtime Database로 주고받습니다.
 * rooms/{코드}/host·info : 방 주인과 입장 안내     (교사만 씀)
 * rooms/{코드}/views/{uid}: 학생별 화면 상태       (교사가 쓰고 그 학생만 읽음)
 * rooms/{코드}/in/{uid}   : 입장·버저·복귀 신호    (그 학생만 씀)
 * rooms/{코드}/on/{uid}   : 접속 표시              (끊기면 서버가 지움) */
import * as F from './lib/firebase.js';
import { firebaseConfig } from './firebase-config.js';
const EMU = ['127.0.0.1', 'localhost'].includes(location.hostname) && new URLSearchParams(location.search).has('emu');
const CONF = EMU ? { apiKey: 'demo', projectId: 'demo-buzzer', databaseURL: 'http://127.0.0.1:9000?ns=demo-buzzer-default-rtdb' } : firebaseConfig;
const configured = !!(CONF.apiKey && CONF.databaseURL);
let db, uid, offset = 0;
async function login() {
  if (!configured) throw Object.assign(new Error(), { code: 'no-config' });
  if (uid) return;
  const app = F.initializeApp(CONF), auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.inMemoryPersistence] });
  if (EMU) F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  db = F.getDatabase(app); if (EMU) F.connectDatabaseEmulator(db, '127.0.0.1', 9000);
  await auth.authStateReady(); uid = (auth.currentUser || (await F.signInAnonymously(auth)).user).uid;
  F.onValue(F.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() || 0 });
}
const now = () => Date.now() + offset;            // 서버 기준 시각
const at = p => F.ref(db, p);
const whyErr = e => (console.warn('[딩동버저]', e?.code || '', e?.message || e), e?.code === 'no-config' ? 'config' : /operation-not-allowed|admin-restricted|configuration-not-found/.test(e?.code) ? 'auth' : /api-key/.test(e?.code) ? 'key' : 'net');
const MAX_PLAYERS = 60, MAX_Q = 100;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, n);
const load = (st, k, d) => { try { return JSON.parse(st().getItem(k)) ?? d } catch { return d } };
const save = (st, k, v) => { try { st().setItem(k, JSON.stringify(v)) } catch {} };
const LS = () => localStorage, SS = () => sessionStorage;
const set = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h } };
const pad = n => String(n).padStart(2, '0');

/* ---------- 그림 ---------- */
const P = {
  screen: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>', cup: '<path d="M7 3h10v7a5 5 0 0 1-10 0zM7 5H3c0 4 2 5 4 5M17 5h4c0 4-2 5-4 5M12 15v4M8 21h8"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v4M5 13h4M15 12h.1M18 14h.1"/>', pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="12" width="7" height="5"/>',
  note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', vol: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', gear: '<circle cx="12" cy="12" r="3.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17h.1"/>', pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 4H4v12"/>', hand: '<path d="M7 12V6a1.500 1.500 0 0 1 3 0v5V4a1.500 1.500 0 0 1 3 0v7V5a1.500 1.500 0 0 1 3 0v7-4a1.500 1.500 0 0 1 3 0v7a7 7 0 0 1-13 3l-3-5a1.500 1.500 0 0 1 3-1z"/>',
  x: '<path d="M5 5l14 14M19 5L5 19"/>', leaf: '<path d="M4 20c0-10 6-15 16-16 0 10-5 16-13 14M4 20l9-9"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
// 버저 그림: off(불 꺼짐) · on(불 켜짐) · down(눌림, 학생 화면)
const INK = '#4a2545', ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 6.2832, i)).join('');
const star = (x, y, k, c = '#fff') => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-14Q2-2 14 0 2 2 0 14-2 2-14 0-2-2 0-14z" fill="${c}"/>`;
const ding = '<g stroke-width="6"><path d="M-11 27a11 10 0 0 0 22 0z" fill="#fff"/><path d="M0-38c-20 0-27 15-27 32 0 14-3 19-9 25-3 4-1 8 4 8h64c5 0 7-4 4-8-6-6-9-11-9-25 0-17-7-32-27-32z" fill="#ffe45c"/><circle cy="-40" r="6" fill="#ffe45c"/><path d="M-14-8q1-11 8-15" fill="none" stroke="#fff"/></g>';
const bulbs = (m, n, cx, cy, rx, ry, k) => ring(n, (a, i) => `<circle cx="${(cx + rx * Math.cos(a)).toFixed(1)}" cy="${(cy + ry * Math.sin(a)).toFixed(1)}" r="${k}" fill="${m === 'off' ? '#fff3d6' : i % 2 ? '#fff' : '#ffe45c'}" stroke-width="3"/>`);
const buzzer = (m = 'on') => `<svg class="buz ${m}" viewBox="0 0 300 235" aria-hidden="true"><ellipse cx="150" cy="217" rx="128" ry="14" fill="#0a265526"/><g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"><path d="M18 150c0-14 264-14 264 0v28c0 26-60 41-132 41S18 204 18 178z" fill="#4fb8f0"/><path d="M24 186c10 17 62 27 126 27s116-10 126-27" fill="none" stroke="#2f93d1" stroke-width="7"/><ellipse cx="150" cy="150" rx="132" ry="42" fill="#8fdcff"/>${bulbs(m, 16, 150, 152, 122, 36, 6)}<ellipse cx="150" cy="145" rx="109" ry="30" fill="#ffc93c"/><g class="cap"><path d="M52 138v-18C52 70 92 42 150 42s98 28 98 78v18c0 15-44 26-98 26s-98-11-98-26z" fill="#ff5b62"/><path d="M55 131c10 14 47 22 95 22s85-8 95-22v7c0 13-42 23-95 23s-95-10-95-23z" fill="#dd3a4c" stroke="none"/><path d="M76 102q9-27 40-37" fill="none" stroke="#fff" stroke-width="13" opacity=".85"/><path d="M71 121v2" fill="none" stroke="#fff" stroke-width="12" opacity=".85"/><g transform="translate(152 102) scale(.88)">${ding}</g></g></g>${m === 'off' ? '' : `<g class="tw">${star(40, 58, 1.2, '#ffe45c')}${star(262, 46, 1.5)}${star(250, 96, .8, '#ffe45c')}</g>`}</svg>`;
const topBuzzer = m => `<svg viewBox="0 0 300 300" aria-hidden="true"><g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"><circle cx="150" cy="158" r="136" fill="#2f93d1"/><circle cx="150" cy="146" r="136" fill="#8fdcff"/>${bulbs(m, 16, 150, 146, 118, 118, 9)}<circle cx="150" cy="148" r="99" fill="#ffc93c"/><g ${m === 'down' ? 'transform="translate(9 9) scale(.94)"' : ''}><g class="cap">${m === 'down' ? '' : '<circle cx="150" cy="156" r="86" fill="#dd3a4c"/>'}<circle cx="150" cy="${m === 'down' ? 146 : 138}" r="86" fill="#ff5b62"/><path d="M87 118q10-33 42-42" fill="none" stroke="#fff" stroke-width="15" opacity=".85"/><path d="M84 142v3" fill="none" stroke="#fff" stroke-width="15" opacity=".85"/><g transform="translate(150 ${m === 'down' ? 150 : 142}) scale(1.2)">${ding}</g></g></g></g>${m === 'off' ? '' : `<g class="tw">${star(34, 34, 1.5, '#ffe45c')}${star(270, 40, 1.8)}${star(276, 262, 1.2, '#ffe45c')}</g>`}</svg>`;
const mascot = `<svg class="mas" viewBox="0 0 220 250" aria-hidden="true"><ellipse cx="110" cy="234" rx="86" ry="13" fill="#0a265533"/><g stroke="#8a4b00" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M84 214v14M136 214v14" fill="none"/><path d="M44 140C16 126 14 96 22 84c14 6 26 22 32 36z" fill="#ffb92e"/><path d="M176 140c30 2 38 26 34 40-16 0-30-8-38-20z" fill="#ffb92e"/><path d="M110 40c-50 0-72 42-72 94 0 54 28 82 72 82s72-28 72-82c0-52-22-94-72-94z" fill="#ffd84a"/><path d="M110 40c-14-8-16-26-4-34 0 10 6 12 10 6 8 10 6 22-6 28z" fill="#ff7a4a"/><path d="M94 122l16-10 16 10-16 14z" fill="#ff8a3c"/></g><circle cx="80" cy="104" r="8" fill="#1b2145"/><circle cx="140" cy="104" r="8" fill="#1b2145"/><circle cx="83" cy="101" r="2.500" fill="#fff"/><circle cx="143" cy="101" r="2.500" fill="#fff"/><circle cx="64" cy="124" r="10" fill="#ff9d8a" opacity=".7"/><circle cx="156" cy="124" r="10" fill="#ff9d8a" opacity=".7"/><ellipse cx="110" cy="180" rx="40" ry="28" fill="#fff3c4"/></svg>`;
const logo = `<div class="logo">${buzzer().replace('class="buz on"', '')}딩동버저</div>`;
const confetti = () => `<div class="cf">${Array.from({ length: 44 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#ff5a3c', '#ffd43b', '#4b4fe0', '#fff'][i % 4]};animation-delay:${(i * 7 % 20) / 10}s"></i>`).join('')}</div>`;

/* ---------- 소리(모두 합성음) ---------- */
let ac, sfxOn = true, vol = .6;
const actx = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac } catch { return null } };
function tone(f, at = 0, d = .15, type = 'triangle', g = .3) {
  const a = actx(); if (!a) return; const o = a.createOscillator(), v = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g * vol, t); v.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(v).connect(a.destination); o.start(t); o.stop(t + d);
}
const FX = { tick: [[660, 0, .1]], open: [[523, 0, .12], [784, .1, .25]], buzz: [[880, 0, .15], [698, .16, .35]], ok: [[523, 0, .13], [659, .12, .13], [784, .24, .13], [1047, .36, .5]], no: [[220, 0, .2], [165, .18, .4]], end: [[440, 0, .15], [440, .2, .15], [330, .4, .4]], click: [[1200, 0, .04]], drop: [[500, 0, .08], [900, .06, .12]] };
const fx = n => sfxOn && FX[n]?.forEach(a => tone(...a));
let bgmId, bgmStep = 0;
function bgm(on) { clearInterval(bgmId); if (on) bgmId = setInterval(() => { if (S.phase === 'answering' || document.hidden) return; const m = [392, 0, 523, 0, 659, 523, 587, 0, 440, 0, 587, 0, 523, 440, 392, 0], f = m[bgmStep++ % 16]; if (f) tone(f, 0, .2, 'sine', .1); if (bgmStep % 4 === 1) tone([131, 165, 147, 98][(bgmStep >> 2) % 4], 0, .4, 'triangle', .13) }, 230) }
function speak(t) { if (!sfxOn || !S.cfg.tts || !window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; speechSynthesis.cancel(); speechSynthesis.speak(u) }

/* ---------- 글꼴 ---------- 구글 글꼴에 있는 이름이면 아래 목록에 한 줄을 더해 늘릴 수 있습니다. */
const FONTS = {
  jua: ['Jua', '주아'], dohyeon: ['Do Hyeon', '도현'], gaegu: ['Gaegu', '개구쟁이', ':wght@700'], gamja: ['Gamja Flower', '감자꽃'],
  single: ['Single Day', '싱글데이'], sun: ['Sunflower', '해바라기', ':wght@700'], gowun: ['Gowun Dodum', '고운돋움'], noto: ['Noto Sans KR', '본고딕', ':wght@400..900']
};
let myFont = null;                                // {name, buf}: 선생님이 넣은 글꼴 파일(이 브라우저에만 보관)
const fontLink = (d, k) => { if (d.getElementById('font-' + k)) return; const l = d.createElement('link'); l.id = 'font-' + k; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${FONTS[k][0].replaceAll(' ', '+')}${FONTS[k][2] || ''}&display=swap`; d.head.append(l) };
function applyFont(k, d = document) {
  const st = d.documentElement.style, own = k === 'file' && myFont, f = own ? 'DD My Font' : Object.hasOwn(FONTS, k) ? FONTS[k][0] : '';
  if (d._font === k + (own ? myFont.name : '')) return; d._font = k + (own ? myFont.name : '');
  if (own) new d.defaultView.FontFace('DD My Font', myFont.buf.slice(0)).load().then(x => { [...d.fonts].filter(y => y.family.replace(/"/g, '') === 'DD My Font').forEach(y => d.fonts.delete(y)); d.fonts.add(x) }).catch(() => {});
  else if (f) fontLink(d, k);
  for (const v of ['--pop', '--txt']) f ? st.setProperty(v, `"${f}","Pretendard Variable","Malgun Gothic",sans-serif`) : st.removeProperty(v);
}
const idb = (mode, fn) => new Promise((ok, no) => { const q = indexedDB.open('dingdong-font', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = () => no(q.error); q.onsuccess = () => { const t = q.result.transaction('f', mode), x = fn(t.objectStore('f')); t.oncomplete = () => { q.result.close(); ok(x.result) }; t.onerror = t.onabort = () => { q.result.close(); no(t.error) } } });
async function pickFont(file) {
  if (!file) return; if (file.size > 20e6) return toast('글꼴 파일이 너무 커요. 20MB 이하 파일을 골라 주세요.');
  const buf = await file.arrayBuffer(); try { await new FontFace('DD Test', buf.slice(0)).load() } catch { return toast('읽을 수 없는 글꼴이에요. ttf, otf, woff, woff2 파일을 골라 주세요.') }
  myFont = { name: clean(file.name, 60), buf }; S.cfg.font = 'file'; save(LS, 'dd-cfg', S.cfg);
  let kept = true; try { await idb('readwrite', o => o.put(myFont, 'my')) } catch { kept = false }
  sync(); sendHello(); redraw(); toast(kept ? '글꼴을 바꾸었어요.' : '글꼴을 바꾸었어요. 이 브라우저에는 저장되지 않아 새로고침하면 다시 골라야 해요.');
}

const params = new URLSearchParams(location.search);
const NICK = [['번개', '구름', '별빛', '초록', '용감한', '느긋한', '반짝', '씩씩한'], ['토끼', '고래', '펭귄', '여우', '수달', '판다', '부엉이', '다람쥐']];
const nick = () => NICK.map(a => a[Math.random() * a.length | 0]).join('');

/* =====================  교사  ===================== */
const defCfg = { mode: 'each', teamsOn: false, pick: 'student', order: 'fair', count: 3, speech: 0, points: 1, minus: 0, tts: false, tone: 'click', celebrate: true, scrQr: true, rank: 'team', font: '' };
const newRoom = () => ({ code: String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), qn: 1, round: 1, phase: 'idle', order: [], players: {}, teams: Array.from({ length: 4 }, (_, i) => ({ name: `${i + 1}모둠`, score: 0, talks: 0 })), cfg: { ...defCfg, ...load(LS, 'dd-cfg', {}) }, quizOn: false, qi: 0, prompt: '', answer: '', hint: '', showHint: false, reveal: false, tEnd: 0, openAt: 0 });
let S = null, quiz = load(LS, 'dd-quiz', []), undo = null, net = 'wait', why = 'net', online = new Set(), sentViews = {}, seen = {}, subs = [], wins = [], hideAns = true, timer, view = null, bots = [];
if (!Array.isArray(quiz)) quiz = [];
const keyOf = p => S.cfg.mode === 'team' ? 't' + p.team : p.id;
const unit = e => e.key[0] === 't' && S.cfg.mode === 'team' ? S.teams[e.key.slice(1)] : S.players[e.pid];
const cur = () => S.order.find(e => e.st === 'cur');
const hasTeams = () => S.cfg.teamsOn || S.cfg.mode === 'team';

function startTeacher() {
  const old = load(SS, 'dd-room', null); S = old?.code ? { ...newRoom(), ...old } : newRoom();
  S.cfg = { ...defCfg, ...S.cfg }; if (S.quizOn && S.quiz) quiz = S.quiz; else S.arcade = false;
  Object.values(S.players).forEach(p => { p.on = false; if (p.bot) delete S.players[p.id] });
  S.order = S.order.filter(e => S.players[e.pid]);
  if (S.phase === 'count') S.phase = 'idle';
  if (S.phase === 'open' && S.order.some(e => e.st === 'wait')) callNext();
  if (S.phase === 'answering' && !cur()) S.phase = 'idle';
  document.body.insertAdjacentHTML('afterbegin', `<div id="teacher"><div class="bar">${logo}
  <button class="btn m" data-a="screen">${ic('screen')}교실 화면</button><button class="btn" style="background:#fff0b5" data-a="scores">${ic('cup')}종합 점수</button><button class="btn y" data-a="arcade">${ic('game')}오락실</button><button class="btn p" data-a="pip">${ic('pip')}PPT 팝업</button>
  <button class="btn m tog" id="bgm" data-a="bgm" aria-pressed="false" aria-label="배경음악">${ic('note')}<span>꺼짐</span></button><button class="btn m tog" id="sfx" data-a="sfx" aria-pressed="true" aria-label="효과음과 음성">${ic('vol')}<span>켜짐</span></button>
  <button class="ic wide" data-a="full" aria-label="전체 화면">${ic('full')}</button><button class="ic" data-a="settings" aria-label="진행 설정">${ic('gear')}</button><button class="ic" data-a="help" aria-label="사용법">${ic('help')}</button></div>
  <div class="note" id="note" hidden></div>
  <div class="main"><div class="left"><div style="position:relative"><div id="stage" style="height:100%"></div><div class="tools2"><button class="btn y sm" data-a="quiz">${ic('pen')}직접 출제</button><button class="btn sm" data-a="settings">${ic('mic')}발표 설정</button></div></div>
  <div class="ans"><label for="ans">교사용 정답</label><input id="ans" maxlength="45" autocomplete="off" placeholder="정답 입력 (선택)"><input id="hint" maxlength="50" autocomplete="off" placeholder="힌트 (선택)" aria-label="힌트"><button class="btn sm" data-a="hint" id="hb">힌트 공개</button><button class="btn y sm" data-a="reveal" id="rev">정답만 공개</button><button class="btn sm" data-a="hide" id="hide">보이기</button><p class="priv" id="priv" hidden></p></div>
  <div class="ctl" id="ctl"></div></div>
  <div class="right"><div class="card"><h2>학생 입장<button class="ic" data-a="bigqr" aria-label="QR 크게 보기">${ic('full')}</button></h2><div id="qr"></div><div class="two"><button data-a="players">참여 학생 <b id="cnt">0명</b></button><button data-a="teams">모둠 설정 ›</button></div><button class="scr" data-a="scrQr" id="scr"></button></div>
  <div class="card rank" id="rank"></div>
  <div class="card"><h2>발표 순서 <span class="n" id="on">0</span></h2><div id="order"></div></div></div></div></div><dialog id="dlg"></dialog><div id="podium" hidden></div>`);
  $('#ans').addEventListener('input', e => { S.answer = clean(e.target.value, 45); sync() });
  $('#hint').addEventListener('input', e => { S.hint = clean(e.target.value, 50); if (!S.hint) S.showHint = false; sync() });
  document.addEventListener('click', onClick); document.addEventListener('change', onChange);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#podium').hidden) return A.closePodium();
    if (e.code !== 'Space' || e.repeat || $('#dlg').open || !$('#podium').hidden || /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) return;
    e.preventDefault(); if (S.phase === 'idle') A.open(); else if (S.phase === 'done') A.next();
  });
  $('#dlg').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close() });
  $('#dlg').addEventListener('close', () => { view = null });
  window.ddAttach = (win, name) => attach(win, name.replace('dd-', ''));
  setInterval(tick, 200);
  idb('readonly', o => o.get('my')).then(f => { if (f?.buf) { myFont = f; document._font = null; sync(); redraw() } }).catch(() => {});
  sync(); connectHost();
}

/* ---------- 연결 ---------- */
const room = (p = '') => at(`rooms/${S.code}${p}`);
async function connectHost() {
  net = 'wait'; sync();
  try { await login() } catch (e) { net = 'err'; why = whyErr(e); sync(); if (why === 'net') { uid = uid || undefined; setTimeout(() => location.reload(), 20000) } return }
  F.onValue(at('.info/connected'), s => { gen++; opening = false; if (s.val()) openRoom(); else if (net === 'on') { net = 'wait'; sync() } });
  setTimeout(() => { if (net === 'wait') { net = 'err'; why = 'net'; sync() } }, 15000);
}
let opening = false, gen = 0, nonce = 0;            // gen: 끊기면 올라가서, 응답이 오지 않는 이전 시도를 버림
async function openRoom(tries = 5) {
  if (opening || !S || S.ended) return; opening = true;
  const g = ++gen, stale = () => g !== gen || !S || S.ended;
  try {
    await F.onDisconnect(room()).remove();          // 교사가 나가면 서버가 방과 학생 이름을 지움
    if (stale()) return;
    nonce = Date.now();
    await F.update(room(), { host: uid, at: F.serverTimestamp(), info: infoNow() });
    if (stale()) return;
    sentViews = {}; net = 'on'; opening = false; listen(); sync(); // 방이 지워진 동안 구독이 취소되므로 매번 다시 구독
  } catch (e) {
    if (stale()) return;
    opening = false; console.warn('[딩동버저]', e?.message || e);
    if (/permission/i.test(e?.code + e?.message) && tries > 0) { S.code = newRoom().code; return openRoom(tries - 1) } // 이미 쓰는 코드
    net = 'err'; why = /permission/i.test(e?.code + e?.message) ? 'rules' : 'net'; sync();
  }
}
const infoNow = () => ({ ...roomInfo(), font: S.cfg.font === 'file' ? '' : S.cfg.font, s: nonce }); // s가 바뀌면 학생 기기가 다시 입장 신호를 보냄
function listen() {
  subs.forEach(f => f()); online.clear(); seen = {}; Object.values(S.players).forEach(p => { p.on = !!p.bot });
  const got = s => onIn(s.key, s.val() || {});
  subs = [
    F.onValue(room('/host'), s => { if (!s.exists() && net === 'on') openRoom() }, () => net === 'on' && openRoom()),
    F.onChildAdded(room('/in'), got), F.onChildChanged(room('/in'), got), F.onChildRemoved(room('/in'), s => { delete seen[s.key] }),
    F.onChildAdded(room('/on'), s => setOn(s.key, true)), F.onChildRemoved(room('/on'), s => setOn(s.key, false))
  ];
}
function setOn(id, v) { v ? online.add(id) : online.delete(id); if (S.players[id]) { S.players[id].on = v; sync() } }
const tell = (id, m) => { if (net !== 'on') return; delete sentViews[id]; F.set(room('/views/' + id), { ...m, n: Date.now() }).catch(() => {}) };
function onIn(id, m) {
  const o = seen[id] ??= {};
  if (m.join && m.join.t !== o.join) { o.join = m.join.t; join(id, m.join) }
  if (!S.players[id]) return;
  if (m.buzz && m.buzz.at !== o.buzz) { o.buzz = m.buzz.at; if (m.buzz.round === S.round) buzz(id, m.buzz.at) }
  if (m.back && m.back !== o.back) { o.back = m.back; if (S.players[id].rest) { S.players[id].req = true; sync() } }
}
const roomInfo = () => ({ mode: S.cfg.mode, pick: hasTeams() && (S.cfg.pick === 'student' || S.cfg.mode === 'team') ? S.teams.map(t => t.name) : [] });
function join(id, m) {
  let p = S.players[id];
  if (!p) {
    if (Object.keys(S.players).length >= MAX_PLAYERS) return tell(id, { k: 'no', msg: '방이 가득 찼어요.' });
    const team = Number.isInteger(m.team) && S.teams[m.team] && roomInfo().pick.length ? m.team : -1;
    if (S.cfg.mode === 'team' && team < 0) return tell(id, { k: 'no', msg: '모둠을 골라 주세요.' });
    let name = clean(m.name, 8); if (S.cfg.mode === 'team') name = S.teams[team].name; if (!name) return tell(id, { k: 'no', msg: '이름을 적어 주세요.' });
    if (S.cfg.mode === 'each') { const used = new Set(Object.values(S.players).map(x => x.name)), b = name; for (let i = 2; used.has(name); i++) name = b + i }
    p = S.players[id] = { id, name, team, score: 0, talks: 0 };
  }
  p.on = online.has(id); delete sentViews[id]; sync();
}
function studentView(p) {
  const e = S.order.find(x => x.key === keyOf(p)), w = S.order.filter(x => x.st === 'wait'), c = cur(), t = S.teams[p.team], tm = S.cfg.mode === 'team';
  return { k: 'view', round: S.round, qn: S.qn, phase: S.phase, count: S.cfg.count, tone: S.cfg.tone, name: tm ? t?.name : p.name, score: tm ? null : p.score, team: hasTeams() && t ? t.name : '', ts: t?.score ?? 0, st: e?.st || '', ms: e ? e.ms : -1, pos: e ? w.indexOf(e) + 1 + (c ? 1 : 0) : 0, gather: !!S.gather, cur: c ? c.name : '', prompt: S.phase === 'idle' ? '' : S.prompt, answer: S.reveal ? S.answer : '', hint: S.showHint ? S.hint : '', rest: !!p.rest, req: !!p.req };
}

/* ---------- 진행 ---------- */
function buzz(id, t = now()) {
  const p = S.players[id]; if (!p || p.rest || !['open', 'answering'].includes(S.phase)) return;
  const key = keyOf(p); if (S.order.some(e => e.key === key)) return;
  S.order.push({ key, pid: id, name: S.cfg.mode === 'team' ? S.teams[p.team]?.name : p.name, ms: Math.max(0, t - S.openAt), st: 'wait' });
  if (S.phase === 'open' && !S.gather) {
    fx('buzz');
    if (S.cfg.order === 'fair') { S.gather = true; clearTimeout(timer); timer = setTimeout(callNext, 1000) } else return callNext();
  }
  sync();
}
function callNext() {
  const first = S.gather || S.phase === 'open'; S.gather = false;
  if (first && S.cfg.order === 'fair') { const w = S.order.filter(e => e.st === 'wait').sort((a, b) => (unit(a)?.talks || 0) - (unit(b)?.talks || 0) || a.ms - b.ms); S.order = [...S.order.filter(e => e.st !== 'wait'), ...w] }
  const n = S.order.find(e => e.st === 'wait');
  if (n) callUp(n); else { S.phase = 'open'; S.tEnd = 0; sync() }
}
function callUp(e) { S.phase = 'answering'; e.st = 'cur'; S.tEnd = S.cfg.speech ? Date.now() + S.cfg.speech * 1000 : 0; S.late = false; speak(e.name); sync() }
function snap() { undo = JSON.stringify({ phase: S.phase, order: S.order, reveal: S.reveal, qn: S.qn, round: S.round, sc: Object.values(S.players).map(p => [p.id, p.score, p.talks]), tm: S.teams.map(t => [t.score, t.talks]) }) }
function resetRound() { clearTimeout(timer); S.round++; S.order = []; S.gather = false; S.reveal = false; S.phase = 'idle'; S.tEnd = 0; undo = null; bots.forEach(clearTimeout); bots = [] }
function loadQ() { const q = S.quizOn && quiz[S.qi]; S.prompt = q ? q.q : ''; S.answer = q ? q.a : ''; S.hint = q ? q.h || '' : ''; S.showHint = false; hideAns = true; $('#ans').value = S.answer; $('#hint').value = S.hint }
function giveScore(e, n) { const p = S.players[e.pid]; if (S.cfg.mode === 'team') S.teams[e.key.slice(1)].score += n; else if (p) { p.score += n; if (hasTeams() && S.teams[p.team]) S.teams[p.team].score += n } }
function openNow() {
  S.phase = 'open'; S.openAt = now(); fx('open'); sync();
  Object.values(S.players).filter(p => p.bot && !p.rest).forEach(p => bots.push(setTimeout(buzz, 500 + Math.random() * 3000, p.id)));
}
const A = {
  open() {
    if (S.phase !== 'idle') return; actx(); clearTimeout(timer);
    if (!S.cfg.count) return openNow();
    S.phase = 'count'; S.cAt = Date.now() + S.cfg.count * 1000; S.cn = S.cfg.count; fx('tick'); sync();
    timer = setTimeout(openNow, S.cfg.count * 1000);
  },
  close() { resetRound(); sync() }, again() { resetRound(); sync() },
  next() {
    if (S.quizOn && S.qi + 1 >= quiz.length) { resetRound(); S.quizOn = false; S.qn++; own(); loadQ(); sync(); return show('scores') }
    resetRound(); S.qn++; if (S.quizOn) S.qi++; loadQ(); sync();
  },
  ok() { const e = cur(); if (!e) return; snap(); e.st = 'ok'; const u = unit(e); if (u) u.talks++; giveScore(e, S.cfg.points); S.tEnd = 0; fx('ok'); if (S.cfg.celebrate) { S.phase = 'done'; S.reveal = !!S.answer; sync() } else { const k = undo; A.next(); undo = k; sync() } },
  no() { const e = cur(); if (!e) return; snap(); e.st = 'wrong'; const u = unit(e); if (u) u.talks++; if (S.cfg.minus) giveScore(e, -S.cfg.minus); fx('no'); callNext() },
  pass() { const e = cur(); if (!e) return; snap(); e.st = 'pass'; callNext() },
  undo() { if (!undo) return; const u = JSON.parse(undo); undo = null; clearTimeout(timer); S.gather = false; if (u.qn !== S.qn) { S.qn = u.qn; if (S.quizOn) S.qi--; loadQ() } Object.assign(S, { phase: u.phase, order: u.order, reveal: u.reveal, round: u.round, tEnd: 0 }); u.sc.forEach(([i, s, t]) => { if (S.players[i]) { S.players[i].score = s; S.players[i].talks = t } }); u.tm.forEach(([s, t], i) => { if (S.teams[i]) { S.teams[i].score = s; S.teams[i].talks = t } }); sync() },
  callout(b) { const e = S.order.find(x => x.key === b.dataset.k); if (!e || e.st !== 'wait' || S.phase !== 'answering') return; const c = cur(); if (c) c.st = 'wait'; callUp(e) },
  hint() { if (!S.hint) return; S.showHint = !S.showHint; if (S.showHint) fx('drop'); sync() },
  scrQr() { S.cfg.scrQr = !S.cfg.scrQr; save(LS, 'dd-cfg', S.cfg); sync(); toast(S.cfg.scrQr ? '교실 화면에 QR을 보여 줘요.' : '교실 화면에서 QR을 숨겼어요.') },
  rank(b) { S.cfg.rank = b.dataset.v; save(LS, 'dd-cfg', S.cfg); sync() },
  reveal() { if (!S.answer) return; S.reveal = !S.reveal; sync() }, hide() { hideAns = !hideAns; sync() },
  bgm(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); $('span', b).textContent = on ? '켜짐' : '꺼짐'; bgm(on) },
  sfx(b) { sfxOn = !sfxOn; b.setAttribute('aria-pressed', sfxOn); $('span', b).textContent = sfxOn ? '켜짐' : '꺼짐'; if (!sfxOn) window.speechSynthesis?.cancel(); fx('click') },
  full() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast('이 브라우저에서는 전체 화면을 쓸 수 없어요.')) },
  copy() { const t = joinUrl(); navigator.clipboard?.writeText(t).then(() => toast('학생 입장 주소를 복사했어요.'), () => toast(t)) ?? toast(t) },
  settings() { show('settings') }, help() { show('help') }, quiz() { if (S.arcade && S.quizOn) return toast('오락실 게임 중이에요. ‘오락실’에서 게임을 끝낸 뒤 열어 주세요.'); show('quiz') }, scores() { show('scores') }, arcade() { show('arcade') }, players() { show('players') }, teams() { show('teams') }, bigqr() { show('bigqr') },
  shut() { $('#dlg').close() },
  cfg(b) { const k = b.dataset.k, v = JSON.parse(b.dataset.v); if (k === 'mode' && v !== S.cfg.mode && Object.keys(S.players).length) { if (!ask(b, '참여 학생이 모두 나가요. 한 번 더 누르면 바꿔요.')) return; kickAll() } S.cfg[k] = v; if (k === 'mode' && v === 'team') S.cfg.teamsOn = true; if (k === 'mode') resetRound(); if (k === 'tone' && v) fx(v); save(LS, 'dd-cfg', S.cfg); sync(); sendHello(); redraw() },
  teamN(b) { const n = S.teams.length + +b.dataset.v; if (n < 2 || n > 10) return; if (n < S.teams.length) { if (S.cfg.mode === 'team' && Object.values(S.players).some(p => p.team >= n)) return toast('그 모둠으로 들어온 기기를 먼저 내보내 주세요.'); S.teams.pop(); Object.values(S.players).forEach(p => { if (p.team >= n) p.team = -1 }) } else S.teams.push({ name: `${n}모둠`, score: 0, talks: 0 }); sync(); sendHello(); redraw() },
  rest(b) { const p = S.players[b.dataset.id]; if (!p) return; p.rest = !p.rest; p.req = false; sync(); redraw() },
  kick(b) { if (!ask(b, '한 번 더 누르면 내보내요.')) return; kick(b.dataset.id); sync(); redraw() },
  bots() { if (S.cfg.mode === 'team') S.teams.forEach((t, i) => bot(t.name, i)); else ['연습토끼', '연습고래', '연습펭귄', '연습여우', '연습수달', '연습판다'].forEach((n, i) => bot(n, hasTeams() ? i % S.teams.length : -1)); $('#dlg').close(); toast('가상 학생이 들어왔어요. 버저를 열어 보세요.'); sync() },
  nobots() { Object.values(S.players).filter(p => p.bot).forEach(p => kick(p.id)); sync(); redraw() },
  pt(b) { const o = b.dataset.t ? S.teams[b.dataset.t] : S.players[b.dataset.id]; if (o) o.score += +b.dataset.v; sync(); redraw() },
  zero(b) { if (!ask(b, '점수가 모두 0점이 돼요. 한 번 더 누르면 지워요.')) return; Object.values(S.players).forEach(p => { p.score = 0; p.talks = 0 }); S.teams.forEach(t => { t.score = 0; t.talks = 0 }); undo = null; sync(); redraw() },
  tab(b) { view.tab = b.dataset.v; redraw() },
  addq() { if (quiz.length >= MAX_Q) return toast(`문제는 ${MAX_Q}개까지 넣을 수 있어요.`); quiz.push({ q: '', a: '', h: '' }); saveQ(); redraw(); [...document.querySelectorAll('.qz input[data-f=q]')].pop()?.focus() },
  delq(b) { quiz.splice(+b.dataset.i, 1); if (S.quizOn) { S.quizOn = false; loadQ() } saveQ(); redraw(); sync() },
  clearq(b) { if (!ask(b, '문제를 모두 지울까요? 한 번 더 누르면 지워요.')) return; quiz = []; S.quizOn = false; loadQ(); saveQ(); redraw(); sync() },
  paste() { const r = parseQ($('#bulk').value); if (!r.length) return toast('읽을 수 있는 문제가 없어요. 예: 우리나라의 수도는? 서울'); const n = Math.min(r.length, MAX_Q - quiz.length); if (n <= 0) return toast(`이미 ${MAX_Q}문제가 있어요. 지운 뒤 넣어 주세요.`); quiz.push(...r.slice(0, n)); saveQ(); redraw(); toast(n < r.length ? `${n}문제를 넣었어요. 최대 ${MAX_Q}개라 ${r.length - n}문제는 넣지 못했어요.` : `${n}문제를 넣었어요.`) },
  run() { const q = quiz.filter(x => x.q); if (!q.length) return toast('문제를 하나 이상 적어 주세요.'); quiz = q; saveQ(); startQuiz() },
  stopq() { S.quizOn = false; resetRound(); own(); loadQ(); sync(); redraw() },
  game(b) { quiz = GAMES[b.dataset.g].make(); S.arcade = true; startQuiz() },
  podium() { $('#dlg').close(); podium() }, closePodium() { $('#podium').hidden = true; $('#podium')._h = ''; $('#podium').innerHTML = '' },
  end(b) { if (!ask(b, '방과 점수가 사라져요. 한 번 더 누르면 종료해요.')) return; S.ended = true; const bye = () => { S = null; try { sessionStorage.removeItem('dd-room') } catch {} location.reload() }; if (net !== 'on') return bye(); net = 'end'; F.set(room('/info'), { end: true }).then(() => new Promise(f => setTimeout(f, 600))).then(() => F.remove(room())).catch(() => {}).then(bye) },
  screen() { openWin('교실 화면', 'full', 1280, 760) }, async pip() { openWin('딩동버저 PPT 팝업', 'mini', 420, 330, true) }
};
// 오락실 문제는 선생님이 직접 만든 문제를 덮어쓰지 않습니다.
function own() { if (S.arcade) { S.arcade = false; quiz = load(LS, 'dd-quiz', []) } }
function saveQ() { save(LS, 'dd-quiz', quiz) }
function startQuiz() { $('#dlg').close(); resetRound(); S.quizOn = true; S.qi = 0; S.qn = 1; S.quiz = quiz; loadQ(); sync() }
function kick(id) { const e = S.order.find(x => x.pid === id); if (!S.players[id]?.bot) tell(id, { k: 'kick' }); delete S.players[id]; if (e && S.cfg.mode === 'each') { const was = e.st === 'cur'; S.order = S.order.filter(x => x !== e); if (was) callNext() } }
function kickAll() { S.phase = 'idle'; S.order = []; Object.keys(S.players).forEach(kick) }
function sendHello() { if (net === 'on') F.set(room('/info'), infoNow()).catch(() => {}) }
function bot(name, team) { const id = 'bot' + name; S.players[id] ??= { id, name, team, score: 0, talks: 0, on: true, bot: true } }
let armed; function ask(b, m) { if (armed && armed.b === b.dataset.a + b.dataset.id + b.dataset.v && Date.now() - armed.t < 4000) { armed = null; return true } armed = { b: b.dataset.a + b.dataset.id + b.dataset.v, t: Date.now() }; toast(m); return false }
function toast(m) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.popover = 'manual'; t.style.cssText = 'border:0;margin:0 auto;inset:auto 0 26px;width:max-content;max-width:92vw;background:#1b2145;color:#fff;border-radius:14px;padding:12px 20px;font-weight:700'; document.body.append(t) } t.textContent = m; t.hidePopover?.(); t.showPopover?.(); clearTimeout(t._t); t._t = setTimeout(() => t.hidePopover?.(), 3500) }
function onClick(e) { const b = e.target.closest?.('[data-a]'); if (b && !b.disabled) { A[b.dataset.a]?.(b); if (b.closest('.ctl')) b.blur?.() } }
function onChange(e) {
  const t = e.target, d = t.dataset;
  if (t.id === 'fontFile') return void pickFont(t.files[0]);
  if (d.f) { quiz[d.i][d.f] = clean(t.value, { q: 85, a: 45, h: 50 }[d.f]); saveQ(); if (S.quizOn && +d.i === S.qi) { loadQ(); sync() } }
  if (d.tn) { S.teams[d.tn].name = clean(t.value, 10) || `${+d.tn + 1}모둠`; sync(); sendHello() }
  if (d.pt) { const p = S.players[d.pt]; if (p) p.team = +t.value; sync() }
}
function parseQ(s) { return s.split(/\n+/).map(l => { l = l.trim(); if (!l) return; let m = l.split(/\t|\s*\|\s*/); if (m.length < 2) m = (/^(.+?[?？])\s*(.+)$/.exec(l) || [0, l, '']).slice(1); return { q: clean(m[0], 85), a: clean(m[1], 45), h: clean(m[2], 50) } }).filter(x => x?.q && !(/^(문제|질문)$/.test(x.q) && /^(정답|답)$/.test(x.a))) }

/* ---------- 오락실: 버저로 바로 하는 문제 묶음 ---------- */
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]] } return a };
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', cho = w => [...w].map(c => { const n = c.charCodeAt(0) - 44032; return n >= 0 && n < 11172 ? CHO[n / 588 | 0] : c }).join(' ');
const WORDS = { 동물: '코끼리 다람쥐 고슴도치 기린 펭귄 호랑이 돌고래 거북이 캥거루 너구리', 음식: '떡볶이 비빔밥 김치찌개 불고기 샌드위치 잡채 김밥 볶음밥 만두 칼국수', 학교: '운동장 도서관 급식실 칠판 지우개 색연필 교과서 보건실 필통 책가방' };
const CAP = '대한민국 서울,일본 도쿄,중국 베이징,프랑스 파리,영국 런던,독일 베를린,이탈리아 로마,스페인 마드리드,이집트 카이로,캐나다 오타와,러시아 모스크바,태국 방콕,베트남 하노이,그리스 아테네,몽골 울란바토르'.split(',').map(x => x.split(' '));
const GAMES = {
  cho: { n: '초성 퀴즈', d: '초성만 보고 낱말 맞히기 · 10문제', make: () => shuffle(Object.entries(WORDS).flatMap(([k, v]) => v.split(' ').map(w => ({ q: `[${k}] ${cho(w)}`, a: w })))).slice(0, 10) },
  gu: { n: '구구단 스피드', d: '2~9단 곱셈 · 10문제', make: () => shuffle(Array.from({ length: 64 }, (_, i) => [2 + (i >> 3), 2 + i % 8])).slice(0, 10).map(([a, b]) => ({ q: `${a} × ${b} = ?`, a: String(a * b) })) },
  cal: { n: '암산 대결', d: '두 자리 수 덧셈·뺄셈 · 10문제', make: () => Array.from({ length: 10 }, () => { const a = 20 + Math.random() * 79 | 0, b = 10 + Math.random() * (a - 10) | 0; return Math.random() < .5 ? { q: `${a} + ${b} = ?`, a: String(a + b) } : { q: `${a} − ${b} = ?`, a: String(a - b) } }) },
  cap: { n: '세계 수도 퀴즈', d: '나라 이름 보고 수도 맞히기 · 10문제', make: () => shuffle(CAP).slice(0, 10).map(([a, b]) => ({ q: `${a}의 수도는?`, a: b })) }
};

/* ---------- 그리기 ---------- */
const joinUrl = () => location.origin.replace('null', 'file://') + location.pathname + '?r=' + S.code;
function qrSvg() { const q = qrcode(0, 'M'); q.addData(joinUrl()); q.make(); return q.createSvgTag({ scalable: true, margin: 2 }) }
function qrBox(copy = true) {
  const local = net === 'err' && why === 'config', off = net !== 'on';
  return `<div class="qr ${off ? 'off' : ''}">${qrSvg()}${off ? `<p>${local ? 'Firebase 설정 후<br>QR이 열려요' : net === 'err' ? '학생 연결을<br>열지 못했어요' : '방을 여는 중…'}</p>` : ''}</div><div class="code">참여 코드 <b>${S.code.slice(0, 3)} ${S.code.slice(3)}</b>${copy ? `<button class="ic" data-a="copy" aria-label="입장 주소 복사">${ic('copy')}</button>` : ''}</div>`;
}
const rankTab = () => S.cfg.mode === 'team' ? 'team' : hasTeams() ? S.cfg.rank : 'each';
function rankHtml(pick) {
  const t = rankTab(), all = board(t).filter(x => x.score > 0 && x.rank <= 5), more = all.length - 5;
  return `<h2>실시간 순위${pick && S.cfg.mode === 'each' && hasTeams() ? `<span class="pick">${[['team', '모둠'], ['each', '개인']].map(([v, n]) => `<button data-a="rank" data-v="${v}" aria-pressed="${t === v}">${n}</button>`).join('')}</span>` : ''}</h2>` +
    (all.length ? `<ol>${all.slice(0, 5).map(x => `<li class="r${x.rank}"><i>${x.rank}</i><span>${esc(x.name)}</span><b>${x.score}점</b></li>`).join('')}</ol>${more > 0 ? `<p>같은 순위 ${more}${t === 'team' ? '모둠' : '명'} 더 있어요</p>` : ''}` : '<p>첫 정답이 나오면 1~5등이 여기에 보여요</p>');
}
const sideHtml = () => `${S.cfg.scrQr ? `<div class="card sq"><h2>학생 입장</h2>${qrBox(false)}</div>` : ''}<div class="card rank">${rankHtml(false)}</div>`;
function stageHtml() {
  const c = cur(), okE = S.order.find(e => e.st === 'ok'), p = S.phase !== 'idle' && S.phase !== 'count' && S.prompt ? `<div class="prompt">${esc(S.prompt)}</div>` : '', ans = S.reveal && S.answer ? `<div class="answer">${esc(S.answer)}</div>` : '', hint = S.showHint && S.hint && !ans ? `<div class="hint">힌트 ${esc(S.hint)}</div>` : '';
  let b;
  if (S.phase === 'count') b = `<div class="num">${S.cn}</div>`;
  else if (S.phase === 'open') b = `${p}${buzzer('on')}<h1>${S.gather ? '신청 받는 중…' : '버저를 누르세요!'}</h1>${ans}`;
  else if (S.phase === 'answering' && c) b = `${p}<div class="duo">${mascot}<div><span class="pill" data-timer>${unit(c)?.score ?? 0}점</span><h1>${esc(c.name)}</h1><p>말해 주세요!</p></div></div>${ans}`;
  else if (S.phase === 'done' && okE) b = `${p}<div class="duo">${mascot}<div><span class="pill">+${S.cfg.points}점</span><h1>${esc(okE.name)}</h1><p>정답이에요!</p></div></div>${ans}`;
  else b = `${buzzer('off')}<h1>${S.quizOn ? '문제 준비 완료' : '버저 대기 중'}</h1>${ans || `<p>${S.quizOn ? '버저를 열면 문제가 나와요' : '버저를 열면 참여할 수 있어요'}</p>`}`;
  return `<div class="stage ${S.phase}"><div class="chip">문제 ${pad(S.qn)}${S.quizOn ? ` / ${pad(quiz.length)}` : ''}</div><div class="in ${p ? 'has' : ''}">${b}${hint}</div>${S.phase === 'done' ? confetti() : ''}</div>`;
}
function ctlHtml() {
  const B = (a, t, c = '', d = '') => `<button class="big ${c}" data-a="${a}" ${d}>${t}</button>`, u = undo ? B('undo', '되돌리기') : '';
  if (S.phase === 'answering') return B('ok', '정답!', 'y') + B('no', '오답 · 다음', 'r') + B('pass', '양보') + u;
  if (S.phase === 'done') return B('next', '다음 문제 <kbd>Space</kbd>', 'y') + B('again', '다시 받기') + u;
  if (S.phase === 'idle') return B('open', `${S.quizOn ? '문제 공개 · 버저 열기' : '버저 열기'} <kbd>Space</kbd>`, 'y') + (u || B('again', '다시 받기', '', 'disabled')) + B('next', '다음 문제');
  return B('close', '버저 잠그기', 'y') + B('again', '다시 받기') + (u || B('next', '다음 문제'));
}
const ST = { cur: '발표 중', wrong: '오답', pass: '양보', ok: '정답' };
function sync() {
  if (!S || S.ended) return;
  const st = stageHtml(), ct = ctlHtml(), sd = sideHtml(), ps = Object.values(S.players);
  applyFont(S.cfg.font);
  set($('#stage'), st); set($('#ctl'), ct); set($('#qr'), qrBox()); set($('#rank'), rankHtml(true)); $('#scr').textContent = `교실 화면에 QR ${S.cfg.scrQr ? '보이는 중 · 숨기기' : '숨김 · 보이기'}`;
  wins = wins.filter(w => !w.win.closed); wins.forEach(w => { try { applyFont(S.cfg.font, w.win.document); set($('#s', w.win.document), st); if (w.kind === 'mini') set($('#c', w.win.document), ct); else set($('#r', w.win.document), sd) } catch {} });
  $('#cnt').textContent = ps.filter(p => p.on).length + '명' + (ps.some(p => p.req) ? ' · 복귀 요청' : '');
  $('#on').textContent = S.order.length;
  set($('#order'), S.order.length ? `<ul class="list">${S.order.map((e, i) => `<li class="${e.st}"><i>${i + 1}</i><span>${esc(e.name)}</span>${e.st === 'wait' ? `<small>${(e.ms / 1000).toFixed(2)}초</small>${S.phase === 'answering' ? `<button class="btn sm" data-a="callout" data-k="${esc(e.key)}">부르기</button>` : ''}` : `<small>${ST[e.st]}</small>`}</li>`).join('')}</ul>` : `<div class="empty">${ic('hand')}<br>아직 응답한 학생이 없어요</div>`);
  const a = $('#ans'); a.type = hideAns && (S.quizOn || S.answer) && document.activeElement !== a ? 'password' : 'text'; if (document.activeElement !== a && a.value !== S.answer) a.value = S.answer;
  const hi = $('#hint'); hi.type = hideAns && (S.quizOn || S.hint) && document.activeElement !== hi ? 'password' : 'text'; if (document.activeElement !== hi && hi.value !== S.hint) hi.value = S.hint;
  $('#hb').disabled = !S.hint; $('#hb').textContent = S.showHint ? '힌트 숨기기' : '힌트 공개';
  $('#hide').textContent = hideAns ? '보이기' : '가리기'; $('#rev').disabled = !S.answer; $('#rev').textContent = S.reveal ? '공개 취소' : '정답만 공개';
  const pv = $('#priv'); pv.hidden = !(S.quizOn && !hideAns); pv.textContent = S.quizOn ? `지금 문제: ${S.prompt}` : '';
  const nt = $('#note'), local = false; nt.hidden = net !== 'err'; nt.textContent = local ? '' : WHY[why];
  if (net === 'on' && !opening) {
    const up = {};
    ps.forEach(p => { if (p.bot || !online.has(p.id)) return; const v = studentView(p), j = JSON.stringify(v); if (sentViews[p.id] !== j) { sentViews[p.id] = j; up[p.id] = v } });
    if (Object.keys(up).length) F.update(room('/views'), up).catch(() => { Object.keys(up).forEach(k => delete sentViews[k]) });
  }
  S.quiz = quiz; save(SS, 'dd-room', S);
  if (view && ['players', 'scores'].includes(view.name) && !/INPUT|SELECT/.test(document.activeElement?.tagName)) redraw();
}
const WHY = {
  config: 'Firebase 설정이 비어 있어요. firebase-config.js에 내 프로젝트 값을 붙여넣어 주세요. ‘오락실 › 가상 학생’ 연습은 지금도 할 수 있어요.',
  auth: 'Firebase 콘솔의 Authentication에서 ‘익명’ 로그인을 켜 주세요.', key: 'firebase-config.js의 apiKey를 다시 확인해 주세요.',
  rules: 'Realtime Database 규칙이 막고 있어요. database.rules.json 내용을 콘솔의 ‘규칙’ 탭에 붙여넣고 게시해 주세요.',
  net: 'Firebase에 연결하지 못했어요. 인터넷, databaseURL, 학교 방화벽을 확인해 주세요.'
};
function tick() {
  if (!S) return;
  if (S.phase === 'count') { const n = Math.max(1, Math.ceil((S.cAt - Date.now()) / 1000)); if (n !== S.cn) { S.cn = n; fx('tick'); const h = stageHtml(); set($('#stage'), h); wins.forEach(w => { try { set($('#s', w.win.document), h) } catch {} }) } }
  if (S.phase === 'answering' && S.tEnd) { const l = Math.max(0, Math.ceil((S.tEnd - Date.now()) / 1000)); if (!l && !S.late) { S.late = true; fx('end') } [document, ...wins.map(w => w.win.document)].forEach(d => d?.querySelectorAll('[data-timer]').forEach(x => { x.textContent = l ? `남은 시간 ${l}초` : '시간 끝!'; x.classList.toggle('late', !l) })) }
}
async function openWin(title, kind, w, h, pip) {
  let win;
  try {
    if (pip && window.documentPictureInPicture) { win = await documentPictureInPicture.requestWindow({ width: w, height: h }); const f = win.document.createElement('iframe'); f.src = new URL('window.html', location.href).href; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; f.onload = () => attach(f.contentWindow, kind); win.document.body.append(f) }
    else win = window.open('window.html', 'dd-' + kind, `popup,width=${w},height=${h}`); // 열리면 window.html이 attach를 부름
  } catch { }
  if (!win) return toast('창을 열지 못했어요. 브라우저의 팝업 차단을 풀어 주세요.');
  if (kind === 'full') toast('새 창을 TV 쪽으로 옮긴 뒤 F11을 누르세요.');
}
function attach(win, kind) {
  if (!S || !['full', 'mini'].includes(kind)) return;
  const d = win.document; d.title = kind === 'full' ? '딩동버저 교실 화면' : '딩동버저 PPT 팝업'; d.documentElement.lang = 'ko';
  d.body.innerHTML = `<div class="${kind}"><div id="s" style="min-height:0;height:100%"></div>${kind === 'mini' ? '<div class="ctl" id="c"></div>' : '<div class="side" id="r"></div>'}</div>`;
  if (kind === 'mini') $('#c', d).addEventListener('click', onClick);
  wins = wins.filter(x => x.win !== win); wins.push({ win, kind }); sync();
}
const board = tab => (tab === 'team' ? S.teams.map((t, i) => ({ name: t.name, score: t.score, a: `data-t="${i}"` })) : Object.values(S.players).map(p => ({ name: p.name, score: p.score, a: `data-id="${esc(p.id)}"` }))).sort((a, b) => b.score - a.score).map((x, i, r) => ({ ...x, rank: r.findIndex(y => y.score === x.score) + 1 }));
const tabNow = () => S.cfg.mode === 'team' ? 'team' : view?.tab || (hasTeams() ? 'team' : 'each');
let podTab = 'each';
function podium() {
  const top = board(podTab).filter(x => x.score > 0 && x.rank <= 3).slice(0, 3); if (!top.length) return toast('아직 점수가 없어요.');
  const slot = [top[1], top[0], top[2]], H = ['34vh', '46vh', '24vh'], C = ['#8df0d4', '#ffd43b', '#ffab8f'], D = [.9, 1.8, 0];
  $('#podium').hidden = false; $('#podium').innerHTML = `<button class="btn x" data-a="closePodium">닫기</button><h1>오늘의 버저 점수</h1><div class="pod">${slot.map((x, i) => x ? `<div style="animation-delay:${D[i]}s"><b>${esc(x.name)}</b><span>${x.score}점</span><u style="height:${H[i]};background:${C[i]}">${x.rank}위</u></div>` : '<i></i>').join('')}</div>${confetti()}`; fx('ok');
}
function show(name) { view = { name }; redraw(); const d = $('#dlg'); if (!d.open) d.showModal(); d.scrollTop = 0 }
function redraw() { if (!view) return; const [t, h] = V[view.name](), d = $('#dlg'), y = d.scrollTop; d.className = view.name; d.innerHTML = `<header><h2>${t}</h2><button class="ic" data-a="shut" aria-label="닫기">${ic('x')}</button></header><div class="body">${h}</div>`; d.scrollTop = y }
const seg = (k, o) => `<div class="seg">${o.map(([v, t]) => `<button data-a="cfg" data-k="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${S.cfg[k] === v}">${t}</button>`).join('')}</div>`;
const V = {
  settings: () => (Object.keys(FONTS).forEach(k => fontLink(document, k)), ['진행 설정', `<div><h3>글꼴</h3><div class="seg fonts">${[['', ['', '기본']], ...Object.entries(FONTS), ...(myFont ? [['file', ['DD My Font', '내 글꼴']]] : [])].map(([k, f]) => `<button data-a="cfg" data-k="font" data-v='${JSON.stringify(k)}' aria-pressed="${S.cfg.font === k}" ${f[0] && k !== 'file' ? `style="font-family:'${f[0]}'"` : ''}>${f[1]}</button>`).join('')}</div>
  <label class="btn sm up">내 글꼴 파일 넣기<input type="file" id="fontFile" accept=".ttf,.otf,.woff,.woff2"></label>${myFont ? ` <small>${esc(myFont.name)}</small>` : ''}<p>목록의 글꼴은 학생 화면에도 적용돼요. 내 글꼴 파일은 이 컴퓨터의 교사 화면, 교실 화면, PPT 팝업에만 적용되고 인터넷에 올라가지 않아요.</p></div>
  <div><h3>발표 방식</h3>${seg('order', [['fair', '골고루 발표'], ['speed', '스피드 발표']])}<p>골고루 발표는 첫 버저부터 1초 안에 신청한 학생 중 발표를 덜 한 학생을 먼저 불러요. 횟수가 같으면 먼저 누른 순서예요.</p></div>
  <div><h3>버저 열기 전 카운트다운</h3>${seg('count', [[0, '바로 열기'], [2, '2초'], [3, '3초'], [5, '5초']])}</div>
  <div><h3>발표 제한 시간</h3>${seg('speech', [[0, '없음'], [5, '5초'], [10, '10초'], [20, '20초']])}</div>
  <div><h3>정답 점수</h3>${seg('points', [[1, '1점'], [2, '2점'], [3, '3점'], [5, '5점']])}</div><div><h3>오답 감점</h3>${seg('minus', [[0, '없음'], [1, '1점']])}</div>
  <div><h3>정답 축하 화면</h3>${seg('celebrate', [[true, '켜짐'], [false, '바로 다음 문제']])}</div><div><h3>발표자 이름 읽어 주기</h3>${seg('tts', [[true, '켜짐'], [false, '꺼짐']])}</div>
  <div><h3>학생 기기 버튼 소리</h3>${seg('tone', [['', '무음'], ['click', '딸깍'], ['drop', '물방울']])}</div>
  <button class="btn r" data-a="end">수업 종료</button>`]),
  teams: () => ['모둠 설정', `<div><h3>어떻게 참여하나요?</h3>${seg('mode', [['each', '학생당 1대'], ['team', '모둠당 1대']])}<p>${S.cfg.mode === 'team' ? '이름 없이 모둠만 골라 들어오고, 점수는 모둠에 쌓여요.' : '각자 이름을 쓰고 들어와요.'}</p></div>
  ${S.cfg.mode === 'each' ? `<div><h3>모둠 점수</h3>${seg('teamsOn', [[false, '개인전만'], [true, '모둠도 함께']])}</div>` : ''}
  ${hasTeams() ? `<div><h3>모둠 수와 이름</h3><div class="row"><button class="btn sm" data-a="teamN" data-v="-1" aria-label="모둠 줄이기">−</button><b>${S.teams.length}모둠</b><button class="btn sm" data-a="teamN" data-v="1" aria-label="모둠 늘리기">+</button></div><div class="row" style="margin-top:8px">${S.teams.map((t, i) => `<input style="flex:1 1 130px" data-tn="${i}" maxlength="10" value="${esc(t.name)}" aria-label="${i + 1}번 모둠 이름">`).join('')}</div></div>` : ''}
  ${S.cfg.teamsOn && S.cfg.mode === 'each' ? `<div><h3>모둠 정하기</h3>${seg('pick', [['student', '학생이 선택'], ['teacher', '선생님이 배정']])}<p>배정은 ‘참여 학생’에서 언제든 바꿀 수 있어요.</p></div>` : ''}`],
  players: () => { const ps = Object.values(S.players); return [`참여 학생 ${ps.length}명`, ps.length ? `<p>‘잠시 쉬기’를 누르면 그 학생의 버저가 잠기고 호흡 화면이 나와요.</p><div class="pl">${ps.map(p => `<div class="${p.on ? '' : 'off'}"><b>${esc(p.name)}</b><small>${p.on ? '' : '연결 끊김 · '}발표 ${S.cfg.mode === 'team' ? S.teams[p.team]?.talks : p.talks}회</small>${hasTeams() && S.cfg.mode === 'each' ? `<select data-pt="${esc(p.id)}" aria-label="${esc(p.name)} 모둠"><option value="-1">미배정</option>${S.teams.map((t, i) => `<option value="${i}" ${p.team === i ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : ''}<button class="btn sm ${p.req ? 'y' : p.rest ? 'm' : ''}" data-a="rest" data-id="${esc(p.id)}">${p.req ? '복귀 승인' : p.rest ? '쉬는 중 · 풀기' : '잠시 쉬기'}</button><button class="btn sm r" data-a="kick" data-id="${esc(p.id)}">내보내기</button></div>`).join('')}</div>` : '<p>아직 들어온 학생이 없어요. QR을 보여 주세요.</p>'] },
  bigqr: () => ['학생 입장', `<div class="bigqr">${qrBox()}<p>카메라로 QR을 찍거나 아래 주소에서 코드를 입력하세요.<br><b style="overflow-wrap:anywhere">${esc(joinUrl().split('?')[0])}?r</b></p></div>`],
  scores: () => { const t = podTab = tabNow(), r = board(t); return ['종합 점수', `${S.cfg.mode === 'each' && hasTeams() ? `<div class="seg">${[['team', '모둠'], ['each', '개인']].map(([v, n]) => `<button data-a="tab" data-v="${v}" aria-pressed="${t === v}">${n}</button>`).join('')}</div>` : ''}<div>${r.map(x => `<div class="score"><span>${x.rank}위</span><span>${esc(x.name)}</span><span class="row nw"><button class="btn sm" data-a="pt" data-v="-1" ${x.a} aria-label="${esc(x.name)} 1점 빼기">−</button><span class="n">${x.score}</span><button class="btn sm" data-a="pt" data-v="1" ${x.a} aria-label="${esc(x.name)} 1점 더하기">+</button></span></div>`).join('') || '<p>학생이 들어오면 점수가 여기에 쌓여요.</p>'}</div><div class="row"><button class="btn y g" data-a="podium">${ic('cup')}시상식 열기</button><button class="btn r" data-a="zero">점수 초기화</button></div>`] },
  quiz: () => [`직접 출제 ${quiz.length} / ${MAX_Q}`, `<p>이 창에는 정답이 보여요. 화면 공유 중이라면 ‘교실 화면’ 창만 보여 주세요. 문제는 이 브라우저에 자동 저장돼요.</p><div>${quiz.map((q, i) => `<div class="qz"><b>${i + 1}</b><input data-f="q" data-i="${i}" maxlength="85" value="${esc(q.q)}" placeholder="문제" aria-label="${i + 1}번 문제"><input data-f="a" data-i="${i}" maxlength="45" value="${esc(q.a)}" placeholder="정답" aria-label="${i + 1}번 정답"><input data-f="h" data-i="${i}" maxlength="50" value="${esc(q.h)}" placeholder="힌트 (선택)" aria-label="${i + 1}번 힌트"><button class="ic" data-a="delq" data-i="${i}" aria-label="${i + 1}번 삭제">${ic('x')}</button></div>`).join('') || '<p>아직 문제가 없어요.</p>'}</div>
  <div class="row"><button class="btn" data-a="addq">문제 추가</button>${quiz.length ? '<button class="btn r" data-a="clearq">모두 지우기</button>' : ''}<button class="btn y g" data-a="run">퀴즈 시작</button>${S.quizOn ? '<button class="btn" data-a="stopq">퀴즈 끝내기</button>' : ''}</div>
  <div><h3>여러 문제 붙여넣기</h3><textarea id="bulk" rows="4" placeholder="우리나라의 수도는? 서울&#10;삼각형의 변은 몇 개? | 3개 | 이름에 답이 있어요" aria-label="여러 문제"></textarea><p>한 줄에 한 문제씩, 최대 ${MAX_Q}문제까지 넣을 수 있어요. 힌트는 ‘문제 | 정답 | 힌트’처럼 쓰거나, 엑셀의 세 열(문제·정답·힌트)을 그대로 붙이세요. 힌트는 없어도 돼요.</p><button class="btn" data-a="paste" style="margin-top:8px">목록에 넣기</button></div>`],
  arcade: () => ['오락실', `<p>누르면 문제 묶음이 바로 준비돼요. 버저를 열 때마다 한 문제씩 나와요.</p><div class="pl">${Object.entries(GAMES).map(([k, g]) => `<div><b>${g.n}<br><small style="font-weight:500">${g.d}</small></b><button class="btn y" data-a="game" data-g="${k}">시작</button></div>`).join('')}</div>${S.quizOn ? '<button class="btn" data-a="stopq">진행 중인 문제 끝내기</button>' : ''}<div><h3>혼자 연습하기</h3><p>가상 학생이 버저를 대신 눌러 줘요. 수업 전에 진행을 익혀 보세요.</p><div class="row" style="margin-top:8px"><button class="btn m" data-a="bots">가상 학생 부르기</button>${Object.values(S.players).some(p => p.bot) ? '<button class="btn" data-a="nobots">가상 학생 내보내기</button>' : ''}</div></div>`],
  help: () => ['사용법', [['학생을 초대해요', '‘모둠 설정’에서 참여 방법을 고른 뒤 QR을 보여 주세요. 학생은 앱 설치나 가입 없이 들어와요.'], ['버저를 열어요', '말이나 PPT로 문제를 내고 ‘버저 열기’ 또는 스페이스 키를 누르세요. 화면에 문제를 띄우려면 ‘직접 출제’를 쓰세요. 어려워하면 ‘힌트 공개’를 누르세요.'], ['발표자를 불러요', '맞으면 ‘정답!’, 틀리면 ‘오답 · 다음’, 말하지 않으면 ‘양보’를 누르세요. 잘못 눌렀다면 ‘되돌리기’가 있어요.'], ['PPT와 함께 써요', '‘PPT 팝업’은 크롬·엣지에서 발표 화면 위에 떠 있는 작은 조작 창이에요.'], ['알아 두세요', '인터넷 지연에 따라 실제로 누른 순서와 조금 다를 수 있어요. 버저 순서는 Firebase 서버가 받은 시각으로 정해요. 이 탭을 닫으면 방이 끝나고, 새로고침은 괜찮아요.']].map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')]
};

/* =====================  학생  ===================== */
function startStudent(code) {
  document.body.insertAdjacentHTML('afterbegin', '<div id="student"></div>');
  const el = $('#student'), stored = load(LS, 'dd-me-' + code, null), me = stored || {};
  let info, v, joined = !!stored, err = '', team = -1, name = '', status = '방을 찾는 중…', over = '', sent = 0, cd, cRound, live = false;
  const R = p => at(`rooms/${code}/${p}`);
  const enter = () => { if (!joined || !info || !live) return; F.onDisconnect(R('on/' + uid)).remove(); F.set(R('on/' + uid), true).catch(() => {}); F.set(R('in/' + uid + '/join'), { name: me.name || '', team: me.team ?? -1, t: Date.now() }).catch(() => { err = '들어가지 못했어요. 다시 시도해 주세요.'; joined = false; draw() }) };
  async function connect() {
    try { await login() } catch (e) { const w = whyErr(e); status = w === 'net' ? '연결이 잘 안 돼요. 다시 시도하는 중…' : '아직 준비되지 않은 버저예요. 선생님께 알려 주세요.'; draw(); if (w === 'net') setTimeout(() => location.reload(), 8000); return }
    F.onValue(at('.info/connected'), s => { live = !!s.val(); if (live) enter(); else if (info) { status = '다시 연결하는 중…' } draw() });
    F.onValue(R('info'), s => {
      if (over) return; const i = s.val();
      if (!i) { status = v ? '선생님을 기다리는 중…' : '방을 찾지 못했어요. 코드를 확인해 주세요.'; info = null; return draw() }
      if (i.end) return recv({ k: 'end' });
      const fresh = !info || info.s !== i.s; info = { ...i, pick: i.pick || [] }; applyFont(i.font || ''); if (fresh) enter(); draw();
    }, () => { status = '방에 들어갈 수 없어요.'; draw() });
    F.onValue(R('views/' + uid), s => { if (s.exists() && joined) recv(s.val()) });
  }
  function recv(m) {
    if (m.k === 'no') { err = m.msg; joined = false; v = null; draw() }
    if (m.k === 'kick') { joined = false; v = null; try { localStorage.removeItem('dd-me-' + code) } catch {} err = '선생님이 입장 방식을 바꾸었거나 내보냈어요. 다시 들어와 주세요.'; draw() }
    if (m.k === 'end') { over = '수업이 끝났어요. 수고했어요!'; try { localStorage.removeItem('dd-me-' + code) } catch {} draw() }
    if (m.k === 'view') {
      if (m.phase === 'count' && cRound !== m.round) { cRound = m.round; cd = Date.now() + m.count * 1000 } if (m.phase !== 'count') cRound = 0;
      if (m.st === 'cur' && v?.st !== 'cur') { navigator.vibrate?.(200); if (m.tone) fx('buzz') }
      v = m; draw();
    }
  }
  function draw() {
    if (over) return page(`<div class="join"><h1>${over}</h1></div>`);
    if (!info || !live) return page(`<div class="join"><h1>${esc(status)}</h1><p>참여 코드 ${esc(code)}</p><a href="?r">다른 코드 입력하기</a></div>`);
    if (!joined || !v) return joined ? page('<div class="join"><h1>들어가는 중…</h1></div>') : joinForm();
    if (v.rest) return page(`<div class="stage calm"><div class="in"><h1>명상의 시간</h1><p>천천히 들이쉬고 내쉬어요</p><div class="breath"></div><button class="btn m" id="back" ${v.req ? 'disabled' : ''}>${v.req ? '선생님을 기다리는 중' : '다시 참여할게요'}</button></div></div>`);
    const can = v.phase === 'open' || v.phase === 'answering', on = can && !v.st && sent !== v.round;
    let h = '버저 대기 중', s = '선생님이 버저를 열면 눌러요';
    if (v.phase === 'count') { h = Math.max(1, Math.ceil((cd - Date.now()) / 1000)); s = '준비하세요!' }
    else if (v.st === 'cur') { h = '내 차례예요!'; s = '크게 말해 주세요' } else if (v.st === 'ok') { h = '정답!'; s = '잘했어요' } else if (v.st === 'wrong') { h = '아쉬워요'; s = '다음 기회에 또 도전해요' } else if (v.st === 'pass') { h = '양보했어요'; s = '다음 문제를 기다려요' }
    else if (v.st === 'wait' || (can && sent === v.round)) { h = v.gather || !v.st ? '신청했어요!' : `${v.pos}번째예요`; s = v.cur ? `지금은 ${v.cur} 차례예요` : '순서를 정하고 있어요' }
    else if (can) { h = '버저를 누르세요!'; s = v.cur ? `${v.cur} 다음 순서로 신청할 수 있어요` : '빨간 버튼을 꾹!' } else if (v.phase === 'done') { h = '다음 문제 준비'; s = '잠시 기다려요' }
    page(`<div class="stage ${on || v.st === 'cur' || v.st === 'ok' ? 'open' : v.phase === 'count' ? 'count' : ''}"><div class="sbar">${logo}<span class="who">${esc(v.name)}</span></div><div class="in ${['', 'tight', 'tighter'][Math.min(2, !!v.st + !!v.prompt + !!(v.hint || v.answer))]}">${v.prompt ? `<div class="prompt" style="font-size:20px">${esc(v.prompt)}</div>` : `<b>문제 ${pad(v.qn)}</b>`}<button class="press ${v.st ? 'done' : ''}" id="press" ${on ? '' : 'disabled'} aria-label="버저 누르기">${topBuzzer(on ? 'on' : v.st || (can && sent === v.round) ? 'down' : v.phase === 'count' ? 'on' : 'off')}</button><h1 aria-live="polite">${esc(h)}</h1><p style="font-size:17px">${esc(s)}</p>${record()}${v.hint && !v.answer ? `<div class="hint" style="font-size:18px">힌트 ${esc(v.hint)}</div>` : ''}${v.answer ? `<div class="answer" style="font-size:20px">${esc(v.answer)}</div>` : ''}<div style="height:74px"></div></div><div class="my">${v.score == null ? '' : `<div>내 점수<b>${v.score}점</b></div>`}${v.team ? `<div>${esc(v.team)}<b>${v.ts}점</b></div>` : ''}</div>${v.st === 'ok' ? confetti() : ''}</div>`);
  }
  const page = h => set(el, h);
  function record() {
    if (!v.st || !(v.ms >= 0)) return '';
    const place = v.st === 'cur' ? '지금 내 차례' : v.st === 'wait' ? (v.gather ? '정하는 중' : `${v.pos}번째`) : { ok: '정답', wrong: '발표 끝', pass: '양보' }[v.st], front = v.st === 'wait' && !v.gather ? `내 앞에 ${v.pos - 1}명` : '';
    return `<div class="rec"><div>${v.st === 'wait' || v.st === 'cur' ? '대기 순서' : '결과'}<b>${place}</b>${front ? `<small>${front}</small>` : ''}</div><div>누른 시간<b>${(v.ms / 1000).toFixed(2)}초</b>${front ? '<small>버저가 열린 뒤</small>' : ''}</div></div>`;
  }
  function joinForm() {
    const t = info.pick || [], teamOnly = info.mode === 'team'; if (team >= t.length) team = -1; if ($('#nm')) name = $('#nm').value;
    page(`<form class="join">${logo}<h1>${teamOnly ? '우리 모둠을 골라요' : '이름을 적어요'}</h1>${teamOnly ? '' : `<div class="row nw"><input id="nm" maxlength="8" autocomplete="off" placeholder="이름 또는 별명" aria-label="이름 또는 별명"><button type="button" class="btn" id="rnd">별명 짓기</button></div>`}${t.length ? `<div class="seg">${t.map((n, i) => `<button type="button" data-team="${i}" aria-pressed="${team === i}">${esc(n)}</button>`).join('')}</div>` : ''}${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}<button class="btn y">들어가기</button></form>`);
    if ($('#nm') && $('#nm').value !== name) $('#nm').value = name;
  }
  el.addEventListener('submit', e => { e.preventDefault(); actx(); if ($('#nm')) name = clean($('#nm').value, 8); if (info.mode !== 'team' && !name) err = '이름을 적어 주세요.'; else if (info.pick.length && team < 0) err = '모둠을 골라 주세요.'; else { err = ''; me.name = name; me.team = team; joined = true; save(LS, 'dd-me-' + code, me); enter() } draw() });
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'rnd') { $('#nm').value = name = nick() } if (b.dataset.team) { team = +b.dataset.team; draw() } if (b.id === 'back') F.set(R('in/' + uid + '/back'), Date.now()).catch(() => {}); if (b.id === 'press' && e.detail === 0) press() });
  const press = () => { if (!v || $('#press')?.disabled || !live) return; const rd = sent = v.round; F.set(R('in/' + uid + '/buzz'), { round: rd, at: F.serverTimestamp() }).catch(() => { sent = 0; draw() }); if (v.tone) fx(v.tone); navigator.vibrate?.(60); draw() };
  el.addEventListener('pointerdown', e => { if (e.target.closest('#press')) press() });
  setInterval(() => v?.phase === 'count' && draw(), 200);
  draw(); connect();
}
function askCode() {
  document.body.insertAdjacentHTML('afterbegin', `<div id="student"><form class="join">${logo}<h1>참여 코드를 입력해요</h1><input id="cd" name="r" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="숫자 6자리" aria-label="참여 코드"><p class="err" id="ce" role="alert"></p><button class="btn y">다음</button></form></div>`);
  $('form').addEventListener('submit', e => { e.preventDefault(); const c = $('#cd').value.replace(/\D/g, ''); if (c.length === 6) location.search = '?r=' + c; else $('#ce').textContent = '숫자 6자리를 입력해 주세요.' });
}
if (params.has('r')) { const c = params.get('r'); /^\d{6}$/.test(c) ? startStudent(c) : askCode() } else startTeacher();
