// Sampled piano (Salamander Grand Piano, CC BY 3.0, see public/samples/piano/ATTRIBUTION.md).
// The nearest sample is pitch-shifted; until samples load, a soft synth stands in.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

const NAMES = ["C", "Ds", "Fs", "A"];
const STEPS = [0, 3, 6, 9];
const SAMPLES: { midi: number; file: string }[] = [{ midi: 21, file: "A0" }];
for (let oct = 1; oct <= 7; oct++) NAMES.forEach((n, i) => SAMPLES.push({ midi: 12 * (oct + 1) + STEPS[i]!, file: `${n}${oct}` }));
SAMPLES.push({ midi: 108, file: "C8" });

const buffers = new Map<number, AudioBuffer>();
let loading: Promise<void> | null = null;

/** Start loading the piano samples (about 2 MB). Safe to call many times. */
export function loadPiano(): Promise<void> {
  loading ??= Promise.all(SAMPLES.map(async (s) => {
    const r = await fetch(`/samples/piano/${s.file}.mp3`);
    if (!r.ok) throw new Error(`sample ${s.file}: HTTP ${r.status}`);
    buffers.set(s.midi, await audio().decodeAudioData(await r.arrayBuffer()));
  })).then(() => undefined).catch((e) => { loading = null; console.warn("Piano samples unavailable, using synth.", e); });
  return loading;
}
export const pianoReady = () => buffers.size === SAMPLES.length;

function nearest(midi: number): { midi: number; buf: AudioBuffer } | null {
  let best: number | null = null;
  for (const m of buffers.keys()) if (best === null || Math.abs(m - midi) < Math.abs(best - midi)) best = m;
  return best === null ? null : { midi: best, buf: buffers.get(best)! };
}

/** Schedule one note at AudioContext time `at` (s) for `dur` (s). Returns a stopper that releases the key. */
export function playNote(midi: number, at: number, dur: number, gain = 0.5): () => void {
  const c = audio(), t0 = Math.max(at, c.currentTime), end = t0 + Math.max(dur, 0.1);
  const out = c.createGain();
  out.connect(master!);
  const s = nearest(midi);
  if (s) {
    const src = c.createBufferSource();
    src.buffer = s.buf;
    src.playbackRate.value = 2 ** ((midi - s.midi) / 12);
    out.gain.setValueAtTime(gain, t0);
    out.gain.setTargetAtTime(0.0001, end, 0.12); // damper: release when the key is let go
    src.connect(out);
    src.start(t0);
    src.stop(end + 1.2);
    return () => { try { const n = c.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(out.gain.value, n); out.gain.setTargetAtTime(0.0001, n, 0.1); src.stop(n + 0.8); } catch { /* already stopped */ } };
  }
  // Fallback synth while samples load.
  const o = c.createOscillator();
  o.type = "triangle"; o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(gain * 0.4, t0 + 0.01); out.gain.setTargetAtTime(0.0001, end, 0.08);
  o.connect(out); o.start(t0); o.stop(end + 0.5);
  return () => { try { const n = c.currentTime; out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0.0001, n, 0.03); o.stop(n + 0.2); } catch { /* already stopped */ } };
}
