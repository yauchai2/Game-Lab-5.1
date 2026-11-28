// 主線與趣味支線任務系統（結合城鎮全房屋探索、高崖攀爬滑翔、戰鬥與彩蛋互動）

export const MAIN_QUESTS = [
  {
    id: 'mq_1', chapter: '第一章', title: '初臨燈谷',
    desc: '走訪燈谷鎮 3 棟不同房屋室內，並於中央許願噴泉投幣許願 1 次。',
    goals: [
      { key: 'houses', label: '拜訪不同城鎮房屋', need: 3 },
      { key: 'wish', label: '中央噴泉許願', need: 1 },
    ],
    reward: { feathers: 1, shards: 40, coins: 30 },
  },
  {
    id: 'mq_2', chapter: '第二章', title: '乘風而行',
    desc: '爬上城鎮北崖或野外超高雲崖，張開雙翼飛行滑行累積 40 公尺。',
    goals: [
      { key: 'glide', label: '累積飛行滑行（公尺）', need: 40 },
    ],
    reward: { feathers: 1, shards: 60, coins: 50 },
  },
  {
    id: 'mq_3', chapter: '第三章', title: '星火試煉',
    desc: '踏出北門前往野外討伐 15 隻魔物，展現守燈人的實力。',
    goals: [
      { key: 'kill', label: '擊敗野外魔物', need: 15 },
    ],
    reward: { shards: 90, keys: 1, coins: 80 },
  },
  {
    id: 'mq_4', chapter: '第四章', title: '屋舍秘聞',
    desc: '進入海岸天文燈塔、鐵匠工坊與漁夫小屋，拼湊星燈失落的線索。',
    goals: [
      { key: 'visit_lighthouse', label: '探索海岸天文燈塔', need: 1 },
      { key: 'visit_blacksmith', label: '探索鐵匠工坊室內', need: 1 },
      { key: 'visit_fishing_hut', label: '探索漁夫海景小屋', need: 1 },
    ],
    reward: { feathers: 1, shards: 110, coins: 100 },
  },
  {
    id: 'mq_5', chapter: '第五章', title: '雲崖飛渡',
    desc: '善用金羽毛延長滯空，累積滑行達 120 公尺並討伐 3 隻精英魔物。',
    goals: [
      { key: 'glide', label: '累積飛行滑行（公尺）', need: 120 },
      { key: 'elite', label: '擊敗精英魔物', need: 3 },
    ],
    reward: { shards: 150, keys: 2, coins: 140 },
  },
  {
    id: 'mq_6', chapter: '終章', title: '古樹鹿王之影',
    desc: '深入秘境擊敗古樹鹿王，守護燈谷長明之火。',
    goals: [
      { key: 'boss', label: '擊敗古樹鹿王', need: 1 },
    ],
    reward: { feathers: 2, shards: 300, coins: 260 },
  },
];

export const SIDE_QUESTS = [
  {
    id: 'sq_glide', tag: '滑翔', title: '風翼見習生',
    desc: '從高地形起飛，累積飛行滑行距離達 60 公尺。',
    goals: [{ key: 'glide', label: '累積滑行距離（公尺）', need: 60 }],
    reward: { feathers: 1, coins: 45 },
  },
  {
    id: 'sq_houses', tag: '探索', title: '燈谷串門子',
    desc: '推開門拜訪燈谷鎮至少 6 棟不同特色的房屋室內。',
    goals: [{ key: 'houses', label: '造訪不同房屋數', need: 6 }],
    reward: { shards: 80, coins: 80 },
  },
  {
    id: 'sq_tea', tag: '日常', title: '茶香與占卜',
    desc: '在酒館、烘焙坊或古董室品茶試吃、抽幸運籤或占卜共 2 次。',
    goals: [{ key: 'cozy_act', label: '品茶／抽籤／占卜', need: 2 }],
    reward: { shards: 45, coins: 35 },
  },
  {
    id: 'sq_cat', tag: '彩蛋', title: '屋簷下的絨毛',
    desc: '尋找並互動藏在城鎮屋舍內的小橘貓或發光小精靈共 2 次。',
    goals: [{ key: 'pet_friend', label: '撫摸屋內小貓／精靈', need: 2 }],
    reward: { shards: 55, feathers: 1 },
  },
  {
    id: 'sq_climb', tag: '攀爬', title: '登高望遠',
    desc: '攀爬至海拔 7 公尺以上的超高雲崖，並使用燈塔星海望遠鏡眺望。',
    goals: [
      { key: 'high_climb', label: '登頂 7m+ 超高雲崖', need: 1 },
      { key: 'telescope', label: '使用燈塔望遠鏡', need: 1 },
    ],
    reward: { shards: 70, coins: 60 },
  },
  {
    id: 'sq_hunt', tag: '討伐', title: '星夜守燈人',
    desc: '在野外擊敗 25 隻魔物並收集 3 枚貝殼或金羽毛。',
    goals: [
      { key: 'kill', label: '討伐魔物', need: 25 },
      { key: 'collect', label: '收集貝殼／羽毛', need: 3 },
    ],
    reward: { shards: 120, coins: 100 },
  },
];

