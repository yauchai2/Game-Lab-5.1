# EVOLUTION_LOG.md — 《燈谷行 Lantern Vale》戰鬥與系統演化日誌

## 已鎖定基線（Locked Baseline）
- **基礎輸入與操作基線**：`src/progression.js` 漸近護甲公式（`Armor / (Armor + 80)` 上限 72%）、暴擊溢位 `1:1` 轉暴傷、五職 Lv.1 初始技能 DPS 落差 `<= 1.85×`、`ambushTrial` 確定性種子、`save_schema.js` 與 66 項邏輯回歸測試。
- **Iteration 1 鎖定（L1 確定性核心）**：`src/combat_core.js`（`ActionStateMachine` 三階段時間軸、140ms 輸入緩衝、120ms 土狼時間、前搖／後搖翻滾取消、確定性傷害管線零 `NaN` 與無敵幀絕對免疫）。
- **Iteration 2 鎖定（L2 動作打擊感與物理反饋）**：`src/game_feel.js`（`30–60ms` 微頓幀、受擊閃白、`DirectionalShake` 阻尼簡諧方向性震動、`stepKnockback` 二次動量擊退與 120ms 土狼跳躍）。
- **Iteration 3 鎖定（L3 詞綴正交性與構築湧現）**：`src/affix_synergy.js` 與 `src/loot.js`（數值／機制／條件觸發三類正交分類、保證 `>= 2` 類的三選一抽樣、`Increased`/`More` 乘區隔離、`MAX_MORE_PRODUCT = 3.5` 與 `0.5s` ICD）。
- **Iteration 4 鎖定（L4 數值平衡驗證與極限壓力測試）**：`src/balance_sim.js` 與 `tests/balance_stress_l4.cjs`（60Hz 無頭戰鬥模擬驗證雜兵 `1.5–3s`／精英 `8–15s`／Boss `60–120s` TTK 曲線，並通過 12 詞綴 × 80 隻同屏敵人極限壓測）。
- **Iteration 5 鎖定（MMORPG L1 統一經濟帳本與目標導向核心循環）**：`src/mmo_loop.js` 與 `tests/mmo_loop_l1.cjs`（`goods.ore ↔ mats.ore` 雙向統一帳本、20 區 4 階區域精通永久加成、指定藍圖 100% 農裝保底引擎與「3 分鐘戰力躍升導演」）。
- **Iteration 6 鎖定（MMORPG L2 高黏性野外狩獵狂熱 × 星輝寶藏奇遇 × HUD 零遮擋呈現）**：`src/mmo_fever.js` 與 `tests/mmo_fever_l2.cjs`（4 階狩獵狂熱連攜 `1.0×→1.50×` 經濟與移速加成且零戰鬥 DPS 膨脹、確定性充能 22 秒限時星輝寶藏奇遇怪大獎與統一帳本同步、以及 `#statusBar`／`#qtRegion`／`#qtRank` 非重疊 HUD 串接）。

## 黑名單（Tabu List）
- 禁止在未解耦邏輯層的情況下，直接於 `src/game.js` 內疊加零散的布林旗標或魔術數字微調傷害／硬直。
- 禁止將一般命中的 Hitstop 拉長超過 `60ms`（避免連招手感發黏卡頓）。
- 禁止未區分 `Increased` 與 `More` 乘區直接無限累乘增傷詞綴（易導致滿配神裝指數崩壞）。
- 禁止使用 `slightscream-*.flac`、`dog-*.flac`、`impactcrunch*.flac` 與 `gravel.ogg` 作為玩家動作與腳步音效。
- 禁止在不同模組分別讀寫分裂的資源欄位（例如 `profile.goods.ore` 與 `profile.mats.ore` 各自為政），所有跨系統資源必須共用單一同步帳本。
- 禁止在狩獵連攜／奇遇獎勵系統中混入額外戰鬥增傷或暴擊倍率（避免破壞 Combat L4 鎖定的 TTK 基準曲線）。

---

## 迭代記錄（Iteration History）

