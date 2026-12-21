import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut, setPersistence, inMemoryPersistence} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getDatabase, ref, get, set, update, remove, onValue, runTransaction, onDisconnect, serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
import {firebaseConfig} from './firebase-config.js';
import {POP} from './pop.js';
import {HAT, CHEERS} from './art.js';

/* ---------- setup ---------- */
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getDatabase(fb);
const params = new URLSearchParams(location.search);
// ?test gives this tab its own throwaway player identity (for trying several players in one browser)
if (params.has('test')) await setPersistence(auth, inMemoryPersistence);

const CATS = [['person','Person'],['place','Place'],['thing','Thing']];
const ROUNDS = ['', {name:'Describe it', rule:'Talk all you want, just never say a word on the slip.'},
  {name:'Act it out', rule:'Zip it! No words, no sounds. Act it out.'},
  {name:'One word', rule:"One clue word. That's it. And it can't be a word from the slip."}];
const TC = ['#ffe23f','#00d1c1','#ff8a00','#9bff3a','#5cc8ff','#ff7ad9','#c8a2ff','#ff5a5a','#7dffb2','#ffb38a'];
const PARTY = ['#ffe23f','#00d1c1','#ff8a00','#9bff3a','#5cc8ff','#fff'];
const EMOJI = ['🤪','😎','🥳','🤠','🤡','🙈','😜','🤓','👻','🦄','🐸','🍕','🎩','🤯','😏','🐶'];
const SAY = {point:['Nailed it!','Big brain!','Ding ding ding!','Easy money!','Sheesh!','Too easy!','GOAT behavior.','Cheers to that!','Get in!'],
  pass:['Booo!','Really?!','Yikes.','Nope!','Chicken!','Skip it!','Weak sauce.'],
  round:{1:"Let's gooo!",2:'Charades time!',3:'One word. ONE.'},
  ready:['You got this!','No pressure...','Don\'t choke!','Make us proud!','Hydrate first.']};
const LOCAL = 'ooth-mp-v1';
const DAY = 86400000;

const app = document.getElementById('app'), hdr = document.getElementById('hdr'), modal = document.getElementById('modal'),
  toastEl = document.getElementById('toast'), fx = document.getElementById('fx');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => {a = a.slice(); for (let i = a.length - 1; i > 0; i--) {const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]} return a};
const pick = a => a[Math.random() * a.length | 0];
const fmt = ms => {const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')};
const tc = t => TC[t % TC.length];
const arr = v => Array.isArray(v) ? v.filter(x => x != null) : v && typeof v === 'object' ? Object.values(v) : [];
const emailKey = e => String(e || '').trim().toLowerCase().replace(/\./g, ',');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let offset = 0; const now = () => Date.now() + offset;

/* ---------- local state ---------- */
const L = (() => {try {return JSON.parse(localStorage.getItem(LOCAL)) || {}} catch (e) {return {}}})();
const saveL = () => {try {localStorage.setItem(LOCAL, JSON.stringify(L))} catch (e) {}};
let user = null, isAdmin = false, isApproved = false;
let lastPaused = false; const stickerTry = {};
let code = null, R = null, unsubRoom = null, view = {name: 'home'}, lastKey = '', showUntil = 0, lastCur = null, lastDrawn = 0, lastEv = null, lastPhase = null, sel = null;

/* ---------- fx ---------- */
function toast(m) {toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), 3200)}
function burst(x, y, n = 26, spread = 180) {if (calm()) return; for (let k = 0; k < n; k++) {const i = document.createElement('i'), a = Math.random() * Math.PI * 2, d = spread * (.4 + Math.random() * .8);
  i.style.cssText = `left:${x}px;top:${y}px;background:${pick(PARTY)};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d + 60}px;--r:${Math.random() * 720 - 360}deg`; fx.appendChild(i); setTimeout(() => i.remove(), 950)}}
function plus(x, y, t = '+1') {if (calm()) return; const b = document.createElement('b'); b.textContent = t; b.style.cssText = `left:${x - 24}px;top:${y - 40}px`; fx.appendChild(b); setTimeout(() => b.remove(), 950)}
function rain() {const w = innerWidth; for (let k = 0; k < 6; k++) setTimeout(() => burst(Math.random() * w, innerHeight * .25, 30, 220), k * 220)}
const center = b => {const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]};
let ac;
function tone(f, d, v = .16, type = 'square') {try {ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d)} catch (e) {}}
const tune = (notes, gap = 110, type = 'triangle') => notes.forEach((f, i) => setTimeout(() => tone(f, .18, .18, type), i * gap));
let wake;
function keepAwake(on) {try {if (on && navigator.wakeLock && !wake) navigator.wakeLock.request('screen').then(w => wake = w).catch(() => {}); else if (!on && wake) {wake.release(); wake = null}} catch (e) {}}
const cf = document.getElementById('confetti');
if (!calm()) cf.innerHTML = Array.from({length: 22}, () => `<i style="left:${Math.random() * 100}%;background:${pick(PARTY)};animation-duration:${8 + Math.random() * 10}s;animation-delay:-${Math.random() * 18}s;width:${6 + Math.random() * 8}px;border-radius:${Math.random() < .4 ? '50%' : '3px'}"></i>`).join('');

/* ---------- stickers ---------- */
const faces = () => {const f = R && R.stickers && arr(R.stickers.faces).filter(isImg); return f && f.length ? f : EMOJI};
const polas = () => R && R.stickers ? arr(R.stickers.polas) : [];
const isImg = f => typeof f === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(f);
const bob = (f, cls = '', style = '') => isImg(f)
  ? `<img class="bob ${cls}" src="${f}" alt="" style="${style}">`
  : `<span class="bob emo ${cls}" style="${style};background:${pick(TC)}">${esc(String(f ?? '').slice(0, 8))}</span>`;
const says = t => `<div class="says">${bob(pick(faces()), '', '--r:-6deg')}<span class="bub">${esc(t)}</span></div>`;
const pola = (src, cap, r) => !isImg(src) ? '' : `<figure class="pola" style="--r:${r}deg"><img src="${esc(src)}" alt=""><figcaption>${esc(cap)}</figcaption></figure>`;
let cameoEl;
function cameo(kind) {const el = document.createElement('div'), side = Math.random() < .5 ? 'l' : 'r';
  el.className = 'cameo ' + side; el.innerHTML = `${bob(pick(faces()))}<span class="bub">${esc(pick(SAY[kind]))}</span>`;
  cameoEl?.remove(); cameoEl = el; document.body.appendChild(el); setTimeout(() => el.remove(), 1500)}

