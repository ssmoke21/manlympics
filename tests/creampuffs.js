/*
  How hard is Choux Business? Plays the REAL event with bots that know exactly
  what to do and are only ever let down by their timing: each lets go early or
  late by a random amount. Prints what each one scores, round by round.

  Run:  node tests/creampuffs.js .
        node tests/creampuffs.js . path/to/another/creampuffs.js   to compare

  A person is worse than this in one way it cannot measure: they also have to
  learn how the cream speeds up. So read these as the best case for each level.
*/
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.argv[2] || path.join(__dirname, '..');
const EVENT = process.argv[3] || path.join(ROOT, 'js/events/creampuffs.js');
const load = f => vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: f });

global.window = global;
global.document = {};
let held = false, tap = null, result = null;
load(path.join(ROOT, 'js/palette.js'));
load(path.join(ROOT, 'js/engine.js'));
load(path.join(ROOT, 'js/sprites.js'));
ML.sprites.add = () => {};                       // nothing is ever drawn
ML.input = { isDown: k => k === 'space' && held, justPressed: k => k === tap };
ML.sfx = { play() {}, stopAllLoops() {}, startLoop() {}, stopLoop() {} };
ML.ui = { titleDone: t => t > 0.4, resultsScene: p => { result = p; return {}; } };
ML.engine.replace = ML.engine.burst = ML.engine.spawn = ML.engine.shake = () => {};
load(EVENT);
const EV = ML.events.creampuffs, C = EV.CONFIG;
const flow = EV.flowAt || (() => C.FILL_RATE);

const STEP = 1 / 60;
const gauss = sd => sd * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

function play(sd) {
  result = null;
  const sc = EV.scene({});
  const run = (n, h) => { for (let i = 0; i < n; i++) { held = !!h; sc.update(STEP); } };
  const frames = sec => Math.max(1, Math.round(sec / STEP));
  run(30); run(frames(C.GHOST_TIME) + 2);
  const sizes = [];
  for (let i = 0; i < C.PUFFS; i++) {
    run(frames(C.SETTLE) + 3);
    const n = frames(C.TARGET_SIZE / C.PIPE_RATE + gauss(sd));
    run(n, true); run(1);
    sizes.push(Math.min(C.MAX_SIZE, n * STEP * C.PIPE_RATE));
  }
  run(frames(C.ROUND_CARD) + 2);
  for (let i = 0; i < C.PUFFS; i++) {
    run(frames(C.SETTLE) + 3);
    let t = 0, f = 0;                            // when this one will be full
    while (f < sizes[i]) { f += flow(i, t) * STEP; t += STEP; }
    run(frames(t + gauss(sd)), true); run(1);
  }
  run(frames(C.RESULT_TIME) + 5);
  if (!result) throw new Error('the event never finished');
  const num = i => +/\d+/.exec(result.lines[i])[0];
  const pipe = C.PIPE_POINTS * (num(0) / 100 * C.CONSISTENCY_WEIGHT + num(1) / 100 * C.ACCURACY_WEIGHT);
  return { total: result.score, fill: (result.score - pipe) / C.FILL_POINTS, burst: num(2) };
}

const LEVELS = [['steady', 0.035], ['decent', 0.065], ['careless', 0.11]];
const out = {};
for (const [name, sd] of LEVELS) {
  const n = 150, sum = { total: 0, fill: 0, burst: 0 };
  for (let i = 0; i < n; i++) { const r = play(sd); for (const k in sum) sum[k] += r[k] / n; }
  out[name] = sum;
  console.log('  ' + name.padEnd(9) + '(' + sd * 1000 + 'ms out)   filling '
    + String(Math.round(sum.fill * 100)).padStart(3) + '%   bursts ' + sum.burst.toFixed(1)
    + '   event ' + Math.round(sum.total));
}

if (!process.argv[3]) {
  let fails = 0;
  const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ok    ' : '  FAIL  ') + m); };
  ok(out.steady.fill > 0.72, 'steady hands still fill well');
  ok(out.decent.fill > 0.5 && out.decent.fill < 0.75, 'a decent player drops real points filling');
  ok(out.careless.fill < 0.55 && out.careless.burst >= 1, 'and a careless one makes a mess');
  ok(flow(11, 0) > flow(0, 0) * 1.4 && flow(0, 1) > flow(0, 0), 'the cream comes faster every puff, and while you hold');
  process.exit(fails ? 1 : 0);
}