export function ensureStoryQuests(profile) {
  if (!profile) return null;
  if (!profile.storyQuests) {
    profile.storyQuests = {
      mainIdx: 0,
      claimedMain: [],
      claimedSide: [],
      stats: {
        houses: [],
        wish: 0,
        glide: 0,
        kill: 0,
        elite: 0,
        boss: 0,
        cozy_act: 0,
        pet_friend: 0,
        high_climb: 0,
        telescope: 0,
        collect: 0,
      },
    };
  }
  const sq = profile.storyQuests;
  sq.claimedMain = Array.isArray(sq.claimedMain) ? sq.claimedMain : [];
  sq.claimedSide = Array.isArray(sq.claimedSide) ? sq.claimedSide : [];
  sq.stats = sq.stats || {};
  if (!Array.isArray(sq.stats.houses)) sq.stats.houses = [];
  return sq;
}

export function goalProgress(profile, key) {
  const sq = ensureStoryQuests(profile);
  const st = sq.stats;
  if (key === 'houses') return st.houses.length;
  if (key.startsWith('visit_')) return st.houses.includes(key.slice(6)) ? 1 : 0;
  return Number(st[key] || 0);
}

export function isQuestDone(profile, q) {
  return q.goals.every(g => goalProgress(profile, g.key) >= g.need);
}

export function activeMainQuest(profile) {
  const sq = ensureStoryQuests(profile);
  return MAIN_QUESTS.find(q => !sq.claimedMain.includes(q.id)) || null;
}

export function hasClaimableStoryQuest(profile) {
  const sq = ensureStoryQuests(profile);
  const mq = activeMainQuest(profile);
  if (mq && isQuestDone(profile, mq)) return true;
  return SIDE_QUESTS.some(q => !sq.claimedSide.includes(q.id) && isQuestDone(profile, q));
}

export function recordQuestProgress(profile, ev, value = 1) {
  const sq = ensureStoryQuests(profile);
  const st = sq.stats;
  const tracked = [activeMainQuest(profile), ...SIDE_QUESTS.filter(q => !sq.claimedSide.includes(q.id))].filter(Boolean);
  const before = new Map(tracked.map(q => [q.id, isQuestDone(profile, q)]));

  if (ev === 'enter_house' && typeof value === 'string') {
    if (!st.houses.includes(value)) st.houses.push(value);
  } else if (ev === 'wish') {
    st.wish = (st.wish || 0) + (Number(value) || 1);
  } else if (ev === 'glide') {
    st.glide = (st.glide || 0) + Math.max(0, Number(value) || 0);
  } else if (ev === 'kill') {
    st.kill = (st.kill || 0) + (Number(value) || 1);
  } else if (ev === 'elite') {
    st.elite = (st.elite || 0) + (Number(value) || 1);
  } else if (ev === 'boss') {
    st.boss = (st.boss || 0) + (Number(value) || 1);
  } else if (ev === 'cozy_act') {
    st.cozy_act = (st.cozy_act || 0) + (Number(value) || 1);
  } else if (ev === 'pet_friend') {
    st.pet_friend = (st.pet_friend || 0) + (Number(value) || 1);
  } else if (ev === 'high_climb') {
    st.high_climb = Math.max(st.high_climb || 0, 1);
  } else if (ev === 'telescope') {
    st.telescope = (st.telescope || 0) + 1;
  } else if (ev === 'shell' || ev === 'feather') {
    st.collect = (st.collect || 0) + (Number(value) || 1);
  }

  const newlyDone = [];
  for (const q of tracked) {
    if (!before.get(q.id) && isQuestDone(profile, q)) newlyDone.push(q);
  }
  return newlyDone;
}

export function claimStoryQuest(profile, kind, id) {
  const sq = ensureStoryQuests(profile);
  if (kind !== 'main' && kind !== 'side') return null;
  const list = kind === 'main' ? [activeMainQuest(profile)].filter(Boolean) : SIDE_QUESTS;
  const claimed = kind === 'main' ? sq.claimedMain : sq.claimedSide;
  const q = list.find(x => x.id === id);
  if (!q || claimed.includes(id) || !isQuestDone(profile, q)) return null;
  claimed.push(id);
  const r = q.reward || {};
  if (r.shards) profile.shards = (profile.shards || 0) + r.shards;
  if (r.coins) profile.coins = (profile.coins || 0) + r.coins;
  if (r.feathers) profile.feathers = (profile.feathers || 0) + r.feathers;
  if (r.keys) profile.keys = (profile.keys || 0) + r.keys;
  if (kind === 'main') sq.mainIdx = sq.claimedMain.length;
  return { quest: q, reward: r };
}

export function formatRewardText(r = {}) {
  const parts = [];
  if (r.feathers) parts.push(`🪶金羽毛 +${r.feathers}`);
  if (r.shards) parts.push(`✦星砂 +${r.shards}`);
  if (r.coins) parts.push(`🪙金幣 +${r.coins}`);
  if (r.keys) parts.push(`🗝️鑰石 +${r.keys}`);
  return parts.join(' · ');
}