/* ---------- room helpers ---------- */
const G = () => (R && R.game) || {phase: 'lobby'};
const players = () => R && R.players || {};
const pname = uid => (players()[uid] && players()[uid].name) || 'Someone';
const order = () => arr(R && R.order).filter(u => players()[u] && players()[u].name);
const teams = () => arr(G().teams).map(arr);
const tname = t => (teams()[t] || []).map(pname).join(' & ');
const myTeam = () => teams().findIndex(p => p.includes(user.uid));
const isHost = () => R && R.host === user.uid;
const slips = () => R && R.slips || {};
const slip = id => slips()[id] || (G().extra || {})[id];
const allSlipIds = g => Object.keys(slips()).concat(Object.keys(g.extra || {}));
const score = t => arr((G().scores || {})[t]).reduce((a, b) => a + (b || 0), 0);
const curTeam = () => arr(G().turnOrder)[G().pos || 0];
const describer = () => {const t = curTeam(), p = teams()[t] || []; return p[((G().round || 1) - 1 + (G().swap || 0)) % 2]};
const guesser = () => {const t = curTeam(), p = teams()[t] || []; return p[((G().round || 1) + (G().swap || 0)) % 2]};
const gref = () => ref(db, `rooms/${code}/game`);
const rpath = p => ref(db, `rooms/${code}/${p}`);
const roomRef = () => ref(db, `rooms/${code}`);

function drawInto(g, exclude) {
  let pot = arr(g.pot);
  if (!pot.length && (g.round || 1) >= 3) {
    // Round 3 (one word): no fresh slips. Refill with the game's slips, skipping ones already guessed this turn.
    const got = new Set(arr(g.got).concat(exclude || []));
    pot = allSlipIds(g).filter(id => !got.has(id)); if (!pot.length) pot = allSlipIds(g).filter(id => id !== exclude);
  }
  if (!pot.length) {
    // Rounds 1-2: hat's empty mid-round, so add a brand-new pop culture slip instead of reusing guessed ones. It stays for later rounds.
    const used = new Set(Object.values(slips()).concat(Object.values(g.extra || {})).map(s => s.t));
    const open = CATS.map(x => x[0]).filter(k => POP[k].some(t => !used.has(t))), c = pick(open.length ? open : CATS.map(x => x[0])), fresh = POP[c].filter(t => !used.has(t)), list = fresh.length ? fresh : POP[c];
    const id = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    g.extra = g.extra || {}; g.extra[id] = {c, t: pick(list), by: 'hat'}; pot = [id]; g.fresh = (g.fresh || 0) + 1;
  }
  const pool = pot.length > 1 ? pot.filter(id => id !== exclude) : pot;
  g.pot = pot; g.cur = pool[Math.random() * pool.length | 0] || null; g.drawn = (g.drawn || 0) + 1;
}
const tx = fn => runTransaction(gref(), g => {if (!g) return g; return fn(g) === false ? undefined : g}).catch(e => {console.error(e); toast('Connection hiccup. Try again.')});

/* ---------- auth ---------- */
onAuthStateChanged(auth, async u => {
  if (!u) {try {await signInAnonymously(auth)} catch (e) {app.innerHTML = `<section class="card center"><h2>Can't connect</h2><p class="muted">${esc(e.message)}</p></section>`} return}
  user = u; isAdmin = false; isApproved = false; const wasView = view.name;
  if (u.email) {
    try {await get(ref(db, 'approved')); isAdmin = true} catch (e) {isAdmin = false}
    if (!isAdmin) try {isApproved = (await get(ref(db, 'approved/' + emailKey(u.email)))).exists()} catch (e) {}
    else isApproved = true;
  }
  const hash = location.hash.replace('#', '').toUpperCase();
  if (hash && /^[A-Z0-9]{4,6}$/.test(hash) && hash !== code) {
    if (L.code === hash && L.uid === u.uid) return enterRoom(hash);
    view = {name: 'join', code: hash}; return render(true);
  }
  if (L.code && L.uid === u.uid && !code) {
    try {const m = await get(ref(db, `rooms/${L.code}/players/${u.uid}`)); if (m.exists()) return enterRoom(L.code)} catch (e) {}
  }
  if (!code) {view = {name: wasView === 'host' ? 'host' : 'home'}; render(true)}
});
onValue(ref(db, '.info/serverTimeOffset'), s => offset = s.val() || 0);
onValue(ref(db, '.info/connected'), s => {if (s.val() && code && user) {const p = rpath(`players/${user.uid}/online`); onDisconnect(p).set(false); set(p, true).catch(() => {})}});

