// Small Web Audio piano-like synth. The AudioContext clock is the timing reference for playback.
let ctx: AudioContext | null = null;
export function audio(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Schedule one note at AudioContext time `at` (s) for `dur` (s). Returns a stopper. */
export function playNote(midi: number, at: number, dur: number, gain = 0.18): () => void {
  const c = audio(), t0 = Math.max(at, c.currentTime);
  const out = c.createGain();
  out.gain.setValueAtTime(0, t0);
  out.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  out.gain.exponentialRampToValueAtTime(gain * 0.45, t0 + 0.25);
  const end = t0 + Math.max(dur, 0.08);
  out.gain.setTargetAtTime(0.0001, end, 0.08);
  out.connect(c.destination);
  const oscs = [1, 2, 3].map((h, i) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = i === 0 ? "triangle" : "sine";
    o.frequency.value = freq(midi) * h;
    g.gain.value = [1, 0.35, 0.12][i]!;
    o.connect(g).connect(out);
    o.start(t0); o.stop(end + 0.6);
    return o;
  });
  return () => { try { const n = c.currentTime; out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0.0001, n, 0.03); oscs.forEach((o) => o.stop(n + 0.2)); } catch { /* already stopped */ } };
}
