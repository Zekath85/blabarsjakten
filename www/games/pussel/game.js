import * as P from './logic.js';
import { SONGS, FIRST_SONG } from './songs.js';
import { sfx } from './sounds.js'; // Pussels egna, mjuka ljud
import { settings, playClip, stop } from '../../shared/audio.js';
import { ask } from '../../shared/dialog.js';
import { music } from '../../shared/music.js';
import { MENU_SONG } from '../../shared/menu-song.js';
import { ICONS, fillIcons } from '../../shared/icons.js';

const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CELL = 160, PAD = Math.ceil(CELL * P.KNOB), BOX = CELL + 2 * PAD; // en ruta på bordet, och bitens ruta med plats för knoppar
const TILT = 16; // kamerans lutning i grader (helikopterperspektiv)
const EDGE = 70; // så nära skärmkanten som kameran börjar följa med när man drar en bit

// Berättaren: korta repliker (texterna läses också av scripts/make-voices-eleven.mjs --pussel).
const LINES = { pick: 'Välj en bild.', find: 'Hitta en bit i högen.', put: 'Lägg biten i pusslet.', done: 'Bra jobbat! Pusslet är klart!' };
const say = key => playClip(`voice/${key}.mp3`, LINES[key], undefined, 'dice');
const saidOnce = new Set();
const sayOnce = key => { if (!saidOnce.has(key)) { saidOnce.add(key); say(key); } };

// ---------- Val som sparas ----------
let prefs = { picture: P.PICTURES[0].id, shape: 'square', count: 9, mode: 'small', hint: true, song: FIRST_SONG, layout: 'two' }; // layout: 'two' = två vyer, 'one' = allt i en vy
try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem('pussel-prefs') || '{}') }; } catch {}
if (!P.PICTURES.some(p => p.id === prefs.picture)) prefs.picture = P.PICTURES[0].id;
if (!P.COUNTS[prefs.count]) prefs.count = 9;
if (!SONGS[prefs.song]) prefs.song = FIRST_SONG;
const savePrefs = () => { try { localStorage.setItem('pussel-prefs', JSON.stringify(prefs)); } catch {} };
const picFile = id => `bilder/${P.PICTURES.find(p => p.id === id).file}`;

// ---------- 1. Valskärmen ----------
function show(id) { document.querySelectorAll('.screen').forEach(s => (s.hidden = s.id !== id)); }
const SHAPE_NAME = { square: 'Rutor', classic: 'Klassiska', wavy: 'Vågiga' };
const shapeIcon = s => `<svg viewBox="-12 -12 64 64"><path d="${P.piecePath({ t: s === 'square' ? 0 : 1, r: s === 'square' ? 0 : -1, b: s === 'square' ? 0 : 1, l: s === 'square' ? 0 : -1 }, 40, 40, s)}" fill="#ffd54f" stroke="#fff4c9" stroke-width="3"/></svg>`;
function renderSetup() {
  $('#resumeBtn').hidden = !localStorage.getItem('pussel-save');
  // Bara bilderna för valt läge (2 år: enkla, 3 år och äldre: fler detaljer).
  if (!P.picturesFor(prefs.mode).some(p => p.id === prefs.picture)) prefs.picture = P.picturesFor(prefs.mode)[0].id;
  $('#pics').innerHTML = P.picturesFor(prefs.mode).map(p =>
    `<button class="pic-card ${p.id === prefs.picture ? 'on' : ''}" data-pic="${p.id}" aria-label="${p.name}"><img src="${picFile(p.id)}" alt="" loading="lazy"><span>${p.name}</span></button>`).join('');
  const pill = (id, label, buttons) => ($(id).innerHTML = `<span class="lbl">${label}</span>${buttons}`);
  pill('#shapes', 'Form', P.SHAPES.map(s => `<button class="size ${s === prefs.shape ? 'on' : ''}" data-shape="${s}">${shapeIcon(s)}<small>${SHAPE_NAME[s]}</small></button>`).join(''));
  pill('#counts', 'Bitar', Object.keys(P.COUNTS).map(n => `<button class="size round-n ${+n === prefs.count ? 'on' : ''}" data-count="${n}">${n}</button>`).join(''));
  pill('#modes', 'Ålder', [['small', '2 år'], ['big', '3 år och äldre']].map(([m, t]) => `<button class="size wide ${m === prefs.mode ? 'on' : ''}" data-mode="${m}"><small>${t}</small></button>`).join(''));
  pill('#hints', 'Bilden', [[true, 'Visas svagt'], [false, 'Dold']].map(([h, t]) => `<button class="size wide ${h === prefs.hint ? 'on' : ''}" data-hint="${h}"><small>${t}</small></button>`).join(''));
}
$('#setup').addEventListener('click', e => {
  const b = e.target.closest('[data-pic],[data-shape],[data-count],[data-mode],[data-hint]');
  if (!b) return;
  const d = b.dataset;
  if (d.pic) prefs.picture = d.pic;
  if (d.shape) prefs.shape = d.shape;
  if (d.count) prefs.count = +d.count;
  if (d.mode) prefs.mode = d.mode;
  if (d.hint) prefs.hint = d.hint === 'true';
  savePrefs(); sfx.pop(); renderSetup();
});
$('#startBtn').onclick = () => { sfx.click(); newPuzzle(); };