/* ---------- room lifecycle ---------- */
function newCode() {const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({length: 5}, () => pick(A.split(''))).join('')}
async function cleanup() {
  try {const idx = (await get(ref(db, 'roomIndex'))).val() || {};
    for (const [c, t] of Object.entries(idx)) if (t < now() - DAY) {await remove(ref(db, 'rooms/' + c)).catch(() => {}); await remove(ref(db, 'roomIndex/' + c)).catch(() => {})}} catch (e) {}
}
async function hostRoom(name, withPhotos) {
  let c; for (let i = 0; i < 6; i++) {c = newCode(); if (!(await get(ref(db, `rooms/${c}/meta`))).exists()) break}
  await set(ref(db, 'rooms/' + c), {host: user.uid, createdAt: serverTimestamp(), meta: {open: true},
    settings: {per: 2, secs: 60}, players: {[user.uid]: {name, joined: serverTimestamp(), online: true}}, order: [user.uid], game: {phase: 'lobby'}});
  await set(ref(db, 'roomIndex/' + c), serverTimestamp());
  if (withPhotos && isApproved) {try {const st = (await get(ref(db, 'stickers/family'))).val(); if (st) await set(ref(db, `rooms/${c}/stickers`), st)} catch (e) {console.warn(e)}}
  cleanup();
  enterRoom(c);
}
async function joinRoom(c, name) {
  c = c.toUpperCase().trim();
  const m = await get(ref(db, `rooms/${c}/meta`));
  if (!m.exists()) return toast("Can't find that game. Check the code?");
  await set(ref(db, `rooms/${c}/players/${user.uid}`), {name, joined: serverTimestamp(), online: true});
  enterRoom(c);
}
function enterRoom(c) {
  code = c; L.code = c; L.uid = user.uid; saveL();
  if (location.hash !== '#' + c) history.replaceState(null, '', '#' + c);
  unsubRoom?.();
  const p = rpath(`players/${user.uid}/online`); onDisconnect(p).set(false); set(p, true).catch(() => {});
  unsubRoom = onValue(ref(db, 'rooms/' + c), s => {
    R = s.val();
    if (!R || !R.players || !R.players[user.uid]) {leaveRoom(true); return toast('That game is over or you were removed.')}
    hostDuties(); effects(); render();
  }, e => {leaveRoom(true); toast("Couldn't open that game.")});
}
function leaveRoom(quiet) {
  if (code && user) onDisconnect(rpath(`players/${user.uid}/online`)).cancel().catch(() => {});
  unsubRoom?.(); unsubRoom = null; code = null; R = null; delete L.code; saveL(); keepAwake(false);
  history.replaceState(null, '', location.pathname + location.search); view = {name: 'home'}; render(true);
}
function hostDuties() {
  if (isApproved && !R.stickers && !stickerTry[code]) {stickerTry[code] = 1; get(ref(db, 'stickers/family')).then(s => s.exists() && set(rpath('stickers'), s.val())).catch(e => console.warn(e))}
  if (!isHost()) return;
  const o = arr(R.order), ps = Object.keys(R.players || {}).filter(u => R.players[u].name), add = ps.filter(u => !o.includes(u)).sort((a, b) => (R.players[a].joined || 0) - (R.players[b].joined || 0));
  if (add.length) set(rpath('order'), o.concat(add));
}
function effects() {
  const g = G();
  if (g.ev && lastEv && g.ev.n !== lastEv.n) {cameo(g.ev.k); if (g.ev.k === 'point') tune([880, 1175], 70); else tone(300, .12, .12, 'triangle')}
  lastEv = g.ev || {n: 0};
  if (g.phase !== lastPhase) {
    if (g.phase === 'intro' && lastPhase) tune([523, 659, 784, 1047]);
    if (g.phase === 'review' && lastPhase === 'play') {tone(160, .8, .22, 'sawtooth'); try {navigator.vibrate?.([300, 100, 300])} catch (e) {}}
    if (g.phase === 'over' && lastPhase) {tune([523, 659, 784, 1047, 784, 1047], 140); setTimeout(rain, 150)}
    if (g.phase === 'ready' && describer() === user.uid && lastPhase) {try {navigator.vibrate?.(200)} catch (e) {} tune([392, 523, 784], 90)}
    keepAwake(['play', 'ready', 'review', 'intro'].includes(g.phase));
    lastPhase = g.phase;
  }
  if (g.cur !== lastCur || (g.drawn || 0) !== lastDrawn || (lastPaused && !g.paused)) {lastCur = g.cur; lastDrawn = g.drawn || 0; lastPopShown = null; showUntil = g.phase === 'play' && !g.paused ? Date.now() + 2000 : 0}
  lastPaused = !!g.paused;
}