### Iteration 1 — L1 階梯：底層狀態機與確定性傷害管線解耦
- **驗證結果**：`tests/combat_core_l1.cjs`（含 10,000 步 Fuzz）與原有全部 7 項離線測試通過（提交 `378f4c1`）。

### Iteration 2 — L2 階梯：多重打擊反饋同步、方向性螢幕震動、非線性動量擊退與土狼時間
- **驗證結果**：`tests/game_feel_l2.cjs`、L1 與原有全部 7 項離線測試通過（提交 `b7a4655`）。

### Iteration 3 — L3 階梯：詞綴正交分類、乘區隔離與保證戰術張力的三選一抽樣
- **驗證結果**：`tests/affix_synergy_l3.cjs`、L1、L2 與原有全部 7 項離線測試通過（提交 `4706ec3`）。

### Iteration 4 — L4 階梯：自動化 TTK 曲線驗證與 12 詞綴 × 80 敵人極限壓力測試
- **鎖定瓶頸**：缺乏無頭自動化戰鬥模擬與極端構築壓測，無法量化證明雜兵／精英／Boss TTK 皆落在目標區間且滿配高密度戰場無無限循環或傷害溢出。
- **可證偽假設**：建立 `src/balance_sim.js` 串接 L1–L3 真實模組，以 60Hz 模擬 Lv.10 基準戰鬥與 12 詞綴 × 80 隻同屏敵人壓測，預期雜兵 TTK 落於 `1.5–3s`、精英 `8–15s`、Boss `60–120s`，壓測零 `NaN`、零溢出、零無限觸發循環且單幀邏輯耗時 `< 4ms`。
- **狀態**：戰鬥系統 L1–L4 四階棘輪全數通過。

### Iteration 5 — MMORPG L1 階梯：統一資源帳本、20 區精通階梯、農裝保底與下一步戰力導演
- **鎖定瓶頸**：現有 MMORPG 子系統嚴重碎片化且底層資源帳本斷裂（野外採集／工坊讀寫 `goods.ore`，精煉／懸賞／活躍寶箱卻讀寫 `mats.ore`），同時缺乏把「刷怪 → 採集 → 鍛造 → 強裝 → 推圖」收斂為 3 分鐘可見正回饋的核心循環引擎。
- **可證偽假設**：建立 `src/mmo_loop.js` 並統一全專案星紋礦帳本、實作 20 區 4 階區域精通永久加成、指定藍圖 100% 農裝保底（普通 +25%／精英 +50%／Boss +100%）與 Next Power-Spike Director，預期 `tests/mmo_loop_l1.cjs` 與既有全套 `npm run gate` 100% 通過且舊存檔零資源遺失。

### Iteration 6 — MMORPG L2 階梯：狩獵狂熱連攜 × 星輝寶藏奇遇怪 × 非重疊 HUD 引導呈現
- **鎖定瓶頸**：L1 雖已打通靜態經濟帳本與區域精通目標，但野外持續刷怪過程仍缺乏即時節奏張力（「再打一波就斷連攜／快出寶藏怪」的上癮張力），且 L1 的區域精通星級與下一步戰力躍升導演尚未在主畫面 HUD 呈現。
- **可證偽假設**：建立純模組 `src/mmo_fever.js`（4 階狩獵狂熱連攜，僅加成經驗／金幣最高 1.50×、跑圖移速 +16% 與保底加速 1.50×，零戰鬥 DPS 膨脹；搭配確定性充能之 22 秒星輝寶藏奇遇怪必掉稀裝、統一星紋礦與 +2 缺口鍛造素材），並於 `src/ui.js` 的 `#statusBar`／`#qtRegion`／`#qtRank` 非重疊呈現狂熱倒數、寶藏怪警示、區域星級與戰力躍升一鍵跳轉，預期 `tests/mmo_fever_l2.cjs` 與全套 `npm run gate`（Gate 3 共 6 項演化測試）100% 通過且 Combat L4 TTK 曲線零偏移。
- **下輪目標（MMORPG L3）**：細節與邊界情況防呆 — 補齊工坊「一鍵追蹤目標藍圖」互動介面、跨區無縫引路與異常邊界（斷線／切圖／掛機切換／重複擊殺／負數輸入）防禦與整合驗證。
