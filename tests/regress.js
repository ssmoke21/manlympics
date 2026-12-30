/*
  One check for each bug that has actually been found in play, so none of them
  can come back quietly. Unlike tour.js this runs the REAL event scenes, with
  only the drawing and the audio hardware faked.

  Run:  node tests/regress.js .
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const load = f => vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });

// ------------------------------------------------------------ a fake browser
const anything = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : anything()),
  set: () => true, apply: () => anything()
});
let looping = 0;                      // how many looped sounds are running
let audioClock = null;
class FakeAudio {
  constructor() { audioClock = this; this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = {}; }
  resume() {}
  createBuffer() { return { getChannelData: () => new Float32Array(8) }; }
  createBufferSource() {
    let on = false;
    return { connect() {}, start() { on = true; looping++; }, stop() { if (on) { on = false; looping--; } } };
  }
  createGain() { return anything(); }
  createOscillator() { return anything(); }
  createBiquadFilter() { return anything(); }
}
global.window = global;
global.AudioContext = FakeAudio;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.document = { createElement: () => ({ getContext: () => anything(), width: 0, height: 0 }) };

['palette', 'font', 'sprites', 'audio', 'music', 'engine', 'sky', 'ui', 'records', 'opponents', 'cutscene', 'tournament']
  .forEach(f => load('js/' + f + '.js'));
const EVENTS = ['pouring', 'grilling', 'chopping', 'mowing', 'jaropening', 'parking', 'creampuffs', 'groceries'];
EVENTS.forEach(f => load('js/events/' + f + '.js'));

// the particle pool is made by engine.init, which wants a real canvas
ML.engine.spawn = ML.engine.burst = () => {};

const realInput = ML.input;
let held = {}, taps = {};
ML.input = {
  isDown: k => !!held[k], justPressed: k => !!taps[k], justReleased: () => false,
  anyPressed: () => Object.keys(taps).length > 0, endFrame() { taps = {}; }
};
const step = (n, h, t) => {
  for (let i = 0; i < n; i++) {
    held = (typeof h === 'function' ? h(i) : h) || {};
    taps = {};
    if (t && i === 0) taps[t] = true;
    ML.engine.top().update(1 / 60);
    taps = {}; held = {};
  }
};
const open = key => ML.engine.reset(ML.events[key].scene({ mode: 'freeplay' }));
const start = key => { open(key); step(30); step(1, null, 'space'); };

let fails = 0;
const ok = (c, m, e) => { if (!c) fails++; console.log((c ? '  ok    ' : '  FAIL  ') + m + (e ? '  ' + e : '')); };

console.log('\n--- instruction cards ---');
const cards = {};
{
  const real = ML.ui.drawTitleCard;
  for (const k of EVENTS) {
    ML.ui.drawTitleCard = info => { cards[k] = info; };
    open(k); step(5);
    try { ML.engine.top().draw(anything()); } catch (e) { ok(false, k + ' draws its card', e.message); }
  }
  ML.ui.drawTitleCard = real;
  const wide = [];
  for (const k of EVENTS) for (const line of cards[k].joke.concat(cards[k].controls)) {
    if (ML.font.width(line) > 272) wide.push(k + ': ' + line);
  }
  ok(!wide.length, 'every line fits inside its card', wide.join(' / '));
  const tall = EVENTS.filter(k => cards[k].controls.length > 3 || cards[k].joke.length > 2);
  ok(!tall.length, 'and no card has more lines than there is room for', tall.join(', '));
  ok(!/ONE SHOT/.test(cards.parking.joke.join()) || ML.events.parking.CONFIG.ATTEMPTS === 1,
    'Back It In does not promise one attempt and give two');
}
{
  const stuck = EVENTS.filter(k => {
    open(k); step(40); step(1, null, 'escape');
    const paused = ML.engine.depth() === 2;
    if (paused) ML.engine.pop();
    return !paused;
  });
  ok(!stuck.length, 'Escape opens the pause menu from every card', stuck.join(', '));
}

console.log('\n--- the mower engine ---');
{
  start('mowing'); step(5, { up: true });
  ok(looping === 1, 'is running while he mows', '(' + looping + ')');
  step(1, null, 'escape');
  ok(looping === 0, 'stops when you pause');
  ML.engine.pop();
  ok(looping === 1, 'and starts again when you come back');
  ML.sfx.toggleMute();
  ok(looping === 0, 'mute silences it');
  ML.sfx.toggleMute();
  ok(looping === 1, 'and unmute brings it back');
  ML.sfx.toggleMute(); step(1, null, 'escape'); ML.sfx.toggleMute();
  ok(looping === 0, 'unmuting while paused does not start it early');
  ML.engine.reset(ML.ui.titleScene());
  ok(looping === 0, 'and it never follows you out of the event');
}

console.log('\n--- catching him ---');
{
  const T = ML.tournament;
  T.begin(1);
  const s = T.snapshot();
  for (const c of T.competitors()) { s.raw[c.id] = [500, 500]; s.flags[c.id] = [{}, {}]; }
  s.raw.stalin = [950, 500]; s.rolled = { 0: true, 1: true }; s.round = 1;
  const rnd = Math.random;
  Math.random = () => 0.1;                     // he has a go, on the first event
  ML.engine.reset(T.standingsScene());
  let n = 0;
  while (s.raw.stalin[0] === 950 && n++ < 600) step(1);
  Math.random = rnd;
  ok(s.raw.stalin[0] === 1000, 'a bump on a high score stops at 1000', '(' + s.raw.stalin[0] + ')');
  step(5); step(1, null, 'left');
  ok(s.raw.stalin[0] === 950, 'and catching it puts back exactly what was there', '(' + s.raw.stalin[0] + ')');
  T.abandon();
}

console.log('\n--- Choux Business cannot be tapped through ---');
{
  const realResults = ML.ui.resultsScene;
  const play = holdFrames => {
    let score = null;
    ML.ui.resultsScene = p => { score = p.score; return { update() {} }; };
    start('creampuffs'); step(125);
    for (let i = 0; i < 12; i++) { step(holdFrames, { space: true }); step(24); }
    let n = 0;
    step(125);                                  // the card between rounds
    const { flowAt, CONFIG: C } = ML.events.creampuffs;
    while (score === null && n < 60) {          // let go when this one is full
      let frames = 0, f = 0;
      while (n < 12 && f < holdFrames / 60 * C.PIPE_RATE) { f += flowAt(n, frames / 60) / 60; frames++; }
      step(frames || 60, { space: true }); step(22); n++;
    }
    return score;
  };
  const tapped = play(3), honest = play(68);
  ok(tapped === 0, 'twelve quick taps are twelve duds', '(scored ' + tapped + ')');
  ok(honest > 850, 'while twelve proper matching puffs still score', '(' + honest + ')');
  ML.ui.resultsScene = realResults;
}

console.log('\n--- the beer ---');
{
  // every phase has to draw without throwing, including the lift to his mouth
  start('pouring');
  let bad = null;
  const look = () => { try { ML.engine.top().draw(anything()); } catch (e) { bad = bad || e.message; } };
  for (let i = 0; i < 200; i++) { step(1, { space: true, right: i < 45 }); look(); }
  for (let i = 0; i < 1500; i++) { step(1, null, i % 12 === 0 ? ((i / 12) % 2 ? 'left' : 'right') : null); look(); }
  ok(!bad, 'draws through pouring, lifting, drinking and putting it down', bad || '');
}

console.log('\n--- the tunes ---');
{
  const M = ML.music, broken = [];
  for (const name of Object.keys(M.TUNES)) {
    const t = M.TUNES[name], beats = {};
    for (const part of ['lead', 'harm', 'bass', 'drum']) {
      const p = M.parse(t[part]);
      if (!p) continue;
      beats[p.length] = true;
      const bars = t[part].split('|').map(b => b.trim().split(/\s+/).length);
      if (new Set(bars).size > 1) broken.push(name + ' ' + part + ' has uneven bars ' + bars);
      if (part !== 'drum') p.forEach(n => { if (n && !n.freq) broken.push(name + ' ' + part + ': ' + n.name); });
      else p.forEach(n => { if (n && !/^[ksh]$/.test(n.name)) broken.push(name + ' drum: ' + n.name); });
    }
    if (Object.keys(beats).length !== 1) broken.push(name + ' parts differ in length ' + Object.keys(beats));
  }
  ok(!broken.length, 'every part of every tune is well formed and the same length', broken.join(' / '));
  const missing = Object.keys(M.FOR).filter(k => !M.TUNES[M.FOR[k]] && !M.FILES[M.FOR[k]]);
  ok(!missing.length, 'every screen asks for a tune that exists', missing.join());
  ok(EVENTS.every(k => M.FOR[k] && M.LEVEL[k] < 1), 'every event has a tune, quieter than the menus');
  const board = M.TUNES[M.FOR.tournament_standings];
  ok(!board.lead && !board.harm && !board.drum
    && M.parse(board.bass).every(n => !n || n.freq < 200),
    'the standings are quiet enough to hear him in: low notes only');
  start('mowing'); step(1, null, 'escape');
  const under = { key: 'mowing' }, over = { opaque: false };
  const a = M.choose([under]), b = M.choose([under, over]);
  ok(a.name === b.name && b.level < a.level, 'pausing keeps the tune and turns it down');
  ok(M.choose([{}]).name === 'menu', 'and anything else is a menu');
  const was = M.isOn(); M.toggle();
  ok(M.isOn() !== was, 'the music can be switched off on its own'); M.toggle();
}

console.log('\n--- the recordings in Cut Above and Choux Business ---');
{
  const M = ML.music, made = [];
  global.Audio = class {
    constructor(src) { this.src = src; this.paused = true; this.volume = 1; this.currentTime = 0; this.on = {}; made.push(this); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    addEventListener(n, f) { this.on[n] = f; }
  };
  ML.sfx.play('tick');                       // the first key makes the audio
  const run = (key, n) => { for (let i = 0; i < n; i++) { audioClock.currentTime += 1 / 60; M.update([{ key }]); } };
  for (const f of Object.values(M.FILES)) ok(fs.existsSync(path.join(ROOT, f.src)), 'is in the project', f.src);
  run('menu', 40);
  const a = made[0];
  const choir = made[1];
  ok(made.length === 2 && a.paused && choir.paused, 'load early but stay quiet on the menus');
  a.currentTime = 20;
  run('creampuffs', 60);
  ok(!a.paused && a.volume > 0.1 && a.volume < 0.4 && a.currentTime === 0 && a.loop, 'plays from the top, on a loop, turned down', '(' + a.volume.toFixed(2) + ')');
  ML.sfx.stopAllLoops(); run('creampuffs', 1);
  ok(!a.paused, 'is not cut off by the sound effects stopping');
  ML.sfx.toggleMute(); run('creampuffs', 60);
  ok(a.volume === 0, 'M mutes it'); ML.sfx.toggleMute();
  run('creampuffs', 60); M.toggle(); run('creampuffs', 60);
  ok(a.paused, 'N stops it'); M.toggle();
  run('creampuffs', 60); run('groceries', 60);
  ok(a.paused && M.current() === 'tiptoe', 'and it does not follow you into the next event');
  run('creampuffs', 60); audioClock.currentTime += 1; run('groceries', 2);
  ok(a.paused, 'even on a computer managing one frame a second');
  run('mowing', 60);
  ok(!choir.paused && choir.volume > 0.1 && a.paused, 'the choir sings for the lawn, and only the choir', '(' + choir.volume.toFixed(2) + ')');
  run('jaropening', 60);
  ok(choir.paused, 'and leaves when the mowing is done');
  choir.on.error(); run('mowing', 5);
  ok(M.current() === 'reel', 'or sends a tune if it cannot come');
  a.on.error(); run('creampuffs', 5);
  ok(M.current() === 'lounge', 'if the file will not play there is a tune instead');
}

console.log('\n--- the sky ---');
{
  const T = ML.tournament;
  T.abandon();
  ok(ML.sky.stage() === 0, 'is midday outside a tournament');
  T.begin(1);
  const seenAt = [];
  for (let r = 0; r < 8; r++) { T.snapshot().round = r; seenAt.push(ML.sky.stage()); }
  ok(seenAt.join() === '0,1,2,3,4,5,6,7', 'moves on once per event', '(' + seenAt + ')');
  for (const c of T.competitors()) for (let r = 0; r < 8; r++) { T.snapshot().raw[c.id][r] = 500; T.snapshot().flags[c.id][r] = {}; }
  T.podiumScene();
  ok(ML.sky.stage() === ML.sky.STAGES.length - 1, 'reaches dusk at the podium');
  T.snapshot().round = 7;
  ok(ML.sky.stage() === 8, 'and stays there for the final table');
  let sinking = true;
  for (let i = 1; i < ML.sky.STAGES.length; i++) if (ML.sky.STAGES[i].sun <= ML.sky.STAGES[i - 1].sun) sinking = false;
  ok(sinking, 'with the sun lower every time');
  T.abandon();
  ok(ML.sky.stage() === 0, 'and quitting puts it back to midday');
}

console.log('\n--- the Free Play list ---');
{
  const bestFor = ML.records.bestFor;
  ML.records.bestFor = k => (k === 'mowing' ? 745 : null);
  const drawn = [];
  const dt = ML.font.drawText, ds = ML.font.drawTextShadow, dc = ML.font.drawTextCentered, dsc = ML.font.drawTextShadowCentered;
  ML.font.drawText = ML.font.drawTextShadow = (s, x, y, c) => drawn.push({ s, x, y, c });
  ML.font.drawTextCentered = ML.font.drawTextShadowCentered = () => {};
  const look = () => { drawn.length = 0; ML.engine.top().draw(anything()); return drawn.slice(); };
  const cursorOn = d => { const c = d.find(q => q.s === '>'); const l = d.find(q => q.y === c.y && /^\d /.test(q.s)); return l.s; };
  ML.engine.reset(ML.ui.eventSelectScene());
  let d = look();
  const row = d.find(q => /CUT ABOVE/.test(q.s));
  ok(d.some(q => q.s === '745' && q.y === row.y), 'shows your best beside the event');
  ok(d.filter(q => q.s === '- - -').length === 7, 'and a gap beside the ones you have not played');
  step(1, null, 'down'); step(1, null, 'down'); step(1, null, 'down');
  step(1, null, 'enter');
  ok(ML.engine.top().key === 'mowing', 'picks the event under the cursor', '(' + ML.engine.top().key + ')');
  ML.engine.reset(ML.ui.eventSelectScene());
  ok(cursorOn(look()) === '4 CUT ABOVE', 'and comes back to the one you just played', '(' + cursorOn(look()) + ')');
  ML.records.bestFor = bestFor;
  ML.font.drawText = dt; ML.font.drawTextShadow = ds; ML.font.drawTextCentered = dc; ML.font.drawTextShadowCentered = dsc;
}

console.log('\n--- names, with the real keyboard code ---');
{
  const botInput = ML.input, stored = {}, on = {};
  const oldStore = global.localStorage;
  global.localStorage = { getItem: k => (k in stored ? stored[k] : null), setItem: (k, v) => { stored[k] = v; }, removeItem() {} };
  global.addEventListener = (n, f) => { on[n] = f; };
  ML.input = realInput;
  ML.input.init();
  const tick = () => { ML.engine.top().update(1 / 60); ML.input.endFrame(); };
  const code = k => (k === ' ' ? 'Space' : k.length > 1 ? k : 'Key' + k.toUpperCase());
  const hit = (k, extra) => {
    const e = Object.assign({ key: k, code: code(k), preventDefault() {} }, extra);
    on.keydown(e); tick(); on.keyup(e);
  };
  const type = s => s.split('').forEach(c => hit(c));
  const T = ML.tournament, humans = () => T.competitors().filter(c => c.isPlayer).map(c => c.name).join();
  const openNames = (n) => {
    T.abandon(); ML.engine.reset(ML.ui.modeScene());
    hit('ArrowDown'); hit('Enter'); hit(String(n || 2)); hit('Enter');
  };
  const shows = () => {
    const out = [], dc = ML.font.drawTextCentered;
    ML.font.drawTextCentered = s => out.push(s);
    ML.engine.top().draw(anything());
    ML.font.drawTextCentered = dc;
    return out;
  };

  const sound = () => ML.sfx.isMuted() + '/' + ML.music.isOn();
  const before = sound();
  openNames();
  ok(ML.engine.top().key === 'names', 'players are asked who they are');
  type('Norman'); hit('Enter');
  ok(!T.active(), 'both of them, before anything starts');
  type('mim'); hit('Enter');
  ok(T.active() && humans() === 'NORMAN,MIM', 'and the tournament uses the names', '(' + humans() + ')');
  ok(sound() === before, 'typing M and N does not touch the sound');
  hit('n');
  ok(sound() !== before, 'and N works again afterwards');
  hit('n');

  openNames(); hit('Enter'); hit('Enter');
  ok(humans() === 'NORMAN,MIM', 'names are remembered, and Enter keeps them');
  openNames(); type('Jo'); hit('Enter'); hit('Backspace'); hit('Enter');
  ok(humans() === 'JO,PLAYER 2', 'typing replaces one, and a blank falls back', '(' + humans() + ')');

  openNames(); type('sam'); hit('Enter'); type('SAM'); hit('Enter');
  ok(!T.active() && shows().includes('SAM IS ALREADY PLAYING'), 'two people cannot share a name');
  hit('Backspace'); hit('Enter');
  ok(humans() === 'SAM,SA', 'and can fix it', '(' + humans() + ')');
  openNames(); type('stalin'); hit('Enter');
  ok(shows().includes('STALIN IS ALREADY PLAYING'), 'nor take one of the rivals');

  openNames(); type(' Big  Zo\u00eb#Longname'); hit('Enter'); hit('Escape'); hit('Enter'); type('x'); hit('Enter');
  ok(humans() === 'BIG ZOELON,X', 'spaces, accents, symbols and length are tidied, and Escape steps back', '(' + humans() + ')');
  openNames(); hit('Escape'); hit('Escape');
  ok(!ML.engine.top().key && !T.active(), 'Escape from the first name goes back, and back again to the menu');

  Object.keys(stored).forEach(k => delete stored[k]);
  openNames(8);
  'ABCDEFGH'.split('').forEach(c => { type(c + c); hit('Enter'); });
  ok(humans() === 'AA,BB,CC,DD,EE,FF,GG,HH' && T.competitors().length === 8, 'eight can play', '(' + humans() + ')');
  T.abandon(); ML.engine.reset(ML.ui.modeScene()); hit('ArrowDown'); hit('Enter');
  ok(shows().some(s => /< 8 >/.test(s)), 'and the number is remembered too');
  hit('ArrowRight'); hit('ArrowLeft'); hit('ArrowLeft');
  ok(shows().some(s => /< 6 >/.test(s)), 'the arrows change it, and stop at eight');
  openNames(8); type('butkus'); hit('Enter'); type('stalin'); hit('Enter');
  ok(!shows().some(s => /ALREADY/.test(s)), 'a rival who is not playing does not own his name');

  const faces = T.SEATS.map(q => q.col);
  ok(new Set(faces).size === 8 && !faces.includes(ML.palette.STEEL),
    'all eight have their own colour, and none matches the row it is drawn on');

  // the longest names there can be, on every screen that shows them
  T.begin(2, ['WWWWWWWWWW', 'MMMMMMMMMM']);
  const s = T.snapshot(), wide = [];
  T.competitors().forEach((c, i) => { for (let r = 0; r < 8; r++) { s.raw[c.id][r] = 900 - i * 100; s.flags[c.id][r] = {}; s.rolled[r] = true; } });
  const real = {};
  for (const f of ['drawTextCentered', 'drawTextShadowCentered']) {
    real[f] = ML.font[f];
    ML.font[f] = (str, cx) => { const h = ML.font.width(str) / 2; if (cx - h < 10 || cx + h > 310) wide.push(str); };
  }
  const look = (sc, n) => { ML.engine.reset(sc); for (let i = 0; i < n; i++) tick(); ML.engine.top().draw(anything()); };
  s.round = 3; look(T.announcerScene(), 5);
  s.turn = 0; look(T.eventResultScene({ score: 900 }), 5);
  look(T.eventResultScene({ score: 800 }), 900);
  look(T.standingsScene(), 60);
  s.round = 7; look(T.podiumScene(), 300);
  for (const n of [3, 8]) {
    T.begin(n, Array(n).fill('WWWWWWWWWW'));
    const q = T.snapshot();
    T.competitors().forEach((c, i) => { for (let r = 0; r < 8; r++) { q.raw[c.id][r] = 900 - i * 90; q.flags[c.id][r] = {}; q.rolled[r] = true; } });
    q.round = 3; look(T.announcerScene(), 5);
    q.turn = n - 1; look(T.eventResultScene({ score: 800 }), 900);
    q.round = 7; look(T.podiumScene(), 300);
  }
  look(T.nameScene(), 2);
  Object.assign(ML.font, real);
  ok(!wide.length, 'the longest names fit on every screen', wide.join(' / '));

  T.abandon();
  ML.input = botInput; global.localStorage = oldStore;
}

console.log('\n--- the car in Back It In ---');
{
  // count colours in the front and back quarter of the car, at 0 degrees
  const made = {}, add = ML.sprites.add;
  ML.sprites.add = (n, rows) => { made[n] = rows; };
  load('js/events/parking.js');
  ML.events.parking.scene({ mode: 'freeplay' });
  ML.sprites.add = add;
  const ends = rows => {
    const n = {}, t = {};
    rows.forEach(r => r.split('').forEach((c, x) => {
      if (c === ' ') return;
      if (x > 22 + 12) n[c] = (n[c] || 0) + 1;
      if (x < 22 - 12) t[c] = (t[c] || 0) + 1;
    }));
    return { n, t };
  };
  const e = ends(made.pk_car0);
  ok(e.n['4'] > 10 && !e.t['4'], 'has white headlights at the front only');
  ok(e.t.f > 10 && !e.n.f, 'and pink tail lights at the back only');
  ok(Object.keys(made).filter(k => /^pk_/.test(k)).every(k => made[k].join('').includes('f') && made[k].join('').includes('4')),
    'at every angle, and on the parked cars too');
}

console.log(fails ? '\n' + fails + ' FAILURE(S)\n' : '\nall assertions passed\n');
process.exit(fails ? 1 : 0);
