# EVOLUTION_LOG.md — 《燈谷行 Lantern Vale》戰鬥與系統演化日誌

## 已鎖定基線（Locked Baseline）
- **基礎輸入與操作基線**：`src/progression.js` 漸近護甲公式（`Armor / (Armor + 80)` 上限 72%）、暴擊溢位 `1:1` 轉暴傷、五職 Lv.1 初始技能 DPS 落差 `<= 1.85×`、`ambushTrial` 確定性種子、`save_schema.js` 與 66 項邏輯回歸測試。
- **Iteration 1 鎖定（L1 確定性核心）**：`src/combat_core.js`（`ActionStateMachine` 三階段時間軸、140ms 輸入緩衝、120ms 土狼時間、前搖／後搖翻滾取消、確定性傷害管線零 `NaN` 與無敵幀絕對免疫）。
- **Iteration 2 鎖定（L2 動作打擊感與物理反饋）**：`src/game_feel.js`（`30–60ms` 微頓幀、受擊閃白、`DirectionalShake` 阻尼簡諧方向性震動、`stepKnockback` 二次動量擊退與 120ms 土狼跳躍）。
- **Iteration 3 鎖定（L3 詞綴正交性與構築湧現）**：`src/affix_synergy.js` 與 `src/loot.js`（數值／機制／條件觸發三類正交分類、保證 `>= 2` 類的三選一抽樣、`Increased`/`More` 乘區隔離、`MAX_MORE_PRODUCT = 3.5` 與 `0.5s` ICD）。
- **Iteration 4 鎖定（L4 數值平衡驗證與極限壓力測試）**：`src/balance_sim.js` 與 `tests/balance_stress_l4.cjs`（60Hz 無頭戰鬥模擬驗證雜兵 `1.5–3s`／精英 `8–15s`／Boss `60–120s` TTK 曲線，並通過 12 詞綴 × 80 隻同屏敵人極限壓測）。

## 黑名單（Tabu List）
- 禁止在未解耦邏輯層的情況下，直接於 `src/game.js` 內疊加零散的布林旗標或魔術數字微調傷害／硬直。
- 禁止將一般命中的 Hitstop 拉長超過 `60ms`（避免連招手感發黏卡頓）。
- 禁止未區分 `Increased` 與 `More` 乘區直接無限累乘增傷詞綴（易導致滿配神裝指數崩壞）。
- 禁止使用 `slightscream-*.flac`、`dog-*.flac`、`impactcrunch*.flac` 與 `gravel.ogg` 作為玩家動作與腳步音效。

---

## 迭代記錄（Iteration History）

### 2026-11-29 城鎮道具與配樂分流

- 以瀏覽器重現被動接觸海灘球時播出硬撞。城鎮道具只在角色實際走向物件且高度相近時被無聲推開。準星掠過不施力，主動揮擊才播輕拍或木響。
- 量度 12 首配樂與 71 段音效。城鎮星夜配樂限城鎮日夜狀態，燼煙探索與 Apex 各有聽感，室內鐵砧使用金屬敲擊。詳細表與後續計畫見 [音訊審查](docs/beaconfall/AUDIO.md)。

### Iteration 1 — L1 階梯：底層狀態機與確定性傷害管線解耦
- **驗證結果**：`tests/combat_core_l1.cjs`（含 10,000 步 Fuzz）與原有全部 7 項離線測試通過（提交 `378f4c1`）。

### Iteration 2 — L2 階梯：多重打擊反饋同步、方向性螢幕震動、非線性動量擊退與土狼時間
- **驗證結果**：`tests/game_feel_l2.cjs`、L1 與原有全部 7 項離線測試通過（提交 `b7a4655`）。

### Iteration 3 — L3 階梯：詞綴正交分類、乘區隔離與保證戰術張力的三選一抽樣
- **驗證結果**：`tests/affix_synergy_l3.cjs`、L1、L2 與原有全部 7 項離線測試通過（提交 `4706ec3`）。

### Iteration 4 — L4 階梯：自動化 TTK 曲線驗證與 12 詞綴 × 80 敵人極限壓力測試
- **鎖定瓶頸**：缺乏無頭自動化戰鬥模擬與極端構築壓測，無法量化證明雜兵／精英／Boss TTK 皆落在目標區間且滿配高密度戰場無無限循環或傷害溢出。
- **可證偽假設**：建立 `src/balance_sim.js` 串接 L1–L3 真實模組，以 60Hz 模擬 Lv.10 基準戰鬥與 12 詞綴 × 80 隻同屏敵人壓測，預期雜兵 TTK 落於 `1.5–3s`、精英 `8–15s`、Boss `60–120s`，壓測零 `NaN`、零溢出、零無限觸發循環且單幀邏輯耗時 `< 4ms`。
- **狀態**：L1–L4 四階棘輪全數通過（`[TASK_COMPLETED]`）。
