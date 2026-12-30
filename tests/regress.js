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
class FakeAudio {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = {}; }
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

['palette', 'font', 'sprites', 'audio', 'engine', 'ui', 'records', 'opponents', 'cutscene', 'tournament']
  .forEach(f => load('js/' + f + '.js'));
const EVENTS = ['pouring', 'grilling', 'chopping', 'mowing', 'jaropening', 'parking', 'creampuffs', 'groceries'];
EVENTS.forEach(f => load('js/events/' + f + '.js'));

// the particle pool is made by engine.init, which wants a real canvas
ML.engine.spawn = ML.engine.burst = () => {};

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
    while (score === null && n < 60) { step(88, { space: true }); step(22); n++; }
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

console.log(fails ? '\n' + fails + ' FAILURE(S)\n' : '\nall assertions passed\n');
process.exit(fails ? 1 : 0);