/* ---------- game actions ---------- */
function startGame(rand) {
  const o = order(); if (o.length < 4 || o.length % 2) return toast('You need an even number of players, at least 4.');
  const tm = []; for (let i = 0; i + 1 < o.length; i += 2) tm.push([o[i], o[i + 1]]);
  const g = {phase: 'intro', round: 1, teams: tm, turnOrder: shuffle(tm.map((_, i) => i)), pos: 0, scores: tm.map(() => [0, 0, 0]), rand: !!rand, ev: {k: 'start', n: 0}};
  set(gref(), g); update(rpath('meta'), {open: true});
}
function randomSlips(uids) {
  const per = R.settings?.per || 2, up = {}, taken = new Set(Object.values(slips()).map(s => s.t));
  for (const [k] of CATS) {const pool = shuffle(POP[k].filter(t => !taken.has(t)));
    uids.forEach((u, i) => {for (let j = 0; j < per; j++) {const t = pool.pop(); if (!t) continue; up[`slips/${u.slice(0, 8)}${k[0]}${j}${Math.random().toString(36).slice(2, 6)}`] = {c: k, t, by: u}}})}
  uids.forEach(u => up[`players/${u}/done`] = true);
  return up;
}
const A = {
  home() {view = {name: 'home'}; render(true)},
  showHost() {view = {name: 'host'}; render(true)},
  showJoin() {view = {name: 'join', code: ''}; render(true)},
  async google() {try {await signInWithPopup(auth, new GoogleAuthProvider())} catch (e) {if (!/popup-closed|cancelled/.test(e.code || '')) toast('Sign-in failed: ' + (e.code || e.message))}},
  async signout() {await signOut(auth)},
  admin() {view = {name: 'admin'}; render(true); loadAdmin()},
  per(v) {set(rpath('settings/per'), +v)},
  secs(v) {set(rpath('settings/secs'), +v)},
  shuffleTeams() {set(rpath('order'), shuffle(order()))},
  pickP(v) {
    if (!isHost()) return;
    if (!sel) {sel = v; return render()}
    if (sel === v) {sel = null; return render()}
    const o = order(), a = o.indexOf(sel), b = o.indexOf(v); [o[a], o[b]] = [o[b], o[a]]; sel = null; set(rpath('order'), o);
  },
  kick(v) {if (isHost() && v !== user.uid && confirmKick(v)) {}},
  write() {const up = {'game/phase': 'writing', 'game/rand': false}; order().forEach(u => up[`players/${u}/done`] = false); up.slips = null; update(roomRef(), up)},
  async randomize() {const o = order(); if (o.length < 4 || o.length % 2) return toast('You need an even number of players, at least 4.');
    await update(roomRef(), {slips: null}); await update(roomRef(), randomSlips(o)); startGame(true)},
  randomRest() {const left = order().filter(u => !players()[u].done); if (left.length) update(roomRef(), randomSlips(left))},
  randomMine() {const f = document.getElementById('slipForm'); if (!f) return; const used = new Set();
    for (const [k] of CATS) for (const inp of f.querySelectorAll(`[name=${k}]`)) {let t; do t = pick(POP[k]); while (used.has(t)); used.add(t); inp.value = t}},
  rollOne(k, b) {const inp = b.previousElementSibling, f = b.form; if (!inp || !f) return;
    const used = new Set([...f.querySelectorAll('input[type=text]')].map(i => i.value.trim()).filter(Boolean)), list = POP[k].filter(t => !used.has(t));
    inp.value = pick(list.length ? list : POP[k]); tone(660, .06, .08, 'triangle')},
  begin() {startGame(false)},
  intro() {tx(g => {if (g.phase !== 'intro') return false; g.phase = 'ready'; g.pos = 0; g.pot = allSlipIds(g); g.swap = 0; g.cur = null})},
  swap() {tx(g => {if (g.phase !== 'ready') return false; g.swap = (g.swap || 0) ^ 1})},
  go() {tune([392, 523, 784], 90); tx(g => {if (g.phase !== 'ready') return false; g.phase = 'play'; g.got = []; g.flags = {}; g.paused = false; drawInto(g); g.endAt = now() + (R.settings?.secs || 60) * 1000})},
  point(v, b) {const cur = G().cur; if (b) {const [x, y] = center(b); burst(x, y); plus(x, y)}
    tx(g => {if (g.phase !== 'play' || g.paused || g.cur !== cur || !cur) return false; const t = arr(g.turnOrder)[g.pos];
      g.got = arr(g.got).concat(cur); g.flags = g.flags || {}; g.flags[cur] = true; g.pot = arr(g.pot).filter(x => x !== cur);
      const sc = arr(g.scores[t]); sc[(g.round || 1) - 1] = (sc[(g.round || 1) - 1] || 0) + 1; g.scores[t] = sc;
      g.ev = {k: 'point', n: ((g.ev && g.ev.n) || 0) + 1}; drawInto(g, cur)})},
  pass() {const cur = G().cur; tx(g => {if (g.phase !== 'play' || g.paused || g.cur !== cur) return false; g.ev = {k: 'pass', n: ((g.ev && g.ev.n) || 0) + 1}; drawInto(g, cur)})},
  peek() {if (G().paused) return; showUntil = Date.now() + 2000; render(true)},
  pause() {tx(g => {if (g.phase !== 'play') return false; if (g.paused) {g.endAt = now() + (g.left || 0); g.paused = false} else {g.left = g.endAt - now(); g.paused = true}})},
  flag(v) {tx(g => {if (g.phase !== 'review') return false; const t = arr(g.turnOrder)[g.pos], r = (g.round || 1) - 1; g.flags = g.flags || {}; const sc = arr(g.scores[t]);
    if (g.flags[v]) {g.flags[v] = null; g.pot = arr(g.pot).concat(v); sc[r] = Math.max(0, (sc[r] || 0) - 1)} else {g.flags[v] = true; g.pot = arr(g.pot).filter(x => x !== v); sc[r] = (sc[r] || 0) + 1}
    g.scores[t] = sc})},
  next() {tx(g => {if (g.phase !== 'review') return false; g.pos = (g.pos || 0) + 1; g.got = []; g.flags = {}; g.cur = null;
    if (g.pos < arr(g.turnOrder).length) g.phase = 'ready';
    else if ((g.round || 1) < 3) {g.round = (g.round || 1) + 1; const o = arr(g.turnOrder); g.turnOrder = o.slice(1).concat(o[0]); g.phase = 'intro'}
    else g.phase = 'over'})},
  async again() {const rand = G().rand; const up = {slips: null}; order().forEach(u => up[`players/${u}/done`] = false); await update(roomRef(), up);
    if (rand) {await update(roomRef(), randomSlips(order())); startGame(true)} else update(roomRef(), {'game': {phase: 'writing', rand: false}})},
  lobby() {const up = {slips: null, game: {phase: 'lobby'}}; order().forEach(u => up[`players/${u}/done`] = false); update(roomRef(), up)},
  leave() {modal.innerHTML = `<div class="card"><h3 style="font-size:28px">Leave this game?</h3><p class="muted" style="margin:0">${isHost() ? 'You are the host. The game keeps going for everyone else, but only you can run the host buttons.' : 'You can rejoin with the same link on this phone.'}</p><div class="two"><button class="pass" data-act="close">Stay</button><button class="btn" data-act="doLeave">Leave</button></div></div>`},
  doLeave() {modal.innerHTML = ''; leaveRoom()},
  scores() {modal.innerHTML = `<div class="card"><h3 style="font-size:28px">Leaderboard</h3>${scoreboard()}<button class="btn" data-act="close">Back to the game</button></div>`},
  share() {const url = location.origin + location.pathname + '#' + code;
    if (navigator.share) navigator.share({title: 'Out of the Hat', text: `Join my Out of the Hat game! Code ${code}`, url}).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => toast('Link copied!'))},
  close() {modal.innerHTML = ''},
  // admin
  addHost: () => adminAddHost(), delHost: v => remove(ref(db, 'approved/' + v)).then(loadAdmin),
  delSticker: v => remove(ref(db, 'stickers/family/' + v)).then(loadAdmin),
  cropSave: () => cropSave()
};
function confirmKick(v) {modal.innerHTML = `<div class="card"><h3 style="font-size:26px">Remove ${esc(pname(v))}?</h3><div class="two"><button class="pass" data-act="close">Keep</button><button class="btn" data-act="doKick" data-v="${v}">Remove</button></div></div>`; return true}
A.doKick = v => {modal.innerHTML = ''; sel = null; const o = order().filter(u => u !== v); update(roomRef(), {[`players/${v}`]: null, order: o})};

/* ---------- views ---------- */
function scoreboard() {const tm = teams(); if (!tm.length) return '<p class="muted">No scores yet.</p>';
  const mx = Math.max(1, ...tm.map((_, t) => score(t))), top = Math.max(...tm.map((_, t) => score(t)));
  const ids = tm.map((_, i) => i).sort((a, b) => score(b) - score(a));
  return `<div class="board">${ids.map(t => `<div class="score" style="--tc:${tc(t)}"><div class="top"><span>${top > 0 && score(t) === top ? '<span class="crown">♛</span>' : ''}${esc(tname(t))}</span><b>${score(t)}</b></div><div class="bar"><i style="width:${score(t) / mx * 100}%"></i></div><div class="split">${arr(G().scores[t]).map((v, i) => `Round ${i + 1}: ${v || 0}`).join(' · ')}</div></div>`).join('')}</div>`}
