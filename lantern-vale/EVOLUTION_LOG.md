# EVOLUTION_LOG.md — 《燈谷行 Lantern Vale》戰鬥與系統演化日誌

## 已鎖定基線（Locked Baseline）
- **基礎輸入與操作基線**：`src/progression.js` 漸近護甲公式（`Armor / (Armor + 80)` 上限 72%）、暴擊溢位 `1:1` 轉暴傷、五職 Lv.1 初始技能 DPS 落差 `<= 1.85×`、`ambushTrial` 確定性種子、`save_schema.js` 與 66 項邏輯回歸測試。
- **Iteration 1 鎖定（L1 確定性核心）**：
  - `src/combat_core.js`：`ActionStateMachine`（`IDLE / MOVE / ATTACK / SKILL / ROLL / DEAD` 搭配 `STARTUP / ACTIVE / RECOVERY` 三階段時間軸、140ms 輸入緩衝、120ms 土狼時間、前搖／後搖翻滾取消）與 `computeOutgoingDamage`／`computeIncomingDamage` 確定性傷害管線（零 `NaN`、零負數溢出、無敵幀絕對免疫）。
- **Iteration 2 鎖定（L2 動作打擊感與物理反饋）**：
  - `src/game_feel.js`：`resolveHitJuice`（嚴格鎖定 `30–60ms` 微頓幀、受擊閃白、方向性震動與壓扁彈回同步）、`DirectionalShake`（阻尼簡諧方向性震動衰減模型）、`computeKnockbackVelocity`／`stepKnockback`（二次動量阻尼擊退與精英／Boss 抗性），並於 `tryJump` 實裝 120ms 土狼時間。

## 黑名單（Tabu List）
- 禁止在未解耦邏輯層的情況下，直接於 `src/game.js` 內疊加零散的布林旗標或魔術數字微調傷害／硬直。
- 禁止將一般命中的 Hitstop 拉長超過 `60ms`（避免連招手感發黏卡頓）。
- 禁止使用 `slightscream-*.flac`、`dog-*.flac`、`impactcrunch*.flac` 與 `gravel.ogg` 作為玩家動作與腳步音效。

---

## 迭代記錄（Iteration History）

### Iteration 1 — L1 階梯：底層狀態機與確定性傷害管線解耦
- **鎖定瓶頸**：角色動作階段與傷害計算直接耦合於 `src/game.js`，缺乏明確三階段狀態機與統一 `NaN`／無敵幀穿透防護。
- **驗證結果**：`node tests/combat_core_l1.cjs`（含 10,000 步 Fuzz）與原有全部 7 項離線測試全數通過（提交 `378f4c1`）。

### Iteration 2 — L2 階梯：多重打擊反饋同步、方向性螢幕震動、非線性動量擊退與土狼時間
- **鎖定瓶頸**：命中反饋仍依賴隨機無方向純量震動、平順線性擊退阻尼，且高崖邊緣起跳未啟用 120ms 土狼時間。
- **可證偽假設**：抽離純邏輯模組 `src/game_feel.js` 並接入 `hitEnemy`／`updateCamera`／`tryJump`／敵人擊退步進，預期每次非 DoT 命中皆於 `[30ms, 60ms]` 內同步觸發微頓幀＋閃白＋沿攻擊向量震動＋二次阻尼擊退，且離崖 120ms 內仍可成功起跳，並維持 L1 與既有 7 項離線測試零回歸。
- **驗證結果**：`node tests/game_feel_l2.cjs`、`node tests/combat_core_l1.cjs` 與全部 7 項離線測試全數通過。
- **下輪目標（進入 L3 階梯：Roguelike 詞綴深度與構築湧現）**：將局內祝福／詞綴選擇重構為嚴格正交三類（數值強化 `Stat Boost`、機制質變 `Mechanical Modifier`、條件觸發 `Conditional Trigger`）與明確的 `Increased`（加算）vs `More`（獨立累乘）乘區模型，確保每次三選一至少提供 2 種不同戰術路線且無廢物詞綴。
