#!/usr/bin/env bash
# Measures homr on a small shared machine (2 cores). Run via: gh codespace ssh -c NAME -- bash -s < this file
set -u
echo "cores: $(nproc)  mem: $(free -m | awk '/Mem:/{print $2" MB"}')"
cd /tmp && mkdir -p lat && cd lat
python3 -m venv v >/dev/null 2>&1 && . v/bin/activate
pip -q install homr pymupdf 2>&1 | tail -1
B=https://www.mutopiaproject.org/ftp/ChopinFF/O9/chopin_nocturne_op9_n2/chopin_nocturne_op9_n2-a4.pdf
curl -sL -A 'Mozilla/5.0' -o n.pdf "$B"
python3 - <<'PY'
import pymupdf
pymupdf.open("n.pdf")[0].get_pixmap(dpi=300).save("page.png")
PY
for i in 1 2; do
  echo "--- homr run $i"
  /usr/bin/time -v homr page.png 2>&1 | grep -E "Elapsed|Maximum resident|Exit status" 
done
ls -la *.musicxml 2>/dev/null | head -2