const heroFaces = () => {const f = shuffle(faces()).slice(0, 4); return f.map((x, i) => bob(x, 'b' + (i + 1), ['left:2%;top:8%;--r:-10deg', 'right:2%;top:4%;--r:9deg', 'left:6%;top:42%;--r:7deg', 'right:5%;top:40%;--r:-8deg'][i])).join('')};
const nameVal = () => esc(L.name || '');

const V = {
home() {const who = user && user.email;
  return `<section class="hero">${heroFaces()}${HAT}<h1 class="pop-title">Out of the Hat!</h1><p>Grab your phones. Everybody plays from their own.</p></section>
  <section class="card center" style="gap:12px">
   <button class="btn" data-act="showHost">Host a game</button>
   <button class="btn alt" data-act="showJoin">Join with a code</button>
   <p class="small muted" style="margin:4px 0 0">${who ? `Signed in as ${esc(user.email)}${isApproved ? ' · family photos on' : ''}. <button class="link" data-act="signout">Sign out</button>${isAdmin ? ` <button class="link" data-act="admin">Manage photos &amp; hosts</button>` : ''}` : `Approved host? <button class="link" data-act="google">Sign in for family photos</button>`}</p>
  </section>`},
host() {return `<form class="card slips" id="hostForm" autocomplete="off"><h3 style="font-size:28px">Host a game</h3>
   <label class="field"><span>Your name</span><input name="name" maxlength="20" required value="${nameVal()}" placeholder="Your name"></label>
   ${isApproved ? `<label class="pl"><input type="checkbox" name="photos" checked style="width:24px;height:24px"> <b>Use the family photo stickers</b></label>` : (user && user.email ? `<p class="small muted" style="margin:0">${esc(user.email)} isn't an approved host yet, so this game uses cartoon stickers.</p>` : `<p class="small muted" style="margin:0">This game will use cartoon stickers. Approved host? <button class="link" type="button" data-act="google">Sign in first for family photos</button></p>`)}
   <button class="btn" type="submit">Create the game</button><button class="link" type="button" data-act="home">Back</button></form>`},
join() {return `<section class="hero">${HAT}<h1 class="pop-title" style="font-size:clamp(40px,11vw,60px)">You're invited!</h1></section>
  <form class="card slips" id="joinForm" autocomplete="off">
   <label class="field"><span>Game code</span><input name="code" maxlength="6" required value="${esc(view.code || '')}" placeholder="ABCDE" style="text-transform:uppercase;letter-spacing:.15em;font-weight:900"></label>
   <label class="field"><span>Your name</span><input name="name" maxlength="20" required value="${nameVal()}" placeholder="Your name"></label>
   <button class="btn" type="submit">Let me in!</button><button class="link" type="button" data-act="home">Back</button></form>`},
admin() {return `<section class="card"><h3 style="font-size:28px">Approved hosts</h3><p class="muted small">These Google accounts get the family photos when they host.</p><div id="hostList" class="small">Loading…</div>
   <form id="addHostForm" class="two" style="margin-top:10px"><input name="email" type="email" placeholder="name@gmail.com" required><button class="btn" type="submit" style="font-size:18px">Add</button></form></section>
  <section class="card"><h3 style="font-size:28px">Family photo stickers</h3><p class="muted small">Faces pop up during the game. Polaroids show on the Time's up and Champions screens.</p>
   <div id="stickerList">Loading…</div>
   <div class="two" style="margin-top:12px"><label class="btn" style="text-align:center;font-size:18px;padding:12px">Add a face<input type="file" accept="image/*" id="addFace" hidden></label><label class="btn alt" style="text-align:center;font-size:18px;padding:12px">Add a polaroid<input type="file" accept="image/*" id="addPola" hidden></label></div>
   <label class="link" style="display:block;text-align:center;margin-top:8px">Import a starter pack file<input type="file" accept=".json,application/json" id="importPack" hidden></label></section>
  <button class="pass" data-act="home">Done</button>`},
lobby() {const o = order(), host = isHost(), st = R.settings || {}, tm = []; for (let i = 0; i < o.length; i += 2) tm.push([o[i], o[i + 1]]);
  const ok = o.length >= 4 && o.length % 2 === 0;
  return `<section class="card center"><span class="chip">Game code</span><div class="code">${esc(code)}</div>
    <button class="btn alt" data-act="share" style="font-size:20px">Invite people (iMessage, text…)</button>
    <p class="small muted" style="margin:0">Or they open this site and type the code.</p>${isHost() && !R.stickers ? `<p class="small muted" style="margin:0">No family photos in this game. They show up when an approved host who's signed in hosts or joins.</p>` : ''}</section>
   <section class="card"><h3 style="font-size:26px">Teams</h3><p class="muted small" style="margin:2px 0 8px">${host ? 'Tap two people to swap them. Partners share a row.' : 'The host is setting up teams.'}</p>
    <div class="teams">${tm.map((p, t) => `<div class="team" style="--tc:${tc(t)}"><span>Team ${t + 1}</span>${p.map(u => u ? `<button class="who${sel === u ? ' sel' : ''}${u === user.uid ? ' me' : ''}" data-act="pickP" data-v="${u}">${players()[u].online === false ? '💤 ' : ''}${esc(pname(u))}</button>` : `<i class="empty">Waiting…</i>`).join('')}</div>`).join('')}</div>
    ${host ? `<div class="two" style="margin-top:12px"><button class="pass" data-act="shuffleTeams" style="font-size:17px">Shuffle teams</button>${sel && sel !== user.uid ? `<button class="pass" data-act="kick" data-v="${sel}" style="font-size:17px">Remove ${esc(pname(sel))}</button>` : '<span></span>'}</div>` : ''}</section>
   ${host ? `<section class="card"><div class="row"><span class="lbl">Slips of each kind</span><div class="seg">${[1, 2, 3].map(n => `<button data-act="per" data-v="${n}" aria-pressed="${(st.per || 2) === n}">${n}</button>`).join('')}</div></div>
    <div class="row"><span class="lbl">Turn timer</span><div class="seg">${[30, 45, 60, 90].map(n => `<button data-act="secs" data-v="${n}" aria-pressed="${(st.secs || 60) === n}">${n}s</button>`).join('')}</div></div>
    <p class="muted small" style="margin:6px 0 0">${o.length} players · ${ok ? o.length / 2 + ' teams' : 'need an even number, at least 4'}</p></section>
    <button class="btn" data-act="write" ${ok ? '' : 'disabled'}>Let's go! Everyone writes slips</button><p class="or">or skip the writing</p><button class="btn alt" data-act="randomize" ${ok ? '' : 'disabled'}>Let's go! Randomize the slips</button>`
   : `<section class="center">${says('Waiting on the host…')}</section>`}`},
writing() {const me = players()[user.uid] || {}, per = R.settings?.per || 2, o = order(), done = o.filter(u => players()[u].done).length;
  const status = `<ul class="status">${o.map(u => `<li><span>${esc(pname(u))}</span><b>${players()[u].done ? '✓ In the hat' : 'Writing…'}</b></li>`).join('')}</ul>`;
  const hostBox = isHost() ? `<section class="card center"><p class="muted" style="margin:0">${done} of ${o.length} done</p>
    <button class="btn" data-act="begin" ${done === o.length && o.length >= 4 && o.length % 2 === 0 ? '' : 'disabled'}>Start the game!</button>
    ${done < o.length ? `<button class="pass" data-act="randomRest" style="font-size:17px">Fill in random slips for anyone still writing</button>` : ''}</section>` : '';
  if (!me.done) return `<form class="card slips" id="slipForm" autocomplete="off"><div><span class="chip">${esc(pname(user.uid))}'s secret slips</span></div>
    ${CATS.map(([k, l]) => `<div class="cat-${k}"><h3>${l}</h3><div class="grid">${Array.from({length: per}, (_, j) => `<div class="row"><input type="text" name="${k}" maxlength="60" placeholder="${l}${per > 1 ? ' ' + (j + 1) : ''}" required><button type="button" class="dice" data-act="rollOne" data-v="${k}" aria-label="Random ${l}">🎲</button></div>`).join('')}</div></div>`).join('')}
    <button class="pass" type="button" data-act="randomMine" style="font-size:17px">Fill mine with random pop culture</button>
    <button class="btn" type="submit">Toss them in the hat!</button></form>${hostBox}`;
  return `<section class="card center"><h2>You're in the hat!</h2>${says(done === o.length ? 'Everybody\'s done!' : 'Waiting on the slowpokes…')}${status}</section>${hostBox}`},
intro() {const r = ROUNDS[G().round || 1];
  return `<section class="center card"><div class="burst"><span>${G().round}</span></div>${says(SAY.round[G().round])}<span class="chip">Round ${G().round} of 3</span><h2>${r.name}</h2><p class="rule">${r.rule}</p>
   <ol class="order">${arr(G().turnOrder).map(t => `<li style="--tc:${tc(t)}">${esc(tname(t))}</li>`).join('')}</ol>
   ${isHost() ? `<button class="btn" data-act="intro">Bring it on!</button>` : `<p class="muted" style="margin:0">Waiting for the host to start the round…</p>`}</section>
   ${(G().round || 1) > 1 ? `<section class="card"><h3 style="font-size:26px;margin-bottom:12px">Leaderboard</h3>${scoreboard()}</section>` : ''}`},
ready() {const t = curTeam(), d = describer(), q = guesser(), mine = myTeam() === t;
  return `<section class="center card"><span class="chip">Round ${G().round} · ${ROUNDS[G().round].name}</span>${says(pick(SAY.ready))}<p class="muted" style="margin:0;font-weight:900">${mine ? "You're up!" : 'Up next'}</p><h2 class="teamname" style="--tc:${tc(t)}">${esc(tname(t))}</h2>
   <div class="roles"><div><span>Describes</span><b>${esc(pname(d))}</b></div><div><span>Guesses</span><b>${esc(pname(q))}</b></div></div>
   ${mine || isHost() ? `<button class="pass" data-act="swap" style="font-size:17px;min-height:44px">Swap roles</button>` : ''}
   <p class="rule">${ROUNDS[G().round].rule}</p><p class="muted" style="margin:0">${arr(G().pot).length} slips left in the hat</p>
   ${d === user.uid ? `<button class="btn" data-act="go" style="font-size:26px">Start the clock! ${fmt((R.settings?.secs || 60) * 1000)}</button>` : `<p class="muted" style="margin:0;font-weight:900">${esc(pname(d))} starts the clock on their phone.</p>`}</section>
   <ol class="order">${arr(G().turnOrder).map((x, i) => `<li class="${i === G().pos ? 'now' : ''}" style="--tc:${tc(x)}">${esc(tname(x))}</li>`).join('')}</ol>`},
play() {const g = G(), d = describer(), me = d === user.uid, s = slip(g.cur), rem = g.paused ? g.left : g.endAt - now(), vis = me && !g.paused && Date.now() < showUntil;
  const timer = `<div class="timer${rem <= 10000 ? ' low' : ''}${rem <= 5000 ? ' panic' : ''}" id="tm"><div class="clock" id="clock" style="--p:${Math.max(0, rem / ((R.settings?.secs || 60) * 10))}"><span class="big" id="time">${fmt(rem)}</span></div><div class="got"><span>Points this turn</span><b>${arr(g.got).length}</b></div>${me ? `<button class="ghost" data-act="pause" style="min-height:44px">${g.paused ? 'Resume' : 'Pause'}</button>` : ''}</div>`;
  if (!me) return `${timer}<div class="watch">${g.paused ? '<span class="big">Paused</span>' : `<span class="chip">${esc(tname(curTeam()))}</span><span class="big">${esc(pname(d))} is describing</span><span class="rule" style="font-size:18px">${myTeam() === curTeam() ? 'Guess out loud!' : 'No helping. Mouths shut!'}</span>`}</div><div class="meta"><span>Round ${g.round}: ${ROUNDS[g.round].name}</span><span>${arr(g.pot).length} in the hat</span></div>`;
  return `${timer}<button class="slip${vis && lastPopShown !== g.cur ? ' pop' : ''}" data-act="peek" aria-label="Show the slip for 2 seconds">${g.paused ? `<span class="big">Paused</span><span class="hint">Slip hidden</span>` : (vis ? `<span class="chip">${s ? CATS.find(c => c[0] === s.c)[1] + (s.by === 'hat' ? ' · fresh from the hat' : '') : ''}</span><span class="big">${s ? esc(s.t) : ''}</span><span class="hint">Hides in 2 seconds</span>` : `<span class="q">?</span><span class="hint">Hidden. Tap to peek again</span>`)}</button>
   <div class="acts"><button class="pass" data-act="pass" ${g.paused ? 'disabled' : ''}>Pass</button><button class="btn" data-act="point" ${g.paused ? 'disabled' : ''}>Point!</button></div>
   <div class="meta"><span>Round ${g.round}: ${ROUNDS[g.round].name}</span><span>${arr(g.pot).length} in the hat</span></div>`},
review() {const g = G(), t = curTeam(), got = arr(g.got), n = got.filter(id => (g.flags || {})[id]).length, last = (g.pos || 0) === arr(g.turnOrder).length - 1, can = isHost() || myTeam() === t;
  const cheer = n === 0 ? 'Oof. Not a single one.' : n < 3 ? 'Hey, points are points!' : n < 6 ? 'Nice work!' : n < 9 ? 'On fire!' : 'Absolute legends!', P = polas();
  return `<section class="center"><div class="stamp">Time's up!</div>${P.length ? pola(pick(P).src, 'Live look at ' + tname(t), pick([-5, -3, 3, 5])) : ''}<h2 class="pop-title" style="font-size:clamp(44px,12vw,64px)">${n} point${n === 1 ? '' : 's'}</h2><p class="sub">${cheer} ${esc(tname(t))}</p>${can ? `<p class="sub" style="font-weight:700;font-size:15px">Tap a slip to take the point back if it didn't count.</p>` : ''}</section>
   ${got.length ? `<ul class="list">${got.map(id => `<li><button data-act="flag" data-v="${id}" aria-pressed="${!!(g.flags || {})[id]}" ${can ? '' : 'disabled'}><span>${esc(slip(id)?.t)}</span><b>${(g.flags || {})[id] ? '+1' : '0'}</b></button></li>`).join('')}</ul>` : ''}
   ${can ? `<button class="btn" data-act="next">${last ? ((g.round || 1) < 3 ? 'Wrap up round ' + g.round : 'Who won?!') : 'Next team!'}</button>` : `<p class="sub" style="text-align:center">Waiting for ${esc(tname(t))} to tap Next…</p>`}
   <section class="card"><h3 style="font-size:24px;margin-bottom:12px">Leaderboard</h3>${scoreboard()}</section>`},
