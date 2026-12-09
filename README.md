# Block Shooter

A falling-block puzzle in the bottom half of the screen feeds a zombie lane in the top half.

- Clearing rows loads darts for the shooter: 12, 26, 42 or 60 for one to four rows at once.
- Every third shape carries one special block (bomb, fireball or freeze). It pays out when its row clears.
- Turn rule: after a clear, no new shape comes down until every dart and special shot is spent.
- Zombies keep walking while blocks fall. They queue in three rows and only the front one of each row bites.
- An upgrade is picked after each wave. A boss arrives every fifth wave.
- A super-spin block turns up every so often. Only one is on the board at a time (falling shape, next queue and stack all count), and after one is used the next cannot appear until the fifth shape after it. Clearing its row spins a wheel of ten ranked super powers.
- The world changes every three waves: Backyard, Ice, Lava, Space, then round again. A world reached once can be picked as the start world on the menu.
- If the board overflows, the blaster jams: the stack is wiped and the shooter loses 20 health.

Controls: drag to move, tap to turn, flick down to drop. Keyboard: arrows, space, P to pause, M to mute.

## Super powers

Every wheel has ten equal wedges, two of each rank. The pick is weighted towards the low ranks behind the scenes; the game never shows the odds. For ranks 3 to 5, one super is on every wheel and the other depends on the world.

| Rank | On every wheel | Backyard | Ice | Lava | Space |
|---|---|---|---|---|---|
| 1 | Coin Shower (+30 coins), Dart Crate (+40 darts) | | | | |
| 2 | Bubble Shield (12 seconds without bites), Big Gun (10 seconds of free rapid fire) | | | | |
| 3 | Lightning (zaps every zombie on screen) | Bee Swarm | Snowball (freezes what it hits) | Magma Wave (sets zombies burning) | Laser Beam |
| 4 | Mega Missile | Boulder | Blizzard (freezes everything) | Meteor Shower | Black Hole |
| 5 | Giant Charge | Tornado (tosses zombies) | Giant Snowman (freezes) | Eruption (lava bombs, everything burns) | Flying Saucer (lifts zombies away) |

Rank 1 and 2 have two supers on every wheel and none per world. The weights are `RANK_W` in the source, the gap between wheel blocks is `WHEEL_GAP`.

## Layout

| Path | What it is |
|---|---|
| `site/` | The deployed game: `index.html` plus `assets/` (atlas, lane background, fonts, sounds). Netlify publishes this folder. |
| `src/index.src.html` | The source page. `tools/build_html.py` injects `site/assets/frames.json` into it to make `site/index.html`. |
| `tools/build_assets.py` | Builds the sprite atlas, lane background, sound set and `provenance.json` from the asset packs. |
| `tools/test.js`, `worlds.js`, `flick.js`, `keys.js` | Headless Chrome checks: screenshots, balance bots, every super and world, touch gestures, keyboard. |
| `render/` | three.js page and driver that render the blocky shooter and prop icons from 3D models. |
| `netlify.toml` | Publish folder for Netlify. |

## Run it locally

```
cd site
python3 -m http.server 8000
```

Then open http://localhost:8000. The game loads its assets with relative paths, so it needs a web server; opening the file directly will not load sound.

## Rebuild the page after editing the source

```
python3 tools/build_html.py src/index.src.html site/assets/frames.json site/index.html
```

## Checks

The check scripts expect Playwright and Google Chrome. Paths at the top of each script may need changing.

```
node tools/test.js "$PWD/site" /tmp/shots shots        # screenshots of each screen
node tools/test.js "$PWD/site" /tmp/bot bot 2.4 0.06 3  # balance bot: seconds per piece, mistake rate, runs
node tools/worlds.js "$PWD/site" /tmp/worlds          # every super, the wheel odds, the one-wheel-block rule
node tools/flick.js "$PWD/site"                         # touch gestures
node tools/keys.js "$PWD/site" /tmp/desk                # keyboard
```

## Art, fonts and sound

Every sprite and sound comes from a CC0 Kenney pack; the two fonts are OFL. `site/assets/provenance.json` lists the source and licence of each file. The zombies are Kenney Toon Characters with recoloured clothing, the shooter is Kenney Blocky Characters holding a Blaster Kit toy blaster.

Rebuilding the atlas needs the packs checked out (the build used github.com/AAyberkU/game-assets) and the 3D renders from `render/`. `render/drive.js` and `tools/build_assets.py` take their paths as arguments or constants at the top of the file.

## Versions (by commit)

1. Real-time version: blocks and zombies both run in real time; darts are stored in a clip.
2. Turn rule: the board waits while each volley fires; zombies queue in rows.
3. Super-spin wheel, eleven super powers, and the Ice, Lava and Space worlds.
4. Ranked wheel: nineteen super powers in five ranks, equal wedges with a hidden weighting towards the low ranks; one super-spin block on the board at a time.
