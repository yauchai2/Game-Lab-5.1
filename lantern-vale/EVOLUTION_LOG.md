# EVOLUTION_LOG.md — 《燈谷行 Lantern Vale》戰鬥與系統演化日誌

## 已鎖定基線（Locked Baseline）
- **基礎輸入與操作基線**：`src/game.js` 內既有 `0.12s` 輸入緩衝、`src/progression.js` 漸近護甲公式（`Armor / (Armor + 80)` 上限 72%）、暴擊溢位 `1:1` 轉暴傷、以及 5 職 Lv.1 初始技能 DPS 落差 `<= 1.85×` 基線。
- **既有架構契約**：`ambushTrial` 確定性種子、`save_schema.js` 存檔結構與 66 項邏輯回歸測試（`tests/logic_verify.cjs`）。
- **Iteration 1 新增鎖定（L1 確定性核心）**：
  - `src/combat_core.js`：`ActionStateMachine`（`IDLE / MOVE / ATTACK / SKILL / ROLL / DEAD` 搭配 `STARTUP / ACTIVE / RECOVERY` 三階段時間軸、140ms 輸入緩衝、120ms 土狼時間、前搖／後搖翻滾取消）與 `computeOutgoingDamage`／`computeIncomingDamage` 確定性傷害管線（零 `NaN`、零負數溢出、無敵幀絕對免疫）。

## 黑名單（Tabu List）
- 禁止在未解耦邏輯層的情況下，直接於 `src/game.js` 內疊加零散的布林旗標或魔術數字微調傷害／硬直。
- 禁止使用 `slightscream-*.flac`、`dog-*.flac`、`impactcrunch*.flac` 與 `gravel.ogg` 作為玩家動作與腳步音效（已確認嚴重破壞遊戲氛圍與響度一致性）。

---

## 迭代記錄（Iteration History）

### Iteration 1 — L1 階梯：底層狀態機與確定性傷害管線解耦
- **鎖定瓶頸**：原本角色動作階段與傷害計算直接耦合於 6,000 行 `src/game.js` 渲染迴圈內，欠缺明確的 `Startup / Active / Recovery` 狀態機與統一的 `NaN`／負數溢出／無敵幀穿透防護。
- **可證偽假設**：將 `ActionStateMachine` 與 `computeOutgoingDamage`／`computeIncomingDamage` 抽離為零依賴純模組 `src/combat_core.js` 並接入 `src/game.js`，預期通過 10,000 步隨機狀態機壓力測試零死鎖、全邊界異常輸入（`NaN`/`Infinity`/負值/超高抗性）零溢出，且既有 7 項離線測試零回歸。
- **驗證結果**：`node tests/combat_core_l1.cjs`（FSM、取消緩衝、土狼時間、傷害管線、無敵幀免疫、10,000 步 Fuzz）與原有全部 7 項離線測試全數通過。
- **下輪目標（進入 L2 階梯）**：將 `ActionStateMachine` 的 `STARTUP / ACTIVE / RECOVERY` 階段與方向性螢幕微震（Directional Screen Shake）、受擊閃白（Hit Flash）、非線性動量擊退曲線（Momentum Knockback）同步整合，消除目前受擊回饋仍偏線性且螢幕震動缺乏方向性的問題。