over() {const tm = teams(), tot = tm.map((_, t) => score(t)), mx = Math.max(...tot), mn = Math.min(...tot), w = tot.map((v, t) => v === mx ? t : -1).filter(t => t >= 0), lo = tot.map((v, t) => v === mn ? t : -1).filter(t => t >= 0), P = shuffle(polas()).slice(0, 2);
  return `<section class="hero">${CHEERS}<span class="chip">Game over</span><h2 class="win pop-title">${w.length > 1 ? "It's a tie!" : 'Champions!'}</h2><h2 class="teamname" style="--tc:${tc(w[0])};font-size:clamp(30px,8vw,44px)">${w.map(t => esc(tname(t))).join(' and ')}</h2><p>${mx} points across three rounds</p></section>
   ${P.length ? `<div class="polas">${P.map((p, i) => pola(p.src, p.cap || 'Hall of Fame', i ? 4 : -5)).join('')}</div>` : ''}
   ${tm.length > 1 && mn < mx ? `<div class="last">Last place, ${lo.map(t => esc(tname(t))).join(' and ')}: you know what to do. Cheers!</div>` : ''}
   <section class="card"><h3 style="font-size:26px;margin-bottom:12px">Final scores</h3>${scoreboard()}</section>
   ${isHost() ? `<div class="two"><button class="btn" data-act="again" style="font-size:19px">Run it back!</button><button class="pass" data-act="lobby" style="font-size:18px">Change teams</button></div>` : `<p class="sub" style="text-align:center">Waiting for the host to run it back…</p>`}`}
};
let lastPopShown = null;
const STABLE = new Set(['home', 'host', 'join', 'admin', 'writing-form']);
function render(force) {
  let name, key;
  if (!code || !R) {name = view.name; key = name}
  else {name = G().phase || 'lobby'; if (name === 'writing' && !(players()[user.uid] || {}).done) key = 'writing-form'; else key = name}
  hdr.innerHTML = code && R ? `<button class="ghost" data-act="scores">Scores</button> <button class="ghost" data-act="leave">Leave</button>` : '';
  if (!force && key === lastKey && STABLE.has(key)) return;
  if (key === 'writing-form' && lastKey === key && document.getElementById('slipForm')) return;
  const scrollTop = key !== lastKey;
  lastKey = key;
  app.innerHTML = (V[name] || V.home)();
  if (name === 'play') lastPopShown = G().cur;
  if (scrollTop) scrollTo(0, 0);
}

