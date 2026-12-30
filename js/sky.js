/*
  SKY - what time of day it is.

  A tournament is one afternoon. It starts at midday, the sun drops a little
  with every event, and the podium happens at dusk. Everything else - the title
  screen, the menus, Free Play - is always midday.

  Nobody TELLS the sky what time it is. It asks the tournament, every frame, so
  there is no leftover sunset to clean up when somebody quits half way through.

  TUNING: one row of STAGES per event, and the last one for the podium.
    sky ....... colour stops from the top of the sky (0) to the ground (1).
                Between two stops the colours are dithered together, so a sunset
                still only uses the sixteen colours everything else does.
    sun ....... how far down the sky the sun has got, 0 to 1.
    low ....... the bigger, redder sun.
    cloud ..... repaint the clouds this colour (leave out for plain ones).
    hedge / fence / grass ... the same, once the light is behind them.
*/
window.ML = window.ML || {};

ML.sky = (function () {
  var P = ML.palette;
  var W = 320;

  var STAGES = [
    { sun: 0.13, sky: [[0, P.SKY_DEEP], [0.20, P.SKY_DEEP], [0.27, P.SKY]] },
    { sun: 0.17, sky: [[0, P.SKY_DEEP], [0.16, P.SKY_DEEP], [0.30, P.SKY]] },
    { sun: 0.22, sky: [[0, P.SKY_DEEP], [0.30, P.SKY], [0.70, P.SKY], [1.20, P.CREAM]] },
    { sun: 0.28, sky: [[0, P.SKY_DEEP], [0.32, P.SKY], [0.55, P.SKY], [0.95, P.CREAM]] },
    { sun: 0.35, sky: [[0, P.SKY_DEEP], [0.34, P.SKY], [0.50, P.SKY], [0.78, P.CREAM], [1.05, P.AMBER]] },
    { sun: 0.43, low: true, cloud: P.CREAM,
      sky: [[0, P.SKY_DEEP], [0.30, P.SKY], [0.60, P.FLESH], [0.90, P.AMBER]] },
    { sun: 0.51, low: true, cloud: P.FLESH,
      sky: [[0, P.SKY_DEEP], [0.22, P.SKY_DEEP], [0.50, P.FLESH], [0.72, P.AMBER], [1, P.ORANGE]] },
    { sun: 0.60, low: true, cloud: P.GRAY, hedge: P.GRASS_DARK,
      sky: [[0, P.CHARCOAL], [0.28, P.GRAY], [0.55, P.ORANGE], [0.85, P.AMBER]] },
    { sun: 0.74, low: true, cloud: P.CHARCOAL, stars: true,
      hedge: P.CHARCOAL, fence: P.INK, grass: P.GRASS_DARK,
      sky: [[0, P.INK], [0.22, P.CHARCOAL], [0.48, P.GRAY], [0.74, P.ORANGE], [1, P.AMBER]] }
  ];

  // Spreads a blend of two colours over a 4x4 patch without it looking striped.
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var STARS = [[18, 9], [47, 21], [79, 6], [104, 27], [139, 12], [171, 24],
    [198, 7], [226, 19], [251, 10], [290, 26], [308, 8]];

  var clouds = [
    { x: 30, y: 18, sp: 3.0, s: 'cloud_b' },
    { x: 140, y: 30, sp: 2.0, s: 'cloud_a' },
    { x: 250, y: 14, sp: 2.6, s: 'cloud_a' },
    { x: 200, y: 44, sp: 1.4, s: 'cloud_b' }
  ];

  var baked = {};             // stage + height -> canvas, painted once each

  function stage() {
    var n = (ML.tournament && ML.tournament.timeOfDay) ? ML.tournament.timeOfDay() : 0;
    return ML.clamp(n, 0, STAGES.length - 1);
  }
  function now() { return STAGES[stage()]; }

  function bake(n, h) {
    var key = n + ':' + h;
    if (baked[key]) return baked[key];
    var stops = STAGES[n].sky;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = h;
    var c = cv.getContext('2d');
    for (var y = 0; y < h; y++) {
      var f = y / h, i = 0;
      while (i < stops.length - 1 && stops[i + 1][0] <= f) i++;
      var a = stops[i], b = stops[i + 1];
      c.fillStyle = P.hex(a[1]);
      c.fillRect(0, y, W, 1);
      if (!b || b[1] === a[1]) continue;
      var mix = (f - a[0]) / (b[0] - a[0]) * 16;
      c.fillStyle = P.hex(b[1]);
      for (var x = 0; x < 4; x++) {
        if (BAYER[(y % 4) * 4 + x] >= mix) continue;
        for (var xx = x; xx < W; xx += 4) c.fillRect(xx, y, 1, 1);
      }
    }
    if (STAGES[n].stars) {
      c.fillStyle = P.hex(P.CREAM);
      for (var s = 0; s < STARS.length; s++) c.fillRect(STARS[s][0], STARS[s][1], 1, 1);
    }
    baked[key] = cv;
    return cv;
  }

  function lowSun() {
    if (ML.sprites.has('sun_low')) return;
    var g = ML.sprites.grid(30, 30);
    ML.sprites.ellipse(g, 14.5, 14.5, 14, 14, 'd');
    ML.sprites.ellipse(g, 14.5, 14.5, 12, 12, 'c');
    ML.sprites.ellipse(g, 14.5, 14.5, 8, 8, '4');
    ML.sprites.add('sun_low', ML.sprites.strings(g));
  }

  // Sky, sun and clouds, down to groundY. Whatever stands on the ground is the
  // caller's business.
  function draw(ctx, t, groundY) {
    var n = stage(), d = STAGES[n];
    ctx.drawImage(bake(n, groundY), 0, 0);

    var sy = Math.round(d.sun * groundY);
    if (d.low) { lowSun(); ML.drawSprite('sun_low', 263, sy - 15, null, ctx); }
    else ML.drawSprite('sun', 268, sy, null, ctx);

    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      ML.drawSprite(c.s, (c.x + t * c.sp) % (W + 60) - 40, c.y,
        d.cloud === undefined ? null : { tint: d.cloud }, ctx);
    }
  }

  return { STAGES: STAGES, stage: stage, now: now, draw: draw };
})();
