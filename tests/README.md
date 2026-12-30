# Tests

Both of these run the real game code in Node with the drawing and audio
hardware faked. No install needed.

```bash
node tests/regress.js .
```

```bash
node tests/tour.js .
```

- `regress.js` has one check for each bug that has actually been found in play,
  run against the real event scenes. It also checks the tunes are well formed,
  the sky keeps time with the tournament, and the Free Play list.
- `tour.js` plays whole tournaments: the cutscene, the scoring, the standings,
  the podium, records and two to eight player mode. `tourbot.js` is its driver. It swaps
  the eight events for stand-ins with scripted scores.

**Not covered:** how each event plays and scores. Every event used to have its
own bot that measured that, but those lived outside the repository and were
lost. They need rebuilding here before any event's difficulty is retuned.