/* ---------- events ---------- */
document.addEventListener('click', e => {const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; A[b.dataset.act]?.(b.dataset.v, b)});
app.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, fd = new FormData(f), btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'hostForm') {L.name = fd.get('name').trim(); saveL(); await hostRoom(L.name, !!fd.get('photos'))}
    else if (f.id === 'joinForm') {L.name = fd.get('name').trim(); saveL(); await joinRoom(fd.get('code'), L.name)}
    else if (f.id === 'slipForm') {
      const up = {}; let k2 = 0;
      for (const [k] of CATS) for (const inp of f.querySelectorAll(`[name=${k}]`)) {const v = inp.value.trim(); if (!v) {inp.focus(); toast('Fill in every slip first!'); if (btn) btn.disabled = false; return}
        up[`slips/${user.uid.slice(0, 8)}${Date.now().toString(36)}${k2++}`] = {c: k, t: v, by: user.uid}}
      up[`players/${user.uid}/done`] = true;
      // players can only write their own slips and their own player node, so write them one by one
      for (const [p, v] of Object.entries(up)) await set(rpath(p), v);
      if (btn) burst(...center(btn), 20); tune([659, 880], 80);
    }
    else if (f.id === 'addHostForm') {await adminAddHost(fd.get('email')); return}
  } catch (err) {console.error(err); toast('Something went wrong: ' + (err.code || err.message))}
  if (btn) btn.disabled = false;
});
app.addEventListener('change', e => {
  if (e.target.id === 'addFace' || e.target.id === 'addPola') {const f = e.target.files[0]; if (f) openCrop(f, e.target.id === 'addFace')}
  if (e.target.id === 'importPack') importPack(e.target.files[0]);
});
setInterval(() => {
  if (!R) return; const g = G();
  if (g.phase !== 'play') return;
  const rem = g.paused ? g.left : g.endAt - now();
  const te = document.getElementById('time'), cl = document.getElementById('clock'), tm = document.getElementById('tm');
  if (te) te.textContent = fmt(rem); if (cl) cl.style.setProperty('--p', Math.max(0, rem / ((R.settings?.secs || 60) * 10)));
  if (tm) {tm.classList.toggle('low', rem <= 10000); tm.classList.toggle('panic', rem <= 5000)}
  const s = Math.ceil(rem / 1000); if (!g.paused && s <= 5 && s > 0 && s !== tick.last) {tick.last = s; tone(520 + (5 - s) * 80, .1)}
  if (!g.paused && rem <= 0 && !tick.busy) {tick.busy = true; tx(x => {if (x.phase !== 'play' || x.paused || now() < x.endAt) return false; x.phase = 'review'; x.cur = null}).finally(() => setTimeout(() => tick.busy = false, 1500))}
  const vis = describer() === user.uid && !g.paused && Date.now() < showUntil; if (vis !== tick.vis) {tick.vis = vis; render(true)}
}, 200);
const tick = {};