// ---------- 2. Pusslet ----------
let puzzle = null, st = null, els = [], pilePos = {}, view = 'pile', selected = null, playing = false;
const cam = { x: 0, y: 0, z: 1 };
let fit = { x: 0, y: 0, z: 1 };
const zoomedIn = () => cam.z > fit.z * 1.02;

function newPuzzle() {
  puzzle = P.makePuzzle(prefs.count, prefs.shape);
  st = P.createState(puzzle, prefs.mode);
  st.pile.sort(() => Math.random() - 0.5); // blanda
  begin();
}
function begin() {
  playing = true; selected = null; pilePos = {}; Object.assign(pz, { z: 1, x: 0, y: 0 });
  show('play');
  buildBoard();
  applyLayout();
  setView('pile');
  layoutPile(true); // efter setView: högen måste synas för att ha en storlek
  st.pile.forEach(id => placeEl(id));
  music.play(SONGS[prefs.song]);
  sayOnce('find');
}

// En bit: bildens rätta del, klippt efter bitens form. Ritas en gång och flyttas sedan bara med transform.
function pieceEl(p) {
  const d = P.piecePath(p.edges, CELL, CELL, puzzle.shape), el = document.createElement('div');
  el.className = 'pc'; el.dataset.id = p.id;
  el.innerHTML = `<svg width="${BOX}" height="${BOX}" viewBox="${-PAD} ${-PAD} ${BOX} ${BOX}"><defs><clipPath id="clip${p.id}"><path d="${d}"/></clipPath></defs>` +
    `<path class="sh" d="${d}" transform="translate(5 8)"/>` +
    `<image href="${picFile(prefs.picture)}" x="${-p.col * CELL}" y="${-p.row * CELL}" width="${puzzle.cols * CELL}" height="${puzzle.rows * CELL}" preserveAspectRatio="none" clip-path="url(#clip${p.id})"/>` +
    `<path class="edge" d="${d}"/></svg>`;
  return el;
}
function buildBoard() {
  const tw = puzzle.cols * CELL, th = puzzle.rows * CELL, table = $('#table');
  table.style.width = tw + 'px'; table.style.height = th + 'px';
  $('#hintPic').src = picFile(prefs.picture);
  $('#hintPic').hidden = !prefs.hint;
  // Spåren på bordet: varje bits riktiga form (med knoppar och hål), så att en lagd bit passar exakt i sitt spår.
  $('#slots').setAttribute('viewBox', `0 0 ${tw} ${th}`);
  $('#slots').innerHTML = puzzle.pieces.map(p => `<path d="${P.piecePath(p.edges, CELL, CELL, puzzle.shape)}" transform="translate(${p.col * CELL} ${p.row * CELL})"/>`).join('');
  document.querySelectorAll('#table .corner').forEach(c => { const k = +c.dataset.c; c.style.left = (k === 1 || k === 2 ? tw : 0) + 'px'; c.style.top = (k >= 2 ? th : 0) + 'px'; });
  table.querySelectorAll('.pc').forEach(e => e.remove());
  $('#pileView').innerHTML = '';
  els = puzzle.pieces.map(pieceEl);
  els.forEach((_, id) => placeEl(id));
  camFitted = false; // kameran ställs in när pusselvyn syns (en dold vy har ingen storlek)
}
let camFitted = false;
const cellOf = id => Object.keys(st.cells).find(k => st.cells[k] === id);
// Lägg bitens element där den hör hemma: i högen, lagd på en ruta, eller lös på bordet.
function placeEl(id, animate = false) {
  const el = els[id];
  el.classList.toggle('sel', id === selected);
  el.style.transition = animate && !settings.get('calm') ? 'transform .2s ease-out' : '';
  if (st.pile.includes(id)) {
    if (el.parentNode !== $('#pileView')) $('#pileView').append(el);
    el.className = 'pc in-pile' + (id === selected ? ' sel' : '');
    const p = pilePos[id] || (pilePos[id] = freePileSpot());
    el.style.transform = `translate(${pz.x + p.x * pz.z}px, ${pz.y + p.y * pz.z}px) rotate(${p.r}deg) scale(${pileScale * pz.z}) translate(${-BOX / 2}px, ${-BOX / 2}px)`;
    return;
  }
  if (el.parentNode !== $('#table')) $('#table').append(el);
  const c = cellOf(id);
  const pos = c ? { x: +c.split(',')[0] + 0.5, y: +c.split(',')[1] + 0.5 } : st.loose[id];
  el.className = 'pc ' + (c ? 'placed' : 'loose') + (c && st.mode === 'small' ? ' fixed' : '');
  setBoardPos(el, pos.x, pos.y);
}
const setBoardPos = (el, x, y) => (el.style.transform = `translate(${(x - 0.5) * CELL - PAD}px, ${(y - 0.5) * CELL - PAD}px)`);

