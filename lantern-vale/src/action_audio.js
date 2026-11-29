// Event routing for the samples in game/assets/audio/effects.mp3.
export const WEAPON_CUES = { staff: 'staffSwing', bow: 'bowRelease', blades: 'bladeSwipe', shield: 'shieldBash' };

export const FOOTSTEPS = {
  grass: ['leaf1', 'leaf2'], stone: ['cloth1'], wood: ['wood1', 'wood2'],
  sand: ['leaf2', 'mud'], water: ['water2'], ice: ['ice1', 'ice2'],
  mud: ['mud'], hoof: ['hoof1', 'hoof2'],
};

export const CAST_ACCENTS = {
  holy: ['light'], wind: ['windCast'], fire: ['fire'], bluefire: ['fire2'],
  frost: ['iceCast'], thunder: ['thunder'], death: ['prism'], lotus: ['heal'], arcane: ['magic'],
};

// [mix level, sample choices]. Short UI clicks sit below combat and danger cues.
export const SFX = {
  swing: [0.58, 'swing1'], staffSwing: [0.62, 'swing1', 'swing2'], bowRelease: [0.67, 'bow'],
  bladeSwipe: [0.64, 'blade1', 'blade2'], shieldBash: [0.71, 'shield'],
  hit: [0.36, 'hit', 'hit2'], crit: [0.48, 'crit'], hurt: [0.36, 'shield'],
  enemyWind: [0.50, 'windCast'], enemyRelease: [0.43, 'swing2'], enemyCast: [0.38, 'magic'],
  enemyDie: [0.18, 'cloth2'], bossDie: [0.56, 'break'], roar: [0.58, 'roar'],
  roll: [0.26, 'cloth1', 'cloth2'], jump: [0.22, 'cloth1', 'swing1'], land: [0.16, 'cloth2', 'wood2'],
  climb: [0.11, 'wood2', 'cloth2'], glide: [0.20, 'swing2'], updraft: [0.42, 'windCast'],
  step: [0.12, 'leaf2', 'wood2'], sprintStep: [0.15, 'leaf2', 'wood2'],
  mountOn: [0.42, 'mount'], mountOff: [0.26, 'cloth1'], sit: [0.18, 'cloth2'],
  coverHit: [0.25, 'wood2'], ballTap: [0.13, 'cloth1'], woodBump: [0.10, 'wood2'], splash: [0.36, 'water2'], ferry: [0.42, 'ferry'],
  rustle: [0.14, 'leaf2'], campfire: [0.34, 'fire2'], wish: [0.45, 'bell'],
  chop: [0.45, 'wood2', 'hit'], mine: [0.42, 'hammer', 'hit2'], forge: [0.36, 'hammer'],
  gatherReady: [0.32, 'ui'], gatherMiss: [0.26, 'switchOff'], door: [0.34, 'door'],
  ui: [0.31, 'ui'], hover: [0.11, 'hover'], interact: [0.44, 'interact'], photo: [0.46, 'shutter'],
  chat: [0.18, 'gem'], emote: [0.42, 'click'], warn: [0.48, 'warn'],
  bagRustle: [0.32, 'cloth2'], equip: [0.49, 'equip'], pickup: [0.44, 'coin'],
  drop0: [0.30, 'coin'], drop1: [0.43, 'gem'], drop2: [0.63, 'treasure'], drop3: [0.73, 'reward'],
  xpGem: [0.18, 'gem'], orb: [0.47, 'heal'], flask: [0.57, 'flask'],
  bolt: [0.55, 'fire'], slam: [0.54, 'hit', 'shield'], wisp: [0.46, 'light'],
  meteor: [0.62, 'thunder'], nova: [0.58, 'iceCast'], prism: [0.52, 'prism'],
  perfect: [0.54, 'prism'],
  partBreak: [0.50, 'hit', 'shield'], shatter: [0.48, 'iceCast'], reaction: [0.55, 'magic'],
  corruptGod: [0.60, 'reward'], corruptBrick: [0.48, 'hit2'],
  ultReady: [0.56, 'treasure'], ultFort: [0.83, 'shield'], ultHound: [0.54, 'swing2'], ultDaybreak: [0.82, 'prism'],
  tideHorn: [0.76, 'horn'], apexStart: [0.62, 'roar'], lullCalm: [0.57, 'heal'],
  boon: [0.56, 'treasure'], exit: [0.54, 'reward'], warp: [0.55, 'windCast'],
  win: [0.68, 'reward'], dead: [0.58, 'defeat'], revive: [0.58, 'heal'],
  classup: [0.64, 'reward'], synth: [0.58, 'prism'], evolve: [0.64, 'reward'],
  jackpotTick: [0.34, 'click'], jackpotWin: [0.64, 'reward'], curseShrine: [0.48, 'warn', 'windCast'], ring: [0.55, 'bell'],
  flameGain: [0.22, 'light'], flameSpend: [0.52, 'fire2'], flameOut: [0.58, 'defeat'],
  dimIn: [0.42, 'windCast'], dimOut: [0.48, 'heal'], enterLight: [0.48, 'light'], leaveLight: [0.38, 'switchOff'],
  lanternLit: [0.71, 'treasure'], lanternRespawn: [0.64, 'mount'],
};
