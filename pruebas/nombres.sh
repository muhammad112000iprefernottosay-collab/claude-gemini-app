#!/bin/bash
# Busca nombres que no existen en el código de la extensión (variables mal escritas o borradas).
# Uso: bash pruebas/nombres.sh      Termina con «FAILS: 0»
cd "$(dirname "$0")/.."; T="${NPM_TOOLS:-/opt/npm-tools/node_modules}/typescript/bin/tsc"; D=$(mktemp -d)
printf 'declare const chrome: any; declare function importScripts(...a: string[]): void; declare const module: any;\n' > $D/chrome.d.ts
echo '(() => { const a = 1; noExiste(a); })();' > $D/mal.js
mal=0
mira() { node "$T" --allowJs --checkJs --noEmit --target es2023 --lib es2023,dom,dom.iterable --skipLibCheck --strict false $D/chrome.d.ts "$@" 2>&1 | grep -E 'TS(2304|2552|2448|2451|18004|5[0-9]{3}|6[0-9]{3})'; }
[ "$(mira $D/mal.js | wc -l)" = 1 ] || { echo "FAIL el buscador no funciona: no ha visto un error puesto a propósito"; mira $D/mal.js; mal=1; }
for g in "shared sincro hondo limpieza piezas modelos ias planes usar info plugins content" "shared sincro background" "shared recargar"; do
  r=$(mira $(for x in $g; do echo extension/$x.js; done)); [ -n "$r" ] && { echo "$r"; mal=$((mal + $(echo "$r" | wc -l))); }
done
rm -rf $D; echo "FAILS: $mal"; [ $mal = 0 ]
