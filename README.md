# Gobble Bombing

Two crews of ugly-cute street monsters, one hustler's folding table in a back alley, 1979. It's tic-tac-toe where size matters: a bigger monster can go over (eat) any smaller one, and only the monster on top counts.

**Play:** https://sogangsta.github.io/gobble-bombing-open/

## How it plays

- Each crew has nine monsters: three small, three medium, three large.
- On your turn, put a new monster on the table or move one of yours that's already there.
- A bigger monster can go over any smaller one, yours or the other crew's.
- Move a monster and whatever it swallowed pops back out. If that hands your rival a row, they win.
- Three of your monsters on top in a row, any direction, takes the table.

Play the computer (easy, medium, hard) or pass one phone between two players.

## The crews

| Crew | Small | Medium | Large |
| --- | --- | --- | --- |
| **Slappers**: vinyl sticker monsters | Nib | Scuff | Big Bomba |
| **The Darned**: stitched thrift-store plushies | Lint | Darnell | Big Jumble |

Each monster has four poses (idle, gaping, scared, dazed). Captures play one of three gags: a chomp-and-burp, a body slam, or "going over", where the attacker paints its victim out before climbing on.

## Under the hood

Plain HTML, CSS and JavaScript modules, no build step.

- `js/rules.js`: the rules engine (board encoding, legal moves, the reveal rule, win and draw detection)
- `js/ai.js`, `js/ai-worker.js`: negamax with alpha-beta, a transposition table and iterative deepening, run in a Web Worker
- `js/scene.js`: perspective mapping of the 3×3 grid onto the painted tabletop, chalk line boil, sprites
- `js/main.js`: turn flow, input (tap or drag), capture choreography, the late-night radio DJ, the comic freeze-frame
- `js/fx.js`: particles, screen shake, paint splats, comic stamps
- `js/audio.js`: every sound is synthesised with Web Audio, no audio files
- Animation: [GSAP](https://gsap.com) 3.15.1, bundled in `js/vendor`

Run locally with any static server, e.g. `python3 -m http.server`, then open `http://localhost:8000`.
Rules tests: `node tests/rules.test.mjs`.

## Credits

- Art: generated with Nano Banana Pro in Figma Weave, then cut out and arranged for the game.
- Fonts (SIL Open Font License): Permanent Marker, Special Elite, Bungee, self-hosted from Fontsource.
- Rules after the classic size-stacking tic-tac-toe family of games.
