# 玻璃潮 GLASSTIDE — notes

Original soulslike prototype. Every name, character, creature, map, item, UI element, text and sound is original.
Genre mechanics only (stamina, rolls with i-frames, poise, lock-on, rest points, runback).

## Assets and licenses
- No third-party models, textures, sounds or fonts are bundled. All geometry is built in code (src/game.js),
  all sounds are synthesized at runtime with WebAudio (src/shell.html).
- Runtime library: three.js r170 (MIT), loaded from jsdelivr.
- v2 tried to source CC0 rigged character packs; the asset site was blocked from the build machine,
  so v2 uses improved code-built models instead. If CC0 packs are added later, list each pack, its source URL
  and its license here.

## Layout
- src/game.js  core (no DOM): world, rigs, combat, AI, camera. `createGame(THREE, env)` runs headless in Node.
- src/shell.html  renderer, HUD, input, audio, adaptive resolution. `node build.mjs` → dist/index.html.
- test/  smoke.mjs, bot.mjs <seed>, dom.mjs (jsdom), shots.mjs / bossshots.mjs / models.mjs (software raster).
  Tests need three, pngjs, jsdom under /tmp/soulsdeps/node_modules.

## v2 (feel + dark-fantasy art pass)
- Movement: acceleration/deceleration curves, stride-locked gait (no foot sliding), lean, footstep sounds.
- Roll 0.6 s with eased root motion and i-frames 0.05–0.44 s; attacks use eased lunges that stop at the target,
  steering only in the first 0.09 s; running and rolling attacks; faster pose blending.
- Hits: longer hit-stop, directional sparks, impact flashes, weapon trails, enemy flinch layered on poses,
  knockback scaled by mass, metallic hit layer in audio.
- Camera: tighter follow, lock-on framing, shake with roll, sprint FOV, pulls in front of arena pillars.
- Look: fog and rim light, dark palette, new knight / husk / sentry / boss models, dead trees, grave swords,
  banners; static decor merged to cut draw calls; ` key shows FPS.

## v3 (guard + parry)
- Hold guard (F, mouse side button, pad LB/LT, touch 格擋): blade raised across the chest, walk at 1.8 m/s, slow stamina regen.
  Front ~180° only. Blocked hit = 12% chip damage + stamina cost; empty stamina = guard break (half damage, 1 s stun).
- Parry: a hit landing within 0.2 s of the guard press (0.1 s if pressed again within 0.6 s, so mashing doesn't work).
  No damage, gold sparks, slow-mo beat. Husk / sentry: 1.5 s 'parried' stumble, riposte with light attack.
  Boss: -36 poise per parry (max 115), so about three parries break it. Ground ruptures and thrown shards can be blocked, not parried.
- FPS display moved to the ` key. test/guard.mjs checks parry, block, guard break, back hits and boss poise.

## v4 (Dec 16): three areas, optional bosses, endings, story, save
- Map: 凍潮海岸 (area 0) → rubble (opens after 鳴殼 瓦斯庫) → 沉鐘迴廊 (area 1, lantern 2; west branch 鏡庭 = optional boss 鏡裔 伊蕾) → 潮心階 (area 2, lantern 3; east branch 潮葬墓 = optional boss 葬潮騎士 歐德林; north = final boss 初燈 赫爾, then the bell altar).
- Bosses: `bosses[]`, `boss` = the focused one. Vasku keeps `updateVasku`; the three humanoids use `makeDuelist` + `updateDuel` (attacks re-timed from player/enemy pose curves via `retime`, specials in `duelEvent`). Phase 2 at half HP.
- Endings depend on BOTH the optional bosses and the final choice: keep (結局一 長夜守燈; epilogue line changes with 伊蕾), break (結局二 潮歸; changes with 歐德林), mirror (結局三 映海; only offered if both optional bosses are down). After an ending, 回到潮燈 restores the world so you can choose again.
- Story: `SCENES` + `playCine(id|shots, done)`; E/Space/J/Enter/click advances (min 0.6 s per line), Esc / pad Start / 跳過 button skips. Shots marked `must` still apply their world change when skipped. Boss intro plays once per boss. Keeper 珂菈 at the shore lantern has progress-dependent lines.
- Save: `saveData()`/`load()`, shell stores `localStorage['glasstide.save.v1']` (only while running). Autosave every ~20 s when idle and out of combat, plus on lantern, pickup, boss, travel. Title shows 繼續旅程 when a save exists.
- Fast travel offered after sitting at a lantern when 2+ are lit. Per-area fog/sky/light blend in `updateAtmosphere`. Idle enemies >70 m away sleep.
- Tests: `test/story.mjs` (cutscenes, gating, all bosses, all endings, save/load), `test/bot.mjs <seed> <bossId>`, `test/dom.mjs [savefile]`, `test/v4shots.mjs`.

