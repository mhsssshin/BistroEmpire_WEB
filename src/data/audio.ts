// Generative BGM moods per venue (PRD v1.1 §5.4 G17): key root (MIDI note), tempo (BPM), scale (semitones). Rush
// raises the tempo by rushTempoMult. Volumes are relative to the master gain. All tune.
import type { VenueId } from './types';

export interface Mood { root: number; bpm: number; scale: readonly number[] }

const MAJOR_PENTA = [0, 2, 4, 7, 9] as const;
const MINOR_PENTA = [0, 3, 5, 7, 10] as const;

export const MOODS: Record<VenueId, Mood> = {
  'street-cart': { root: 60, bpm: 104, scale: MAJOR_PENTA },     // C major, sunny
  'corner-diner': { root: 62, bpm: 112, scale: MAJOR_PENTA },    // D, retro diner
  'night-market': { root: 57, bpm: 96, scale: MINOR_PENTA },     // A minor, evening
  'harbor-sushi': { root: 65, bpm: 88, scale: MAJOR_PENTA },     // F, calm
  'skyline-bistro': { root: 58, bpm: 92, scale: MINOR_PENTA },   // Bb minor, jazzy
};

export const audioTuning = {
  masterVolume: 0.6,
  bgmVolume: 0.16,
  sfxVolume: 0.5,
  rushTempoMult: 1.18,
  /** Simultaneous SFX voices; extra requests are dropped (no node pile-up during a rush). */
  maxVoices: 24,
  /** Coin pitch climbs one scale step per coin within this window, up to coinMaxSteps (PRD §5.1). */
  coinWindowSec: 1.2,
  coinMaxSteps: 10,
  /** BGM scheduler lookahead. */
  lookaheadSec: 0.25,
} as const;
