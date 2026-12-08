# Block Shooter

A falling-block puzzle in the bottom half of the screen feeds a zombie lane in the top half.

- Clearing rows loads darts for the shooter: 12, 26, 42 or 60 for one to four rows at once.
- Every third shape carries one special block (bomb, fireball or freeze). It pays out when its row clears.
- Turn rule: after a clear, no new shape comes down until every dart and special shot is spent.
- Zombies keep walking while blocks fall. They queue in three rows and only the front one of each row bites.
- An upgrade is picked after each wave. A boss arrives every fifth wave.
- If the board overflows, the blaster jams: the stack is wiped and the shooter loses 20 health.

Controls: drag to move, tap to turn, flick down to drop. Keyboard: arrows, space, P to pause, M to mute.

## Layout

| Path | What it is |
|---|---|
| `site/` | The deployed game: `index.html` plus `assets/` (atlas, lane background, fonts, sounds). Netlify publishes this folder. |
| `src/index.src.html` | The source page. `tools/build_html.py` injects `site/assets/frames.json` into it to make `site/index.html`. |
| `tools/build_assets.py` | Builds the sprite atlas, lane background, sound set and `provenance.json` from the asset packs. |
| `tools/test.js`, `flick.js`, `keys.js` | Headless Chrome checks: screenshots, balance bots, touch gestures, keyboard. |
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
node tools/flick.js "$PWD/site"                         # touch gestures
node tools/keys.js "$PWD/site" /tmp/desk                # keyboard
```

## Art, fonts and sound

Every sprite and sound comes from a CC0 Kenney pack; the two fonts are OFL. `site/assets/provenance.json` lists the source and licence of each file. The zombies are Kenney Toon Characters with recoloured clothing, the shooter is Kenney Blocky Characters holding a Blaster Kit toy blaster.

Rebuilding the atlas needs the packs checked out (the build used github.com/AAyberkU/game-assets) and the 3D renders from `render/`. `render/drive.js` and `tools/build_assets.py` take their paths as arguments or constants at the top of the file.

## Versions

- `v0.1-realtime`: blocks and zombies both run in real time; darts are stored in a clip.
- `v0.2-turns`: the turn rule above.
