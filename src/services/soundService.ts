import { NativeModules, Platform, Vibration } from 'react-native';
import type { SystemSoundType } from '../core/engine/types';

export interface SystemFeedbackOptions {
  soundEnabled?: boolean;
  hapticsEnabled?: boolean;
}

/**
 * Light selection haptic feedback for carousels, tabs, and interactive controls.
 * Uses React Native's built-in Vibration API so zero external native modules are required.
 */
export function triggerSelectionHaptic(hapticsEnabled: boolean = true): void {
  if (!hapticsEnabled || Platform.OS === 'web') return;
  try {
    Vibration.vibrate(12);
  } catch {
    // Ignore if device doesn't support vibration
  }
}

function resolveFeedbackFlags(
  soundEnabledOrOptions: boolean | SystemFeedbackOptions
): { playSound: boolean; playHaptics: boolean } {
  if (typeof soundEnabledOrOptions === 'boolean') {
    return {
      playSound: soundEnabledOrOptions,
      playHaptics: soundEnabledOrOptions,
    };
  }
  return {
    playSound: soundEnabledOrOptions.soundEnabled !== false,
    playHaptics: soundEnabledOrOptions.hapticsEnabled !== false,
  };
}

/**
 * Sound & Haptics Service (Section 6.9 & 15)
 * Uses native Android ToneGenerator + Vibration on Android APK,
 * and Web Audio API synthesizer on Web, requiring zero external audio files
 * and strictly respecting independent sound & haptic preferences.
 */
export function playSystemFeedback(
  type: SystemSoundType,
  soundEnabledOrOptions: boolean | SystemFeedbackOptions
): void {
  const { playSound, playHaptics } = resolveFeedbackFlags(soundEnabledOrOptions);
  if (!playSound && !playHaptics) return;

  // Trigger native haptics & RPG tone on mobile devices
  if (Platform.OS !== 'web') {
    if (playHaptics) {
      try {
        if (type === 'levelUp' || type === 'rankUp') {
          Vibration.vibrate([0, 50, 70, 110]);
        } else if (type === 'systemInit') {
          Vibration.vibrate([0, 35, 55, 75]);
        } else if (type === 'penalty') {
          Vibration.vibrate([0, 80, 60, 80]);
        } else if (type === 'warning') {
          Vibration.vibrate([0, 40, 50, 40]);
        } else if (type !== 'none') {
          Vibration.vibrate(25);
        }
      } catch {
        // Ignore if device doesn't support vibration
      }
    }

    if (playSound && type !== 'none') {
      try {
        const nativeMod = NativeModules?.AwakenedNative;
        if (nativeMod && typeof nativeMod.playTone === 'function') {
          nativeMod.playTone(type);
        }
      } catch {
        // Ignore if native tone module is unavailable
      }
    }
  }

  // Synthesize RPG System chime on Web / WebView
  if (playSound && type !== 'none' && typeof window !== 'undefined') {
    const AudioCtx =
      (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
        .AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const notes =
        type === 'xp'
          ? [523.25, 659.25]
          : type === 'quest'
          ? [523.25, 659.25, 783.99]
          : type === 'levelUp'
          ? [440, 554.37, 659.25, 880]
          : type === 'rankUp'
          ? [392, 523.25, 659.25, 783.99, 1046.5]
          : type === 'systemInit'
          ? [392, 587.33, 783.99, 1046.5]
          : type === 'warning'
          ? [659.25, 523.25, 659.25]
          : type === 'penalty'
          ? [329.63, 261.63]
          : [783.99, 659.25, 783.99];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.08;
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.23);
      });
    } catch {
      // AudioContext blocked or unavailable
    }
  }
}
