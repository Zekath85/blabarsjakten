// Pussels ljud: mjuka och varma (samma ljudmotor som Yatzy). Följer inställningen "Ljudeffekter".
// Samma namn som sfx i shared/audio.js, så att game.js kan använda dem på samma sätt. Följer inställningen "Ljudeffekter".
import { getCtx, settings } from '../../shared/audio.js';

let ctx, bus, noiseBuf;
// Gemensam väg för alla ljud: mjukt filter (tar bort det vassa) och ett kort, varmt eko.
function setup() {
  if (bus) return;
  ctx = getCtx();
  bus = ctx.createGain();
  const soft = ctx.createBiquadFilter(), delay = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), damp = ctx.createBiquadFilter();
  soft.type = 'lowpass'; soft.frequency.value = 3200;
  delay.delayTime.value = 0.19; fb.gain.value = 0.28; wet.gain.value = 0.22;
  damp.type = 'lowpass'; damp.frequency.value = 1600;
  bus.connect(soft).connect(ctx.destination);
  soft.connect(delay); delay.connect(damp).connect(fb).connect(delay); damp.connect(wet).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const on = () => settings.get('sfx');

// Mjuk ton: långsam insvängning och lång avklingning (som en klocka eller ett mjukt piano).
function tone(freq, dur, { type = 'sine', vol = 0.1, delay = 0, attack = 0.02, to } = {}) {
  if (!on()) return;
  try {
    setup();
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * settings.get('sfxVol')), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  } catch {}
}
// Klocka: grundton plus en svag oktav, mjukt.
const bell = (f, dur = 1.2, vol = 0.07, delay = 0) => { tone(f, dur, { vol, delay }); tone(f * 2, dur * 0.5, { vol: vol * 0.18, delay }); };
// Filtrerat brus: duns, filt, skrammel.
function noise(delay, dur, { freq, q = 1, type = 'bandpass', vol = 0.1, attack = 0.003, sweep, raw } = {}) {
  if (!on()) return;
  try {
    setup();
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * settings.get('sfxVol')), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(raw ? ctx.destination : bus); // raw: förbi det mjuka filtret (tärningarnas klick ska vara krispiga)
    src.start(t, Math.random() * 0.4, dur + 0.05);
  } catch {}
}
// Toner i C-dur, samma tonart som låtarna.
const N = { C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, E5: 659.3, G5: 784 };
// Trä mot trä: en pusselbit som läggs ner.
const wood = (delay = 0, vol = 0.1) => noise(delay, 0.06, { freq: 900, q: 2.5, vol });

export const sfx = {
  click: () => { wood(0, 0.06); tone(N.C4, 0.18, { vol: 0.04 }); },
  pop: () => tone(N.E4, 0.3, { vol: 0.05 }),
  pick: () => { wood(0, 0.07); tone(N.G4, 0.35, { vol: 0.05 }); },
  drop: () => wood(0, 0.08),
  snap: () => { wood(0, 0.14); bell(N.C5, 0.9, 0.05, 0.03); },
  kick: () => { wood(0, 0.1); tone(N.A4, 0.4, { vol: 0.04, to: 330 }); },
  toPile: () => tone(N.E5, 0.4, { vol: 0.045, to: 440 }),
  done: () => [N.C4, N.E4, N.G4, N.C5, N.E5, N.G5].forEach((f, i) => bell(f, 1.8, 0.06, i * 0.16)),
};
