import type { NotificationSoundPreset } from '../../shared/types';

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new Ctor();
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playNotificationSound(
  preset: NotificationSoundPreset | undefined
): void {
  if (!preset || preset === 'default' || preset === 'none') {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  if (preset === 'chime') {
    scheduleTone(ctx, 659.25, 0, 0.22, 0.09, 'sine');
    scheduleTone(ctx, 880, 0.09, 0.28, 0.08, 'sine');
    return;
  }

  if (preset === 'pop') {
    scheduleTone(ctx, 523.25, 0, 0.09, 0.1, 'triangle');
    scheduleTone(ctx, 783.99, 0.045, 0.11, 0.08, 'triangle');
    return;
  }

  if (preset === 'bell') {
    scheduleTone(ctx, 1046.5, 0, 0.34, 0.075, 'sine');
    scheduleTone(ctx, 1567.98, 0.01, 0.26, 0.035, 'sine');
  }
}
