#!/bin/bash
# Vuelve a generar pruebas/replicas/claude-fiel.js a partir de pruebas/fiel/claude.jsx.
# Solo hace falta si cambias claude.jsx. Baja el código fuente de ProseMirror y TipTap de GitHub
# (el editor que usa Claude) y lo junta con React usando el esbuild que ya trae la sesión.
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
F="${FUENTES:-/home/claude/fuentes}"
mkdir -p "$F"; cd "$F"
for r in model state view transform keymap commands history schema-list; do [ -d prosemirror-$r ] || git clone -q --depth 1 https://github.com/ProseMirror/prosemirror-$r; done
for r in orderedmap rope-sequence w3c-keyname; do [ -d $r ] || git clone -q --depth 1 https://github.com/marijnh/$r; done
if [ ! -d tiptap ]; then git clone -q --depth 1 --filter=blob:none --sparse https://github.com/ueberdosis/tiptap; (cd tiptap && git sparse-checkout set packages/core packages/pm packages/extension-document packages/extension-paragraph packages/extension-text packages/extension-hard-break packages/extensions); fi
N="${NPM_TOOLS:-/opt/npm-tools/node_modules}"
A=()
for r in model state view transform keymap commands history schema-list; do A+=("--alias:prosemirror-$r=$F/prosemirror-$r/src/index.ts"); A+=("--alias:@tiptap/pm/$r=$F/tiptap/packages/pm/$r/index.ts"); done
for r in prosemirror-schema-list prosemirror-keymap prosemirror-commands prosemirror-history; do [ -f $F/$r/src/index.ts ] || { f=$(ls $F/$r/src/*.ts | head -1); for i in "${!A[@]}"; do A[$i]="${A[$i]/$F\/$r\/src\/index.ts/$f}"; done; }; done
NODE_PATH="$N" "$N/esbuild/bin/esbuild" "$AQUI/claude.jsx" --bundle --minify --ignore-annotations --format=iife --jsx=automatic --charset=utf8 --legal-comments=none \
  --define:process.env.NODE_ENV='"production"' "${A[@]}" \
  --alias:orderedmap=$F/orderedmap/index.js --alias:rope-sequence=$F/rope-sequence/index.js --alias:w3c-keyname=$F/w3c-keyname/index.js \
  --alias:@tiptap/core=$F/tiptap/packages/core/src/index.ts --alias:@tiptap/extension-document=$F/tiptap/packages/extension-document/src/index.ts \
  --alias:@tiptap/extension-paragraph=$F/tiptap/packages/extension-paragraph/src/index.ts --alias:@tiptap/extension-text=$F/tiptap/packages/extension-text/src/index.ts \
  --alias:@tiptap/extension-hard-break=$F/tiptap/packages/extension-hard-break/src/index.ts --alias:@tiptap/placeholder=$F/tiptap/packages/extensions/src/placeholder/index.ts \
  --alias:@tiptap/undo-redo=$F/tiptap/packages/extensions/src/undo-redo/index.ts \
  --outfile="$AQUI/../replicas/claude-fiel.js"
