# Tests

These all run the real game code in Node with the drawing and audio
hardware faked. No install needed.

```bash
node tests/regress.js .
```

```bash
node tests/tour.js .
```

```bash
node tests/creampuffs.js .
```

- `regress.js` has one check for each bug that has actually been found in play,
  run against the real event scenes. It also checks the tunes are well formed,
  the sky keeps time with the tournament, and the Free Play list.
- `tour.js` plays whole tournaments: the cutscene, the scoring, the standings,
  the podium, records and two to eight player mode. `tourbot.js` is its driver. It swaps
  the eight events for stand-ins with scripted scores.
- `creampuffs.js` plays the real Choux Business with bots of three skill levels
  and prints what they score. Give it a second copy of the event to compare.

**Not covered:** how the other seven events play and score. Every event used to have its
own bot that measured that, but those lived outside the repository and were
lost. They need rebuilding here before any event's difficulty is retuned.
