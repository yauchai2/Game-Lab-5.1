# EVOLUTION_LOG.md — 《燈谷行 Lantern Vale》戰鬥與系統演化日誌

## 已鎖定基線（Locked Baseline）
- **基礎輸入與操作基線**：`src/progression.js` 漸近護甲公式（`Armor / (Armor + 80)` 上限 72%）、暴擊溢位 `1:1` 轉暴傷、五職 Lv.1 初始技能 DPS 落差 `<= 1.85×`、`ambushTrial` 確定性種子、`save_schema.js` 與 66 項邏輯回歸測試。
- **Iteration 1 鎖定（L1 確定性核心）**：
  - `src/combat_core.js`：`ActionStateMachine`（`IDLE / MOVE / ATTACK / SKILL / ROLL / DEAD` 搭配 `STARTUP / ACTIVE / RECOVERY` 三階段時間軸、140ms 輸入緩衝、120ms 土狼時間、前搖／後搖翻滾取消）與 `computeOutgoingDamage`／`computeIncomingDamage` 確定性傷害管線（零 `NaN`、零負數溢出、無敵幀絕對免疫）。
- **Iteration 2 鎖定（L2 動作打擊感與物理反饋）**：
  - `src/game_feel.js`：`resolveHitJuice`（嚴格鎖定 `30–60ms` 微頓幀、受擊閃白、方向性震動與壓扁彈回同步）、`DirectionalShake`（阻尼簡諧方向性震動衰減模型）、`computeKnockbackVelocity`／`stepKnockback`（二次動量阻尼擊退與精英／Boss 抗性），並於 `tryJump` 實裝 120ms 土狼時間。
- **Iteration 3 鎖定（L3 詞綴正交性與構築湧現）**：
  - `src/affix_synergy.js` 與 `src/loot.js`：將祝福／詞綴明確劃分為 `STAT_BOOST`（數值強化）、`MECHANICAL_MOD`（機制質變）、`CONDITIONAL_TRIGGER`（條件觸發）三類；實作 `rollOrthogonalChoices` 強制三選一涵蓋 `>= 2` 種正交類別與不同戰術流派；實作 `evaluateSynergyBuckets` 隔離 `Increased`（加算）與 `More`（獨立累乘，封頂 `MAX_MORE_PRODUCT = 3.5`）並對受擊反刺加入 `0.5s` 內置冷卻。

## 黑名單（Tabu List）
- 禁止在未解耦邏輯層的情況下，直接於 `src/game.js` 內疊加零散的布林旗標或魔術數字微調傷害／硬直。
- 禁止將一般命中的 Hitstop 拉長超過 `60ms`（避免連招手感發黏卡頓）。
- 禁止未區分 `Increased` 與 `More` 乘區直接無限累乘增傷詞綴（易導致滿配神裝指數崩壞）。
- 禁止使用 `slightscream-*.flac`、`dog-*.flac`、`impactcrunch*.flac` 與 `gravel.ogg` 作為玩家動作與腳步音效。

---

## 迭代記錄（Iteration History）

### Iteration 1 — L1 階梯：底層狀態機與確定性傷害管線解耦
- **驗證結果**：`node tests/combat_core_l1.cjs`（含 10,000 步 Fuzz）與原有全部 7 項離線測試全數通過（提交 `378f4c1`）。

### Iteration 2 — L2 階梯：多重打擊反饋同步、方向性螢幕震動、非線性動量擊退與土狼時間
- **驗證結果**：`node tests/game_feel_l2.cjs`、`node tests/combat_core_l1.cjs` 與原有全部 7 項離線測試全數通過（提交 `b7a4655`）。

### Iteration 3 — L3 階梯：詞綴正交分類、乘區隔離與保證戰術張力的三選一抽樣
- **鎖定瓶頸**：原 `BOONS` 欠缺正交分類與 `Increased`/`More` 乘區定義，且 `rollBoons` 純均勻抽樣常抽出三個同質化純數值選項，缺乏構築抉擇張力與防膨脹上限。
- **可證偽假設**：抽離 `src/affix_synergy.js` 並接入 `src/loot.js` 的 `rollBoons`，預期連續 500 次隨機三選一 100% 皆提供 `>= 2` 種正交類別，且 12 個堆疊 `More` 詞綴乘區嚴格收斂於 `<= 3.5×`、受擊觸發於 `0.5s` ICD 內絕不重複觸發。
- **驗證結果**：`node tests/affix_synergy_l3.cjs`、L1、L2 與全部 7 項離線測試全數通過。
- **下輪目標（進入 L4 階梯：數值平衡驗證與極限壓力測試）**：建立無頭自動化戰鬥模擬器與壓力測試套件 `tests/balance_stress_l4.cjs`，實際量測普通雜兵（目標 `1.5–3s`）、精英怪（目標 `8–15s`）與 Boss 戰（目標 `60–120s`）的真實 TTK 曲線，並執行「12+ 滿配神裝詞綴 × 80 隻同屏敵人」極限壓力測試以驗證零無限循環觸發、零傷害溢出與穩定單幀耗時。