## v5 (2026-12-16) — published version 1797388146-aa22
- Ending clues: 珂菈 lines (i/o stages), item text on 鏡心/鐘舌, locked options in the bell choice ("？？？（鐘心上有兩個空著的凹槽）"), altar barks when you have 0/1 of the two items.
- Four endings with moods: keep=sad, break=eerie, mirror=touch, new song=joy (結局四 ‧ 走音的鐘; unlocked by talking to 珂菈 at 3+ stages → flags.song). Each shot can carry `mood`; game grades fog/sun (MOOD table), shell plays a mood pad (AU.fx.pad) and tints #cine via data-mood.
- "邊看邊打": non-blocking `call('bark',{who,text,mood,d})` — boss phase-2 + low-HP lines, 珂菈 tip after first death to each boss, death-count jokes (3/10/25), pickup lore, near mirror court/tomb/elite/altar, first rest. Once-ever keys stored as seen 'b_*'. Lantern mini-scenes lit_cloister / lit_stair.
- Title: menu 繼續旅程/新的旅程/結局收藏/操作說明, 已解鎖結局 x/4, gallery with clue per locked ending. Unlocked endings in localStorage 'glasstide.endings' (kept across new games).
- Esc pause panel: keyboard+mouse and gamepad controls, settings (mouse sens, pad look speed, volume, invert Y, hint toggle) in 'glasstide.settings', 存檔並回到標題 (save + reload). Pad Start resumes while paused. Esc in cine still skips; hint shows it.
- Tests: story.mjs (endings 1–4, clues, barks), dom.mjs (title gallery/help, pause, settings, ending screen), v5shots.mjs renders ending cameras.

## v6 (Dec 16, version 1797390710-865b)
- 結局四 走音的鐘 now needs flags.song (talk to 珂菈 3 times) AND flags.clean (beat 赫爾 or his echo with no lamp oil drunk in that fight; tracked in storyBeats via story._helOn/helHeals).
- Altar option `echo`: re-fight 赫爾的殘影 (startEcho). Win → altar back; death/surrender → respawn restores hel.defeated. Save counts hel as defeated during echo.
- Surrender: pause menu button 向赫爾投降 (only mid Hel fight, game.canSurrender). game.surrender(): fixed SURRENDER_P = 0.25 per try, Math.random (env.random / W.surrRoll for tests), no pity. Hit → 結局五 鐘下的湯 (warm, 8 shots, Hel visits the shore). Miss → 3-shot refusal, respawn at lantern, no shards lost. story.surrenders saved. 珂菈 hints at surrender after the 2nd death to Hel.
- 5 endings, title x/5. Tests: story.mjs ALL PASS, dom.mjs 0 FAIL, smoke/guard ok, bot vasku win. Previews: test/v6shots.mjs.
- Share-link saves: localStorage is per viewer browser (platform rule), survives reopen/republish, not cross-device; may be missing in private/in-app views (all storage in try/catch). Not tested in another person's browser. Artifact read mode is still owner-only.

## v7 (Dec 16): leveling, weapons, spells, boss movesets
- Attributes 燈芯/潮息/鐵骨/靈巧/燈力 (start 10, max 60), spent with 潮晶 at a lit lantern (Esc → 屬性). Level cost 300 + 60·(L−1)^1.3.
  Soft caps at 25 and 40 (HP 120 → 240 at 燈芯 25 → 300 at 40; damage scaling steep to 20, gentle to 40, near flat after).
