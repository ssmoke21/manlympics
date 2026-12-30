/*
  ==========================================================================
  TOURNAMENT - the eight events run back to back against the six rivals
  ==========================================================================

  One player, or up to eight. With more than one it is pass-and-play: each
  person plays the event and hands the keyboard on, and only when everybody has
  been do the rivals post their scores. Everyone uses the SAME controls - arrows
  and space - because they never play at the same time, which is also why not one
  event file needed changing to support more players.

  THE FIELD IS NEVER BIGGER THAN EIGHT. Past two players, people take rivals'
  places: three play five rivals, eight play none. RIVAL_KEEP says who goes last.

  HOW SCORING WORKS
    Every event hands back a raw score out of 1000. Everyone in the field is
    ranked on that raw score and awarded medal points 10-8-6-5-4-3-2-1. Equal
    scores share the better place. Seven compete with one human, eight with any
    more - which is exactly why the points table runs to eight places.

    Cumulative points are always RECOMPUTED from the stored raw scores rather
    than added up as we go. That matters, because one of the rivals edits his
    earlier scores, and the table has to be able to answer for itself.

  HOW THE EVENTS PLUG IN
    Not one event file knows this screen exists. Every event finishes by
    calling ML.ui.resultsScene(payload), and that function asks this module
    whether a tournament is running. If it is, the payload comes here instead
    of going to the Free Play result screen. So adding or fixing an event never
    involves touching the tournament, and vice versa.

  WHERE THE KNOBS ARE
    MEDAL_POINTS ....... the points table.
    EVENT_ORDER ........ which events, in what order.
    REVEAL_GAP ......... seconds between opponent scores landing.
    TICKER_TIME ........ how long each score spins before it settles.
    ROW_SLIDE .......... how long a standings row takes to move position.
    PODIUM_STEP ........ seconds between third, second and first appearing.

  Opponent strength lives in js/opponents.js, not here - BASE and PER_POINT at
  the top of that file are the dials for "the field is too easy / too hard".
*/
window.ML = window.ML || {};

