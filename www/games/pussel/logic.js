// Pussel: rutnät, bitarnas kanter och former, och reglerna för att lägga en bit. Inget om skärmen här (testas i test/logic.test.js).
// Koordinater på bordet räknas i rutor: rutan (c, r) har sitt mittpunkt i (c + 0.5, r + 0.5).

export const PICTURES = [
  // level: 'small' visas i läget 2 år (enkla bilder), 'big' i läget 3 år och äldre (fler detaljer).
  { id: 'moln', file: '01-enhorning-moln.webp', name: 'Enhörning på molnet', level: 'small' },
  { id: 'slott', file: '02-enhorning-slott.webp', name: 'Enhörningens slott', level: 'small' },
  { id: 'ang', file: '03-enhorning-ang.webp', name: 'Enhörning på ängen', level: 'small' },
  { id: 'saga', file: '04-sagovarlden.webp', name: 'Sagovärlden', level: 'big' },
  { id: 'kalas', file: '05-tebjudning.webp', name: 'Kalas vid slottet', level: 'big' },
  { id: 'skog', file: '06-skogsbacken.webp', name: 'Bäcken i skogen', level: 'big' },
  { id: 'tradgard', file: '07-hemliga-tradgarden.webp', name: 'Den hemliga trädgården', level: 'big' },
  { id: 'hjaltar', file: '08-superhjaltar.webp', name: 'Superhjältar i staden', level: 'big' },
  { id: 'strand', file: '09-stranden.webp', name: 'Draken vid stranden', level: 'big' },
  { id: 'bal', file: '10-balen.webp', name: 'Balen på slottet', level: 'big' },
  { id: 'fest', file: '11-prinsessans-fest.webp', name: 'Prinsessans fest', level: 'big' },
];
// Bilderna som hör till ett läge.
export const picturesFor = mode => PICTURES.filter(p => p.level === mode);
export const COUNTS = { 4: [2, 2], 6: [3, 2], 9: [3, 3], 16: [4, 4], 24: [6, 4], 35: [7, 5], 48: [8, 6] };
// Hur många bitar man kan välja: yngre barn får få och stora bitar.
export const countsFor = mode => (mode === 'small' ? [4, 6, 9] : [9, 16, 24, 35, 48]);
export const SHAPES = ['square', 'classic', 'wavy'];
export const MODES = ['small', 'big'];
export const SNAP_SMALL = 0.45, SNAP_BIG = 0.35;
export const KNOB = 0.22; // hur långt en knopp sticker ut, i andelar av bitens kortaste sida

export function makePuzzle(count, shape, rnd = Math.random) {
  const [cols, rows] = COUNTS[count];
  const sign = () => (rnd() < 0.5 ? 1 : -1);
  // Varje inre kant får en knopp åt ena eller andra hållet (rutor har inga knoppar).
  const hor = [], ver = []; // hor[r][c]: kanten under rutan (c, r). ver[r][c]: kanten till höger om rutan (c, r).
  for (let r = 0; r < rows; r++) { hor[r] = []; ver[r] = []; for (let c = 0; c < cols; c++) { hor[r][c] = shape === 'square' ? 0 : sign(); ver[r][c] = shape === 'square' ? 0 : sign(); } }
  const pieces = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) pieces.push({
    id: pieces.length, col: c, row: r,
    edges: {
      t: r === 0 ? 0 : -hor[r - 1][c],
      r: c === cols - 1 ? 0 : ver[r][c],
      b: r === rows - 1 ? 0 : hor[r][c],
      l: c === 0 ? 0 : -ver[r][c - 1],
    },
  });
  return { cols, rows, shape, pieces };
}

// Knoppens form längs en kant, som (u, v): u = andel längs kanten, v = utåt (skalas med bitens storlek).
const CLASSIC = [[[0.30, 0], [0.42, 0.02], [0.39, 0.10]], [[0.35, 0.22], [0.45, 0.28], [0.50, 0.28]], [[0.55, 0.28], [0.65, 0.22], [0.61, 0.10]], [[0.58, 0.02], [0.70, 0], [1, 0]]];
const WAVY = [[[0.2, 0], [0.3, 0.2], [0.5, 0.2]], [[0.7, 0.2], [0.8, 0], [1, 0]]];
const f = n => Math.round(n * 10) / 10;