- Weapons (pickups, sea-green glow): 燈芯長劍 (start), 潮鉤 w_hook (-1,-34), 鏡槍 w_spear (-13,-157), 沉鐘槌 w_maul (-13,-172). Each has its own light chain, heavy and art (C / pad LT). Maul has super armor in its wind-ups.
- Spells: 燈火彈 sp_bolt (-16,-103), 燈刃 sp_blaze (-16,-136). G / pad Y to cast, Z / d-pad right to switch. FP bar (燈光) refills at rest and +15 per heal.
- Bosses: `hold` (delayed swing: glint at start, second glint 0.24 s before release), `links` (branching follow-ups, some feints), new phase-2 moves (伊蕾 mirrorRain, 歐德林 reap3, 赫爾 lampRain). Data sits just above `for (const b of [ilei, odrin, hel]) b.onReset`; tune `c` (chance) and `d` (hold length).
- Save: `pl {attrs, wpn, spell}`; old saves load at level 1, weapons/spells rebuilt from `taken`.
- Bot (test/bot.mjs seed boss [lo|mid]): level 1 ≈ v6 difficulty; lo/mid presets beat 伊蕾/歐德林 almost always; 赫爾 still mostly a loss for the bot even at mid.
- Tests: test/v7.mjs (progression + boss flow), dom.mjs (tabs, + buttons, equip, title 角色), v7shots.mjs (weapon render sheet).
- v7.1 (Dec 16, owner's call: follow the big-studio convention): attributes max 99 (no hard cap at 40), three soft caps 40/60/80 for HP/stamina/FP and damage scaling, level cost keeps rising (L100 ≈ 23.8k), bosses don't scale. HP 300/360/390/398 at 燈芯 40/60/80/99; blade dmg ×1.56/1.74/1.82/1.84 at 靈巧 40/60/80/99.

## v8 — 強化殘影（高等挑戰） (artifact version 1797436697-8500)
- Unlock: any ending seen (story.endings) + that boss beaten. Entry: rest at a lit lantern (travel list gets 「挑戰 強化殘影 ‧ X」) or the bell altar option 「挑戰強化殘影（高等挑戰）」.
- `TRIAL = { hp: 1.5, dmg: 1.9, poise: 1.1, spd: 1, rec: 1.3, think: 1.3, mix: 1.3 }` — HP/poise ×, hits on the player × (b.dmgMul, W.hazMul for fx), recoveries after the last hit ×rec, idle think ×think, hold/link chance ×mix (cap 0.9).
- Echo-only moves (`tr: true`): 瓦斯庫 tidal (slam + two tide rings), 伊蕾 mirrorStorm (blink-fan-blink-fan), 歐德林 reap4→charge2→slam string, 赫爾 pyre (flame line + embers).
- Dying in an echo drops no shards; boss goes back to beaten; no surrender; save during an echo keeps the boss beaten. Records: story.trials per save, localStorage 'glasstide.trials' across saves (title 「高等挑戰」 panel: clears, best time, lowest level).
- Bot (test/bot8.mjs, level 90 build, crude dodger): wins 2/16 tries (瓦斯庫 1, 伊蕾 1), usually gets 歐德林 to 50–70%, 赫爾 stays above 70%. Level 99: 2/16. Earlier tuning ×2.5 HP / ×2.2 dmg gave 0/24. Same bot at level 1 vs normal bosses wins ~5/12, so echoes are harder than first meetings.
- Tests: test/v8.mjs ALL PASS; smoke/guard/story/v7 pass; dom 33 PASS.

## v9 — 赫爾 difficulty pass (artifact version 1797436862-5e3a)
- Cause (bot damage log): the lantern flare ring (fast, 13 m/s, and linked 0.3 s after twin/overhead) and twin's second swing did most of the damage.
- Changes: HP 1350→1200, poise 135→120, think [0.65,1.25]→[0.8,1.4], phase-2 think [0.35,0.8]→[0.5,0.95], p2speed 1.16→1.1.
  Lantern: new 'flareCue' at 0.45 s (lantern swells, embers, low bell sfx.flareCue) before the blast at 1.05; ring speed 13→10, max 9→8.5, dmg 22→18; links into lantern start at 0.3 (0.75 s to the blast, was 0.3–0.45).
  珂菈's death tip mentions the lantern.
- Bot now rolls each swing of a string (next hit after B.t), closer to a person. Bot vs 赫爾 at lo/mid presets: v8 0/6 wins in 10 min, v9 5/6 (about 5–7 tries each).

## v10 — phones / touch (artifact version 1797437070-1a78)
- Phone detected at load via `(pointer:coarse)`: touch layout built before play (hidden on title until body.playing).
- Buttons scale with the screen: k = clamp(min(W,H)/420, (0.54W−14)/224) in [0.6, 1.15]; re-laid on resize/orientation. New 換術 (spellNext) button. Touch look uses the sensitivity setting.
- HUD on touch: player bars top-left, boss bar top-right beside them, prompt/toast/bark moved off the thumbs, lantern travel menu centered.
- Portrait: a 「把手機轉成橫向」 card (can dismiss: 直向也繼續). Start tries fullscreen + landscape lock (Android Chrome; iOS ignores).
- Short screens (≤460 px tall): smaller cutscene text and letterbox, 3-column title menu, scrollable title.
- Performance on phones: no MSAA, start at DPR 1.25 (max 1.6, adaptive scaler still runs), PCF (not soft) shadows refreshed every other frame. Scene is ~1000 meshes / 168k triangles / ~1000 shadow casters — the main remaining phone cost.
- test/touch.mjs (args W H): checks layout at 740×360, 667×375, 844×390, 390×844 portrait, 1024×768 tablet. Not run on a real phone.

## v11 (Dec 17): exploration and stories in the world
- 3 illusory walls (幻壁), one per area: they look like cliff rubble, block movement, shatter when a weapon swing reaches them, and hide a small room with a pickup (燈油瓶 +1 heal, 鐘匠的燈芯 +20 HP, 潮晶 +1500) and a lamplighter's remains. Broken walls are saved.
- Second one-way shortcut: iron gate on a hidden passage from the lower stair (潮心階) back to the oil-bottle room by the cloister lantern; opens only from the stair side; saved.
- 13 lore spots (messages in the ice, remains of earlier lamplighters) placed along the route: press use to read, the rune dims once read, toast counts 拾得的記憶 n/13, stored in story.seen (r_<id>). Three of them hint at the walls.
- Landmarks: a dead lighthouse on the shore's east cliffs (one window still flickers) and a house-sized sunken bell west of the cloister; fog-free silhouettes like the sky bell.
- Echo tuning: 赫爾's echo was unwinnable for the level-90 bot (0/80). Per-boss override TRIAL_BOSS.hel = HP ×1.15, dmg ×1.4, mix/think ×1.1 → bot 4/64, often leaves him under 30% (other echoes ~2/16). Owner wants echoes to take "a while" for most players.
- Walls use hash() not rnd() so they don't shift the seeded stream; walkSD changes still move decor rolls, so test/story.mjs death-tip wait was lengthened to 30 s.
- test/v11.mjs: layout sanity, each wall blocks then breaks and opens its room, lore read/count/save, gate2 one-way + walk-through, old saves load, hidden pickups.
- Title screen relayout (owner said it looked off): the old inline key list had `hidden` but `.keys{display:grid}` overrode it, so it always showed and pushed the page past one screen. Removed it (the 操作說明 panel already has keyboard / gamepad / touch columns). Title content box centres with margin:auto inside a scrollable column, so short windows scroll instead of clipping the heading; sizes scale with vh; secondary buttons in a 2×2 grid; save line + ending count in one info box; HUD and the Esc hint hidden until play starts; lede rewritten as two sentences with keep-all line breaking.

## v12 (Dec 17): new enemy kinds, each with its own answer
- `EDEF` table drives all small enemies (hp, poise, drop, sight, mass, hit heights). `ST` holds per-kind stances; attack keyframes for new kinds are deltas on the stance via `rel()`.
- 潮爬子 crawler (7, packs in areas 1–3): crouched quadruped rig on the shared humanoid joints. Wakes its pack within 10 m, circles at ~4.2 m (each picks a side, flips now and then), pounces (`EA.pounce`, 12 dmg), skitters back 0.7 s. Neighbours get cd ≥0.7 when one pounces, so at most ~2 leap at once. 40 HP, parryable, backstab works.
- 鐘僧 ringer (3, one per area): keeps 5.5–10 m away, tolls every 8–11 s (`EA.toll`, raise 1.25 s with the handbell tongue glowing). Toll: small shove ring (9 dmg within 4.5 m), every enemy within 15 m wakes and is roused 8 s (×1.3 move, attacks come faster, embers). Any hit during the raise interrupts it. Bell swing if you're on top of it.
- 潮盾兵 warden (3, areas 2–3): tower shield blocks hits from the front ±66° whenever the shield is up (idle/chase, thrust wind-up, bash). Blocked hit = 10% dmg, no flinch, blade bounces; guard 5 pts (light −1, heavy/charged −2.5), refills after 3 s. Empty guard → `broken` 1.9 s → riposte. Turn rate capped at 1.25 rad/s so you can sprint round it; if you're behind it within 2.7 m it does a slow 360° spin (`EA.spin`).
- First sight of each kind gets one atmospheric line; first toll / interrupt / block / guard break get a how-to toast. New help tip in the pause menu.
- Tests: `test/v12.mjs` (pack wake, circling, pounce rate, parry, toll + rouse, interrupt, shield chip, heavy chip, guard break + riposte, back has no shield, out-circling, rouse speed). Enemy count 23 → 36.

## v13 — illusory wall tells (requested Dec 17: "留一點線索")
- Each 幻壁 now leaks three quiet tells on its main-path face, no markers or text: a hairline crack that slowly breathes teal light (brighter within ~8 m), sea-air motes drifting out of the gap within 18 m, and a soft draft sound (AU.fx.draft) every 3–5 s within 5 m.
- Tells stop when the wall breaks (cracks are children of the wall mesh). Motes save/restore the seeded rnd so runs stay deterministic.
- test/v13.mjs: 18 checks (side, faint far / bright near, draft only near, stops when broken).

## v14 — auto graphics quality (requested Dec 17: "讓他們自動去偵測調整畫質")
- Static decor is merged per material per 40 m cell (115 chunks instead of ~10 world-sized meshes) so the GPU and the shadow pass skip what is off-screen or past the fog.
- game.setQuality(0..2): low = fog ×0.62, no sun shadows, particles ×0.45, idle enemies sleep past 42 m; mid = fog ×0.82, particles ×0.75, 56 m; high = as before.
- Shell: settings 畫質 自動/高/中/低 (saved). Auto starts from a device guess (desktop high; phone mid; phone with ≤3 GB or ≤4 cores low), sheds resolution when frames go over ~22 ms, then drops a tier; climbs back only after ~10 s of headroom, never above the guess. ` shows fps · resolution · tier.
- test/v14.mjs (9 checks).

## v15 — first ten minutes (onboarding)
- 凍潮海岸 now has only 殼傀 and 哨兵. The 潮爬子 pack moved to the corridor toward 鏡庭 (-32..-39, -160); the area-1 鐘僧 moved to (-16, -132) in 沉鐘迴廊.
- 新手提示 setting (default on, env.coach): six once-only lessons fire when each first matters — lock (first foe closing in), dodge (first swing at you, time slows to 0.3 for 0.5 s), guard (after 2 clean hits taken), parry (after 2 blocks), heal (HP < 45% with oil), stamina (empty). Worded per input (keys / pad / touch). Remembered in the save (story.seen t_*).
- The first husk on the path (0.5, -13) is gentle while lessons are on: 60% damage, +1.4 s between swings.
- test/v15.mjs (12 checks); dom.mjs checks the lesson card and new settings defaults. v12 layout/pack checks updated for the move.

## v16 — 輔助模式 (assist)
- Setting 輔助模式 (off by default, env.assist / W.assist, switchable any time): damage reaching the player ×0.5 (guard stamina drain too, via hurtMul), parry window ×1.6 (200 → 320 ms).
- 強化殘影 won with assist on at any moment during the fight: toast says 不計紀錄, the shell's keepTrial skips it, story.trials is untouched. Endings and everything else count normally.
- test/v16.mjs (5 checks); dom.mjs checks the default.

## v17 — English version (中 / EN)
- Build-time transform (i18n.mjs): every Chinese string literal in game.js and the shell script becomes I18('…'), every Chinese template becomes I18T`…`. The key is the exact source text (templates: raw quasis joined with {0},{1}…). Source stays plain Chinese; Node tests that import src/game.js directly still run in Chinese (identity fallbacks in createGame).
- Dictionary: src/en.json = { js: 397 strings, html: 104 static page texts }. Static page text is swapped per element (innerHTML key) so <kbd> and <small id> markup stays. Missing keys fall back to Chinese.
- Language: settings 語言 Language (自動 / 中文 / English), stored in glasstide.settings.lang; 自動 follows navigator.language (zh* → 中文, else English). Title screen has a one-tap English / 中文 button. Switching saves the run (same as 存檔並回到標題) and reloads.
- Original English names: GLASSTIDE, Wickbearer, tide lantern, lamp oil, tide shards, Glow, Tideheart Bell, Empowered Echo; Frozen Tide Shore / Sunken Bell Cloister / Tideheart Stair / Mirror Court / Drowned Graves; Vasku, the Tolling Shell / Ilei, Mirrorborn / Odrin, Knight of the Drowned / Hel, the First Lamp / Kora, Lamp Keeper; attributes Wick, Tidebreath, Ironbone, Finesse, Lamplight.
- Source fixes: first-sight bark keys are ASCII (crawler/ringer/warden) instead of Chinese text; ending-4 song flag compares the line by value (SONG1) instead of searching for 會唱歌; text-length timers ×0.32 in English (env.lang); boss phase toast uses the name before the comma ("Vasku stirs anew").
- English CSS: no wide letter-spacing on big titles, area title may wrap, the 'GLASSTIDE' sub-line hides (h1 already says it).
- test/v17.mjs (33 checks): every wrapped string and static text has English; an English game run (13 scenes, boss intros, Kora's talks, 4 ending cutscenes, surrender both ways, gear, pickups, lore) emits no Chinese; the page in English (title, gallery, controls, opening, 6 lessons, HUD, lantern prompt, 4 pause tabs, ending screen); switching to 中文 saves setting + run and reloads. dom.mjs / touch.mjs pin Chinese (jsdom reports en-US).
- Not checked: how English wraps on a real phone (button labels Lock / Oil / Use / Art / Spell / Swap are short on purpose).

## v18 — compact English (requested Dec 17: English took too much room on an iPhone held upright)
- ~300 English lines rewritten shorter by on-screen role: prompts ≤28 letters ("Light lantern", "Push gate"), toasts ≤72 letters / 2 lines, lessons ≤110, lore ≤125, controls-page tips ≤115, title intro ≤100; settings labels ("Mouse sens.", "Pad camera"); pause tab "Stats" (was "Attributes").
- English-only CSS (`html[lang=en]`): smaller type and tighter line height for barks, cutscene text and titles, lessons, toasts, prompts, tips; narrower tab padding; touch-button labels 10% smaller; landscape-phone sizes. Chinese layout unchanged.
- Portrait phones still get the "turn your phone sideways" card in gameplay; menus and title fit portrait.
- test/v18.mjs: no browser here, so widths are estimated (per-letter widths × font size vs box width) at 390×844, 844×390 and 1366×640 for every prompt, toast, bark, cutscene line/title, lore text, lesson, touch button, tab, title button, settings label.

## v19 — save backup code
- Title screen link and Pause → Settings → Backup open the Backup Code panel. Export packs every `glasstide.*` key (run, endings, echo records, settings, and later keys such as stats) as `GLASSTIDE-1-<fnv32>-<base64url JSON>`; the running game is saved first. Copy button uses the clipboard, with a select-and-copy fallback.
- Import strips whitespace/line breaks, checks prefix, version (newer → "reload"), checksum, JSON, app id, allowed keys and save format. Any problem → error, storage untouched. A good code first shows what's in it (date, bosses, lanterns, endings) and needs a second tap; editing the box cancels that. Restore replaces all `glasstide.*` keys, leaves other sites' keys alone, then reloads.
- Fixed: translated tooltips had a stray "@" in English.
- test/v19.mjs: 27 checks in jsdom across separate "browsers" (export while playing, 10 kinds of bad code, two-tap restore, restored run on title, English panel, no clipboard).

## v20 — key rebinding
- Pause → Controls (and the title's Controls page) has a "Rebind keys" button. Panel lists every action with two keyboard/mouse boxes and one gamepad box. Tap a box, press a key / mouse button (left, middle, right, side) / pad button. Esc cancels, Delete clears.
- An input belongs to one action only: binding it elsewhere moves it and says from where; if that left the other action with no key, the panel warns. Reserved: Esc, P, `, arrows, Enter (pause, camera, story) and pad Start.
- Saved in settings (`kb`, `padb`), so the backup code carries them. Bad saved values are dropped and defaults fill in. "Reset all" restores defaults.
- Controls pages and the first-10-minute lessons are built from the bindings, so they always show the real key. Lessons switch back to keyboard names after a keyboard press (they stayed on pad names before).
- Default change: lock-on is Q / middle click (L removed, two inputs per action).
- Touch players don't see the button (no keys to bind).
- test/v20.mjs: 42 checks (capture, conflicts, reserved keys, mouse and fake-gamepad binding, reload, gameplay input after rebinding, lessons, cleanup of broken settings, reset, pause flow, English).

## v21 — death record
- game.js tells the page on every death: area, cause (boss id, enemy kind, 'hazard' for boss-less traps, 'other') and a place key: nearest lantern ('l.shore') or boss arena ('b.vasku'), or 'l.shore@40' when farther than 18 m / 30 m (distance rounded to 10 m). Exposed labels: deathLabel(), placeLabel().
- The page keeps lifetime tallies in `glasstide.stats` (kept across new games, carried by the backup code): total, boss-fight deaths, per area, per cause, per place, last death. No server.
- Death screen adds one line: who and where, and from the second time at a spot, how many times there.
- Title link "死亡紀錄：倒下 N 次" (hidden until the first death) and Pause → Settings → 死亡紀錄 open the panel: totals, areas, top 5 causes, top 3 places, last death; clearing takes two taps. Backup preview mentions the count.
- test/v21.mjs: 33 checks (real husk and boss kills headless, far-place rounding, labels, page tallies and lines, panel from title and pause, reload, backup round trip, two-tap clear, bad stored value, English).

## README with pictures
- README rewritten English-first with a short Chinese section: what the game is, play link, controls table (keyboard/mouse and gamepad, rebinding), phone, per-browser saves + backup code, death record, original-work note, build, tests, files.
- Pictures in docs/ come from test/readme_shots.mjs: real game states (shore at the first lantern, Vasku and Odrin mid-fight) drawn by the software rasterizer at 2x and downsampled, because there is no GPU browser here. Captioned as such. The final boss is left out to keep the ending area unspoiled.

## v22 — moving a save between devices (requested Dec 17: QR is nice but a PC can't scan)
- No server. Three ways, all on the backup panel (title link "換裝置／備份存檔", Pause → Settings):
  - **QR (PC → phone):** link `https://s9606105.github.io/glasstide/#g=GT2-<fnv>-<z|j><base64url>`; `z` = deflate-raw (CompressionStream), `j` = plain JSON fallback. Key maps left at defaults are dropped. The death record goes in only while the link stays ≤ 1200 chars (QR ≤ version 25); otherwise the note says it was left out. QR encoder is our own (byte mode, EC M up to v25 else L, all 8 masks scored); version 23 is skipped because jsQR (and scanners built on it) has a wrong alignment table there.
  - **Share link (phone → PC):** navigator.share → clipboard → selected text box. Always carries the death record. Link always points at the Pages site (the artifact URL can't be shared).
  - **File:** full GLASSTIDE-1 backup code in `glasstide-YYYYMMDD.glasstide`. The file picker has no `accept` (iPhone greys out unknown extensions).
- Opening `#g=…` (on load or hashchange) clears it with history.replaceState, opens the panel and shows what's inside; nothing is written until "確定還原". Pasting the whole link or the short code into the import box works too.
- Every way goes through checkBackup (same rules as v19). Imports keep this device's graphics quality.
- test/v22.mjs: QR decoded with jsQR from the page's own SVG, link import, hash cleared, big record dropped from QR but kept in link, share cancel / no share / no clipboard, file round trip, bad file / tampered link / made-up code refused with the save untouched, custom keys travel, English. 49 checks.
- Not checked on a real phone: camera scan off a monitor, iOS share sheet, file picker. iPhone "Add to Home Screen" apps keep their own storage, so a scanned link restores into Safari; there, use the file or paste the link.
