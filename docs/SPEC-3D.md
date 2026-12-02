# Gobble Bombing 3D: design spec

Decisions from the 40-question brief (3 Dec 2026). This replaces the 2D game.

## Platform and feel
- Three.js in the browser. Hosted on GitHub Pages, installable as a PWA, also playable as a Claude artifact.
- Phone portrait, phone landscape and desktop are equal targets, each with its own tuned layout.
- Look: photoreal stop-motion miniature (felt, vinyl, plywood, wet asphalt). Touchstone: Inscryption, a moody tabletop where the table is the world.
- Camera: a composed hero angle; drag to orbit the table, then it eases back. Captures cut to a low cinematic close-up and back.
- Post: miniature depth of field, bloom on lights, 16mm grain and gate weave, a grade with warm sodium highlights and teal-black shadows.
- Scalable quality presets: high on recent phones and desktop, auto-lowered on weaker devices.

## Cast
- Two crews, each with nine unique monsters: three small, three medium, three large. That's 18 characters.
- **Slappers**: living vinyl sticker-bomb toys, crew blue. Matching cut-off denim vests with the crew back-patch (a winking eyeball).
- **The Darned**: thrift-store felt plushies, crew orange. Matching quilted vests with the crew back-patch (a needle through a heart).
- Each monster has two 3D models: idle and gaping mouth (36 models, made with Rodin V2 from painted concept art).
- Animation is toy-style, as if puppeteered: whole-body squash, hop, wobble and tilt, plus a swap to the gape model for eats.
- Sizes nest exactly like the real game: a large fully hides a medium, and a medium fully hides a small.
- A covered monster is hidden inside; the big one's belly wiggles now and then.
- Gibberish voices per monster.

## Set
- The table, its props and the monsters are real 3D. The alley behind is a painted matte on depth layers.
- Weather and time mix: rain with wet reflections, steam, and the night getting later round by round.
- Lights: a swinging bare bulb (sways on slams), a sodium street lamp, flickering magenta neon, and cop-car sweeps where everyone freezes.
- Life: a subway train passing (lights and rumble rattle the table), rats and pigeons (sometimes steal a dollar), and a crowd of onlookers in the shadows.
- The board is a 3×3 grid knife-carved into the plywood.
- Props (cash, bottle caps, radio) are real physics objects that jump, slide and fall off.
- Reserves sit in a 2D tray of portraits at the screen edge, for easy tapping.

## Rules and modes
- 3 of each size per crew (as in the reference video). Optional blitz mode with a chess clock.
- Modes: vs computer (easy, medium, hard), two players on one device, online via a peer-to-peer room link, and a story campaign.
- Campaign: get home across NYC overnight. A subway map, a table at each stop, and a rival crew boss at each.
- Wagers: bet cash before each round; winner takes the pot.

## Captures and reactions
- Every attacker/victim pairing gets its own capture gag, Battle Chess-style; repeats can be skipped.
- Captures get a cinematic camera cut-in.
- Reactions: the victim's teammates gasp, winners taunt, the crowd reacts, and players can trigger emotes.

## Sound
- A late-night radio station, all synthesised in code: synth night-chase cues and boom-bap breaks.
- DJ captions in text, with a muffled radio-voice murmur under them.
- SFX synthesised.

## Interface
- A mix: score and turn live in the scene as 3D props (a chalkboard and the chess clock); menus are 2D cardboard overlays.

## Budget
- About 1,800 Weave credits approved for art: concepts, 36 character models, backdrops, props.