// SVG-väg för en bit i sin egen ruta (0,0)–(w,h). Medsols: överkant, höger, nederkant, vänster. Utåt är alltid åt vänster om riktningen.
export function piecePath(edges, w, h, shape) {
  const m = Math.min(w, h);
  if (shape === 'square') { // rundade hörn
    const r = m * 0.12;
    return `M${f(r)} 0 H${f(w - r)} Q${f(w)} 0 ${f(w)} ${f(r)} V${f(h - r)} Q${f(w)} ${f(h)} ${f(w - r)} ${f(h)} H${f(r)} Q0 ${f(h)} 0 ${f(h - r)} V${f(r)} Q0 0 ${f(r)} 0Z`;
  }
  const curve = shape === 'wavy' ? WAVY : CLASSIC;
  const sides = [[[0, 0], [w, 0], edges.t], [[w, 0], [w, h], edges.r], [[w, h], [0, h], edges.b], [[0, h], [0, 0], edges.l]];
  let d = 'M0 0';
  for (const [[x0, y0], [x1, y1], s] of sides) {
    if (!s) { d += ` L${f(x1)} ${f(y1)}`; continue; }
    const L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L, nx = dy, ny = -dx, k = s * m * 0.8;
    const pt = ([u, v]) => `${f(x0 + dx * u * L + nx * v * k)} ${f(y0 + dy * u * L + ny * v * k)}`;
    for (const seg of curve) d += ` C${seg.map(pt).join(' ')}`;
  }
  return d + 'Z';
}

// Läget i ett pussel: bitar i högen, lagda på en ruta, eller lösa på bordet.
export function createState(puzzle, mode) {
  return { mode, cells: {}, loose: {}, pile: puzzle.pieces.map(p => p.id) };
}
const key = (c, r) => `${c},${r}`;
export function pickUp(state, id) {
  for (const k in state.cells) if (state.cells[k] === id) delete state.cells[k];
  delete state.loose[id];
  state.pile = state.pile.filter(x => x !== id);
}
export function toPile(state, id) { pickUp(state, id); state.pile.push(id); }

// Knuffa en bit åt sidan: den blir lös på första lediga plats i en ring runt pusslet.
export function kick(state, puzzle, id) {
  pickUp(state, id);
  const { cols, rows } = puzzle, free = (x, y) => Object.values(state.loose).every(p => Math.hypot(p.x - x, p.y - y) >= 0.8);
  for (let ring = 1; ring < 20; ring++) {
    const spots = [];
    for (let c = -ring; c < cols + ring; c++) spots.push([c, -ring], [c, rows - 1 + ring]);
    for (let r = 1 - ring; r < rows - 1 + ring; r++) spots.push([-ring, r], [cols - 1 + ring, r]);
    for (const [c, r] of spots) if (free(c + 0.5, r + 0.5)) return (state.loose[id] = { x: c + 0.5, y: r + 0.5 });
  }
  return (state.loose[id] = { x: -0.5, y: -0.5 });
}

// Vilken ruta biten skulle fastna på om den släpps med mittpunkten i (x, y), eller null. Ändrar ingenting.
export function snapTarget(state, puzzle, id, x, y) {
  const piece = puzzle.pieces[id];
  let c, r;
  if (state.mode === 'small') { c = piece.col; r = piece.row; return Math.hypot(x - c - 0.5, y - r - 0.5) > SNAP_SMALL ? null : key(c, r); }
  c = Math.floor(x); r = Math.floor(y);
  if (c < 0 || r < 0 || c >= puzzle.cols || r >= puzzle.rows || Math.hypot(x - c - 0.5, y - r - 0.5) > SNAP_BIG) return null;
  return key(c, r);
}
// Släpp en bit med mittpunkten i (x, y). Fastnar den på en ruta, eller blir den lös?
export function drop(state, puzzle, id, x, y) {
  const k = snapTarget(state, puzzle, id, x, y);
  pickUp(state, id);
  if (k === null) { state.loose[id] = { x, y }; return { placed: false }; }
  const other = state.cells[k];
  state.cells[k] = id;
  if (other !== undefined && other !== id) { kick(state, puzzle, other); return { placed: true, cell: k, kicked: other }; }
  return { placed: true, cell: k };
}

export const isDone = (state, puzzle) => puzzle.pieces.every(p => state.cells[key(p.col, p.row)] === p.id);

export const toSave = (state, meta, puzzle) => JSON.parse(JSON.stringify({ state, meta, puzzle }));
export function fromSave(obj, pictures) {
  if (!obj?.state || !pictures.some(p => p.id === obj.meta?.picture)) return null;
  return JSON.parse(JSON.stringify({ state: obj.state, meta: obj.meta, puzzle: obj.puzzle }));
}
