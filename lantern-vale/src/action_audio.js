// Event routing for the samples in game/assets/audio/effects.mp3.
export const WEAPON_CUES = { staff: 'staffSwing', bow: 'bowRelease', blades: 'bladeSwipe', shield: 'shieldBash' };

export const FOOTSTEPS = {
  grass: ['leaf1', 'leaf2'], stone: ['stone1'], wood: ['wood1', 'wood2'],
  sand: ['sand', 'gravel'], water: ['water1', 'water2'], ice: ['ice1', 'ice2'],
  mud: ['mud'], hoof: ['hoof1', 'hoof2'],
};

export const CAST_ACCENTS = {
  holy: ['light'], wind: ['windCast'], fire: ['fire'], bluefire: ['fire2'],
  frost: ['iceCast'], thunder: ['thunder'], death: ['shadow'], lotus: ['heal'], arcane: ['magic'],
};

// [mix level, sample choices]. Short UI clicks sit below combat and danger cues.
export const SFX = {
  swing: [0.58, 'swing1'], staffSwing: [0.62, 'swing1', 'swing2'], bowRelease: [0.67, 'bow'],
  bladeSwipe: [0.64, 'blade1', 'blade2'], shieldBash: [0.71, 'shield'],
  hit: [0.55, 'hit', 'hit2'], crit: [0.76, 'crit'], hurt: [0.48, 'hit2', 'shield'],
  enemyWind: [0.62, 'growl'], enemyRelease: [0.72, 'impact'], enemyCast: [0.48, 'windCast', 'magic'],
  enemyDie: [0.34, 'cloth2', 'hit'], bossDie: [0.72, 'roar'], roar: [0.68, 'roar'],
  roll: [0.32, 'cloth1', 'cloth2'], jump: [0.26, 'cloth1', 'swing1'], land: [0.22, 'cloth2', 'wood2'],
  climb: [0.20, 'gravel', 'wood2'], glide: [0.22, 'swing2'], updraft: [0.46, 'windCast'],
  step: [0.16, 'leaf1', 'leaf2'], sprintStep: [0.20, 'leaf1', 'leaf2'],
  mountOn: [0.48, 'mount'], mountOff: [0.32, 'cloth1'], sit: [0.24, 'cloth2'],
  kick: [0.52, 'hit'], splash: [0.42, 'splash'], ferry: [0.48, 'ferry'],
  rustle: [0.18, 'leaf2'], campfire: [0.38, 'fire2'], wish: [0.48, 'bell'],
  chop: [0.66, 'chop'], mine: [0.64, 'mine'], forge: [0.75, 'hammer'],
  gatherReady: [0.36, 'ui'], gatherMiss: [0.40, 'switchOff'], door: [0.53, 'door'],
  ui: [0.31, 'ui'], hover: [0.18, 'hover'], interact: [0.44, 'interact'], photo: [0.46, 'shutter'],
  chat: [0.35, 'bell'], emote: [0.42, 'click'], warn: [0.65, 'warn'],
  bagRustle: [0.5, 'cloth2'], equip: [0.59, 'equip'], pickup: [0.59, 'coin'],
  drop0: [0.30, 'coin'], drop1: [0.43, 'gem'], drop2: [0.63, 'treasure'], drop3: [0.73, 'reward'],
  xpGem: [0.38, 'gem', 'bell'], orb: [0.47, 'heal'], flask: [0.57, 'flask'],
  bolt: [0.63, 'fire'], slam: [0.79, 'impact'], wisp: [0.52, 'light'],
  meteor: [0.83, 'thunder'], nova: [0.72, 'iceCast'], prism: [0.61, 'prism'],
  perfect: [0.73, 'treasure'],
  partBreak: [0.78, 'break'], shatter: [0.72, 'ice2'], reaction: [0.65, 'magic'],
  corruptGod: [0.70, 'reward'], corruptBrick: [0.67, 'break'],
  ultReady: [0.56, 'treasure'], ultFort: [0.83, 'shield'], ultHound: [0.82, 'roar'], ultDaybreak: [0.82, 'prism'],
  tideHorn: [0.76, 'horn'], apexStart: [0.85, 'roar'], lullCalm: [0.57, 'heal'],
  boon: [0.56, 'treasure'], exit: [0.54, 'reward'], warp: [0.55, 'windCast'],
  win: [0.68, 'reward'], dead: [0.58, 'defeat'], revive: [0.58, 'heal'],
  classup: [0.64, 'reward'], synth: [0.58, 'prism'], evolve: [0.64, 'reward'],
  jackpotTick: [0.34, 'click'], jackpotWin: [0.64, 'reward'], curseShrine: [0.48, 'warn', 'windCast'], ring: [0.55, 'bell'],
  flameGain: [0.36, 'bell'], flameSpend: [0.52, 'fire2'], flameOut: [0.58, 'defeat'],
  dimIn: [0.42, 'windCast'], dimOut: [0.48, 'heal'], enterLight: [0.48, 'light'], leaveLight: [0.38, 'switchOff'],
  lanternLit: [0.71, 'treasure'], lanternRespawn: [0.64, 'mount'],
};
