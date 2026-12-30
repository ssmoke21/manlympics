/*
  UI - the screens that are not events, plus a few drawing helpers every event
  reuses (the backyard backdrop, the 3-second title card, the 3-second result
  card, the pause overlay).

  Title screen, mode select, event select, the Free Play result screen and the
  pause overlay. The tournament's own screens live in tournament.js; the only
  join between them is resultsScene() below, which hands the payload over when
  a tournament is running.
*/
window.ML = window.ML || {};

ML.ui = (function () {
  var P = ML.palette;
  var W = 320, H = 180;

  // --------------------------------------------------------------- helpers

  // 50% checkerboard of ink - darkens the screen behind a panel without using
  // alpha, so we never invent a colour that is not in the palette.
  var ditherFill = null;
  function dither(ctx, x, y, w, h) {
    if (!ditherFill) {
      var cv = document.createElement('canvas');
      cv.width = 2; cv.height = 2;
      var c = cv.getContext('2d');
      c.fillStyle = P.hex(P.INK);
      c.fillRect(0, 0, 1, 1);
      c.fillRect(1, 1, 1, 1);
      ditherFill = ctx.createPattern(cv, 'repeat');   // built once, reused forever
    }
    ctx.save();
    ctx.fillStyle = ditherFill;
    ctx.fillRect(x || 0, y || 0, w || W, h || H);
    ctx.restore();
  }

  // Text drawn at a whole-number scale. Still pixel crisp.
  function bigText(str, cx, y, color, s, ctx) {
    ctx = ctx || ML.engine.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.scale(s, s);
    ML.font.drawTextCentered(str, cx / s, y / s, color, ctx);
    ctx.restore();
  }

  function bigTextWavy(str, cx, y, color, s, time, amp, ctx) {
    ctx = ctx || ML.engine.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.scale(s, s);
    ML.font.drawTextWavyCentered(str, cx / s, y / s, color, time, amp, 0.55, ctx);
    ctx.restore();
  }

  // The same, with an ink edge all the way round, for lettering that has to
  // stay readable with clouds drifting behind it.
  function bigTextOutlined(str, cx, y, color, s, time, amp, ctx) {
    ctx = ctx || ML.engine.ctx;
    for (var ox = -2; ox <= 2; ox += 2) {
      for (var oy = -2; oy <= 2; oy += 2) {
        if (!ox && !oy) continue;
        ctx.save();
        ctx.translate(ox, oy);
        bigTextWavy(str, cx, y, P.INK, s, time, amp, ctx);
        ctx.restore();
      }
    }
    bigTextWavy(str, cx, y, color, s, time, amp, ctx);
  }

  // ------------------------------------------------------- backyard backdrop

  // The sky itself, and what time it is, is sky.js.
  function backdrop(ctx, t, groundY) {
    groundY = groundY === undefined ? 118 : groundY;

    var light = ML.sky.now();
    var hedge = light.hedge === undefined ? null : { tint: light.hedge };
    var wood = light.fence === undefined ? null : { tint: light.fence };
    ML.sky.draw(ctx, t, groundY);

    // hedge line and fence behind the action
    for (var b = -10; b < W + 20; b += 26) {
      ML.drawSprite('bush', b, groundY - 26, hedge, ctx);
    }
    for (var f = 0; f < W + 64; f += 64) {
      ML.drawSprite('fence', f, groundY - 18, wood, ctx);
    }

    ML.engine.rect(0, groundY, W, H - groundY,
      light.grass === undefined ? P.GRASS : light.grass, ctx);
    ML.engine.rect(0, groundY, W, 3, P.GRASS_DARK, ctx);

    // scattered tufts, fixed positions so they do not shimmer
    var tufts = [14, 47, 83, 122, 168, 205, 241, 279, 305];
    for (var k = 0; k < tufts.length; k++) {
      ML.drawSprite('tuft', tufts[k], groundY + 6 + ((k * 7) % 26), null, ctx);
    }
  }

  // ------------------------------------------------------ event title/result

  /*
     Both cards are drawn by the event scenes themselves, so an event file never
     has to know about menus - it just calls these two.
  */
  /*
     How long the card has to have been up before SPACE will dismiss it.
     Without it, the very keypress that started the event would skip its own
     instructions - the menu, the announcer and the handover screen all hand
     over on a press.
  */
  var TITLE_MIN = 0.35;

  /*
     Every event asks this instead of running its own three second timer. The
     card stays up until the player says otherwise, because three seconds is
     not long enough to read a joke and two lines of controls.
  */
  function titleDone(phaseT) {
    // The card waits for ever, so it has to have a way out. Every event asks
    // this function first, which makes it the one place Escape needs handling.
    if (ML.input.justPressed('escape')) {
      ML.engine.push(pauseScene());
      return false;
    }
    if (phaseT < TITLE_MIN) return false;
    return ML.input.justPressed('space') || ML.input.justPressed('enter');
  }

  function drawTitleCard(info, t, ctx) {
    dither(ctx);
    var x = 22, y = 32, w = W - 44, h = 116;
    ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
    ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
    ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);
    ML.engine.rect(x + 3, y + 3, w - 6, 1, P.GRAY, ctx);

    ML.font.drawTextCentered('EVENT ' + (info.number || '?'), W / 2, y + 8, P.AMBER, ctx);
    bigTextWavy(info.name, W / 2, y + 20, P.ACCENT, 2, t, 1.2, ctx);

    var joke = info.joke || [];
    for (var i = 0; i < joke.length; i++) {
      ML.font.drawTextCentered(joke[i], W / 2, y + 46 + i * 10, P.CREAM, ctx);
    }

    ML.engine.rect(x + 12, y + 70, w - 24, 1, P.GRAY, ctx);
    var ctrl = info.controls || [];
    for (var j = 0; j < ctrl.length; j++) {
      ML.font.drawTextCentered(ctrl[j], W / 2, y + 76 + j * 9, P.STEEL, ctx);
    }

    // Pulses rather than blinks: an instruction that is invisible half the
    // time is worse than one that just sits there.
    var pulse = (Math.floor(t * 2.2) % 2 === 0) ? P.ACCENT : P.CREAM;
    ML.font.drawTextCentered('PRESS SPACE TO START', W / 2, y + h - 12, pulse, ctx);
  }

  function drawResultCard(info, t, ctx) {
    dither(ctx);
    var x = 40, y = 34, w = W - 80, h = 110;
    ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
    ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
    ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);

    ML.font.drawTextCentered(info.name, W / 2, y + 8, P.AMBER, ctx);
    ML.font.drawTextCentered('YOUR SCORE', W / 2, y + 22, P.STEEL, ctx);

    // score ticks up over the first second
    var shown = Math.round(ML.clamp(t / 0.9, 0, 1) * info.score);
    bigText(String(shown), W / 2, y + 32, P.ACCENT, 2, ctx);

    var lines = info.lines || [];
    for (var i = 0; i < lines.length; i++) {
      ML.font.drawTextCentered(lines[i], W / 2, y + 56 + i * 10, P.CREAM, ctx);
    }
    if (info.footer) ML.font.drawTextCentered(info.footer, W / 2, y + h - 12, P.STEEL, ctx);
  }

  // ------------------------------------------------------------ pause overlay

  function pauseScene(opts) {
    opts = opts || {};
    var sel = 0;
    var items = ['RESUME', 'QUIT TO TITLE'];
    return {
      opaque: false,
      enter: function () { ML.sfx.play('back'); ML.sfx.stopAllLoops(); },
      update: function () {
        if (ML.input.justPressed('up') || ML.input.justPressed('down')) {
          sel = 1 - sel; ML.sfx.play('blip');
        }
        if (ML.input.justPressed('escape')) { ML.engine.pop(); return; }
        if (ML.input.justPressed('enter') || ML.input.justPressed('space')) {
          if (sel === 0) { ML.sfx.play('confirm'); ML.engine.pop(); }
          else {
            ML.sfx.play('back');
            if (ML.tournament) ML.tournament.abandon();
            ML.engine.reset(titleScene());
          }
        }
      },
      draw: function (ctx) {
        dither(ctx);
        var w = 140, h = 70, x = (W - w) / 2, y = (H - h) / 2;
        ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
        ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
        ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);
        ML.font.drawTextCentered('PAUSED', W / 2, y + 10, P.AMBER, ctx);
        for (var i = 0; i < items.length; i++) {
          var c = (i === sel) ? P.ACCENT : P.CREAM;
          ML.font.drawTextCentered(items[i], W / 2, y + 28 + i * 12, c, ctx);
          if (i === sel) ML.font.drawText('>', x + 12, y + 28 + i * 12, P.ACCENT, ctx);
        }
        ML.font.drawTextCentered('ESC RESUMES', W / 2, y + h - 12, P.GRAY, ctx);
      }
    };
  }

  // --------------------------------------------------------------- menu bits

  function menu(items) {
    return {
      sel: 0,
      items: items,
      move: function (d) {
        var n = this.items.length;
        this.sel = (this.sel + d + n) % n;
        ML.sfx.play('blip');
      },
      handle: function () {
        if (ML.input.justPressed('up')) this.move(-1);
        if (ML.input.justPressed('down')) this.move(1);
        if (ML.input.justPressed('enter') || ML.input.justPressed('space')) {
          var it = this.items[this.sel];
          if (it.locked) { ML.sfx.play('back'); return 'locked'; }
          ML.sfx.play('confirm');
          return 'go';
        }
        return null;
      }
    };
  }

  function drawMenu(m, cx, top, ctx, spacing) {
    spacing = spacing || 13;
    for (var i = 0; i < m.items.length; i++) {
      var it = m.items[i];
      var c = it.locked ? P.GRAY : (i === m.sel ? P.ACCENT : P.CREAM);
      ML.font.drawTextShadowCentered(it.label, cx, top + i * spacing, c, ctx);
      if (i === m.sel) {
        var w = ML.font.width(it.label);
        ML.font.drawText('>', cx - w / 2 - 10, top + i * spacing, P.ACCENT, ctx);
        ML.font.drawText('<', cx + w / 2 + 5, top + i * spacing, P.ACCENT, ctx);
      }
    }
  }

  // -------------------------------------------------------------- TITLE SCENE

  function titleScene() {
    var t = 0;
    return {
      enter: function () { t = 0; ML.engine.clearParticles(); },
      update: function (dt) {
        t += dt;
        if (ML.input.justPressed('enter') || ML.input.justPressed('space')) {
          ML.sfx.play('confirm');
          ML.engine.replace(modeScene());
        }
      },
      draw: function (ctx) {
        backdrop(ctx, t, 124);

        // logo
        bigTextOutlined('MAN-LYMPICS', W / 2, 30, P.ACCENT, 3, t, 1.6, ctx);
        ML.font.drawTextShadowCentered('THE GAMES OF THE SUBURBAN DAD', W / 2, 58, P.CREAM, ctx);

        // a log with an axe left in it, and a dad idling beside it
        var f = Math.floor(t * 3) % 2;
        ML.drawSprite('block', 110, 136, null, ctx);
        ML.drawSprite('log_whole', 103, 122, null, ctx);
        ML.drawSprite('axe_hit', 121, 113, null, ctx);
        ML.drawSprite('player_idle' + f, 204, 124, null, ctx);

        if (Math.floor(t * 1.6) % 2 === 0) {
          ML.font.drawTextShadowCentered('PRESS ENTER', W / 2, 150, P.AMBER, ctx);
        }
        ML.font.drawTextShadowCentered('M SOUND.  N MUSIC.  ESC PAUSES.', W / 2, 166, P.CREAM, ctx);
      }
    };
  }

  // --------------------------------------------------------- MODE SELECT

  function modeScene() {
    var t = 0, note = 0;
    var m = menu([
      { label: 'TOURNAMENT', locked: false, players: 1,
        hint: 'ALL EIGHT EVENTS AGAINST ALL SIX RIVALS' },
      { label: 'TOURNAMENT - TWO PLAYERS', locked: false, players: 2,
        hint: 'TAKE TURNS. THE RIVALS STILL PLAY.' },
      { label: 'FREE PLAY', locked: false, hint: 'ONE EVENT, CHASE A PERSONAL BEST' },
      { label: 'RECORDS', locked: false, records: true,
        hint: 'THE TOP SCORES ON THIS MACHINE' }
    ]);
    m.sel = 0;
    return {
      enter: function () { t = 0; },
      update: function (dt) {
        t += dt;
        if (note > 0) note -= dt;
        var r = m.handle();
        if (r === 'locked') note = 1.6;
        if (r === 'go') {
          var pick = m.items[m.sel];
          if (pick.players === 2) ML.engine.replace(ML.tournament.nameScene());
          else if (pick.players) ML.tournament.begin(pick.players);
          else if (pick.records) ML.engine.replace(recordsScene());
          else ML.engine.replace(eventSelectScene());
        }
        if (ML.input.justPressed('escape')) { ML.sfx.play('back'); ML.engine.replace(titleScene()); }
      },
      draw: function (ctx) {
        backdrop(ctx, t, 124);
        dither(ctx);
        var x = 40, y = 22, w = W - 80, h = 118;
        ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
        ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
        ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);

        ML.font.drawTextCentered('CHOOSE YOUR EVENT FORMAT', W / 2, y + 8, P.AMBER, ctx);
        ML.engine.rect(x + 10, y + 18, w - 20, 1, P.GRAY, ctx);
        drawMenu(m, W / 2, y + 26, ctx, 15);
        ML.font.drawTextCentered(m.items[m.sel].hint, W / 2, y + 90, P.STEEL, ctx);
        if (note > 0) {
          ML.font.drawTextCentered('NOT IN THIS BUILD YET', W / 2, y + 102, P.ACCENT, ctx);
        }
        ML.font.drawTextShadowCentered('ENTER SELECTS.  ESC GOES BACK.', W / 2, 160, P.CREAM, ctx);
      }
    };
  }

  // -------------------------------------------------------- EVENT SELECT

  // The full roster. Phase 1 only has chopping wired up; the rest are listed so
  // you can see the shape of the tournament, and unlock as they get built.
  var EVENT_LIST = [
    { key: 'pouring', label: '1 THE POUR' },
    { key: 'grilling', label: '2 GRILL SERGEANT' },
    { key: 'chopping', label: '3 SPLITTING IMAGE' },
    { key: 'mowing', label: '4 CUT ABOVE' },
    { key: 'jaropening', label: '5 DEATH GRIP' },
    { key: 'parking', label: '6 BACK IT IN' },
    { key: 'creampuffs', label: '7 CHOUX BUSINESS' },
    { key: 'groceries', label: '8 THE ONE-TRIPPER' }
  ];

  var lastEvent = null;       // where the cursor goes when you come back

  function eventSelectScene() {
    var t = 0, note = 0;
    var items = EVENT_LIST.map(function (e) {
      var built = !!(ML.events && ML.events[e.key]);
      return { label: e.label, locked: !built, key: e.key };
    });
    var m = menu(items);
    var i;
    for (i = 0; i < items.length; i++) if (!items[i].locked) { m.sel = i; break; }
    for (i = 0; i < items.length; i++) if (items[i].key === lastEvent) m.sel = i;

    return {
      enter: function () { t = 0; },
      update: function (dt) {
        t += dt;
        if (note > 0) note -= dt;
        var r = m.handle();
        if (r === 'locked') note = 1.6;
        if (r === 'go') {
          var key = m.items[m.sel].key;
          lastEvent = key;
          ML.engine.replace(ML.events[key].scene({ mode: 'freeplay' }));
        }
        if (ML.input.justPressed('escape')) { ML.sfx.play('back'); ML.engine.replace(modeScene()); }
      },
      draw: function (ctx) {
        backdrop(ctx, t, 124);
        dither(ctx);
        var x = 52, y = 8, w = W - 104, h = 148;
        ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
        ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
        ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);

        ML.font.drawTextCentered('FREE PLAY', W / 2, y + 6, P.AMBER, ctx);
        ML.engine.rect(x + 10, y + 16, w - 20, 1, P.GRAY, ctx);
        ML.font.drawText('YOUR BEST', x + w - 12 - ML.font.width('YOUR BEST'), y + 20, P.GRAY, ctx);
        for (var i = 0; i < m.items.length; i++) {
          var it = m.items[i], ry = y + 31 + i * 13, chosen = (i === m.sel);
          var best = ML.records ? ML.records.bestFor(it.key) : null;
          var score = best === null ? '- - -' : String(best);
          ML.font.drawTextShadow(it.label, x + 24, ry,
            it.locked ? P.GRAY : (chosen ? P.ACCENT : P.CREAM), ctx);
          ML.font.drawText(score, x + w - 12 - ML.font.width(score), ry,
            best === null ? P.GRAY : (best >= 900 ? P.ACCENT : P.AMBER), ctx);
          if (chosen) ML.font.drawText('>', x + 12, ry, P.ACCENT, ctx);
        }
        ML.font.drawTextCentered(note > 0 ? 'THAT EVENT IS NOT BUILT YET' : 'ENTER SELECTS.  ESC GOES BACK.',
          W / 2, y + h - 12, note > 0 ? P.ACCENT : P.STEEL, ctx);
      }
    };
  }

  // --------------------------------------------------------------- RECORDS

  /*
     The top score on every event, and on a whole tournament. Backspace held
     down wipes the lot - held, not tapped, because there is no undo.
  */
  function recordsScene() {
    var t = 0, holdT = 0, wiped = 0;
    var HOLD_TO_WIPE = 1.2;

    return {
      key: 'records',
      enter: function () { t = 0; holdT = 0; ML.engine.clearParticles(); },
      update: function (dt) {
        t += dt;
        if (wiped > 0) wiped -= dt;

        if (ML.records && ML.records.any() && ML.input.isDown('back')) {
          holdT += dt;
          if (holdT >= HOLD_TO_WIPE) {
            ML.records.wipe();
            holdT = 0;
            wiped = 1.6;
            ML.sfx.play('shatter');
            ML.engine.shake(3, 0.3);
          }
        } else if (holdT > 0) {
          holdT = 0;
        }

        if (ML.input.justPressed('escape') || ML.input.justPressed('enter')
          || ML.input.justPressed('space')) {
          ML.sfx.play('back');
          ML.engine.replace(modeScene());
        }
      },
      draw: function (ctx) {
        backdrop(ctx, t, 124);
        dither(ctx);
        ML.engine.rect(10, 6, 304, 168, P.INK, ctx);
        ML.engine.rect(8, 4, 304, 168, P.CHARCOAL, ctx);
        ML.engine.frameRect(8, 4, 304, 168, P.CREAM, ctx);

        ML.font.drawTextCentered('RECORDS', W / 2, 10, P.AMBER, ctx);
        ML.engine.rect(18, 20, 284, 1, P.GRAY, ctx);

        if (!ML.records) return;

        if (!ML.records.available()) {
          ML.font.drawTextCentered('THIS BROWSER IS NOT KEEPING SCORES.', W / 2, 60, P.ORANGE, ctx);
          ML.font.drawTextCentered('TRY A NORMAL WINDOW, OR A LOCAL SERVER.', W / 2, 74, P.STEEL, ctx);
          ML.font.drawTextCentered('ESC GOES BACK', W / 2, 160, P.CREAM, ctx);
          return;
        }

        for (var i = 0; i < EVENT_LIST.length; i++) {
          var e = EVENT_LIST[i];
          var y = 26 + i * 13;
          var best = ML.records.bestFor(e.key);
          var built = !!(ML.events && ML.events[e.key]);
          ML.font.drawText(e.label, 24, y, built ? P.CREAM : P.GRAY, ctx);
          var txt = best === null ? '- - -' : String(best);
          var col = best === null ? P.GRAY : (best >= 900 ? P.ACCENT : P.AMBER);
          ML.font.drawText(txt, 294 - ML.font.width(txt), y, col, ctx);
        }

        ML.engine.rect(18, 128, 284, 1, P.GRAY, ctx);

        var tot = ML.records.totalOfBests();
        ML.font.drawText('TOTAL OF YOUR BESTS', 24, 134, P.CREAM, ctx);
        var tt = tot.total + ' / ' + tot.of;
        ML.font.drawText(tt, 294 - ML.font.width(tt), 134, P.ACCENT, ctx);

        var bt = ML.records.bestTournament();
        ML.font.drawText('BEST TOURNAMENT', 24, 146, P.CREAM, ctx);
        var bs = bt === null ? 'NOT PLAYED YET'
          : bt.points + ' PTS, ' + ordinalOf(bt.place);
        ML.font.drawText(bs, 294 - ML.font.width(bs), 146,
          bt === null ? P.GRAY : (bt.place === 1 ? P.ACCENT : P.AMBER), ctx);

        if (bt && bt.runs) {
          ML.font.drawText('WON ' + bt.wins + ' OF ' + bt.runs, 24, 158, P.STEEL, ctx);
        }

        if (wiped > 0) {
          ML.font.drawTextCentered('WIPED', W / 2, 158, P.ORANGE, ctx);
        } else if (holdT > 0) {
          var w = Math.round(120 * (holdT / HOLD_TO_WIPE));
          ML.engine.rect(100, 156, 120, 6, P.INK, ctx);
          ML.engine.rect(100, 156, w, 6, P.ORANGE, ctx);
          ML.engine.frameRect(100, 156, 120, 6, P.CREAM, ctx);
        } else {
          ML.font.drawText(ML.records.any() ? 'HOLD BACKSPACE TO WIPE' : 'ESC GOES BACK',
            294 - ML.font.width(ML.records.any() ? 'HOLD BACKSPACE TO WIPE' : 'ESC GOES BACK'),
            158, P.STEEL, ctx);
        }
      }
    };
  }

  function ordinalOf(n) {
    if (n === null || n === undefined) return '?';
    return n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
  }

  // ------------------------------------------------- PLACEHOLDER RESULTS

  /*
     Phase 1 stand-in for the real results screen. Phase 2 replaces this with
     opponent score reveals and the standings table.
  */
  function resultsScene(payload) {
    // Every score in the game passes through here, whichever mode it came
    // from, so this is where the record board gets offered it.
    var rec = ML.records ? ML.records.submit(payload.key, payload.score) : null;

    // If a tournament is running, the score goes to the tournament instead.
    // This is the ONLY place the two flows meet, which is why no event file
    // has to know which mode it is being played in.
    if (ML.tournament && ML.tournament.active()) {
      return ML.tournament.eventResultScene(payload, rec);
    }
    var t = 0;
    var best = rec ? { value: rec.value, isNew: rec.isNew } : null;
    return {
      enter: function () { t = 0; ML.sfx.play('fanfare'); },
      update: function (dt) {
        t += dt;
        if (t > 0.4 && (ML.input.justPressed('enter') || ML.input.justPressed('space'))) {
          // Straight back to the event list: in Free Play you are almost always
          // going again, and bouncing off the title screen every time made
          // chasing a best score three keypresses longer than it needed to be.
          ML.sfx.play('confirm');
          ML.engine.replace(eventSelectScene());
        }
        if (t > 0.4 && ML.input.justPressed('escape')) {
          ML.sfx.play('back');
          ML.engine.reset(titleScene());
        }
      },
      draw: function (ctx) {
        backdrop(ctx, t, 124);
        dither(ctx);
        var x = 30, y = 16, w = W - 60, h = 140;
        ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
        ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
        ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);

        ML.font.drawTextCentered('OFFICIAL RESULT', W / 2, y + 8, P.AMBER, ctx);
        ML.font.drawTextCentered(payload.name, W / 2, y + 20, P.CREAM, ctx);

        var shown = Math.round(ML.clamp(t / 1.0, 0, 1) * payload.score);
        bigText(String(shown) + ' / 1000', W / 2, y + 34, P.ACCENT, 2, ctx);

        var lines = payload.lines || [];
        for (var i = 0; i < lines.length; i++) {
          ML.font.drawTextCentered(lines[i], W / 2, y + 60 + i * 10, P.CREAM, ctx);
        }

        if (best) {
          var msg = best.isNew ? 'NEW PERSONAL BEST!' : 'PERSONAL BEST: ' + best.value;
          ML.font.drawTextCentered(msg, W / 2, y + h - 34, best.isNew ? P.ACCENT : P.STEEL, ctx);
        }
        ML.font.drawTextCentered('FREE PLAY - NO OPPONENTS', W / 2, y + h - 22, P.GRAY, ctx);
        if (Math.floor(t * 1.6) % 2 === 0) {
          ML.font.drawTextCentered('ENTER FOR ANOTHER GO.  ESC FOR THE TITLE.',
            W / 2, y + h - 11, P.AMBER, ctx);
        }
      }
    };
  }

  return {
    backdrop: backdrop,
    dither: dither,
    bigText: bigText,
    bigTextWavy: bigTextWavy,
    titleDone: titleDone,
    drawTitleCard: drawTitleCard,
    drawResultCard: drawResultCard,
    menu: menu,
    drawMenu: drawMenu,
    pauseScene: pauseScene,
    titleScene: titleScene,
    modeScene: modeScene,
    eventSelectScene: eventSelectScene,
    recordsScene: recordsScene,
    resultsScene: resultsScene,
    EVENT_LIST: EVENT_LIST
  };
})();
