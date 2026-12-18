# Salt & Cinder — The Cartographer's Duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/atu098/card-game-dec18/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/atu098/card-game-dec18/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

An open-table card duel against the Cartographer. Both hands lie face-up
on the chart table — you can read every card the foe holds, and they can
read yours — so the game is about timing, suit chains and nerve, not
guessing. Pure static HTML/CSS/JS: no network requests, no external
fonts or images, sound synthesized with WebAudio oscillators.

## How to play

- Both duellists start at **30 life** with the same shuffled **24-card
  deck** and a 5-card hand. First to bring the other to 0 life wins.
- **Energy** refills each turn and grows with the round: 3, 4, 5, 6, 7,
  then 8. The gold circle on a card is its energy cost.
- **Draw 2 cards** at the start of your turn; hand limit 7 (extra draws
  burn). An empty deck reshuffles the discard pile.
- **Shield** absorbs damage before life does and lasts until spent.
  Crystal Spear **pierces** shield.
- **Resonance:** the 2nd, 3rd… card of a suit you play in one turn deals,
  shields and heals **+1** more per earlier card of that suit. Chaining
  one suit beats splashing all four.
- Four suits, told apart by colour *and* shape: **Tide** (blue wave —
  damage + draw), **Ember** (orange flame — raw damage), **Salt** (gold
  crystal — shield + heal), **Gale** (green swirl — tempo tricks).
- From **round 11** the tide rises: starting your turn deals escalating
  fatigue damage that ignores shield, so turtling cannot stall forever.
- The Cartographer prices every card against the visible table — lethal
  lines, shield, healing urgency and your threatened burst — and chains
  suits for resonance too.

### Controls

| Input | Action |
|---|---|
| Click a glowing card, or keys `1`–`7` | Play that card |
| `Enter` / `Space`, or the End Turn button | End your turn |
| `H` | Rules overlay |
| `M` | Mute / unmute |
| `R` | Restart the duel |

Score rewards damage dealt, life kept, your best single hit, and winning
fast. The win/loss screens show the full stat line.

## Run it

Open `game/index.html` in a desktop browser, or serve it:

```sh
node serve.ts          # http://127.0.0.1:8123/
```

Deterministic screenshot staging (same position every render):

- `?shot=table` — seeded mid-game table, your turn, both hands open
- `?shot=title` — title screen over a fresh duel
- `?shot=win` — victory screen with final statistics
- `?shot=loss` — defeat screen with final statistics

## Layout

```
game/index.html      page shell + all CSS
game/src/cards.js    the 16-card catalogue, suits, inline SVG suit marks
game/src/state.js    rules engine (pure state, returns events; no DOM)
game/src/ai.js       the Cartographer's card pricing and turn choices
game/src/audio.js    WebAudio synth — one pitch per suit, no audio files
game/src/render.js   table rendering, floating combat text, duel log
game/src/main.js     turn flow, keyboard/mouse input, overlays, ?shot= staging
main.ts              packs game/ + screenshots/ and writes dossier.json
serve.ts             tiny static server for game/ (Node stdlib only)
shots.json           the four screenshot staging queries, in order
vendor/makefun-game.ts   kit library, copied unchanged
screenshots/         1-table.jpg (cover), 2-title.jpg, 3-win.jpg, 4-loss.jpg
```

## Verification

```sh
mkdir -p /tmp/card-out
MAKEFUN_OUTPUT_DIR=/tmp/card-out node main.ts   # writes /tmp/card-out/dossier.json
grep -RInE 'https?://' game/                    # no matches: zero network references
```

Screenshots are real headless-Chrome renders of the `?shot=` pages above
at 1280×800, converted to JPEG (each ≤ 256 KiB). `main.ts` uses the
bounty caps: `text_max_bytes 163840`, `screenshots {max: 4, max_bytes:
262144}`, `game_max_files 993`, `game_max_bytes 50331648`,
`game_path_max_bytes 1000`, and produces identical output on re-runs.
