// Playback of packaged source recordings. Web Audio handles mixing and filtering.
import { CAST_ACCENTS, FOOTSTEPS, SFX } from './action_audio.js';
import clips from './audio_clips.json' with { type: 'json' };
import { DIM_FILTER_HZ, MUSIC_PLAYBACK, musicTrackFor } from './music_themes.js';

const MUSIC_DIR = 'assets/audio/music/';
const holdGain = (gain, now) => {
  if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
  else {
    const value = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(value, now);
  }
};
const SFX_LIMIT = 20;
const WARNING_VOICES = 4;
const WARNING_CUES = new Set(['enemyWind', 'enemyRelease', 'tideHorn', 'apexStart', 'warn']);
const CUE_INTERVAL = {
  hit: 0.045, crit: 0.06, hover: 0.09, enemyWind: 0.14,
  enemyRelease: 0.10, enemyCast: 0.13, rustle: 0.2, flameGain: 0.4, flameSpend: 0.25,
  enterLight: 1.2, leaveLight: 1.2, dimIn: 0.6, dimOut: 0.6, xpGem: 0.36, pickup: 0.12, drop0: 0.18, chat: 0.65,
  splash: 0.25, ui: 0.08, enemyDie: 0.16, woodBump: 0.45, ballTap: 0.3, coverHit: 0.18,
};
// 依實測 RMS／峰值動態校正各片段響度，消除切換地表或音效時的突兀爆音
const CLIP_GAIN = {
  leaf1: 1.12, leaf2: 1.55, mud: 1.35,
  stone1: 0.45, wood1: 0.30, wood2: 0.32, sand: 0.56, gravel: 0.50,
  water1: 0.36, water2: 0.52, ice1: 0.40, ice2: 0.34,
  hoof1: 0.26, hoof2: 0.24,
  cloth1: 0.48, cloth2: 0.48, windLoop: 0.55, horn: 0.45, roar: 0.55, growl: 0.45, impact: 0.58,
};
const SOFT_CUES = new Set(['climb', 'roll', 'jump', 'land', 'sit', 'rustle', 'step', 'sprintStep', 'woodBump', 'ballTap', 'coverHit']);
const choose = list => list[Math.floor(Math.random() * list.length)];

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterVol = 0.9;
    this.musicVol = 0.5;
    this.sfxVol = 0.8;
    this.dim = 0;
    this.tide = 0;
    this.last = Object.create(null);
    this.lastSpatial = Object.create(null);
    this.voices = 0;
    try { this.muted = localStorage.getItem('lv_mute') === '1'; } catch {}
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (this.localMusic?.paused) this.localMusic.play().catch(() => {});
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    this.ctx = new Context();
    this.master = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.musicDuck = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.dimFilter = this.ctx.createBiquadFilter();
    this.dimFilter.type = 'lowpass';
    this.dimFilter.frequency.value = DIM_FILTER_HZ[this.dim];
    this.dimFilter.Q.value = 0.4;
    const sfxSoft = this.ctx.createBiquadFilter();
    sfxSoft.type = 'lowpass';
    sfxSoft.frequency.value = 8800;
    sfxSoft.Q.value = 0.5;
    this.stepBus = this.ctx.createGain();
    this.stepBus.gain.value = 1;
    const stepSoft = this.ctx.createBiquadFilter();
    stepSoft.type = 'lowpass';
    stepSoft.frequency.value = 1400;
    stepSoft.Q.value = 0.5;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 4;
    this.musicBus.connect(this.musicDuck).connect(this.dimFilter).connect(this.master);
    this.sfxBus.connect(sfxSoft).connect(this.master);
    this.stepBus.connect(stepSoft).connect(this.sfxBus);
    this.master.connect(limiter).connect(this.ctx.destination);
    this.setVolumes(this.masterVol, this.musicVol, this.sfxVol);
    this.ctx.resume().catch(() => {});
    const bytes = Uint8Array.from(atob(__LV_EFFECTS_B64__), c => c.charCodeAt(0));
    this.effectsReady = this.ctx.decodeAudioData(bytes.buffer).then(buffer => {
      this.effects = buffer;
      this.startGlide();
    }).catch(error => console.warn('Beaconfall audio effects could not be decoded', error));
    if (this.mode) this.selectTrack();
  }

  setVolumes(master, music, sfx) {
    this.masterVol = master; this.musicVol = music; this.sfxVol = sfx;
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : master;
    this.musicBus.gain.value = music * 0.62;
    this.sfxBus.gain.value = sfx * 0.66;
    if (this.localMusic) this.localMusic.volume = this.muted ? 0 : master * music * 0.62 * this.localMusicGain;
  }

  toggleMute() {
    this.muted = !this.muted;
    try { localStorage.setItem('lv_mute', this.muted ? '1' : '0'); } catch {}
    this.setVolumes(this.masterVol, this.musicVol, this.sfxVol);
    return this.muted;
  }

  setMusic(mode, intensity = 0, { tide = 0, settle = 0 } = {}) {
    this.mode = mode;
    this.tide = tide;
    if (!this.ctx) return;
    const track = musicTrackFor(mode, tide);
    const now = performance.now();
    if (track !== this.desiredTrack) {
      this.desiredTrack = track;
      this.trackDesiredAt = now;
    }
    if (settle && this.trackName && now - this.trackDesiredAt < settle) return;
    this.selectTrack(track);
  }

  selectTrack(track = musicTrackFor(this.mode, this.tide)) {
    if (this.trackRequest?.track === track || (this.failedTrack === track && performance.now() < this.musicRetryAt)) return;
    const failures = this.failedTrack === track ? this.musicFailures : 0;
    this.failedTrack = null;
    this.trackRequest?.controller.abort();
    this.trackRequest = null;
    if (this.trackName === track) return;

    const { gain: trackGain, start } = MUSIC_PLAYBACK[track] || { gain: 1, start: 0 };
    const url = MUSIC_DIR + track + '.mp3';
    if (location.protocol === 'file:') {
      this.localMusic?.pause();
      const media = new window.Audio(url);
      this.localMusic = media;
      this.localMusicGain = trackGain;
      media.loop = !start;
      if (start) {
        media.addEventListener('loadedmetadata', () => { media.currentTime = start; }, { once: true });
        media.addEventListener('ended', () => {
          if (this.localMusic !== media) return;
          media.currentTime = start;
          media.play().catch(() => {});
        });
      }
      this.setVolumes(this.masterVol, this.musicVol, this.sfxVol);
      media.play().catch(() => {});
      this.trackName = track;
      return;
    }

    const controller = new AbortController();
    const request = { track, controller };
    this.trackRequest = request;
    fetch(url, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    }).then(bytes => {
      if (!controller.signal.aborted) return this.ctx.decodeAudioData(bytes);
    }).then(buffer => {
      if (this.trackRequest !== request) return;
      const t = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = Math.min(start, buffer.duration / 2);
      source.connect(gain).connect(this.musicBus);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(trackGain, t + 0.85);
      source.start(t, source.loopStart);
      if (this.music) {
        const old = this.music;
        holdGain(old.gain.gain, t);
        old.gain.gain.linearRampToValueAtTime(0, t + 0.85);
        old.source.stop(t + 0.88);
      }
      this.music = { source, gain };
      this.trackName = track;
      this.musicFailures = 0;
      this.trackRequest = null;
    }).catch(error => {
      if (this.trackRequest !== request) return;
      this.trackRequest = null;
      this.failedTrack = track;
      this.musicFailures = failures + 1;
      this.musicRetryAt = performance.now() + (failures ? 30000 : 3000);
      if (!failures) console.warn(`Beaconfall music track ${track} could not be played`, error);
    });
  }

  setDim(value) {
    const dim = Math.max(0, Math.min(3, value | 0));
    if (dim === this.dim) return;
    this.dim = dim;
    this.dimFilter?.frequency.setTargetAtTime(DIM_FILTER_HZ[dim], this.ctx.currentTime, 0.45);
  }

  setGlide(active) {
    if (this.glideActive === active) return;
    this.glideActive = active;
    if (active) this.startGlide();
    else if (this.glide) {
      const { source, gain } = this.glide;
      const time = this.ctx.currentTime;
      holdGain(gain.gain, time);
      gain.gain.linearRampToValueAtTime(0, time + 0.15);
      source.stop(time + 0.17);
      this.glide = null;
    }
  }

  startGlide() {
    if (!this.glideActive || !this.effects || this.glide) return;
    const [start, length] = clips.windLoop;
    const time = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = this.effects;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = start + length;
    source.connect(gain).connect(this.stepBus || this.sfxBus);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.14, time + 0.28);
    source.start(time, start);
    this.glide = { source, gain };
  }

  playClip(name, volume, rate = 1, pan = null, warning = false, { maxDur = 0, soft = false } = {}) {
    if (!this.ctx || this.muted || this.sfxVol <= 0) return;
    if (!this.effects) {
      const requestedAt = performance.now();
      this.effectsReady?.then(() => {
        if (this.effects && performance.now() - requestedAt < 230) this.playClip(name, volume, rate, pan, warning, { maxDur, soft });
      });
      return;
    }
    const limit = SFX_LIMIT + (warning ? WARNING_VOICES : 0);
    if (this.ctx.state !== 'running' || this.voices >= limit) return;
    const clip = clips[name];
    if (!clip) return;
    const now = this.ctx.currentTime;
    const [start, rawLength] = clip;
    const length = maxDur > 0 ? Math.min(rawLength, maxDur) : rawLength;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const safeRate = Math.max(0.94, Math.min(1.06, rate || 1));
    const playDur = Math.max(0.025, length / safeRate);
    const fadeIn = Math.min(soft ? 0.018 : 0.012, playDur * 0.25);
    const fadeOut = Math.min(soft ? 0.055 : 0.026, playDur * 0.42);
    const normVol = Math.max(0.001, volume * (CLIP_GAIN[name] ?? 1));
    source.buffer = this.effects;
    source.playbackRate.value = safeRate;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(normVol, now + fadeIn);
    gain.gain.setValueAtTime(normVol, now + Math.max(fadeIn, playDur - fadeOut));
    gain.gain.linearRampToValueAtTime(0.0001, now + playDur);
    const dest = soft && this.stepBus ? this.stepBus : this.sfxBus;
    const stereo = pan === null ? null : this.ctx.createStereoPanner?.();
    source.connect(gain);
    if (stereo) {
      stereo.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(stereo).connect(dest);
    } else gain.connect(dest);
    this.voices++;
    source.onended = () => { this.voices--; source.disconnect(); gain.disconnect(); stereo?.disconnect(); };
    source.start(now, start, length);
  }

  contact(surface, strength = 0.7, hoof = false) {
    if (!this.ctx || this.muted || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const minGap = strength > 0.85 ? 0.19 : 0.25;
    if (now - (this.last._contact ?? -Infinity) < minGap) return;
    this.last._contact = now;
    const variants = FOOTSTEPS[hoof ? 'hoof' : surface] || FOOTSTEPS.grass;
    const surfaceGain = !hoof && surface === 'stone' ? 0.45 : 1;
    const vol = Math.max(0.05, Math.min(0.16, strength * 0.14)) * surfaceGain;
    this.playClip(choose(variants), vol, 0.96 + Math.random() * 0.08, null, false, { maxDur: 0.13, soft: true });
  }

  castAccent(theme) {
    const variants = CAST_ACCENTS[theme] || CAST_ACCENTS.arcane;
    this.playClip(choose(variants), 0.13, 1, null, false, { maxDur: 0.42 });
  }

  sfx(name, strength = 1, pan = null) {
    const cue = SFX[name];
    if (!cue || !this.ctx || this.muted || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const last = pan === null ? this.last : this.lastSpatial;
    const interval = pan === null ? CUE_INTERVAL[name] : Math.max(0.1, CUE_INTERVAL[name] || 0);
    if (interval && now - (last[name] ?? -Infinity) < interval) return;
    last[name] = now;
    const [volume, ...variants] = cue;
    const isSoftMove = SOFT_CUES.has(name);
    const warning = WARNING_CUES.has(name);
    if (warning && this.musicDuck && this.sfxVol >= 0.15) {
      const gain = this.musicDuck.gain;
      holdGain(gain, now);
      gain.setTargetAtTime(0.83, now, 0.028);
      gain.setTargetAtTime(1, now + 0.20, 0.18);
    }
    this.playClip(choose(variants), volume * Math.max(0.01, Math.min(strength, 1.2)), 1, pan, warning, isSoftMove ? { maxDur: 0.16, soft: true } : {});
  }
}