ML.tournament = (function () {
  var P = ML.palette;
  var W = 320, H = 180;

  var CONFIG = {
    MEDAL_POINTS: [10, 8, 6, 5, 4, 3, 2, 1],
    EVENT_ORDER: [
      'pouring', 'grilling', 'chopping', 'mowing',
      'jaropening', 'parking', 'creampuffs', 'groceries'
    ],

    // ---- who is in it
    FIELD: 8,                // competitors at most, people and rivals together
    RIVAL_KEEP: ['stalin', 'hulk', 'duke', 'arnold', 'hugo', 'butkus'],
                             // people push rivals out from the END of this list

    // ---- results screen
    REVEAL_START: 0.9,       // beat before the first opponent lands
    REVEAL_GAP: 0.44,        // between one landing and the next starting
    TICKER_TIME: 0.30,       // how long a score spins before it settles
    VERDICT_DELAY: 0.5,      // beat after the last one before the verdict

    // ---- the announcer between events
    ANNOUNCE_TIME: 2.0,      // how long the shout stays up
    ANNOUNCE_MIN: 0.45,      // ENTER cannot skip it before this

    // ---- handing the keyboard over
    HANDOVER_DWELL: 0.8,     // so nobody skips past it by accident

    // ---- standings screen
    ROW_SLIDE: 0.55,         // how long a row takes to move to its new place
    SLIDE_DELAY: 0.45,       // how long the old order sits there first
    MIN_DWELL: 0.6,          // ENTER does nothing before this

    // ---- the revision (see below)
    REVISE_CHANCE: 0.25,
    REVISE_MIN: 100,
    REVISE_MAX: 200,
    REVISE_AT_MIN: 0.9,      // when the flicker happens, after the rows settle
    REVISE_AT_MAX: 2.1,
    REVISE_WINDOW: 45,       // frames you have to react in. Half a second was
                             // tight for a thing you are not expecting; this
                             // is three quarters of one.
    REVISE_FLICKER: 3,       // frames the row changes colour for. One frame is
                             // 16ms, which nobody catches unless they already
                             // know to watch that row - so it is three.
    REVISE_MAX_PER_RUN: 1,   // Left uncapped he helped himself on most boards,
                             // worth three medal points a tournament on average
                             // and up to nine, which made him the strongest
                             // rival in the game rather than a running joke.
                             // Getting caught does not use the allowance up.

    // ---- names, when there is more than one player
    MAX_NAME: 10,            // letters. Any longer and two of them stop fitting
                             // side by side on the event result screen

    // ---- podium
    PODIUM_STEP: 0.9
  };

  /*
     Eight dads, one per seat, each with a colour his name and bar are drawn in
     and which he is also wearing. Player one is the dad from the title screen,
     so he has no look here. Never use steel: the players' rows are steel, and a
     steel bar on one cannot be seen.
     Registered at load; ML.sprites.init() in main.js bakes them with the rest.
  */
  var SEATS = [
    { sprite: 'player', col: P.ORANGE },
    { sprite: 'player2', col: P.ACCENT, look: {
      skin: 'e', hair: '1', shirt: '7', shirtAlt: '8', pants: '1',
      shoe: '0', hat: 'visor', hatColor: 'f', build: 0, beard: true } },
    { sprite: 'player3', col: P.GRASS, look: {
      skin: 'a', hair: '1', shirt: '8', shirtAlt: '4', pants: '2',
      shoe: '1', hat: 'beanie', hatColor: '8', build: 1, beard: true } },
    { sprite: 'player4', col: P.SKY, look: {
      skin: 'e', hair: 'c', shirt: '5', shirtAlt: '4', pants: 'b',
      shoe: '9', hat: 'cap', hatColor: '5', build: -1 } },
    { sprite: 'player5', col: P.AMBER, look: {
      skin: 'b', hair: '1', shirt: '1', shirtAlt: 'c', pants: '6',
      shoe: '9', hat: 'hardhat', hatColor: 'c', build: 1, mustache: true } },
    { sprite: 'player6', col: P.CREAM, look: {
      skin: 'e', hair: '4', shirt: '4', shirtAlt: '6', pants: '2',
      shoe: '1', hat: 'none', build: 0, beard: true } },
    { sprite: 'player7', col: P.WOOD_LIGHT, look: {
      skin: 'a', hair: '0', shirt: 'b', shirtAlt: '9', pants: '9',
      shoe: '0', hat: 'visor', hatColor: 'b', build: 2, mustache: true } },
    { sprite: 'player8', col: P.SKY_DEEP, look: {
      skin: 'e', hair: '3', shirt: '6', shirtAlt: '3', pants: '1',
      shoe: '0', hat: 'bald', build: 0, brow: true } }
  ];
  if (ML.sprites && ML.sprites.addFigure) {
    for (var si = 1; si < SEATS.length; si++) ML.sprites.addFigure(SEATS[si].sprite, SEATS[si].look);
  }

  // The rivals who still have a place once `people` have taken theirs.
  function rivalsFor(people) {
    var keep = CONFIG.RIVAL_KEEP.slice(0, Math.max(0, CONFIG.FIELD - people));
    return ML.opponents.roster.filter(function (o) { return keep.indexOf(o.id) >= 0; });
  }

  // ------------------------------------------------------------------ state
  var state = null;

  function defaultName(i) { return 'PLAYER ' + (i + 1); }

  function humanName(i) {
    if (!state || state.humans.length === 1) return 'YOU';
    return state.names[i] || defaultName(i);
  }

  function competitors() {
    var out = [], i;
    var humans = state ? state.humans : ['p1'];
    for (i = 0; i < humans.length; i++) {
      out.push({ id: humans[i], name: humanName(i), isPlayer: true, seat: i });
    }
    var r = rivalsFor(humans.length);
    for (i = 0; i < r.length; i++) {
      out.push({ id: r[i].id, name: r[i].name, isPlayer: false });
    }
    return out;
  }

  // names is only used with more than one player, and any may be left out.
  function begin(players, names) {
    var n = ML.clamp(players | 0, 1, SEATS.length), seats = [];
    for (var s = 0; s < n; s++) seats.push('p' + (s + 1));
    state = {
      players: n,
      humans: seats,
      names: names || [],
      turn: 0,                 // which human is at the keyboard
      round: 0,
      order: CONFIG.EVENT_ORDER.slice(),
      raw: {},            // id -> array of raw scores, one per round
      flags: {},          // id -> array of flag objects from opponents.js
      recs: {},           // id -> array of record results, for the BEST! flag
      rolled: {},         // rounds where the rivals have already posted
      revisedRounds: {},  // rounds already meddled with, so it happens once
      revisions: 0,       // how many have STOOD this run
      caught: 0,
      stood: 0
    };
    var c = competitors();
    for (var i = 0; i < c.length; i++) {
      state.raw[c[i].id] = [];
      state.flags[c[i].id] = [];
      state.recs[c[i].id] = [];
    }
    if (ML.cutscene && ML.cutscene.introScene) {
      ML.engine.replace(ML.cutscene.introScene({
        people: SEATS.slice(0, n).map(function (q) { return q.sprite; }),
        rivals: rivalsFor(n),
        then: launchNext
      }));
    } else {
      launchNext();
    }
  }

  function active() { return !!state; }
  function abandon() { state = null; }
  function snapshot() { return state; }

  // 0 at midday for the first event, one step on per event, dusk at the podium.
  // sky.js asks this rather than being told, so quitting resets it by itself.
  function timeOfDay() {
    if (!state) return 0;
    return state.dusk ? state.order.length : state.round;
  }
  function players() { return state ? state.players : 1; }

  function launchEvent() {
    ML.engine.replace(ML.events[state.order[state.round]].scene({ mode: 'tournament' }));
  }

  function launchNext() {
    if (!state) return;
    while (state.round < state.order.length && !ML.events[state.order[state.round]]) {
      state.round++;                       // an event that is not built yet
    }
    if (state.round >= state.order.length) {
      ML.engine.replace(podiumScene());
      return;
    }
    state.turn = 0;
    ML.engine.replace(announcerScene());
  }

  function rollOpponents() {
    var r = state.round;
    if (state.rolled[r]) return;
    state.rolled[r] = true;
    var rolled = ML.opponents.generateAll(state.order[r], r);
    for (var i = 0; i < rolled.length; i++) {
      if (!state.raw[rolled[i].id]) continue;          // somebody has his place
      state.raw[rolled[i].id][r] = rolled[i].score;
      state.flags[rolled[i].id][r] = rolled[i].flags || {};
    }
  }

  // ------------------------------------------------------------------ maths
  function rankOf(r) {
    var c = competitors(), rows = [];
    for (var i = 0; i < c.length; i++) {
      rows.push({
        id: c[i].id, name: c[i].name, isPlayer: c[i].isPlayer, seat: c[i].seat,
        score: state.raw[c[i].id][r] === undefined ? 0 : state.raw[c[i].id][r],
        flags: state.flags[c[i].id][r] || {}
      });
    }
    rows.sort(function (a, b) { return b.score - a.score; });
    for (var j = 0; j < rows.length; j++) {
      // equal scores share the place, or whoever sat down first would win ties
      rows[j].place = (j && rows[j].score === rows[j - 1].score) ? rows[j - 1].place : j + 1;
      rows[j].points = CONFIG.MEDAL_POINTS[rows[j].place - 1] || 0;
    }
    return rows;
  }

  /*
     Cumulative points through round `last`, rebuilt from the raw scores every
     single time. Nothing is banked, so if an earlier score changes the table
     simply tells the truth about the new numbers.
  */
  function standingsThrough(last) {
    var c = competitors(), totals = {}, rawTotals = {}, i, r;
    for (i = 0; i < c.length; i++) { totals[c[i].id] = 0; rawTotals[c[i].id] = 0; }
    for (r = 0; r <= last; r++) {
      if (!state.rolled[r]) continue;
      var rows = rankOf(r);
      for (i = 0; i < rows.length; i++) {
        totals[rows[i].id] += rows[i].points;
        rawTotals[rows[i].id] += rows[i].score;
      }
    }
    var out = [];
    for (i = 0; i < c.length; i++) {
      out.push({
        id: c[i].id, name: c[i].name, isPlayer: c[i].isPlayer, seat: c[i].seat,
        points: totals[c[i].id], raw: rawTotals[c[i].id]
      });
    }
    out.sort(function (a, b) { return (b.points - a.points) || (b.raw - a.raw); });
    for (i = 0; i < out.length; i++) out[i].place = i + 1;
    return out;
  }

  function eventName(key) {
    var list = ML.ui.EVENT_LIST;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i].label.replace(/^\d+\s+/, '');
    }
    return (ML.events[key] && ML.events[key].name) || key.toUpperCase();
  }

  function ordinal(n) {
    return n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
  }

  // ------------------------------------------------------------- draw bits
  function panel(ctx, x, y, w, h) {
    ML.engine.rect(x + 2, y + 2, w, h, P.INK, ctx);
    ML.engine.rect(x, y, w, h, P.CHARCOAL, ctx);
    ML.engine.frameRect(x, y, w, h, P.CREAM, ctx);
  }

  function rightText(str, rightX, y, col, ctx) {
    ML.font.drawText(str, rightX - ML.font.width(str), y, col, ctx);
  }

  function medalFor(place) {
    return place === 1 ? 'medal_gold' : place === 2 ? 'medal_silver'
      : place === 3 ? 'medal_bronze' : null;
  }

  // On your own you are simply highlighted. Seats only mean something in company.
  function seatColour(seat) {
    return (state && state.players === 1) ? P.ACCENT : SEATS[seat].col;
  }

  // A short word for whatever dramatic thing opponents.js flagged.
  function noteFor(flags) {
    if (!flags) return null;
    if (flags.catastrophe) return { text: 'SMASH!', col: P.ORANGE };
    if (flags.choke) return { text: 'CHOKED', col: P.ORANGE };
    if (flags.unstoppable) return { text: 'EASY', col: P.AMBER };
    return null;
  }

  // ========================================================= WHO IS PLAYING
  /*
     Pass and play only: how many of you there are, then a name each, before the
     opening scene. The screen shows the whole field of eight, so adding a player
     visibly takes a rival's place.

     Leaving a name blank is fine and gives PLAYER 1, PLAYER 2 and so on. The
     number and the names are remembered on this machine, and a remembered name
     is shown selected, so Enter keeps it and typing replaces it.
  */
  var NAME_KEY = 'ml_name_', COUNT_KEY = 'ml_players';

  function recall(key) {
    try { return window.localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  function remember(key, value) {
    try { window.localStorage.setItem(key, String(value)); } catch (e) { /* fine */ }
  }

  // Only what the font can draw. Accents come off rather than losing the letter.
  function cleanName(s) {
    s = String(s);
    if (s.normalize) s = s.normalize('NFD');
    return s.toUpperCase().replace(/[^A-Z0-9 .!'-]/g, '').replace(/ +/g, ' ')
      .replace(/^ /, '').slice(0, CONFIG.MAX_NAME);
  }

  function nameScene() {
    var t = 0, clash = '';
    var count = ML.clamp(parseInt(recall(COUNT_KEY), 10) || 2, 2, SEATS.length);
    var seat = -1;                        // -1 while you are still choosing how many
    var names = SEATS.map(function (q, i) { return cleanName(recall(NAME_KEY + (i + 1))); });
    var selected = true;                  // a remembered name, not yet touched

    function finalName(i) { return names[i].trim() || defaultName(i); }

    function takenBy(name) {
      var i, r = rivalsFor(count);
      for (i = 0; i < seat; i++) if (finalName(i) === name) return true;
      for (i = 0; i < r.length; i++) if (r[i].name === name) return true;
      return false;
    }

    function setCount(n) {
      n = ML.clamp(n, 2, SEATS.length);
      if (n !== count) { count = n; ML.sfx.play('blip'); }
    }

    function type(ch) {
      var was = names[seat];
      if (ch === '\b') names[seat] = selected ? '' : was.slice(0, -1);
      else {
        var next = cleanName((selected ? '' : was) + ch);
        if (!cleanName(ch) && ch !== ' ') return;       // nothing we can draw
        names[seat] = next;
      }
      selected = false;
      clash = '';
      if (names[seat] !== was) ML.sfx.play('tick');
    }

    function updateCount(keys) {
      if (ML.input.justPressed('left') || ML.input.justPressed('down')) setCount(count - 1);
      if (ML.input.justPressed('right') || ML.input.justPressed('up')) setCount(count + 1);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] >= '2' && keys[i] <= '8') setCount(+keys[i]);
      }
      if (ML.input.justPressed('escape')) {
        ML.sfx.play('back');
        ML.engine.replace(ML.ui.modeScene());
      } else if (ML.input.justPressed('enter')) {
        ML.sfx.play('confirm');
        remember(COUNT_KEY, count);
        seat = 0;
        selected = true;
      }
    }

    function updateName(keys) {
      for (var i = 0; i < keys.length; i++) type(keys[i]);

      if (ML.input.justPressed('escape')) {
        ML.sfx.play('back');
        clash = '';
        seat--;                           // back past the first is how many again
        selected = true;
        return;
      }
      if (!ML.input.justPressed('enter')) return;

      var name = finalName(seat);
      if (takenBy(name)) { clash = name + ' IS ALREADY PLAYING'; ML.sfx.play('back'); return; }
      names[seat] = names[seat].trim();
      remember(NAME_KEY + (seat + 1), names[seat]);
      ML.sfx.play('confirm');
      if (seat < count - 1) { seat++; selected = true; return; }
      var all = [];
      for (i = 0; i < count; i++) all.push(finalName(i));
      begin(count, all);
    }

    function drawSeat(ctx, i, cx, y) {
      var up = (i === seat), text = names[i], col = SEATS[i].col;
      var bob = up || seat < 0 ? Math.floor(t * 3 + i) % 2 : 0;
      ML.drawSprite(SEATS[i].sprite + '_idle' + bob, cx - 12, y, null, ctx);
      ML.engine.rect(cx - 35, y + 34, 70, 13, P.INK, ctx);
      ML.engine.frameRect(cx - 35, y + 34, 70, 13, up || seat < 0 ? col : P.GRAY, ctx);

      var wide = ML.font.width(text || defaultName(i));
      var left = Math.round(cx - wide / 2), ty = y + 37;
      if (!text) {
        ML.font.drawText(defaultName(i), left, ty, i < seat ? col : P.GRAY, ctx);
      } else if (up && selected) {
        ML.engine.rect(left - 2, ty - 1, wide + 4, 9, col, ctx);
        ML.font.drawText(text, left, ty, P.INK, ctx);
      } else {
        ML.font.drawText(text, left, ty, i <= seat ? col : P.GRAY, ctx);
      }
      if (up && !(text && selected) && Math.floor(t * 2.5) % 2 === 0) {
        ML.engine.rect(text ? left + wide + 1 : left - 3, ty - 1, 1, 9, P.CREAM, ctx);
      }
    }

    return {
      key: 'names',
      enter: function () { ML.engine.clearParticles(); ML.input.textMode(true); },
      exit: function () { ML.input.textMode(false); },

      update: function (dt) {
        t += dt;
        if (seat < 0) updateCount(ML.input.typed());
        else updateName(ML.input.typed());
      },

      draw: function (ctx) {
        ML.ui.backdrop(ctx, t, 124);
        ML.ui.dither(ctx);
        panel(ctx, 6, 4, 308, 142);
        ML.font.drawTextCentered(seat < 0 ? 'HOW MANY PLAYERS?   < ' + count + ' >' : 'WHO IS PLAYING?',
          W / 2, 10, P.AMBER, ctx);
        ML.engine.rect(16, 20, 288, 1, P.GRAY, ctx);

        var rivals = rivalsFor(count);
        for (var i = 0; i < CONFIG.FIELD; i++) {
          var cx = 46 + (i % 4) * 76, y = i < 4 ? 26 : 79;
          if (i < count) { drawSeat(ctx, i, cx, y); continue; }
          var o = rivals[i - count];
          if (!o) continue;
          ML.drawSprite(o.id + '_idle0', cx - 12, y, null, ctx);
          ML.font.drawTextCentered(o.id.toUpperCase(), cx, y + 37, P.GRAY, ctx);
        }

        var line = clash;
        if (!line && seat >= 0) line = 'PLAYER ' + (seat + 1) + ', TYPE YOUR NAME';
        if (!line) {
          line = count + ' PLAYERS, ' + (rivals.length === 0 ? 'NO RIVALS. JUST YOU LOT.'
            : rivals.length + (rivals.length === 1 ? ' RIVAL' : ' RIVALS'));
        }
        ML.font.drawTextCentered(line, W / 2, 133, clash ? P.ORANGE : P.CREAM, ctx);
        ML.font.drawTextShadowCentered(
          seat < 0 ? 'LEFT AND RIGHT CHANGE IT.  ENTER WHEN DONE.' : 'ENTER WHEN DONE.  ESC GOES BACK.',
          W / 2, 160, P.CREAM, ctx);
      }
    };
  }

  // ============================================== THE HOOK FROM THE EVENTS
  /*
     Every event ends by calling ML.ui.resultsScene, which routes here when a
     tournament is running. With more than one player this is where the keyboard
     changes hands: that score is banked and the same event is set up again, and
     only when the last human has played do the rivals post.
  */
  function eventResultScene(payload, rec) {
    var id = state.humans[state.turn];
    state.raw[id][state.round] = Math.round(ML.clamp(payload.score || 0, 0, 1000));
    state.flags[id][state.round] = {};
    state.recs[id][state.round] = rec || null;

    if (state.turn + 1 < state.humans.length) {
      var justPlayed = state.turn;
      state.turn++;
      return handoverScene(justPlayed);
    }

    rollOpponents();
    return resultScene();
  }

  // ===================================================== PASS THE KEYBOARD
  function handoverScene(justPlayed) {
    var t = 0;
    var r = state.round;
    var score = state.raw[state.humans[justPlayed]][r];
    var nextSeat = justPlayed + 1;

    return {
      key: 'tournament_handover',
      enter: function () { ML.engine.clearParticles(); ML.sfx.play('confirm'); },
      exit: function () { ML.sfx.stopAllLoops(); },

      update: function (dt) {
        t += dt;
        if (ML.input.justPressed('escape')) { ML.engine.push(ML.ui.pauseScene()); return; }
        if (t > CONFIG.HANDOVER_DWELL
          && (ML.input.justPressed('enter') || ML.input.justPressed('space'))) {
          ML.sfx.play('confirm');
          launchEvent();
        }
      },

      draw: function (ctx) {
        ML.ui.backdrop(ctx, t, 124);
        ML.ui.dither(ctx);
        panel(ctx, 34, 30, 252, 120);

        ML.font.drawTextCentered(eventName(state.order[r]), W / 2, 38, P.STEEL, ctx);
        ML.font.drawTextCentered(humanName(justPlayed) + ' SCORED',
          W / 2, 50, P.CREAM, ctx);
        ML.ui.bigText(String(score), W / 2, 60, seatColour(justPlayed), 2, ctx);

        ML.engine.rect(50, 88, 220, 1, P.GRAY, ctx);
        ML.font.drawTextCentered('PASS THE KEYBOARD', W / 2, 96, P.AMBER, ctx);
        ML.font.drawTextCentered(humanName(nextSeat) + ', SAME EVENT',
          W / 2, 108, seatColour(nextSeat), ctx);
        ML.font.drawTextCentered('SAME CONTROLS - ARROWS AND SPACE',
          W / 2, 120, P.STEEL, ctx);

        if (t > CONFIG.HANDOVER_DWELL && Math.floor(t * 1.6) % 2 === 0) {
          ML.font.drawTextCentered('PRESS ENTER WHEN YOU ARE READY', W / 2, 136, P.CREAM, ctx);
        }
      }
    };
  }

  // ================================================== EVENT RESULTS SCREEN
  function resultScene() {
    var r = state.round;
    var key = state.order[r];
    var t = 0;
    var order = competitors();                  // humans first, then the roster
    var humanCount = state.humans.length;
    var opponentsOnly = order.slice(humanCount);
    var ranked = rankOf(r);
    var placeOf = {}, pointsOf = {};
    for (var i = 0; i < ranked.length; i++) {
      placeOf[ranked[i].id] = ranked[i].place;
      pointsOf[ranked[i].id] = ranked[i].points;
    }
    var landed = {}, saxPlayed = false;
    var allInAt = CONFIG.REVEAL_START + opponentsOnly.length * CONFIG.REVEAL_GAP;
    var ROW_SP = 12;

    function revealState(idx) {
      var startAt = CONFIG.REVEAL_START + idx * CONFIG.REVEAL_GAP;
      if (t < startAt) return 'hidden';
      if (t < startAt + CONFIG.TICKER_TIME) return 'ticking';
      return 'shown';
    }

    return {
      key: 'tournament_result',
      enter: function () { ML.engine.clearParticles(); },
      exit: function () { ML.sfx.stopAllLoops(); },

      update: function (dt) {
        t += dt;

        // land each opponent's score with a noise, and dramatise the flags
        for (var i = 0; i < opponentsOnly.length; i++) {
          var landAt = CONFIG.REVEAL_START + i * CONFIG.REVEAL_GAP + CONFIG.TICKER_TIME;
          if (t >= landAt && !landed[i]) {
            landed[i] = true;
            var id = opponentsOnly[i].id;
            var fl = state.flags[id][r] || {};
            if (fl.catastrophe) { ML.sfx.play('crash'); ML.engine.shake(4, 0.35); }
            else if (fl.choke) { ML.sfx.play('crowd_groan'); }
            else { ML.sfx.play('reveal'); }
          }
        }

        if (!saxPlayed && t >= allInAt) {
          saxPlayed = true;
          if (placeOf.duke <= 3) ML.sfx.play('sax_riff');   // his party trick
          else if (ranked[0].isPlayer) ML.sfx.play('fanfare');
        }

        if (ML.input.justPressed('escape')) { ML.engine.push(ML.ui.pauseScene()); return; }

        if (t > allInAt + CONFIG.VERDICT_DELAY
          && (ML.input.justPressed('enter') || ML.input.justPressed('space'))) {
          ML.sfx.play('confirm');
          ML.engine.replace(standingsScene());
        }
      },

      draw: function (ctx) {
        ML.ui.backdrop(ctx, t, 124);
        ML.ui.dither(ctx);
        panel(ctx, 8, 4, 304, 172);

        ML.font.drawTextCentered('EVENT ' + (r + 1) + ' OF ' + state.order.length,
          W / 2, 10, P.AMBER, ctx);
        ML.font.drawTextCentered(eventName(key), W / 2, 20, P.CREAM, ctx);
        ML.engine.rect(18, 30, 284, 1, P.GRAY, ctx);

        for (var i = 0; i < order.length; i++) {
          var c = order[i];
          var y = 36 + i * ROW_SP;
          var isPlayer = c.isPlayer;
          var st = isPlayer ? 'shown' : revealState(i - humanCount);

          if (isPlayer) ML.engine.rect(14, y - 2, 292, 10, P.STEEL, ctx);
          if (isPlayer && humanCount > 1) ML.engine.rect(10, y - 2, 3, 10, seatColour(c.seat), ctx);

          ML.font.drawText(c.name, 30, y, isPlayer ? P.INK : P.CREAM, ctx);

          if (st === 'hidden') {
            ML.font.drawText('- - -', 200, y, P.GRAY, ctx);
          } else if (st === 'ticking') {
            rightText(String((Math.random() * 1000) | 0), 236, y, P.STEEL, ctx);
          } else {
            rightText(String(state.raw[c.id][r]), 236, y, isPlayer ? P.INK : P.ACCENT, ctx);

            // medals only once everything is in, or they would be a lie
            if (t >= allInAt) {
              var m = medalFor(placeOf[c.id]);
              if (m) ML.drawSprite(m, 16, y - 3, null, ctx);
              else ML.font.drawText(String(placeOf[c.id]), 18, y, P.GRAY, ctx);
              var rec = isPlayer ? state.recs[c.id][r] : null;
              if (rec && rec.isNew) {
                ML.font.drawText('BEST!', 244, y, P.ACCENT, ctx);
              } else {
                var note = noteFor(state.flags[c.id][r]);
                if (note) ML.font.drawText(note.text, 244, y, note.col, ctx);
              }
              // two people get their points spelled out underneath; more do not fit
              if (humanCount > 2) {
                rightText('+' + pointsOf[c.id], 304, y, isPlayer ? P.INK : P.AMBER, ctx);
              }
            }
          }
        }

        ML.engine.rect(18, 138, 284, 1, P.GRAY, ctx);

        if (t >= allInAt + CONFIG.VERDICT_DELAY) {
          if (humanCount === 1) {
            ML.font.drawTextCentered(
              'YOU FINISHED ' + ordinal(placeOf.p1) + '   PLUS ' + pointsOf.p1 + ' POINTS',
              W / 2, 146, placeOf.p1 <= 3 ? P.ACCENT : P.CREAM, ctx);
          } else if (humanCount > 2) {
            var top = null, shared = false;
            for (i = 0; i < ranked.length; i++) {
              if (!ranked[i].isPlayer) continue;
              if (!top) top = ranked[i];
              else if (ranked[i].place === top.place) shared = true;
            }
            ML.font.drawTextCentered(shared ? 'DEAD HEAT'
              : top.place === 1 ? top.name + ' TAKES THE EVENT'
                : 'BEST OF THE PLAYERS: ' + top.name,
            W / 2, 148, shared ? P.CREAM : seatColour(top.seat), ctx);
          } else {
            ML.font.drawTextCentered(
              humanName(0) + ' ' + ordinal(placeOf.p1) + ' PLUS ' + pointsOf.p1,
              84, 144, seatColour(0), ctx);
            ML.font.drawTextCentered(
              humanName(1) + ' ' + ordinal(placeOf.p2) + ' PLUS ' + pointsOf.p2,
              236, 144, seatColour(1), ctx);
            var lead = placeOf.p1 < placeOf.p2 ? humanName(0) + ' TAKES THE EVENT'
              : placeOf.p2 < placeOf.p1 ? humanName(1) + ' TAKES THE EVENT' : 'DEAD HEAT';
            ML.font.drawTextCentered(lead, W / 2, 155,
              placeOf.p1 === placeOf.p2 ? P.CREAM
                : placeOf.p1 < placeOf.p2 ? seatColour(0) : seatColour(1), ctx);
          }
          if (Math.floor(t * 1.6) % 2 === 0) {
            ML.font.drawTextCentered('PRESS ENTER', W / 2, 166, P.AMBER, ctx);
          }
        } else {
          ML.font.drawTextCentered('THE FIELD IS COMING IN...', W / 2, 148, P.STEEL, ctx);
        }
      }
    };
  }

  // ====================================================== STANDINGS SCREEN
  /*
     Cumulative medal points. Rows start in the order they were in BEFORE this
     event and slide to their new places, so you can see who you just passed.

     One of the rivals also keeps his own records here. That behaviour is
     deliberately not described to the player anywhere, in the game or on
     screen - the only thing it ever puts in front of them is a single frame
     of a differently coloured row.
  */
  function standingsScene(opts) {
    opts = opts || {};
    var isFinal = !!opts.final;
    var t = 0;

    // After event one there is no previous order to have moved from - the
    // "before" table is everyone on nought points, which sorts into roster
    // order and makes every arrow a lie. So the first board just states itself.
    var firstBoard = (state.round === 0);
    var before = firstBoard ? standingsThrough(state.round) : standingsThrough(state.round - 1);
    var beforeIdx = {}, i;
    for (i = 0; i < before.length; i++) beforeIdx[before[i].id] = i;

    var ROW_SP = 15;

    // the meddle
    var reviseAt = null, revision = null, flickerFrame = -1, windowFrames = -1;
    var verdict = null;                      // 'caught' | 'stood'
    var frame = 0;
    if (!isFinal && state.round >= 1 && state.raw.stalin
      && state.revisions < CONFIG.REVISE_MAX_PER_RUN
      && Math.random() < CONFIG.REVISE_CHANCE) {
      var options = [];
      for (i = 0; i < state.round; i++) {
        if (!state.revisedRounds[i] && state.raw.stalin[i] !== undefined
          && state.raw.stalin[i] < 1000) options.push(i);
      }
      if (options.length) {
        revision = {
          round: options[(Math.random() * options.length) | 0],
          amount: Math.round(CONFIG.REVISE_MIN
            + Math.random() * (CONFIG.REVISE_MAX - CONFIG.REVISE_MIN))
        };
        reviseAt = CONFIG.SLIDE_DELAY + CONFIG.ROW_SLIDE
          + CONFIG.REVISE_AT_MIN + Math.random() * (CONFIG.REVISE_AT_MAX - CONFIG.REVISE_AT_MIN);
      }
    }

    // rows are re-read every frame, because the table can change underneath us
    function rows() { return standingsThrough(state.round); }

    function slot(id, now) {
      var to = 0;
      for (var k = 0; k < now.length; k++) if (now[k].id === id) { to = k; break; }
      var from = beforeIdx[id] === undefined ? to : beforeIdx[id];
      var p = ML.clamp((t - CONFIG.SLIDE_DELAY) / CONFIG.ROW_SLIDE, 0, 1);
      p = p * p * (3 - 2 * p);                        // ease
      return ML.lerp(from, to, p);
    }

    return {
      key: isFinal ? 'tournament_final' : 'tournament_standings',
      enter: function () { ML.engine.clearParticles(); if (isFinal) ML.sfx.play('fanfare'); },

      update: function (dt) {
        t += dt;
        frame++;

        if (revision && reviseAt !== null && t >= reviseAt && flickerFrame < 0) {
          // applied straight away and quietly; the only tell is one frame of colour
          flickerFrame = frame;
          windowFrames = CONFIG.REVISE_WINDOW;
          // A tick, quiet and short. You cannot watch seven rows at once, and
          // three frames of colour on one of them is not something anybody
          // spots unless they already know which row to stare at. This says
          // SOMETHING happened without saying what - which is the whole
          // point: the mechanic stays unexplained, but it stops being a
          // thing you can only catch by already knowing about it.
          ML.sfx.play('tick');
          revision.was = state.raw.stalin[revision.round];
          state.raw.stalin[revision.round] = Math.round(ML.clamp(
            state.raw.stalin[revision.round] + revision.amount, 0, 1000));
          state.revisedRounds[revision.round] = true;
          state.revisions++;
        }

        if (windowFrames > 0) {
          windowFrames--;
          if (ML.input.anyPressed()) {
            // put back what was there, not "minus the amount": a bump that hit
            // the 1000 ceiling added less than it says it did
            state.raw.stalin[revision.round] = revision.was;
            state.revisedRounds[revision.round] = false;
            state.revisions--;          // caught does not spend the allowance
            verdict = 'caught';
            state.caught++;
            windowFrames = 0;
            ML.sfx.play('crowd_groan');
            ML.engine.shake(2, 0.2);
            return;                          // that keypress is spent on catching him
          }
          if (windowFrames === 0) { verdict = 'stood'; state.stood++; }
        }

        if (ML.input.justPressed('escape')) { ML.engine.push(ML.ui.pauseScene()); return; }

        if (t > CONFIG.MIN_DWELL
          && (ML.input.justPressed('enter') || ML.input.justPressed('space'))) {
          ML.sfx.play('confirm');
          if (isFinal) { abandon(); ML.engine.reset(ML.ui.titleScene()); return; }
          state.round++;
          launchNext();
        }
      },

      draw: function (ctx) {
        var list = rows();
        ML.ui.backdrop(ctx, t, 124);
        ML.ui.dither(ctx);
        panel(ctx, 8, 4, 304, 172);

        var header = isFinal ? 'FINAL STANDINGS'
          : 'STANDINGS - AFTER EVENT ' + (state.round + 1) + ' OF ' + state.order.length;
        ML.font.drawTextCentered(header, W / 2, 10, P.AMBER, ctx);
        ML.engine.rect(18, 20, 284, 1, P.GRAY, ctx);

        var maxPts = 1;
        for (var i = 0; i < list.length; i++) maxPts = Math.max(maxPts, list[i].points);

        for (i = 0; i < list.length; i++) {
          var row = list[i];
          var y = Math.round(26 + slot(row.id, list) * ROW_SP);
          var moved = (beforeIdx[row.id] === undefined ? i : beforeIdx[row.id]) - i;

          // the one frame of colour
          var flicker = (flickerFrame >= 0 && row.id === 'stalin'
            && frame >= flickerFrame && frame < flickerFrame + CONFIG.REVISE_FLICKER);
          if (row.isPlayer) ML.engine.rect(14, y - 3, 292, 14, P.STEEL, ctx);
          if (row.isPlayer && state.players > 1) ML.engine.rect(10, y - 3, 3, 14, seatColour(row.seat), ctx);
          else if (flicker) ML.engine.rect(14, y - 3, 292, 14, P.WOOD_DARK, ctx);

          var place = i + 1;
          var m = medalFor(place);
          if (m) ML.drawSprite(m, 18, y - 1, null, ctx);
          else ML.font.drawText(String(place), 20, y + 2, P.GRAY, ctx);

          ML.font.drawText(row.name, 34, y + 2, row.isPlayer ? P.INK : P.CREAM, ctx);

          if (!firstBoard && moved > 0) ML.font.drawText('+', 128, y + 2, P.GRASS, ctx);
          else if (!firstBoard && moved < 0) ML.font.drawText('-', 128, y + 2, P.ORANGE, ctx);

          // a bar so the gaps are readable at a glance
          var bw = Math.round(96 * (row.points / maxPts));
          ML.engine.rect(150, y + 2, 96, 7, P.INK, ctx);
          ML.engine.rect(150, y + 2, bw, 7,
            row.isPlayer ? seatColour(row.seat) : P.STEEL, ctx);
          rightText(String(row.points), 296, y + 2, row.isPlayer ? P.INK : P.AMBER, ctx);
        }

        ML.engine.rect(18, 152, 284, 1, P.GRAY, ctx);

        if (verdict === 'caught') {
          ML.font.drawTextCentered('CAUGHT', W / 2, 156, P.ORANGE, ctx);
        } else if (!isFinal) {
          var nextKey = state.order[state.round + 1];
          ML.font.drawTextCentered(
            nextKey ? 'NEXT: ' + eventName(nextKey) : 'NEXT: THE PODIUM',
            W / 2, 156, P.STEEL, ctx);
        }

        if (Math.floor(t * 1.6) % 2 === 0) {
          ML.font.drawTextCentered(isFinal ? 'PRESS ENTER FOR THE TITLE' : 'PRESS ENTER',
            W / 2, isFinal ? 161 : 166, P.AMBER, ctx);
        }
      }
    };
  }

  // ========================================================= PODIUM SCREEN
  function podiumScene() {
    state.dusk = true;                       // and it stays dark for the final table
    var t = 0;
    var finalTable = standingsThrough(state.order.length - 1);
    var top3 = finalTable.slice(0, 3);
    var shown = 0;
    var chime = {};
    var tourRec = null;

    // 2nd on the left, 1st in the middle and highest, 3rd on the right
    var SLOTS = [
      { place: 2, cx: 74, h: 30 },
      { place: 1, cx: 160, h: 44 },
      { place: 3, cx: 246, h: 20 }
    ];
    var GROUND = 152;
    var REVEAL_ORDER = [3, 2, 1];

    function rowFor(place) { return top3[place - 1]; }
    function spriteFor(row) {
      var base = row.isPlayer ? SEATS[row.seat].sprite : row.id;
      // Arnold flexes. Everyone else just enjoys it.
      if (row.id === 'arnold') return base + (Math.floor(t * 4) % 2 ? '_strain' : '_win');
      return base + '_win';
    }

    return {
      key: 'tournament_podium',
      enter: function () {
        ML.engine.clearParticles();
        ML.sfx.play('crowd_cheer');
        // The best-placed human is what goes on the board. With several players
        // that is a shared household record, which is the point of it. With no
        // rivals left somebody was always going to win, so that does not count.
        if (ML.records && rivalsFor(state.players).length) {
          var bestHuman = null;
          for (var i = 0; i < finalTable.length; i++) {
            if (finalTable[i].isPlayer) { bestHuman = finalTable[i]; break; }
          }
          if (bestHuman) {
            tourRec = ML.records.submitTournament(bestHuman.points, bestHuman.place);
          }
        }
      },

      update: function (dt) {
        t += dt;
        var want = ML.clamp(Math.floor(t / CONFIG.PODIUM_STEP), 0, 3);
        while (shown < want) {
          shown++;
          var place = REVEAL_ORDER[shown - 1];
          if (!chime[place]) {
            chime[place] = true;
            ML.sfx.play(place === 1 ? 'fanfare' : 'reveal');
            if (place === 1) {
              ML.engine.burst(160, 90, 40, {
                colors: [P.AMBER, P.ACCENT, P.CREAM], speedMin: 30, speedMax: 130,
                life: 1.4, grav: 60, spread: Math.PI * 2, size: 1
              });
            }
            var row = rowFor(place);
            if (row && row.id === 'duke') ML.sfx.play('sax_riff');
          }
        }

        if (ML.input.justPressed('escape')) { ML.engine.push(ML.ui.pauseScene()); return; }
        if (shown >= 3 && (ML.input.justPressed('enter') || ML.input.justPressed('space'))) {
          ML.sfx.play('confirm');
          state.round = state.order.length - 1;      // so the final table reads right
          ML.engine.replace(standingsScene({ final: true }));
        }
      },

      draw: function (ctx) {
        ML.ui.backdrop(ctx, t, GROUND);
        ML.font.drawTextShadowCentered('THE PODIUM', W / 2, 10, P.ACCENT, ctx);

        for (var i = 0; i < SLOTS.length; i++) {
          var s = SLOTS[i];
          var revealIdx = REVEAL_ORDER.indexOf(s.place);
          if (shown <= revealIdx) continue;
          var row = rowFor(s.place);
          if (!row) continue;

          var top = GROUND - s.h;
          ML.engine.rect(s.cx - 22, top, 44, s.h, P.WOOD, ctx);
          ML.engine.rect(s.cx - 22, top, 44, 3, P.WOOD_LIGHT, ctx);
          ML.engine.frameRect(s.cx - 22, top, 44, s.h, P.WOOD_DARK, ctx);
          ML.font.drawTextCentered(String(s.place), s.cx, top + 8, P.CREAM, ctx);

          ML.drawSprite(spriteFor(row), s.cx - 12, top - 32, null, ctx);
          var m = medalFor(s.place);
          if (m) ML.drawSprite(m, s.cx - 4, top - 46, null, ctx);

          ML.font.drawTextShadowCentered(row.name, s.cx, GROUND + 4,
            row.isPlayer ? seatColour(row.seat) : P.CREAM, ctx);
          ML.font.drawTextShadowCentered(row.points + ' PTS', s.cx, GROUND + 12, P.STEEL, ctx);
        }

        ML.engine.drawParticles(ctx);

        if (shown >= 3) {
          var champ = top3[0];
          var line;
          if (!champ.isPlayer) line = champ.name + ' TAKES IT';
          else if (state.players === 1) line = 'CHAMPION OF THE SUBURBS';
          else line = champ.name + ' - CHAMPION OF THE SUBURBS';
          ML.font.drawTextShadowCentered(line, W / 2, 24,
            champ.isPlayer ? P.AMBER : P.CREAM, ctx);
          if (tourRec && tourRec.isNew) {
            ML.font.drawTextShadowCentered('NEW BEST: ' + tourRec.points + ' POINTS',
              W / 2, 36, P.ACCENT, ctx);
          }
          if (Math.floor(t * 1.6) % 2 === 0) {
            ML.font.drawTextShadowCentered('PRESS ENTER', W / 2, 172, P.AMBER, ctx);
          }
        }
      }
    };
  }

  // ======================================================= THE ANNOUNCER
  /*
     A short shout before each event. It exists to stop the tournament reading
     as eight unrelated minigames stapled together - it names the event, says
     something about it, and tells you where you stand before you play it.
  */
  var SHOUTS = {
    pouring: ['A CLEAN HEAD AND A CLEAN CHIN.', 'THE TAP IS OPEN.'],
    grilling: ['SIX PATTIES AND NO METERS.', 'READ THE MEAT.'],
    chopping: ['TEN SWINGS. THAT IS ALL.', 'WOOD DOES NOT SPLIT ITSELF.'],
    mowing: ['ONE TANK. ONE LAWN.', 'MIND THE GNOME.'],
    jaropening: ['THE LID IS WINNING.', 'ALL IN THE WRIST.'],
    parking: ['REVERSE. STRAIGHTEN. BREATHE.', 'THE KERB IS WATCHING.'],
    creampuffs: ['TWELVE OF THE SAME.', 'MATCHING BEATS PERFECT.'],
    groceries: ['ONE TRIP OR NOTHING.', 'EVERY BAG PAST SIX IS A BAG PAST SENSE.']
  };

  function standingLine() {
    if (state.round === 0) return 'EIGHT EVENTS. ONE DRIVEWAY.';
    var table = standingsThrough(state.round - 1);
    var best = null, i;
    for (i = 0; i < table.length; i++) if (table[i].isPlayer) { best = table[i]; break; }
    if (!best) return '';
    var last = (state.round === state.order.length - 1);
    if (best.place === 1) {
      if (state.players > 1) return best.name + (last ? ' LEADS. ONE TO GO.' : ' IS TOP OF THE TABLE.');
      return last ? 'TOP OF THE TABLE. ONE TO GO.' : 'YOU ARE TOP OF THE TABLE.';
    }
    var gap = table[0].points - best.points;
    if (best.place === table.length) return 'SOMEBODY HAS TO BE LAST.';
    if (gap <= 6) {
      return (state.players > 1 ? best.name + ' IS ' : '') + gap + ' POINTS OFF THE LEAD.';
    }
    if (last) return 'LAST EVENT OF THE DAY.';
    return table[0].name + ' LEADS BY ' + gap + '.';
  }

  function announcerScene() {
    var t = 0;
    var key = state.order[state.round];
    var lines = SHOUTS[key] || [''];
    var shout = lines[(Math.random() * lines.length) | 0];
    var standing = standingLine();

    return {
      key: 'tournament_announcer',
      enter: function () { ML.engine.clearParticles(); ML.sfx.play('reveal'); },

      update: function (dt) {
        t += dt;
        if (ML.input.justPressed('escape')) { ML.engine.push(ML.ui.pauseScene()); return; }
        var skipped = t > CONFIG.ANNOUNCE_MIN
          && (ML.input.justPressed('enter') || ML.input.justPressed('space'));
        if (t >= CONFIG.ANNOUNCE_TIME || skipped) launchEvent();
      },

      draw: function (ctx) {
        ML.ui.backdrop(ctx, t, 124);

        // A solid band along the bottom, and the open sky above it. This is the
        // one screen between events with nothing else to look at, so it is where
        // you notice how far the sun has got.
        var h = state.players > 1 ? 108 : 96, top = H - h - 4;
        ML.engine.rect(0, top, W, h, P.CHARCOAL, ctx);
        ML.engine.rect(0, top, W, 1, P.CREAM, ctx);
        ML.engine.rect(0, top + h - 1, W, 1, P.CREAM, ctx);
        ML.engine.rect(0, top + 2, W, 1, P.GRAY, ctx);

        ML.font.drawTextCentered('EVENT ' + (state.round + 1)
          + ' OF ' + state.order.length, W / 2, top + 10, P.AMBER, ctx);
        ML.ui.bigTextWavy(eventName(key), W / 2, top + 24, P.ACCENT, 2, t, 1.4, ctx);
        ML.font.drawTextCentered(shout, W / 2, top + 56, P.CREAM, ctx);
        if (standing) {
          ML.engine.rect(60, top + 70, 200, 1, P.GRAY, ctx);
          ML.font.drawTextCentered(standing, W / 2, top + 78, P.STEEL, ctx);
        }
        if (state.players > 1) {
          ML.font.drawTextCentered(humanName(0) + ' GOES FIRST', W / 2, top + 92, seatColour(0), ctx);
        }
      }
    };
  }

  return {
    CONFIG: CONFIG,
    begin: begin,
    nameScene: nameScene,
    rivalsFor: rivalsFor,
    SEATS: SEATS,
    active: active,
    abandon: abandon,
    snapshot: snapshot,
    timeOfDay: timeOfDay,
    players: players,
    competitors: competitors,
    rankOf: rankOf,
    standingsThrough: standingsThrough,
    eventResultScene: eventResultScene,
    announcerScene: announcerScene,
    standingsScene: standingsScene,
    podiumScene: podiumScene
  };
})();