/* ---------- admin ---------- */
async function loadAdmin() {
  const hl = document.getElementById('hostList'), sl = document.getElementById('stickerList'); if (!hl) return;
  try {const a = (await get(ref(db, 'approved'))).val() || {};
    hl.innerHTML = Object.keys(a).length ? `<ul class="status">${Object.keys(a).map(k => `<li><span>${esc(k.replace(/,/g, '.'))}</span><button class="link" data-act="delHost" data-v="${esc(k)}">Remove</button></li>`).join('')}</ul>` : '<p class="muted">Only you so far.</p>'} catch (e) {hl.textContent = 'Only the owner can manage hosts.'}
  try {const st = (await get(ref(db, 'stickers/family'))).val() || {}, f = st.faces || {}, p = st.polas || {};
    sl.innerHTML = `<p class="small"><b>${Object.keys(f).length}</b> faces · <b>${Object.keys(p).length}</b> polaroids</p><div class="thumbs">${Object.entries(f).map(([k, v]) => `<figure><img src="${esc(v)}" alt=""><button data-act="delSticker" data-v="faces/${esc(k)}" aria-label="Delete">×</button></figure>`).join('')}${Object.entries(p).map(([k, v]) => `<figure class="wide"><img src="${esc(v.src)}" alt=""><button data-act="delSticker" data-v="polas/${esc(k)}" aria-label="Delete">×</button></figure>`).join('')}</div>`} catch (e) {sl.textContent = "Couldn't load stickers."}
}
async function adminAddHost(email) {
  if (!email) {const i = document.querySelector('#addHostForm input'); email = i && i.value}
  if (!email || !/@/.test(email)) return toast('Enter an email address');
  await set(ref(db, 'approved/' + emailKey(email)), true); toast('Added ' + email); loadAdmin();
  const i = document.querySelector('#addHostForm input'); if (i) i.value = '';
}
async function importPack(file) {
  if (!file) return; try {const data = JSON.parse(await file.text()); const up = {};
    for (const [k, v] of Object.entries(data.faces || {})) up['faces/' + k] = v;
    for (const [k, v] of Object.entries(data.polas || {})) up['polas/' + k] = v;
    await update(ref(db, 'stickers/family'), up); toast(`Imported ${Object.keys(up).length} stickers!`); loadAdmin()} catch (e) {toast('Import failed: ' + (e.code || e.message))}
}
let crop = null;
function openCrop(file, isFace) {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    modal.innerHTML = `<div class="card center" style="gap:12px"><h3 style="font-size:24px">${isFace ? 'Center the face' : 'Frame the photo'}</h3><p class="small muted" style="margin:0">Drag to move. Use the slider to zoom.</p>
      <div class="crop${isFace ? '' : ' wide'}" id="cropBox"><img id="cropImg" src="${url}" alt=""></div>
      <input type="range" id="cropZoom" min="1" max="4" step="0.01" value="1" style="width:100%">
      ${isFace ? '' : '<input id="cropCap" maxlength="30" placeholder="Caption (e.g. Hall of Fame)" style="width:100%">'}
      <div class="two"><button class="pass" data-act="close">Cancel</button><button class="btn" data-act="cropSave">Save</button></div></div>`;
    const box = document.getElementById('cropBox'), el = document.getElementById('cropImg'), W = box.clientWidth, H = box.clientHeight;
    const base = Math.max(W / img.width, H / img.height);
    crop = {img, isFace, W, H, base, z: 1, x: (W - img.width * base) / 2, y: (H - img.height * base) / 2};
    const draw = () => {const s = crop.base * crop.z; crop.x = Math.min(0, Math.max(W - img.width * s, crop.x)); crop.y = Math.min(0, Math.max(H - img.height * s, crop.y)); el.style.transform = `translate(${crop.x}px,${crop.y}px) scale(${s})`};
    draw();
    document.getElementById('cropZoom').oninput = e => {const s0 = crop.base * crop.z, nz = +e.target.value, s1 = crop.base * nz; crop.x = W / 2 - (W / 2 - crop.x) * s1 / s0; crop.y = H / 2 - (H / 2 - crop.y) * s1 / s0; crop.z = nz; draw()};
    let drag = null;
    box.onpointerdown = e => {drag = [e.clientX - crop.x, e.clientY - crop.y]; box.setPointerCapture(e.pointerId)};
    box.onpointermove = e => {if (drag) {crop.x = e.clientX - drag[0]; crop.y = e.clientY - drag[1]; draw()}};
    box.onpointerup = () => drag = null;
  };
  img.src = url;
}
async function cropSave() {
  if (!crop) return; const {img, isFace, W, H, base, z, x, y} = crop, s = base * z;
  const ow = isFace ? 180 : 600, oh = isFace ? 180 : 450, c = document.createElement('canvas'); c.width = ow; c.height = oh;
  c.getContext('2d').drawImage(img, -x / s, -y / s, W / s, H / s, 0, 0, ow, oh);
  let data = c.toDataURL('image/webp', .8); if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', .8);
  const id = Date.now().toString(36), cap = document.getElementById('cropCap')?.value.trim() || 'Hall of Fame';
  try {await set(ref(db, `stickers/family/${isFace ? 'faces' : 'polas'}/${id}`), isFace ? data : {src: data, cap}); toast('Saved!')} catch (e) {toast('Save failed: ' + (e.code || e.message))}
  modal.innerHTML = ''; crop = null; loadAdmin();
}
