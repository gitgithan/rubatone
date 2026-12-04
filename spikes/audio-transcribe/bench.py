"""Spike (stretch R7): can we transcribe a piano recording well enough to compare it with the score?

Renders our public-domain MIDI to audio with FluidSynth (synthetic but exact ground truth),
then transcribes with Spotify basic-pitch (Apache 2.0) and scores with mir_eval.
Usage: nohup timeout 1500 modal run spikes/audio-transcribe/bench.py > logs/audio-bench.log 2>&1 &
"""

from __future__ import annotations

import json
import subprocess
import tempfile
import time
from pathlib import Path

import modal

app = modal.App("audio-bench")
img = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("fluidsynth", "fluid-soundfont-gm", "ffmpeg")
    .pip_install("basic-pitch[onnx]", "mir_eval", "pretty_midi", "numpy<2")
)


def notes_of(pm):
    import numpy as np

    ns = [n for i in pm.instruments for n in i.notes]
    iv = np.array([[n.start, n.end] for n in ns]) if ns else np.zeros((0, 2))
    hz = np.array([440.0 * 2 ** ((n.pitch - 69) / 12) for n in ns])
    return iv, hz


@app.function(image=img, cpu=4, memory=8192, timeout=1200)
def run(name: str, midi: bytes) -> dict:
    import mir_eval
    import pretty_midi
    from basic_pitch import ICASSP_2022_MODEL_PATH
    from basic_pitch.inference import predict

    d = Path(tempfile.mkdtemp())
    (d / "gt.mid").write_bytes(midi)
    sf = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
    subprocess.run(["fluidsynth", "-ni", "-F", str(d / "a.wav"), "-r", "22050", sf, str(d / "gt.mid")], check=True, capture_output=True)
    t0 = time.time()
    _, pm_pred, _ = predict(str(d / "a.wav"), ICASSP_2022_MODEL_PATH)
    secs = time.time() - t0
    gt = pretty_midi.PrettyMIDI(str(d / "gt.mid"))
    ri, rp = notes_of(gt)
    ei, ep = notes_of(pm_pred)
    p, r, f, _ = mir_eval.transcription.precision_recall_f1_overlap(ri, rp, ei, ep, offset_ratio=None, onset_tolerance=0.05)
    return {"piece": name, "seconds": round(secs, 1), "audio_seconds": round(gt.get_end_time(), 1),
            "gt_notes": len(rp), "pred_notes": len(ep), "onset_pitch_f1_50ms": round(f, 3), "precision": round(p, 3), "recall": round(r, 3)}


@app.local_entrypoint()
def main():
    data = Path(__file__).parent.parent / "omr-bench/data"
    pieces = ["bach_minuet_anh118", "burgmuller_arabesque_op100", "chopin_prelude_op28_4"]
    hs = [(p, run.spawn(p, (data / f"{p}.mid").read_bytes())) for p in pieces]
    res = []
    for p, h in hs:
        try:
            res.append(h.get())
        except Exception as e:
            res.append({"piece": p, "error": repr(e)[:500]})
        print(json.dumps(res[-1]))
    (Path(__file__).parent / "summary.json").write_text(json.dumps(res, indent=1))
