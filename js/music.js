/*
  MUSIC - the tunes, written out as notes and played by the same synthesizer
  that makes the sound effects. There are still no audio files.

  HOW A TUNE IS WRITTEN
    Every part is a string with one entry per step, bars separated by |
      C5   play that note (F#4 and Bb3 work too)
      -    hold the note before it
      .    silence
    Drums use k (kick), s (snare) and h (hat). All the parts of a tune must be
    the same length; a short one is caught by tests/regress.js.

  WHICH TUNE PLAYS is decided here, from whichever scene is on top. No scene
  starts or stops its own music, so none can leave it running.

  TWO PLACES ARE DELIBERATELY QUIET
    Grill Sergeant, where the pitch of the sizzle is part of how you judge the
    patties, and the standings, where there is something worth listening for.

  TUNING: MUSIC_VOLUME is the lot. LEVEL turns individual screens down.
  N switches the music off and leaves the effects on, and is remembered.
*/
window.ML = window.ML || {};

ML.music = (function () {
  var MUSIC_VOLUME = 1.0;
  var AHEAD = 0.18;          // seconds of notes booked in advance

  var MARCH = {
    bpm: 112, per: 2,
    lead: 'C5 - - G4 C5 - E5 - | G5 - - E5 C5 - - . | F5 - - C5 F5 - A5 - | G5 - - - . G4 A4 B4 |' +
          'C5 - - G4 E5 - C5 - | A5 - G5 - F5 - E5 - | D5 - E5 - F5 - D5 - | C5 - - - C5 . . .',
    harm: 'E4 - - . G4 - C5 - | E5 - - C5 G4 - - . | A4 - - . A4 - C5 - | B4 - - - . . . . |' +
          'E4 - - . G4 - E4 - | F5 - E5 - D5 - C5 - | A4 - C5 - D5 - B4 - | E4 - - - E4 . . .',
    bass: 'C3 . G2 . C3 . G2 . | C3 . G2 . C3 . G2 . | F2 . C3 . F2 . C3 . | G2 . D3 . G2 . G2 . |' +
          'C3 . G2 . C3 . G2 . | F2 . C3 . F2 . A2 . | D3 . A2 . G2 . B2 . | C3 . G2 . C3 . . .',
    drum: 'k . s s k . s . | k . s s k . s . | k . s s k . s . | k . s s k s s s |' +
          'k . s s k . s . | k . s s k . s . | k . s s k . s . | k . s . k . s s'
  };

  var TUNES = {
    menu: {
      bpm: 120, per: 2,
      lead: 'G4 C5 E5 C5 G5 - E5 . | A4 C5 E5 C5 A5 - E5 . | F4 A4 C5 A4 F5 - C5 . | G4 B4 D5 B4 G5 - F5 D5 |' +
            'E5 . E5 D5 C5 - G4 . | C5 . C5 B4 A4 - E4 . | F4 A4 C5 F5 D5 B4 G4 B4 | C5 - . G4 C5 - . .',
      bass: 'C3 . G2 . C3 . G2 . | A2 . E3 . A2 . E3 . | F2 . C3 . F2 . C3 . | G2 . D3 . G2 . D3 . |' +
            'C3 . G2 . C3 . G2 . | A2 . E3 . A2 . E3 . | F2 . A2 . G2 . B2 . | C3 . G2 . C3 . . .',
      drum: 'k . h . k . h . | k . h . k . h . | k . h . k . h . | k . h . k . h h |' +
            'k . h . k . h . | k . h . k . h . | k . h . k . h . | k . h . k . h h'
    },

    march: MARCH,
    podium: { bpm: 138, per: 2, lead: MARCH.lead, harm: MARCH.harm, bass: MARCH.bass, drum: MARCH.drum },

    // between events: a strut, sparse enough to read a scoreboard over
    strut: {
      bpm: 116, per: 2, soft: true,
      lead: 'G4 . Bb4 B4 . D5 . . | . . D5 E5 . D5 B4 . | C5 . E5 . G5 . E5 . | D5 - - . . . . . |' +
            'G4 . Bb4 B4 . D5 . . | . . D5 E5 . G5 E5 . | D5 . C5 . A4 . F#4 . | G4 - - . . . . .',
      bass: 'G2 . G2 D3 . D3 E3 . | G2 . G2 D3 . D3 E3 . | C3 . C3 G2 . G2 A2 . | G2 . G2 D3 . D3 E3 . |' +
            'G2 . G2 D3 . D3 E3 . | G2 . G2 D3 . D3 E3 . | D3 . D3 A2 . A2 D3 . | G2 . G2 D3 G2 . . .',
      drum: 'k . h . s . h . | k . h . s . h . | k . h . s . h . | k . h . s . h h |' +
            'k . h . s . h . | k . h . s . h . | k . h . s . h . | k . h . s . s .'
    },

    // the standings: a pulse and nothing else, all of it low
    board: {
      bpm: 104, per: 2,
      bass: 'G2 . . . D3 . . . | G2 . . . E3 . . . | C3 . . . G2 . . . | D3 . . . D3 . . .'
    },

    // The Pour: a pub waltz, three to the bar
    waltz: {
      bpm: 138, per: 2, soft: true,
      lead: 'G4 - C5 - E5 - | G5 - E5 - C5 - | A4 - C5 - F5 - | E5 - D5 - . . |' +
            'G4 - B4 - D5 - | F5 - D5 - B4 - | C5 - E5 - D5 - | C5 - - - . .',
      harm: '. . E4 . E4 . | . . E4 . E4 . | . . A4 . A4 . | . . G4 . G4 . |' +
            '. . F4 . F4 . | . . F4 . F4 . | . . G4 . F4 . | . . E4 . E4 .',
      bass: 'C3 - . . . . | C3 - . . . . | F2 - . . . . | G2 - . . . . |' +
            'G2 - . . . . | D3 - . . . . | G2 - . . . . | C3 - . . . .'
    },

    // chopping, mowing, jars: something with its sleeves rolled up
    reel: {
      bpm: 144, per: 2,
      lead: 'G4 B4 D5 B4 G4 B4 D5 E5 | C5 E4 G4 C5 E5 C5 G4 E4 | D5 B4 G4 B4 D5 G5 D5 B4 | A4 D4 F#4 A4 D5 C5 B4 A4 |' +
            'G4 B4 D5 G5 B5 G5 D5 B4 | C5 E5 G5 E5 C5 G4 E4 G4 | D5 . B4 . A4 . F#4 . | G4 . D4 . G4 . . .',
      bass: 'G2 . D3 . G2 . D3 . | C3 . G2 . C3 . G2 . | G2 . D3 . G2 . D3 . | D3 . A2 . D3 . A2 . |' +
            'G2 . D3 . G2 . D3 . | C3 . G2 . C3 . G2 . | D3 . A2 . D3 . A2 . | G2 . D3 . G2 . . .',
      drum: 'k h s h k h s h | k h s h k h s h | k h s h k h s h | k h s h k h s h |' +
            'k h s h k h s h | k h s h k h s h | k h s h k h s h | k h s h k . s .'
    },

    // grill, parking, choux: patience
    lounge: {
      bpm: 96, per: 2, soft: true,
      lead: 'A4 - . C5 - . E5 - | D5 - C5 - A4 - . . | G4 - . Bb4 - . D5 - | C5 - Bb4 - G4 - . . |' +
            'A4 - . C5 - . F5 - | E5 - D5 - A4 - . . | Bb4 - . D5 - . C5 - | A4 - - - . . . .',
      bass: 'F2 - . C3 F2 . C3 . | D3 - . A2 D3 . A2 . | G2 - . D3 G2 . D3 . | C3 - . G2 C3 . G2 . |' +
            'F2 - . C3 F2 . C3 . | D3 - . A2 D3 . A2 . | G2 - . D3 C3 . G2 . | F2 - . C3 F2 . . .',
      drum: 'h . h h . h h . | h . h h . h h . | h . h h . h h . | h . h h . h h . |' +
            'h . h h . h h . | h . h h . h h . | h . h h . h h . | h . h h . h h .'
    },

    // The One-Tripper: on tiptoe
    tiptoe: {
      bpm: 112, per: 2, soft: true,
      lead: 'A4 . . E4 . . A4 B4 | C5 . B4 . A4 . . . | D5 . . A4 . . D5 E5 | F5 . E5 . D5 . . . |' +
            'E5 . C5 . A4 . E4 . | F4 . A4 . C5 . B4 . | G#4 . B4 . E5 . D5 . | C5 . A4 . A4 . . .',
      bass: 'A2 . E3 . A2 . E3 . | A2 . E3 . A2 . E3 . | D3 . A2 . D3 . A2 . | D3 . A2 . D3 . A2 . |' +
            'A2 . E3 . A2 . E3 . | F2 . C3 . F2 . C3 . | E2 . B2 . E2 . B2 . | A2 . E3 . A2 . . .',
      drum: '. . h . . . h . | . . h . . . h . | . . h . . . h . | . . h . . . h . |' +
            '. . h . . . h . | . . h . . . h . | . . h . . . h . | . . h . . . h h'
    }
  };

  // scene key -> tune. Anything not listed is a menu.
  var FOR = {
    tournament_intro: 'march',
    tournament_announcer: 'strut', tournament_handover: 'strut', tournament_result: 'strut',
    tournament_standings: 'board', tournament_podium: 'podium', tournament_final: 'podium',
    pouring: 'waltz', groceries: 'tiptoe',
    chopping: 'reel', mowing: 'reel', jaropening: 'reel',
    grilling: 'lounge', parking: 'lounge', creampuffs: 'lounge'
  };
  // Events sit under their own sound effects. 1 is as loud as the menus.
  var LEVEL = {
    pouring: 0.7, groceries: 0.7, chopping: 0.6, mowing: 0.6, jaropening: 0.7,
    parking: 0.7, creampuffs: 0.7, grilling: 0.22,
    tournament_standings: 0.4, tournament_result: 0.7
  };
  var PAUSED = 0.3;

  // ----------------------------------------------------------- reading notes
  var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function freqOf(name) {
    var m = /^([A-G])([#b]?)(\d)$/.exec(name);
    if (!m) return null;
    var n = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  // 'C5 - . E5' -> one slot per step: null, or a note and how long it is held
  function parse(str) {
    if (!str) return null;
    var toks = str.replace(/\|/g, ' ').trim().split(/\s+/), out = [];
    for (var i = 0; i < toks.length; i++) {
      if (toks[i] === '.' || toks[i] === '-') { out.push(null); continue; }
      var len = 1;
      while (toks[i + len] === '-') len++;
      out.push({ name: toks[i], freq: freqOf(toks[i]), len: len });
    }
    return out;
  }

  var parsed = {};
  function tune(name) {
    if (!parsed[name]) {
      var t = TUNES[name];
      parsed[name] = {
        step: 60 / t.bpm / t.per, soft: !!t.soft,
        lead: parse(t.lead), harm: parse(t.harm), bass: parse(t.bass), drum: parse(t.drum)
      };
      parsed[name].steps = parsed[name].bass.length;
    }
    return parsed[name];
  }

  // ---------------------------------------------------------------- playing
  var on = true;
  try { on = window.localStorage.getItem('ml_music') !== '0'; } catch (e) { /* fine */ }

  var playing = null, pos = 0, nextAt = 0, level = -1;

  function choose(scenes) {
    var top = scenes[scenes.length - 1];
    if (!top) return null;
    // an overlay (the pause menu) keeps whatever is under it, turned down
    var over = top.opaque === false && scenes.length > 1;
    var s = over ? scenes[scenes.length - 2] : top;
    return {
      name: FOR[s.key] || 'menu',
      level: (LEVEL[s.key] === undefined ? 1 : LEVEL[s.key]) * (over ? PAUSED : 1)
    };
  }

  function book(t, i, at) {
    var st = t.step, n;
    if (t.lead && (n = t.lead[i])) {
      ML.sfx.note({ at: at, freq: n.freq, dur: n.len * st * 0.95 + 0.05,
        type: t.soft ? 'triangle' : 'square', vol: t.soft ? 0.17 : 0.065, atk: 0.008,
        filter: 'lowpass', filterFreq: 2600 });
    }
    if (t.harm && (n = t.harm[i])) {
      ML.sfx.note({ at: at, freq: n.freq, dur: n.len * st * 0.95 + 0.05,
        type: 'square', vol: 0.03, atk: 0.01, filter: 'lowpass', filterFreq: 1600 });
    }
    if (t.bass && (n = t.bass[i])) {
      ML.sfx.note({ at: at, freq: n.freq, dur: n.len * st + 0.12, type: 'triangle', vol: 0.2, atk: 0.006 });
    }
    if (t.drum && (n = t.drum[i])) {
      if (n.name === 'k') ML.sfx.note({ at: at, freq: 120, freqTo: 45, dur: 0.11, type: 'sine', vol: 0.22 });
      else if (n.name === 's') ML.sfx.hit({ at: at, filter: 'bandpass', freq: 1700, dur: 0.09, vol: 0.09, q: 0.7 });
      else ML.sfx.hit({ at: at, filter: 'highpass', freq: 6500, dur: 0.03, vol: 0.05 });
    }
  }

  // Called once a frame by the engine with the scene stack.
  function update(scenes) {
    var want = on ? choose(scenes) : null;
    var clock = ML.sfx.clock();                // null until the first keypress
    if (clock === null) return;
    var lv = want ? want.level * MUSIC_VOLUME : 0;
    if (lv !== level) { level = lv; ML.sfx.musicLevel(lv); }
    if (!want) { playing = null; return; }
    if (want.name !== playing) { playing = want.name; pos = 0; nextAt = clock + 0.08; }

    var t = tune(playing);
    // back from a hidden tab: carry on from here, not a hundred notes at once
    if (nextAt < clock - 0.1) nextAt = clock + 0.05;
    while (nextAt < clock + AHEAD) {
      book(t, pos, nextAt);
      pos = (pos + 1) % t.steps;
      nextAt += t.step;
    }
  }

  function toggle() {
    on = !on;
    try { window.localStorage.setItem('ml_music', on ? '1' : '0'); } catch (e) { /* fine */ }
    return on;
  }

  return {
    TUNES: TUNES, FOR: FOR, LEVEL: LEVEL,
    parse: parse, choose: choose, update: update, toggle: toggle,
    isOn: function () { return on; },
    current: function () { return playing; }
  };
})();
