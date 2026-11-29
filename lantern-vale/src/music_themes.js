// Region routing for the licensed tracks in game/assets/audio/music.
export const MUSIC = {
  title: 'title',
  town: 'town',
  interior: 'interior',
  harbor: 'port',
  meadow: 'meadow',
  autumn: 'woodland',
  mirefog: 'marsh',
  cave: 'cave',
  snow: 'snow',
  ember: 'cave',
  elderwood: 'woodland',
  desert: 'meadow',
  jungle: 'woodland',
  gothic: 'night',
  deep_sea: 'cave',
  scifi: 'cave',
  alien: 'cave',
  night: 'night',
  apex: 'battle',
  boss: 'boss',
  finale: 'boss',
};

export const FIELD_THEME = { 1: 'meadow', 2: 'autumn', 3: 'mirefog', 4: 'snow', 5: 'ember', 6: 'elderwood' };
// Measured lead-in trim in seconds and mix gain for the packaged recordings.
export const MUSIC_PLAYBACK = {
  title: { start: 0, gain: 0.89 },
  town: { start: 2.35, gain: 0.94 },
  interior: { start: 0.55, gain: 0.86 },
  port: { start: 0, gain: 0.74 },
  meadow: { start: 0, gain: 1.0 },
  woodland: { start: 0.25, gain: 0.95 },
  marsh: { start: 0, gain: 0.96 },
  cave: { start: 0.35, gain: 0.85 },
  snow: { start: 1.30, gain: 0.92 },
  night: { start: 0, gain: 0.93 },
  battle: { start: 0.36, gain: 0.78 },
  boss: { start: 0.90, gain: 1.0 },
};
export const DIM_FILTER_HZ = [18000, 5200, 2600, 1200];

export function themeKeyFor({ title = false, town = false, harbor = false, boss = false, cave = false, field = 0, biomeKey = 'meadow', interior = false, night = false } = {}) {
  if (interior) return 'interior';
  if (title) return 'title';
  if (harbor) return 'harbor';
  if (town) return 'town';
  if (boss) return 'boss';
  if (cave) return 'cave';
  if (night && field) return 'night';
  return FIELD_THEME[field] || (Object.hasOwn(MUSIC, biomeKey) ? biomeKey : 'meadow');
}

export function musicTrackFor(mode, tide = 0) {
  if (tide === 3 && !['title', 'town', 'harbor', 'interior', 'boss', 'finale', 'night'].includes(mode)) return MUSIC.apex;
  return Object.hasOwn(MUSIC, mode) ? MUSIC[mode] : MUSIC.meadow;
}
