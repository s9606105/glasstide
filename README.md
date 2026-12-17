# GLASSTIDE 玻璃潮

An original soulslike you play in the browser. Nothing to install: open the page and play.

**Play:** https://s9606105.github.io/glasstide/

![The shore at the first lantern](docs/shore.png)

| | |
|---|---|
| ![Vasku, the Tolling Shell](docs/boss.png) | ![Odrin, Knight of the Drowned](docs/odrin.png) |

<sub>Pictures come from the project's test renderer (flat light, no shadows or glow), because the build machine has no GPU. In the browser the game has real lighting.</sub>

## What it is
The night the Tideheart Bell tolled its last, the whole sea froze into glass. You are the last Wickbearer carrying a lamp.

- **Three areas:** Frozen Tide Shore, Sunken Bell Cloister, Tideheart Stair. Light lanterns to rest, level up and travel between them.
- **Four bosses:** one required, two optional, one final. Which ones you face, and what you choose at the end, decide which of **five endings** you see. The title screen lists the endings you've found and gives clues for the rest.
- **Story scenes** between areas and around bosses; every one can be skipped.
- **Build:** five stats (cap 99, soft caps 40/60/80), four weapons each with its own weapon art, two spells.
- **Echoes:** after any ending, harder rematches of every boss, with records for best time and lowest level.
- **Exploring:** illusory walls with faint clues, hidden rooms, a one-way shortcut, carvings and remains that tell the sea's story.
- **Five enemy kinds,** from shambling glass husks to tidecrawler packs, bell monks that wake the area, and shield bearers you have to break.
- **Help when you want it:** short lessons in the first ten minutes (can be turned off), an optional assist mode, automatic graphics quality for phones.
- **Chinese and English:** follows your browser; switch with the button at the top right of the title screen.

## Controls
Default keys. **Esc → Controls → Rebind keys** changes keyboard, mouse and gamepad buttons; the controls page and lessons show whatever you set.