// ---------- Högen ----------
let pileScale = 0.6, pileNeedsLayout = false, lastArea = null;
const pz = { z: 1, x: 0, y: 0 }; // zoom i högen (nyp med två fingrar). 1 = allt syns.
// Ytan där bitarna ligger. En dold vy har ingen storlek: då används senaste kända ytan.
function pileArea() {
  const r = $('#pileView').getBoundingClientRect();
  if (r.width > 0 && r.height > 0) lastArea = { l: 20, t: 96, r: r.width - 20, b: r.height - 110 };
  return lastArea || { l: 20, t: 96, r: innerWidth - 20, b: innerHeight - 110 };
}
const pileVisible = () => $('#pileView').getBoundingClientRect().width > 0;
function layoutPile(all) {
  if (!pileVisible()) { if (all) pileNeedsLayout = true; return; } // sprids ut när högen syns
  pileNeedsLayout = false;
  const a = pileArea(), n = Math.max(1, st.pile.length), aw = a.r - a.l, ah = a.b - a.t;
  pileScale = clamp(Math.sqrt((aw * ah) / n) / BOX * 0.95, 0.3, 0.85);
  if (!all) return;
  const cols = Math.max(1, Math.round(Math.sqrt((n * aw) / ah))), rows = Math.ceil(n / cols);
  st.pile.forEach((id, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    pilePos[id] = { x: a.l + (c + 0.5) * aw / cols + (Math.random() - 0.5) * 18, y: a.t + (r + 0.5) * ah / rows + (Math.random() - 0.5) * 18, r: (Math.random() - 0.5) * 22 };
  });
}
function freePileSpot() { const a = pileArea(); return { x: a.l + Math.random() * (a.r - a.l), y: a.t + Math.random() * (a.b - a.t), r: (Math.random() - 0.5) * 22 }; }
const placePile = (animate = false) => st.pile.forEach(id => placeEl(id, animate));
// Knappen Sprid ut: alla bitar i högen läggs ut i prydliga rader (blandade), och zoomen återställs.
function spreadPile() {
  Object.assign(pz, { z: 1, x: 0, y: 0 });
  st.pile.sort(() => Math.random() - 0.5);
  layoutPile(true); placePile(true); sfx.pop();
}
$('#spreadBtn').onclick = e => { e.stopPropagation(); spreadPile(); };

