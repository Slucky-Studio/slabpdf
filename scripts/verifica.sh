#!/bin/bash
# Prove sul sito pubblicato: verifica.sh chromium|webkit url. Tiene d'occhio memoria e chiusure del browser.
m=$1 u=$2 no=0
(while sleep 4; do echo "$(free -m | awk '/Mem/{print $7}') MB liberi, $(date +%T), $(ps -eo rss,comm --sort=-rss | sed -n 2,4p | awk '{printf "%s %dMB  ", $2, $1/1024}')"; done > memoria.txt) & spia=$!
for p in collaudo nuovo-doc tanti; do node scripts/$p.mjs $m $u >> esito.txt 2>&1 || no=1; done
[ $m = chromium ] && { node scripts/gesti.mjs $u >> esito.txt 2>&1 || no=1; }
kill $spia
{ echo "MEMORIA al minimo: $(sort -n memoria.txt | head -1)"; sudo dmesg | grep -iE "segfault|oom|killed|trap" | tail -4; } >> esito.txt
cat esito.txt; t=""; while read -r r; do t="$t || $r"; done < esito.txt; echo "::notice title=$m::$t"; exit $no
