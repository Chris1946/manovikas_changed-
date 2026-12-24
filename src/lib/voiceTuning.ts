import profiles from './voiceProfiles.json';
function clamp(x: number, min: number, max: number, fallback: number) {
  return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : fallback;
}
// These are conservative relative controls. Neither synthesizer accepts a target F0 in Hz.
export function tuning(
  speaker: string,
  pace: number,
  adjustment: number,
  speed: number,
) {
  const p = profiles[speaker === 'arjun' ? 'arjun' : 'meera'];
  const centre = Math.sqrt(profiles.meera.pitchHz * profiles.arjun.pitchHz);
  const pitch = clamp(
    Math.pow(p.pitchHz / centre, 0.35) * adjustment,
    0.78,
    1.24,
    1,
  );
  const rate = clamp(speed * clamp(pace, 0.85, 1.1, 1), 0.62, 1.18, 0.9);
  return {
    rate,
    pitch,
    enginePitch: Math.round(50 + 85 * (pitch - 1)),
    wpm: Math.round(
      (clamp(135 + (p.wpm - 95) * 0.45, 125, 145, 135) * rate) / 0.9,
    ),
    gap: Math.round(clamp(p.pauseMs / 160, 1, 3, 2)),
    rms: 10 ** (p.rmsDb / 20),
  };
}
export function level(samples: Float32Array, target: number) {
  let peak = 0,
    total = 0;
  for (const x of samples) {
    peak = Math.max(peak, Math.abs(x));
    total += x * x;
  }
  if (!Number.isFinite(total) || peak < 0.0001)
    throw Error('Silent or invalid synthesis');
  const gain = Math.min(
    0.88 / peak,
    1.8,
    target / Math.sqrt(total / samples.length),
  );
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}