const pp = new Map(); // fingrar på högen
let pileDrag = null, pilePinch = null, pilePan = null;
$('#pileView').addEventListener('pointerdown', e => {
  // Första fingret i en ny beröring: glöm gamla fingrar (ett finger som släpptes utanför högen kom aldrig tillbaka, och då trodde högen att två fingrar var nere).
  if (e.isPrimary) { pp.clear(); pilePinch = null; }
  pp.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { $('#pileView').setPointerCapture(e.pointerId); } catch {}
  if (pp.size === 2) { // två fingrar: zooma högen (en bit man drar går tillbaka)
    if (pileDrag) { const p = pilePos[pileDrag.id]; p.x = pileDrag.x0; p.y = pileDrag.y0; placeEl(pileDrag.id); pileDrag = null; }
    pilePan = pileSwipe = null;
    const [a, b] = [...pp.values()];
    pilePinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, ...pz };
    return;
  }
  if (pp.size > 2) return;
  const el = e.target.closest('.pc');
  if (!el) { pilePan = { sx: e.clientX, sy: e.clientY, x0: pz.x, y0: pz.y }; return; }
  const id = +el.dataset.id;
  try { el.setPointerCapture(e.pointerId); } catch {}
  $('#pileView').append(el); // överst
  pileDrag = { id, el, sx: e.clientX, sy: e.clientY, x0: pilePos[id].x, y0: pilePos[id].y, moved: false };
});
$('#pileView').addEventListener('pointermove', e => {
  if (!pp.has(e.pointerId)) return;
  pp.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pilePinch && pp.size >= 2) {
    const [a, b] = [...pp.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    pz.z = clamp(pilePinch.z * d / pilePinch.d0, 1, 3);
    pz.x = mx - (pilePinch.mx - pilePinch.x) * (pz.z / pilePinch.z);
    pz.y = my - (pilePinch.my - pilePinch.y) * (pz.z / pilePinch.z);
    if (pz.z <= 1.01) Object.assign(pz, { z: 1, x: 0, y: 0 });
    return placePile();
  }
  if (pilePan && pz.z > 1.02) { pz.x = pilePan.x0 + e.clientX - pilePan.sx; pz.y = pilePan.y0 + e.clientY - pilePan.sy; return placePile(); }
  if (!pileDrag) return;
  const dx = e.clientX - pileDrag.sx, dy = e.clientY - pileDrag.sy;
  if (Math.hypot(dx, dy) > 8) pileDrag.moved = true;
  const p = pilePos[pileDrag.id];
  p.x = pileDrag.x0 + dx / pz.z; p.y = pileDrag.y0 + dy / pz.z;
  placeEl(pileDrag.id);
});
const endPileDrag = e => {
  pp.delete(e.pointerId);
  if (pilePinch) { if (pp.size < 2) pilePinch = null; return; }
  pilePan = null;
  if (!pileDrag) return;
  const { id, moved } = pileDrag;
  pileDrag = null;
  if (moved) return sfx.drop();
  // Ett tryck: välj biten och ta den till pusslet.
  const prev = selected;
  selected = id;
  if (prev !== null && prev !== id) placeEl(prev);
  placeEl(id);
  sfx.pick();
  if (split()) carry(id); else setView('board'); // biten följer med till pusslet direkt
};
// Ett snabbt svep: minst 110 px i sidled, mest vågrätt, på under en halv sekund. dir: 1 = åt höger, -1 = åt vänster.
const isSwipe = (s, e, dir) => { const dx = (e.clientX - s.sx) * dir, dy = Math.abs(e.clientY - s.sy); return dx > 110 && dy < dx / 2 && performance.now() - s.t < 500; };
let pileSwipe = null;
$('#pileView').addEventListener('pointerdown', e => { if (!e.target.closest('.pc') && pp.size === 1 && pz.z <= 1.02) pileSwipe = { sx: e.clientX, sy: e.clientY, t: performance.now() }; });
$('#pileView').addEventListener('pointerup', e => {
  // Svep åt vänster på högen: tillbaka till pusslet (bara när högen inte är inzoomad).
  if (pileSwipe && !split() && isSwipe(pileSwipe, e, -1)) { pileSwipe = null; sfx.click(); return setView('board'); }
  pileSwipe = null;
});
$('#pileView').addEventListener('pointerup', endPileDrag);
$('#pileView').addEventListener('pointercancel', e => { pp.delete(e.pointerId); pileDrag = pilePan = pileSwipe = null; if (pp.size < 2) pilePinch = null; });

