# 玻璃潮 GLASSTIDE

一款在瀏覽器裡直接玩的原創魂系動作遊戲。打開網頁就能玩，不用安裝。

**立即遊玩：** https://s9606105.github.io/glasstide/

## 這是什麼
- 三個區域：凍潮海岸、沉鐘迴廊、潮心階，一路點亮潮燈前進。
- 四隻 Boss：必打的鳴殼 瓦斯庫、可選的鏡裔 伊蕾與葬潮騎士 歐德林、最終的初燈 赫爾。
- 五個結局，取決於你打了哪些可選 Boss、最後的選擇，以及一些隱藏條件。標題畫面會顯示已解開的結局和線索。
- 劇情過場可隨時跳過。
- 潮燈加點（五種屬性，上限 99），四把武器各有戰技，兩種燈術。
- 通關任一結局後解鎖「強化殘影」高等挑戰，標題畫面記錄通關次數、最快時間和最低等級。
- 地圖上藏著幻壁、隱藏房間、單向捷徑，地上的刻字和前人遺骸會說出這片海的故事。
- 五種小怪各有打法：玻璃傀、碎鏡哨兵，加上會成群繞圈撲咬的潮爬子、搖鈴叫醒整區敵人的鐘僧、正面打不動的潮盾兵。
- 存檔自動存在你自己瀏覽器的 localStorage，換瀏覽器或清除網站資料就會重來。
- 中文／English：預設跟著瀏覽器語言，標題右上角或設定裡可以切換（English version available: tap "English" on the title screen）。

## 原創聲明
這是一部原創作品。遊戲名稱、世界觀、角色、Boss、地圖、道具、介面、文字和音效都是原創的；只借用魂系類型常見的玩法（耐力、翻滾無敵、架勢、鎖定、篝火式休息點、跑屍）。
所有模型都在程式碼裡生成，所有音效都用 WebAudio 即時合成，沒有附帶任何第三方的模型、貼圖、音效或字型。執行時從 jsDelivr 載入 three.js r170（MIT）。

## 操作
### 電腦（鍵盤滑鼠）
| 動作 | 按鍵 |
|---|---|
| 移動 | W A S D，按住 Shift 衝刺 |
| 視角 | 滑鼠（點畫面鎖定游標），或方向鍵 |
| 輕攻擊 | 滑鼠左鍵／J，連按三段 |
| 重擊 | 滑鼠右鍵／K，長按蓄力 |
| 翻滾 | Space，原地按＝後跳 |
| 格擋／彈反 | 長按 F 或滑鼠側鍵；被打中前一瞬間按 F＝彈反 |
| 鎖定 | Q／滑鼠中鍵，Tab 換目標 |
| 補血 | R |
| 戰技 | C |
| 燈術 | G 施放，Z 切換 |
| 互動 | E（休息、點燈、交談、拾取、開門、讀刻字） |
| 暫停與按鍵說明 | Esc／P；` 顯示 FPS |

以上是預設按鍵。Esc → 操作 →「自訂按鍵」可以改鍵盤、滑鼠和手把的按鍵，說明頁和新手提示會跟著顯示你設的鍵。

### 手把
支援標準手把（LB 格擋、LT 戰技等），完整對照在遊戲內 Esc 選單。

### 手機
建議橫拿。左半邊拖曳是移動搖桿，右半邊拖曳轉視角，右側按鈕攻擊、翻滾、格擋等。直拿會提示轉向，也可以選擇直向繼續。

## 自己建置
```
node build.mjs          # 把 src/game.js 和 src/shell.html 合成 dist/index.html
cp dist/index.html index.html   # 網站根目錄的 index.html 就是遊戲本體
```
只需要 Node.js 18 以上，沒有其他建置依賴。

## 測試
測試在 Node 裡無畫面執行遊戲核心（`src/game.js` 不碰 DOM）。測試檔目前從 `/tmp/soulsdeps` 載入依賴：
```
npm install --prefix /tmp/soulsdeps three jsdom pngjs
node test/smoke.mjs      # 基本移動與戰鬥
node test/story.mjs      # 劇情、Boss 解鎖、全部結局、存讀檔
node test/v7.mjs         # 養成、武器、燈術、Boss 招式
node test/v8.mjs         # 強化殘影
node test/v11.mjs        # 幻壁、隱藏房、捷徑、場景敘事
node test/v12.mjs        # 潮爬子、鐘僧、潮盾兵的行為
node test/v13.mjs        # 幻壁的線索：裂縫微光、飄風、風聲
node test/v14.mjs        # 自動畫質：分區合併、霧距、陰影、粒子
node test/v15.mjs        # 前十分鐘：新手提示、溫和的第一隻殼傀
node test/v16.mjs        # 輔助模式：傷害減半、彈反放寬、殘影不計紀錄
node test/v17.mjs        # 英文版：字典完整、英文遊玩不出現中文、切換語言
node test/v18.mjs        # 英文精簡：各種文字框在直式、橫式手機與筆電不爆框
node test/v19.mjs        # 存檔備份碼：匯出、壞碼不動存檔、兩次確認才還原
node test/v20.mjs        # 自訂按鍵：衝突、保留鍵、手把、說明與提示跟著變
node test/dom.mjs        # 用 jsdom 跑整個網頁
node test/touch.mjs 740 360   # 手機觸控版面
node test/bot.mjs 1 vasku     # 簡易對戰機器人
```

## 檔案
- `index.html`：可直接開的遊戲（由 `dist/index.html` 複製）
- `src/game.js`：遊戲核心（世界、角色、戰鬥、AI、劇情、存檔）
- `src/shell.html`：畫面、介面、輸入、音效
- `test/`：測試與對戰機器人
- `NOTES.md`：各版本的開發紀錄
