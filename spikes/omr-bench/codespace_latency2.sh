cd /tmp/lat && . v/bin/activate
python3 - <<'PY'
import resource, subprocess, time
for i in (1, 2):
    t = time.time()
    r = subprocess.run(["homr", "page.png"], capture_output=True, text=True)
    peak = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024
    print(f"run {i}: {time.time()-t:.1f}s  exit {r.returncode}  peak RSS so far {peak:.0f} MB")
    if r.returncode: print((r.stdout + r.stderr)[-400:])
PY
ls -la *.musicxml 2>/dev/null | head -2