// ---------- Byta vy ----------
function resetTouch() { if (drag) cancelDrag(); pan = pinch = null; pointers.clear(); }
document.addEventListener('visibilitychange', resetTouch);
// Den valda biten följer med till pusslet: den läggs lös mitt på bordets synliga del, redo att dras.
function carry(id) {
  if (!camFitted) { fitCamera(); camFitted = true; }
  const r = $('#cam').getBoundingClientRect(), p = toBoard(r.left + r.width / 2, r.top + r.height / 2);
  P.pickUp(st, id); st.loose[id] = p;
  selected = null;
  placeEl(id);
  els[id].classList.add('arrive');
  setTimeout(() => els[id].classList.remove('arrive'), 500);
  sayOnce('put');
  updateSwitch(); save();
}
// En vy (pusslet till vänster, högen till höger) eller två vyer som man växlar mellan.
const split = () => prefs.layout === 'one';
function applyLayout() {
  $('#play').classList.toggle('split', split());
  $('#switchBtn').hidden = split();
  $('#layoutBtn').innerHTML = split()
    ? '<svg viewBox="0 0 40 40"><rect x="7" y="9" width="26" height="22" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M16 15 L22 20 L16 25" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg viewBox="0 0 40 40"><rect x="5" y="9" width="30" height="22" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M22 9 V31" stroke="#fff" stroke-width="3.5"/></svg>';
  $('#layoutBtn').setAttribute('aria-label', split() ? 'Två vyer' : 'Allt i en vy');
}
$('#layoutBtn').onclick = () => {
  prefs.layout = split() ? 'two' : 'one'; savePrefs(); sfx.click();
  applyLayout();
  camFitted = false;
  setView(view);
  layoutPile(true); st.pile.forEach(id => placeEl(id));
};
function setView(v) {
  resetTouch(); // en vy som byts mitt i ett drag: biten går tillbaka
  view = v;
  $('#pileView').hidden = !split() && v !== 'pile';
  $('#boardView').hidden = !split() && v !== 'board';
  if (split()) { if (!camFitted) { fitCamera(); camFitted = true; } invalidate(); st.pile.forEach(id => placeEl(id)); updateSwitch(); return; }
  $('#play').dataset.view = v;
  if (v === 'board') {
    if (!camFitted) { fitCamera(); camFitted = true; }
    invalidate();
    if (selected !== null && st.pile.includes(selected)) carry(selected);
  } else {
    layoutPile(pileNeedsLayout); // sprids ut nu om det inte gick medan högen var dold
    placePile();
  }
  updateSwitch();
}
function updateSwitch() {
  const b = $('#switchBtn'), left = puzzle.pieces.length - Object.keys(st.cells).length;
  b.innerHTML = view === 'pile' ? `${ICONS.play}<span>${selected !== null ? 'Lägg biten' : 'Till pusslet'}</span>` : `<span>Högen</span><b class="badge">${st.pile.length}</b>`;
  b.classList.toggle('pulse', view === 'pile' && selected !== null);
  $('#countLeft').textContent = `${left} kvar`;
}
$('#switchBtn').onclick = () => { sfx.click(); setView(view === 'pile' ? 'board' : 'pile'); };