| Action | Keyboard + mouse | Gamepad (Xbox layout) |
|---|---|---|
| Move | W A S D, hold Shift to sprint | Left stick, hold B to sprint |
| Camera | Mouse (click to capture) or arrow keys | Right stick |
| Light attack | Left click / J | RB |
| Heavy attack (hold to charge) | Right click / K | RT |
| Roll (standing still = backstep) | Space | B |
| Guard, parry | Hold F or mouse side button; tap it right before a hit to parry | LB |
| Lock on, switch target | Q / middle click, Tab | R3 / L3 |
| Drink lamp oil | R | X |
| Weapon art | C | LT |
| Spell: cast, switch | G, Z | Y, D-pad right |
| Interact (rest, talk, pick up, open, read) | E | A |
| Pause and controls | Esc / P (` shows FPS) | Start |

**Phone:** hold it sideways. Drag on the left half to move, on the right half to look; buttons on the right attack, roll, guard and so on. Held upright, the game asks you to turn it, and you can carry on upright if you prefer.

## Saves
- Your progress saves automatically, **in this browser only**. Another browser or phone starts fresh, and clearing site data erases it.
- **Moving to another device** (title screen → *Move / Back up*, or Pause → Settings), no account and no server:
  - **PC → phone:** *Show QR*, then scan it with the phone camera. The game opens on the phone and asks before it replaces anything.
  - **Phone → PC:** *Share link*, send it to yourself (messages, mail, AirDrop), open it on the PC. The save rides after the `#` in the link, which browsers never send to a server; the page clears it from the address bar once read.
  - **Any device:** *Save file* gives a `.glasstide` file; move it over and use *Load file*.
- **Backup code:** on the same panel, copy your backup code and keep it somewhere safe. Paste it back on any browser to restore your run, endings, echo records, settings, key bindings and death record. A damaged code is refused and your current save is left alone.
- **Death record:** where you fell, in which area and to what. One line on the death screen, the full record from the title screen or Pause → Settings. It stays in your browser; nothing is sent anywhere.

## Original work
Everything here is original: the name, world, characters, bosses, map, items, interface, text and sound. Only the genre's common mechanics are borrowed (stamina, roll invincibility, poise, lock-on, rest points, recovering what you dropped when you died).
Every model is built in code and every sound is synthesised live with WebAudio; there are no third-party models, textures, sounds or fonts. three.js r170 (MIT) loads from jsDelivr at runtime.

## 中文說明
《玻璃潮》是一款原創魂系動作遊戲，用瀏覽器打開就能玩：https://s9606105.github.io/glasstide/

- 三個區域、四隻 Boss（一隻必打、兩隻可選、一隻最終）、五個結局，劇情過場都能跳過。
- 預設按鍵見上表；Esc →「操作」→「自訂按鍵」可以改鍵盤、滑鼠和手把的按鍵。手機請橫拿。
- 存檔只存在你這個瀏覽器裡。標題畫面的「換裝置／備份存檔」可以帶走：電腦 → 手機按「顯示 QR 碼」用手機相機掃；手機 → 電腦按「分享存檔連結」傳給自己，在電腦打開；或下載 .glasstide 存檔檔案到另一台讀取。每次都會先列出內容，按「確定還原」才會取代。
- 死亡紀錄會記下你倒在哪個區域、哪裡、被誰打倒，標題畫面和暫停選單都能看，不會上傳。
- 名稱、世界觀、角色、地圖、道具、介面、文字和音效都是原創的，只借用魂系類型常見的玩法。

## Build
```
node build.mjs                  # src/game.js + src/shell.html + src/en.json → dist/index.html
cp dist/index.html index.html   # the site root's index.html is the game
```
Node.js 18 or newer, no other build dependencies.

## Tests
The game core (`src/game.js`) runs headless in Node; page tests run the built page in jsdom. Test dependencies load from `/tmp/soulsdeps`:
```
npm install --prefix /tmp/soulsdeps three jsdom pngjs jsqr
node test/smoke.mjs      # movement and combat basics
node test/story.mjs      # story, boss unlocks, every ending, save/load
node test/guard.mjs      # guard, parry, guard break
node test/v7.mjs         # stats, weapons, spells, boss movesets
node test/v8.mjs         # echoes
node test/v11.mjs        # illusory walls, hidden rooms, shortcut, environmental story
node test/v12.mjs        # tidecrawler, bell monk, shield bearer behaviour
node test/v13.mjs        # illusory wall clues
node test/v14.mjs        # automatic graphics quality
node test/v15.mjs        # first ten minutes: lessons, gentle first husk
node test/v16.mjs        # assist mode
node test/v17.mjs        # English: dictionary complete, no Chinese in an English run, switching
node test/v18.mjs        # compact English: text boxes fit portrait/landscape phones and laptops
node test/v19.mjs        # backup code: export, bad codes leave the save alone, two-tap restore
node test/v20.mjs        # key rebinding: conflicts, reserved keys, gamepad, help and lessons follow
node test/v21.mjs        # death record: real deaths, tallies, title and pause, backup round trip
node test/v22.mjs        # moving saves: QR (decoded with jsqr), share link in the #, .glasstide file, bad data refused
node test/dom.mjs        # the whole page in jsdom
node test/touch.mjs 740 360   # phone touch layout
node test/bot.mjs 1 vasku     # simple fight bot
node test/readme_shots.mjs docs   # redraw the README pictures
```

## Files
- `index.html`: the playable game (copied from `dist/index.html`)
- `src/game.js`: game core (world, characters, combat, AI, story, saves)
- `src/shell.html`: screens, interface, input, sound
- `src/en.json`: English text
- `i18n.mjs`, `build.mjs`: build steps
- `test/`: tests and fight bots
- `docs/`: README pictures
- `NOTES.md`: development notes per version
