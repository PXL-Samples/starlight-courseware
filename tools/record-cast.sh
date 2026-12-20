#!/bin/bash
# Records a terminal session as an asciicast (asciinema's format) with util-linux `script`, so no
# extra software is needed: run it on Linux or in WSL.
#
#   bash tools/record-cast.sh commands.txt public/casts/lab.cast
#
# The first file lists the commands, one per line. They are typed into a clean bash (prompt "$ ",
# no profile, no user or host name in the prompt) at a human pace, and the output is recorded as it
# happens. To record your own session instead, run asciinema itself: asciinema rec file.cast
set -euo pipefail
cmds=$1 out=$2 cols=${COLS:-90} rows=${ROWS:-22}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

type_line() {
	local s=$1 i
	for ((i = 0; i < ${#s}; i++)); do
		printf '%s' "${s:i:1}"
		sleep 0.05
	done
	sleep 0.5
	printf '\n'
	sleep 1.8
}

{
	sleep 1
	while IFS= read -r line || [[ -n $line ]]; do
		[[ -z $line || $line == \#* ]] && continue
		type_line "$line"
	done < "$cmds"
	sleep 1.5
	printf 'exit\n'
} | script -q --echo always --log-timing "$tmp/timing" --log-out "$tmp/out" \
	-c "stty cols $cols rows $rows; exec env -i HOME=/tmp LANG=C.UTF-8 TERM=xterm-256color PS1='\$ ' bash --norc --noprofile -i" >/dev/null

python3 - "$tmp/timing" "$tmp/out" "$out" "$cols" "$rows" <<'PY'
import json, sys, time
timing, log, out, cols, rows = sys.argv[1:]
data = open(log, 'rb').read()
data = data[data.index(b'\n') + 1:]  # the first line is script's own header
events, t, pos = [], 0.0, 0
for line in open(timing):
    delay, n = line.split()
    t += float(delay)
    chunk = data[pos:pos + int(n)]
    pos += int(n)
    events.append([round(t, 3), 'o', chunk.decode('utf-8', 'replace')])
# Drop the closing "exit" and what follows it.
for i in range(len(events) - 1, -1, -1):
    if 'exit' in ''.join(e[2] for e in events[i:]):
        events = events[:i]
        break
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write(json.dumps({'version': 2, 'width': int(cols), 'height': int(rows), 'timestamp': int(time.time()), 'env': {'TERM': 'xterm-256color'}}) + '\n')
    for e in events:
        f.write(json.dumps(e, ensure_ascii=False) + '\n')
print(f'{out}: {len(events)} events, {events[-1][0] if events else 0:.1f} s')
PY