// ---------- Kameran: lutat bord, flytta med ett finger, nyp med två ----------
function applyCam() {
  $('#table').style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z}) rotateX(${settings.get('calm') ? 0 : TILT}deg)`;
  invalidate();
}
function fitCamera() {
  const r = $('#cam').getBoundingClientRect(), tw = puzzle.cols * CELL, th = puzzle.rows * CELL;
  cam.z = clamp(Math.min((r.width - 40) / (tw + CELL * 1.6), (r.height - 200) / (th + CELL * 1.6)), 0.2, 2.5);
  cam.x = r.width / 2 - (tw * cam.z) / 2;
  cam.y = (r.height - 40) / 2 - (th * cam.z) / 2;
  fit = { ...cam }; // hela pusslet syns: längre ut går det inte att zooma, och här ligger kameran still
  applyCam();
  $('#recenterBtn').hidden = true;
}
$('#recenterBtn').innerHTML = '<svg class="icon" viewBox="0 0 40 40"><rect x="8" y="8" width="24" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="20" cy="20" r="4" fill="currentColor"/></svg>';
$('#recenterBtn').onclick = () => { sfx.click(); fitCamera(); };

// Skärm till bord: bordets fyra hörn på skärmen ger en avbildning (homografi), som räknas om när kameran ändras.
let H = null;
const invalidate = () => (H = null);
function homography(src, dst) {
  const A = [];
  src.forEach(([x, y], i) => { const [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]); A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let c = 0; c < 8; c++) { // gausselimination
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((row, c) => row[8] / row[c]);
}
function toBoard(sx, sy) {
  if (!H) {
    const pts = [...document.querySelectorAll('#table .corner')].sort((a, b) => a.dataset.c - b.dataset.c).map(c => { const r = c.getBoundingClientRect(); return [r.left, r.top]; });
    H = homography(pts, [[0, 0], [puzzle.cols, 0], [puzzle.cols, puzzle.rows], [0, puzzle.rows]]);
  }
  const [a, b, c, d, e, f, g, h] = H, w = g * sx + h * sy + 1;
  return { x: (a * sx + b * sy + c) / w, y: (d * sx + e * sy + f) / w };
}

const pointers = new Map();
let drag = null, pan = null, pinch = null, lastTap = null, edgeLoop = 0;
$('#cam').addEventListener('pointerdown', e => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { $('#cam').setPointerCapture(e.pointerId); } catch {}
  if (pinch || pointers.size > 2) return; // fler fingrar (en hel hand): inget nytt drag
  if (pointers.size === 2) {
    if (drag) cancelDrag(); // två fingrar: biten går tillbaka dit den var, och vi zoomar i stället
    pan = null;
    const [p1, p2] = [...pointers.values()];
    pinch = { d0: Math.hypot(p1.x - p2.x, p1.y - p2.y), mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2, ...cam };
    return;
  }
  const el = e.target.closest('.pc');
  if (el && !el.classList.contains('fixed')) {
    const id = +el.dataset.id, now = performance.now();
    // Dubbeltryck: biten åker tillbaka till högen.
    if (lastTap && lastTap.id === id && now - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 20) {
      lastTap = null; sendToPile(id); return;
    }
    const start = toBoard(e.clientX, e.clientY), c = cellOf(id), pos = c ? { x: +c.split(',')[0] + 0.5, y: +c.split(',')[1] + 0.5 } : { ...st.loose[id] };
    drag = { id, el, ox: pos.x - start.x, oy: pos.y - start.y, start: pos, fx: e.clientX, fy: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
    el.classList.add('lift'); el.style.transition = '';
    $('#table').append(el);
    sfx.pick();
    cancelAnimationFrame(edgeLoop); edgeLoop = requestAnimationFrame(edgeTick);
    return;
  }
  pan = { sx: e.clientX, sy: e.clientY, x0: cam.x, y0: cam.y, t: performance.now() };
});
$('#cam').addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size >= 2) {
    const [p1, p2] = [...pointers.values()], d = Math.hypot(p1.x - p2.x, p1.y - p2.y), mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
    cam.z = clamp(pinch.z * d / pinch.d0, fit.z, Math.max(fit.z * 4, 2.5));
    cam.x = mx - (pinch.mx - pinch.x) * (cam.z / pinch.z);
    cam.y = my - (pinch.my - pinch.y) * (cam.z / pinch.z);
    if (!zoomedIn()) Object.assign(cam, fit); // helt utzoomat: pusslet ligger på sin plats
    applyCam(); $('#recenterBtn').hidden = false;
    return;
  }
  if (drag) { drag.fx = e.clientX; drag.fy = e.clientY; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true; moveDrag(); return; }
  if (pan && zoomedIn()) { cam.x = pan.x0 + e.clientX - pan.sx; cam.y = pan.y0 + e.clientY - pan.sy; applyCam(); $('#recenterBtn').hidden = false; }
});
const endPointer = e => {
  pointers.delete(e.pointerId);
  if (pinch) { if (drag) cancelDrag(); if (pointers.size < 2) pinch = null; return; }
  const pn = pan;
  pan = null;
  // Svep åt höger på pusslet: till högen (kameran går tillbaka dit den var).
  if (pn && !split() && isSwipe(pn, e, 1)) { cam.x = pn.x0; cam.y = pn.y0; applyCam(); return setView('pile'); }
  if (!drag) return;
  const d = drag;
  showGhost(null);
  drag = null; cancelAnimationFrame(edgeLoop);
  d.el.classList.remove('lift');
  if (!d.moved) { lastTap = { id: d.id, t: performance.now(), x: e.clientX, y: e.clientY }; placeEl(d.id); return; }
  const p = toBoard(e.clientX, e.clientY), res = P.drop(st, puzzle, d.id, p.x + d.ox, p.y + d.oy);
  placeEl(d.id, true);
  if (res.placed) { sfx.snap(); d.el.classList.remove('snapped'); void d.el.offsetWidth; d.el.classList.add('snapped'); setTimeout(() => d.el.classList.remove('snapped'), 600); } else sfx.drop();
  if (res.kicked !== undefined) { placeEl(res.kicked, true); setTimeout(sfx.kick, 120); }
  afterChange();
};
$('#cam').addEventListener('pointerup', endPointer);
$('#cam').addEventListener('pointercancel', e => { if (drag) cancelDrag(); endPointer(e); });

function moveDrag() {
  if (!drag) return;
  const p = toBoard(drag.fx, drag.fy), x = p.x + drag.ox, y = p.y + drag.oy;
  setBoardPos(drag.el, x, y);
  showGhost(P.snapTarget(st, puzzle, drag.id, x, y));
}
// Guldkanten: visar var biten fastnar om man släpper nu (bitens egen form, på den rutan).
const ghost = document.createElement('div');
ghost.className = 'ghost';
let ghostKey = null;
function showGhost(k) {
  if (k === ghostKey) return;
  ghostKey = k;
  if (!k || !drag) { ghost.hidden = true; return; }
  const p = puzzle.pieces[drag.id], d = P.piecePath(p.edges, CELL, CELL, puzzle.shape), [c, r] = k.split(',').map(Number);
  ghost.innerHTML = `<svg width="${BOX}" height="${BOX}" viewBox="${-PAD} ${-PAD} ${BOX} ${BOX}"><path d="${d}"/></svg>`;
  setBoardPos(ghost, c + 0.5, r + 0.5);
  ghost.hidden = false;
  if (ghost.parentNode !== $('#table')) $('#table').append(ghost);
  $('#table').insertBefore(ghost, drag.el); // under biten man drar
}
function cancelDrag() {
  showGhost(null);
  const d = drag;
  drag = null; cancelAnimationFrame(edgeLoop);
  d.el.classList.remove('lift');
  placeEl(d.id, true);
}
// Kanten följer med: drar man biten nära skärmkanten glider kameran åt det hållet, snabbare ju närmare kanten.
function edgeTick() {
  if (!drag) return;
  const w = innerWidth, h = innerHeight, f = d => (d < EDGE ? (1 - d / EDGE) * 9 : 0);
  const vx = f(drag.fx) - f(w - drag.fx), vy = f(drag.fy - 80) - f(h - drag.fy);
  if ((vx || vy) && zoomedIn()) { cam.x += vx; cam.y += vy; applyCam(); moveDrag(); $('#recenterBtn').hidden = false; }
  edgeLoop = requestAnimationFrame(edgeTick);
}

function sendToPile(id) {
  P.toPile(st, id);
  pilePos[id] = freePileSpot();
  els[id].classList.add('fly');
  sfx.toPile();
  setTimeout(() => { els[id].classList.remove('fly'); placeEl(id); }, settings.get('calm') ? 0 : 280);
  afterChange();
}

function afterChange() {
  updateSwitch();
  if (P.isDone(st, puzzle)) return finish();
  save();
}

// ---------- Klart! ----------
async function finish() {
  playing = false;
  clearSave();
  $('#table').classList.add('done');
  sfx.done();
  say('done');
  if (!settings.get('calm')) fireworks(4000);
  await wait(1400);
  $('#donePic').src = picFile(prefs.picture);
  const C = ['#e53935', '#fbc02d', '#43a047', '#1e88e5', '#8e24aa', '#fb8c00'];
  $('#confetti').innerHTML = Array.from({ length: 24 }, (_, i) =>
    `<i style="left:${Math.random() * 100}%;background:${C[i % 6]};animation-delay:${-Math.random() * 6}s;animation-duration:${4 + Math.random() * 4}s"></i>`).join('');
  $('#donePanel').hidden = false;
}
$('#againBtn').onclick = () => { $('#donePanel').hidden = true; $('#table').classList.remove('done'); sfx.click(); newPuzzle(); };
$('#newBtn').onclick = () => { $('#donePanel').hidden = true; $('#table').classList.remove('done'); sfx.click(); toSetup(); };
function toSetup() { playing = false; show('setup'); renderSetup(); music.play(MENU_SONG); sayOnce('pick'); }

function fireworks(ms) {
  const cv = $('#fx'), g = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight; cv.hidden = false;
  const parts = [], t0 = performance.now(), COL = ['#ffe08a', '#ff6e6e', '#8fd3ff', '#b2ff59', '#e1a6ff', '#fff'];
  let last = 0;
  const frame = t => {
    if (t - last > 420 && t - t0 < ms - 900) {
      last = t;
      const x = cv.width * (0.15 + Math.random() * 0.7), y = cv.height * (0.15 + Math.random() * 0.35), col = COL[Math.floor(Math.random() * COL.length)];
      for (let i = 0; i < 46; i++) { const a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 4.5; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col }); }
    }
    g.clearRect(0, 0, cv.width, cv.height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy += 0.07; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.life -= 0.013;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      g.globalAlpha = p.life; g.fillStyle = p.col; g.fillRect(p.x, p.y, 5, 5);
    }
    if (t - t0 < ms || parts.length) requestAnimationFrame(frame); else cv.hidden = true;
  };
  requestAnimationFrame(frame);
}

// ---------- Spara pusslet som pågår ----------
const SAVE = 'pussel-save';
function save() { try { localStorage.setItem(SAVE, JSON.stringify(P.toSave(st, { picture: prefs.picture, count: prefs.count, shape: prefs.shape, mode: prefs.mode, hint: prefs.hint }, puzzle))); } catch {} }
function clearSave() { try { localStorage.removeItem(SAVE); } catch {} }
function loadSave() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch {}
  const s = raw && P.fromSave(raw, P.PICTURES);
  if (raw && (!s || !s.puzzle)) clearSave();
  return s && s.puzzle ? s : null;
}
function resume(s) { prefs = { ...prefs, ...s.meta }; puzzle = s.puzzle; st = s.state; begin(); }
async function offerResume() {
  const s = loadSave();
  if (!s) return;
  if (!(await ask('Fortsätta pusslet?', 'Pusslet sparades där du slutade.', null, null, 'green', 'dice'))) { clearSave(); return renderSetup(); }
  resume(s);
}
// Knappen Fortsätt på valskärmen, när ett pussel är sparat.
$('#resumeBtn').onclick = () => { const s = loadSave(); if (s) { sfx.click(); resume(s); } };

// ---------- Knappar högst upp ----------
$('#backBtn').onclick = async () => {
  if (!playing) { if (!$('#play').hidden) return toSetup(); location.href = '../../index.html'; return; }
  // Mitt i ett pussel: tillbaka till Pussels meny. Pusslet är sparat och kan fortsättas.
  save(); toSetup();
};
addEventListener('resize', () => { if (!puzzle) return; invalidate(); if (view === 'pile') { layoutPile(false); st.pile.forEach(id => placeEl(id)); } });

const soundIcon = () => ($('#soundBtn').innerHTML = `<svg viewBox="0 0 40 40"><path d="M6 15 H13 L22 7 V33 L13 25 H6Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>${
  ['sfx', 'music'].some(settings.get) ? '<path d="M27 14 Q31 20 27 26 M31 10 Q38 20 31 30" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
    : '<path d="M28 15 L36 25 M36 15 L28 25" stroke="#ff8a80" stroke-width="3.5" stroke-linecap="round"/>'}</svg>`);
function renderSongs() {
  $('#songList').innerHTML = Object.entries(SONGS).map(([key, s]) => `<button class="song ${key === prefs.song ? 'on' : ''}" data-song="${key}"><small>${s.name}</small></button>`).join('');
}
function closeSoundPanel() { $('#soundPanel').hidden = true; document.body.classList.remove('sound-open'); if (!playing) music.play(MENU_SONG); }
$('#soundBtn').onclick = () => {
  if (!$('#soundPanel').hidden) return closeSoundPanel();
  document.body.classList.add('sound-open');
  document.querySelectorAll('[data-pref]').forEach(cb => (cb.checked = !!settings.get(cb.dataset.pref)));
  $('#musicVol').value = settings.get('musicVol');
  renderSongs();
  $('#soundPanel').hidden = false;
};
$('#songList').onclick = e => {
  const key = e.target.closest('.song')?.dataset.song;
  if (!key) return;
  prefs.song = key; savePrefs();
  if (!settings.get('music')) settings.set('music', true);
  $('#soundPanel').querySelector('[data-pref="music"]').checked = true;
  music.play(SONGS[key]); renderSongs();
};
$('#musicVol').oninput = e => settings.set('musicVol', +e.target.value);
$('#soundPanel').onchange = e => { settings.set(e.target.dataset.pref, e.target.checked); soundIcon(); if (e.target.dataset.pref === 'calm' && puzzle) applyCam(); };
$('#closeSoundBtn').onclick = closeSoundPanel;
soundIcon();
const applyCalm = () => document.body.classList.toggle('calm', !!settings.get('calm'));
settings.onChange(key => key === 'calm' && applyCalm());
applyCalm();

const STOP_ICON = '<svg class="icon" viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="9" width="22" height="22" rx="4" fill="currentColor"/></svg>';
let reading = false;
const setReading = on => { reading = on; $('#readRulesBtn').innerHTML = on ? STOP_ICON : ICONS.speaker; };
const setRules = on => { $('#rules').hidden = !on; document.body.classList.toggle('rules-open', on); if (!on) { stop(); setReading(false); } };
$('#rulesBtn').onclick = () => setRules(true);
$('#closeRulesBtn').onclick = () => setRules(false);
$('#readRulesBtn').onclick = () => {
  if (reading) { stop(); return setReading(false); }
  setReading(true);
  playClip('voice/rules.mp3', $('#rulesText').innerText, undefined, 'always').then(() => setReading(false));
};

music.autostart(MENU_SONG);
fillIcons();
renderSetup();
offerResume();
