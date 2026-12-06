#!/bin/zsh
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# build.sh   builds the kit's folder for Blixild AI customers: one folder that holds the agent, opencode for both
# kinds of Mac, the sandbox and the tools, started with `zsh FOLDER/start` and installing nothing, for Apple silicon and
# Intel Macs. Built from the agent's own files in agent/ (one source); only NAME, profile.zsh, launch, start and install.sh are the kit's own
# (and names.zsh, which reads the names for the scripts here).
# The agent's name is written only in NAME: the folder, its own part
# (.NAME), the zip and the @TITLE@-style names in start, install.sh and the guide all come from it, through
# fallback-agent-env.zsh. Writes dist/TITLE-VERSION.zip and dist/install.sh (the one line that puts the folder on a
# Mac), with the version and the zip's SHA-256 written into it, and prints the kit's rules ID: the full check's passes
# for that ID go in fence-passed.shipped (check.sh --full).
# opencode comes from ~/Library/Caches/fallback-agent-kit, filled from its GitHub release when missing and refused
# unless each zip's SHA-256 is the one below (GitHub's record and opencode's own Homebrew tap agree on both). So does
# ripgrep, which opencode's search tools need and otherwise fetch from GitHub at a first start, so a person's first
# start asked to reach github.com with no reason to show (found 27 Nov 2026): the version opencode 1.14.33 fetches, its SHA-256s as the release's own .sha256 files give them (the Apple
# silicon rg is byte for byte the one opencode fetched itself).
set -eu
# --notarize: sign with the Developer ID, notarize and staple the app (a release; needs the keychain profile below).
notarize=0
[[ ${1:-} == --notarize ]] && notarize=1
NOTARY_PROFILE=${FALLBACK_AGENT_NOTARY_PROFILE:-folderhand-notary}
src=${0:A:h}
BLX=$src/agent
version=$(<"$src/VERSION")
source "$src/names.zsh" || exit 1   # the kit's names (AGENT_TITLE ...), exported
# The names into a kit file that has @TITLE@, @NAME@, @AI_NAME@ or @AI_SITE@ in it (start, install.sh, the guide, the
# app's Info.plist and program). The app's first-start page and bar (web/) keep theirs: the door fills them as it serves.
fill() { sed -e "s|@TITLE@|$AGENT_TITLE|g" -e "s|@NAME@|$AGENT_NAME|g" -e "s|@AI_NAME@|$AI_NAME|g" -e "s|@AI_SITE@|$AI_SITE|g" \
  -e "s|@TOPFILES@|${(j: :)${(@qq)top}}|g" -e "s|@PARTS@|${(j: :)parts}|g" "$@"; }
# The folder's own files at its top, the ones an update replaces and a rollback swaps back (install.sh, launch's
# rollback): named here only, written into the folder as agent/top-files and filled into install.sh.
top=(start "$AGENT_TITLE.cmd" "Getting started.html" "$AGENT_TITLE.app")
# The agent's own part, piece by piece (FOLDER/.NAME/...): what an update replaces and a rollback swaps, named here
# only, written as agent/parts and filled into install.sh. mxc: Windows' sandbox runner.
parts=(agent opencode mxc ocr licenses VERSION)   # ocr: the document command's reader
out=$src/dist
OPENCODE_VERSION=1.14.33
typeset -A ZIP SHA
ZIP=(arm64 opencode-darwin-arm64.zip x86_64 opencode-darwin-x64.zip)
SHA=(arm64 ae9142115ca1998941ce41ee379e502c13a7b4861c80fd5c1a70477a5f85dba3
     x86_64 56c252b0bd20a430e8b3d39e31763af717540d07a14963fb36421f3abdfe7f86)
cache="$HOME/Library/Caches/fallback-agent-kit/opencode-$OPENCODE_VERSION"   # the engine's name: kept across renames
RG_VERSION=15.1.0
typeset -A RG_ARCH RG_SHA
RG_ARCH=(arm64 aarch64 x86_64 x86_64)
RG_SHA=(arm64 378e973289176ca0c6054054ee7f631a065874a352bf43f0fa60ef079b6ba715
        x86_64 64811cb24e77cac3057d6c40b63ac9becf9082eedd54ca411b475b755d334882)
rgcache="$HOME/Library/Caches/fallback-agent-kit/ripgrep-$RG_VERSION"

fetch() {   # fetch FILE URL SUM [npm]: into the cache once; refused unless its SHA-256 is the pinned one (npm: an npm
            # package's SHA-512, in base64 as npm publishes it)
  local file=$1 url=$2 sum=$3 got
  if [[ ! -f $file ]]; then
    mkdir -p "${file:h}"
    curl -fsSL -o "$file.part" "$url"
    mv "$file.part" "$file"
  fi
  if [[ ${4:-} == npm ]]; then got=$(shasum -a 512 "$file" | cut -d' ' -f1 | xxd -r -p | base64)
  else got=$(shasum -a 256 "$file" | cut -d' ' -f1); fi
  [[ $got == $sum ]] || { print -u2 "build.sh: $file: checksum doesn't match"; exit 1; }
}
for arch in arm64 x86_64; do
  fetch "$cache/${ZIP[$arch]}" "https://github.com/anomalyco/opencode/releases/download/v$OPENCODE_VERSION/${ZIP[$arch]}" ${SHA[$arch]}
  [[ -x $cache/$arch/opencode ]] || unzip -q -o "$cache/${ZIP[$arch]}" opencode -d "$cache/$arch"
  rg=ripgrep-$RG_VERSION-${RG_ARCH[$arch]}-apple-darwin
  fetch "$rgcache/$rg.tar.gz" "https://github.com/BurntSushi/ripgrep/releases/download/$RG_VERSION/$rg.tar.gz" ${RG_SHA[$arch]}
  [[ -x $rgcache/$arch/rg ]] || { mkdir -p "$rgcache/$arch" && tar -xzf "$rgcache/$rg.tar.gz" -C "$rgcache/$arch" --strip-components 1; }
done

# Windows: opencode and ripgrep for both
# kinds of Windows computer, pinned the same way (GitHub's digests; ripgrep's own .sha256 files), and Microsoft's
# process isolation runner (wxc-exec.exe, MXC, MIT licence) from its npm package, refused unless the package's SHA-512
# is the one npm publishes. x64 is opencode's standard build (it needs a processor with AVX2, as its Mac build does).
typeset -A WZIP WSHA WRG WRG_SHA WMXC
WZIP=(windows-arm64 opencode-windows-arm64.zip windows-x64 opencode-windows-x64.zip)
WSHA=(windows-arm64 639d6d2a914b07b9961c238cf39c6378a35a2f41280103199f97bf2b6dddea0d
      windows-x64 d2173c38bb7be4a51da4495cc726e5733e4af9a19a45f1c376c409530b8981b0)
WRG=(windows-arm64 aarch64 windows-x64 x86_64)
WRG_SHA=(windows-arm64 00d931fb5237c9696ca49308818edb76d8eb6fc132761cb2a1bd616b2df02f8e
         windows-x64 124510b94b6baa3380d051fdf4650eaa80a302c876d611e9dba0b2e18d87493a)
WMXC=(windows-arm64 arm64 windows-x64 x64)
MXC_VERSION=1.1.0
MXC_SHA512=tSOPZ14ddCiXHc4hVNQp5Yi22HSQEfXh58Z4O/tLzERi+23rfRmMrJoxVK5jZYhlll68u4eF/UlQSaXWyUMj4w==
mxccache="$HOME/Library/Caches/fallback-agent-kit/mxc-$MXC_VERSION"
mxctgz=$mxccache/mxc-sdk-$MXC_VERSION.tgz
fetch "$mxctgz" "https://registry.npmjs.org/@microsoft/mxc-sdk/-/mxc-sdk-$MXC_VERSION.tgz" $MXC_SHA512 npm
for w in windows-arm64 windows-x64; do
  fetch "$cache/${WZIP[$w]}" "https://github.com/anomalyco/opencode/releases/download/v$OPENCODE_VERSION/${WZIP[$w]}" ${WSHA[$w]}
  [[ -f $cache/$w/opencode.exe ]] || unzip -q -o "$cache/${WZIP[$w]}" opencode.exe -d "$cache/$w"
  rg=ripgrep-$RG_VERSION-${WRG[$w]}-pc-windows-msvc
  fetch "$rgcache/$rg.zip" "https://github.com/BurntSushi/ripgrep/releases/download/$RG_VERSION/$rg.zip" ${WRG_SHA[$w]}
  [[ -f $rgcache/$w/rg.exe ]] || { mkdir -p "$rgcache/$w" && unzip -q -o -j "$rgcache/$rg.zip" "$rg/rg.exe" -d "$rgcache/$w"; }
  [[ -f $mxccache/$w/wxc-exec.exe ]] || { mkdir -p "$mxccache/$w" && tar -xzf "$mxctgz" -C "$mxccache/$w" --strip-components 3 "package/bin/${WMXC[$w]}/wxc-exec.exe"; }
done
[[ -f $mxccache/LICENSE.md ]] || tar -xzf "$mxctgz" -C "$mxccache" --strip-components 1 package/LICENSE.md

# The document command's reader (0.9.0 on Macs, 0.10.0 on Windows): Blixild's OCR converter as
# blixild.com serves it (blixild.com/ocr-pdf-to-word.html): its worker, ONNX Runtime's wasm, the small text models, the
# small layout model and the table model (5 Dec 2026), and its licences, each refused unless its SHA-256 is the
# one the website's ocr/assets-manifest.json records for it (website commit 3ae525a). From npm, pinned as the website's
# ocr/package-lock.json has them: pdf.js (a PDF's pages and their text) and @napi-rs/canvas (drawing a page, for both
# kinds of Mac and both kinds of Windows PC, the same version's builds). Laid out as ocr/assets (as blixild.com/assets/ocr/) and ocr/node_modules (as npm does, so pdf.js finds
# the canvas the way it looks for it).
OCR_SITE=https://blixild.com/assets/ocr
typeset -A OCR_SHA
OCR_SHA=(
  ocr-worker.js                   4f5d6d34a9ea5d6b6a7478df49174079775b02ea3869bb440ddda17d27a33722
  ort/ort-wasm-simd-threaded.mjs  30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3
  ort/ort-wasm-simd-threaded.wasm 4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d
  models/PP-OCRv6_small_det.tar   728ae70ba3583a0326841f70ed617581deb428ca37c9e2bdfad5c628fbcdbac0
  models/PP-OCRv6_small_rec.tar   f54a7da045bf84d2cfc50e96766e01967c4489a511145ac635b294909563b1b6
  models/PP-DocLayout-S.onnx      33688dbee1c23e34b81777e97cb428eb40f24b242c02b5f623484959e830aec8
  models/SLANet_plus.onnx         7790c0c13ce064782c9d22ebeb16b4da8216f83d3ba576da962c106ef58386da
  licenses/NOTICE.txt             136368572bc13b6d95ca3bbaa66fce34de045d104a84bdd9f60d3a6811823beb
  licenses/clipper-lib.txt        eb0006aa6b9f70c8237b727cacfc9cd1487aa739cad3bae1cda4f38031aa032b
  licenses/docx.txt               b5b2364c0c95a26b2a2399d7e706a61acac680be1d5b180b00592ee85830bffb
  licenses/fflate.txt             805f6cb28bb8b6d3a0badd83c93bccd9671fa01a3b4b92b7042b0743325ac243
  licenses/js-yaml.txt            a07bc24468b9654ce76a547d47a2db282d07733b715db4c73a98bd63961f9550
  licenses/onnxruntime-web.txt    a3608c84ea5089b00cb3317da37c26d145226db36d68eb628576c6f777e07b73
  licenses/opencv-js.txt          c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4
  licenses/paddleocr-js.txt       21301a5eb13257ae7cdd7a5e250f2b9cd5b7110ed6c4966f0817ea499d3d4b93
  licenses/pdfjs-dist.txt         0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594)
ocrcache="$HOME/Library/Caches/fallback-agent-kit/blixild-ocr-${OCR_SHA[ocr-worker.js][1,12]}"
for f in ${(k)OCR_SHA}; do fetch "$ocrcache/assets/$f" "$OCR_SITE/$f" ${OCR_SHA[$f]}; done
typeset -A NPM NPM_SHA512
NPM=(pdfjs-dist pdfjs-dist/-/pdfjs-dist-4.10.38.tgz
     @napi-rs/canvas @napi-rs/canvas/-/canvas-0.1.100.tgz
     @napi-rs/canvas-darwin-arm64 @napi-rs/canvas-darwin-arm64/-/canvas-darwin-arm64-0.1.100.tgz
     @napi-rs/canvas-darwin-x64 @napi-rs/canvas-darwin-x64/-/canvas-darwin-x64-0.1.100.tgz
     @napi-rs/canvas-win32-arm64-msvc @napi-rs/canvas-win32-arm64-msvc/-/canvas-win32-arm64-msvc-0.1.100.tgz
     @napi-rs/canvas-win32-x64-msvc @napi-rs/canvas-win32-x64-msvc/-/canvas-win32-x64-msvc-0.1.100.tgz)
NPM_SHA512=(pdfjs-dist /Y3fcFrXEAsMjJXeL9J8+ZG9U01LbuWaYypvDW2ycW1jL269L3js3DVBjDJ0Up9Np1uqDXsDrRihHANhZOlwdQ==
     @napi-rs/canvas xglYA6q3XO5P3BNJYxVZ1IV7DLVjp1Py6nwag88YntrS+3vKHyYcMqXVS4ZztJmwz2uGvz1FWhI/4LgbR5uQDA==
     @napi-rs/canvas-darwin-arm64 2PcswRaC7Ly645DGt88///zuFDhJxJYdKAs1uU3mfk1atYkXufgcgLfBpk6Tm12nCQBaNt1wpybuPZ4qOhTo8A==
     @napi-rs/canvas-darwin-x64 ePNZtj7pNIva/siZMg+HmbeozkIjqUIYdoymH8HaA3qK7LfzFN4WMBM8G6HQ9ZC+H3+Dnn5pqtiXpgLykaPOhw==
     @napi-rs/canvas-win32-arm64-msvc DZFFT1wIAg37LJw37yhMRFfjATd3vTQzjZ1Yki8u2vhO6Hi5VE6BVaGQ1aaDu7xb4iMErz+9EOwjpS7xcxFeBw==
     @napi-rs/canvas-win32-x64-msvc MyT1j3mHC2+Lu4pBi9mKyMJhtP6U7k7EldY7sj/uS5gJA65gTXt8MefJQXLJo5d/vZbuWmfxzkEUNc/urV3pHA==)
for pkg in ${(k)NPM}; do
  fetch "$ocrcache/npm/${NPM[$pkg]:t}" "https://registry.npmjs.org/${NPM[$pkg]}" ${NPM_SHA512[$pkg]} npm
  [[ -d $ocrcache/node_modules/$pkg ]] || { mkdir -p "$ocrcache/node_modules/$pkg" &&
    tar -xzf "$ocrcache/npm/${NPM[$pkg]:t}" -C "$ocrcache/node_modules/$pkg" --strip-components 1; }
done

stage=$(mktemp -d -t "$AGENT_NAME-build")
trap '[[ $stage == */$AGENT_NAME-build.* ]] && command rm -rf "$stage"' EXIT
F=$stage/$AGENT_TITLE
K=$F/$AGENT_PART
A=$K/agent
mkdir -p "$A/vendor" "$K/opencode/arm64" "$K/opencode/x86_64" "$K/opencode/windows-arm64" "$K/opencode/windows-x64" \
  "$K/mxc/windows-arm64" "$K/mxc/windows-x64" "$K/licenses" "$out"
cp "$BLX"/{fallback-agent.sh,fallback-agent-env.zsh,fallback-agent.sb,fallback-agent-net.js,fallback-agent-tools.js,fallback-agent-watch.js} "$A/"
cp "$BLX/fallback-agent-history.js" "$A/"   # the folder's history, for Undo (the door, launch and the watcher use it)
cp "$BLX"/{fallback-agent-image.js,fallback-agent-web.js,fallback-agent-document.js} "$A/"   # the agent's image, web and document commands (shims/ runs them)
cp "$BLX"/{fallback-agent-os.js,fallback-agent-names.js,service.env} "$A/"   # what the agent asks of the computer: Keychain or Credential Manager, dialogs, opening files (macOS or Windows)
cp "$BLX"/{fallback-agent-providers.js,providers.json} "$A/"   # the other AI providers: the catalog, and the module the filter and the tools read it with
cp "$BLX"/{opencode.json,opencode-quiet.zsh,opencode-fence-check.sh,agent-instructions.md,agent-instructions-mac.md,agent-instructions-windows.md} "$A/"
cp "$BLX"/{fallback-agent-restore.py,fallback-agent-task.py,fallback-agent-task-card.md} "$A/"   # where git is there
cp -R "$BLX/shims" "$A/"
cp -R "$BLX/vendor/agent-safehouse-0.13.1" "$A/vendor/"
cp -R "$BLX/vendor/blixild-ocr" "$A/vendor/"   # the converter's assembler, for the document command
cp "$src/profile.zsh" "$src/NAME" "$src/launch" "$A/"
# Windows: its launcher, runner, the quick check's probes and the chat (fallback-agent-os.js and -names.js above)
cp "$src/launch.js" "$BLX"/{fallback-agent-win.js,fallback-agent-win-check.js,fallback-agent-chat.js} "$A/"
fill "$src/install.sh" > "$A/install.sh"   # updates the folder from inside it later; version and checksum unused there
[[ -f $src/fence-passed.shipped ]] && cp "$src/fence-passed.shipped" "$A/"
fill "$src/start" > "$F/start"
fill "$src/start.cmd" > "$F/$AGENT_TITLE.cmd"   # Windows: double-click (its lines end in CR LF, as cmd wants)
cp -R "$src/web" "$A/web"   # the app's first-start page and bar, served by the door
# Folderhand's brand on its own pages (brand/): the logos, and one stylesheet with the two typefaces inside it (their Latin files), so a page
# needs nothing from outside the folder. The door serves them; the guide takes them in below.
cp "$src/brand/$AGENT_NAME-logo.svg" "$A/web/logo.svg"
cp "$src/brand/$AGENT_NAME-logo-light.svg" "$A/web/logo-dark.svg"
for fam file in "Bricolage Grotesque" bricolage-grotesque "Newsreader" newsreader; do
  woff=("$src/brand/fonts/$file-latin-"[0-9a-f]*.woff2)
  print -r -- "@font-face { font-family: '$fam'; font-weight: 400 800; font-display: swap; src: url(data:font/woff2;base64,$(base64 -i $woff[1])) format('woff2'); }"
done > "$A/web/brand.css"
print -rl -- $top > "$A/top-files"
print -rl -- $parts > "$A/parts"
# The app: TITLE.app in the folder. Its program is app/stub.c, compiled for both kinds of Mac, which finds the app's
# place (the original one under App Translocation) and runs app/app (Contents/Resources/app), which starts the launcher
# in app mode; its Info.plist, its icon (app/make-icon.py draws it when missing). Signed with the Developer ID where this
# Mac has one (with the hardened runtime notarization needs), ad hoc where it hasn't; notarized and stapled with
# --notarize (below), so macOS opens it on the first double-click of a folder that came as a download.
APP="$F/$AGENT_TITLE.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
clang -Os -mmacosx-version-min=13.0 -arch arm64 -arch x86_64 -framework CoreFoundation -o "$APP/Contents/MacOS/$AGENT_NAME" \
  "$src/app/stub.c" || { print -u2 "build.sh: the app's program didn't compile (clang, from the Command Line Tools)"; exit 1; }
fill "$src/app/app" > "$APP/Contents/Resources/app"
fill "$src/app/Info.plist" | sed "s|@VERSION@|$version|g" > "$APP/Contents/Info.plist"
[[ -s $src/app/icon.icns ]] || python3 -I "$src/app/make-icon.py" "$src/app/icon.icns" > /dev/null
cp "$src/app/icon.icns" "$APP/Contents/Resources/$AGENT_NAME.icns"
chmod +x "$APP/Contents/Resources/app"
sign_id=$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application: .*\)"$/\1/p' | head -1)
if (( notarize )) && [[ -z $sign_id ]]; then print -u2 "build.sh: --notarize needs a Developer ID Application certificate in the keychain"; exit 1; fi
if [[ -n $sign_id ]]; then
  codesign --force --options runtime $( (( notarize )) && print -- --timestamp || print -- --timestamp=none ) \
    --sign "$sign_id" "$APP" || { print -u2 "build.sh: the app couldn't be signed with $sign_id"; exit 1; }
else
  codesign --force --sign - "$APP" 2> /dev/null || { print -u2 "build.sh: the app couldn't be signed"; exit 1; }
fi
if (( notarize )); then
  # Apple's notary service checks the app and keeps a ticket for it; the ticket is stapled into the app, so a Mac
  # offline opens it too. The credentials come from the keychain profile (once on the builder's Mac:
  # xcrun notarytool store-credentials NOTARY_PROFILE --apple-id ... --team-id ...), never from the project.
  sub=$stage/notarize.zip
  ditto -c -k --keepParent "$APP" "$sub"
  xcrun notarytool submit "$sub" --keychain-profile "$NOTARY_PROFILE" --wait --timeout 30m | tee "$stage/notary.log" | sed 's/^/  notary: /'
  grep -q 'status: Accepted' "$stage/notary.log" || { print -u2 "build.sh: the notary service didn't accept the app (xcrun notarytool log ID --keychain-profile $NOTARY_PROFILE says why)"; exit 1; }
  xcrun stapler staple -q "$APP" && xcrun stapler validate -q "$APP" || { print -u2 "build.sh: the ticket couldn't be stapled to the app"; exit 1; }
fi
cp "$cache/arm64/opencode" "$K/opencode/arm64/"
cp "$cache/x86_64/opencode" "$K/opencode/x86_64/"
cp "$rgcache/arm64/rg" "$K/opencode/arm64/"     # beside opencode, so on the agent's PATH: found, never fetched
cp "$rgcache/x86_64/rg" "$K/opencode/x86_64/"
for w in windows-arm64 windows-x64; do
  cp "$cache/$w/opencode.exe" "$rgcache/$w/rg.exe" "$K/opencode/$w/"
  cp "$mxccache/$w/wxc-exec.exe" "$K/mxc/$w/"
done
cp "$mxccache/LICENSE.md" "$K/licenses/microsoft-mxc-LICENSE.txt"
cp "$rgcache/arm64/LICENSE-MIT" "$K/licenses/ripgrep-LICENSE-MIT.txt"
cp "$src/licenses/opencode-LICENSE.txt" "$K/licenses/opencode-LICENSE.txt"
cp "$BLX/vendor/agent-safehouse-0.13.1/LICENSE" "$K/licenses/agent-safehouse-LICENSE.txt"
cp "$src"/brand/fonts/OFL-*.txt "$K/licenses/"   # the typefaces inside its pages (SIL Open Font License)
# The document command's reader: the converter's files and the npm packages it runs with here, what each needs and no
# more (pdf.js's legacy build, for Bun as for Node; its character maps and standard fonts), the licences beside them.
mkdir -p "$K/ocr/node_modules/pdfjs-dist/legacy/build" "$K/ocr/node_modules/@napi-rs" "$K/licenses/blixild-ocr"
cp -R "$ocrcache/assets" "$K/ocr/"
command rm -r "$K/ocr/assets/licenses"
cp "$ocrcache/assets/licenses/"* "$K/licenses/blixild-ocr/"
pj=$ocrcache/node_modules/pdfjs-dist
cp "$pj/legacy/build/"{pdf.mjs,pdf.worker.mjs} "$K/ocr/node_modules/pdfjs-dist/legacy/build/"
cp -R "$pj/cmaps" "$pj/standard_fonts" "$pj/package.json" "$K/ocr/node_modules/pdfjs-dist/"
# Every @napi-rs package NPM names above (the canvas and its builds for each kind of Mac and Windows PC), from that list only.
cp -R "$ocrcache/node_modules/@napi-rs/"${^${(M)${(k)NPM}:#@napi-rs/*}#@napi-rs/} "$K/ocr/node_modules/@napi-rs/"
cp "$ocrcache/node_modules/@napi-rs/canvas/LICENSE" "$K/licenses/napi-rs-canvas-LICENSE.txt"
# ocr/code.txt: the reader's modules (JavaScript and package files, and ONNX Runtime's folder: its module reads its wasm
# from beside itself), which it copies where ocr/ can't be listed (Windows' sandbox; fallback-agent-document.js, code()).
# The models, character maps and fonts are data, read where they are.
( cd "$K/ocr" && find . -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.json' -o -path './assets/ort/*' \) -not -path './node_modules/pdfjs-dist/cmaps/*' \
    -not -path './node_modules/pdfjs-dist/standard_fonts/*' | sed 's|^\./||' | LC_ALL=C sort ) > "$K/ocr/code.txt"
print -r -- "$version" > "$K/VERSION"
chmod +x "$F/start" "$A/launch" "$A/"*.sh "$A/shims/"{git,node,document} "$K/opencode/"*/opencode "$K/opencode/"*/rg
BUN_BE_BUN=1 "$K/opencode/$(uname -m)/opencode" "$A/fallback-agent-tools.js" folder init "$F"   # AGENTS.md, sessions/
# The getting started guide (guide/index.html, its screenshots from guide/make.py, and since 0.6.0 some of the
# presentations' from decks/make.py, named ../decks/img/...) as one file at the folder's top, the pictures inside it, so
# it opens anywhere and travels with the folder.
fill "$src/guide/index.html" > "$stage/guide.html"
GUIDE=$src/guide WEB=$A/web PAGE=$stage/guide.html OUT="$F/Getting started.html" BUN_BE_BUN=1 "$K/opencode/$(uname -m)/opencode" -e '
  const fs = require("fs"), dir = process.env.GUIDE, web = process.env.WEB;
  try {
    const page = fs.readFileSync(process.env.PAGE, "utf8").replace(/src="((?:\.\.\/decks\/)?img\/[^"]+\.png)"/g, (m, f) =>
      `src="data:image/png;base64,${fs.readFileSync(dir + "/" + f).toString("base64")}"`)
      .replace(/src="(logo(-dark)?\.svg)"/g, (m, f) => `src="data:image/svg+xml;base64,${fs.readFileSync(web + "/" + f).toString("base64")}"`)
      .replace("<!-- brand -->", () => `<style>${fs.readFileSync(web + "/brand.css", "utf8")}</style>`);
    fs.writeFileSync(process.env.OUT, page);
  } catch (e) { console.error(String(e)); }'
# Without all its pictures (guide/make.py takes them from a folder built first), the folder is built without it, said
# here and failed by check.sh, which wants it there.
if [[ ! -s "$F/Getting started.html" ]]; then
  print -u2 "build.sh: built WITHOUT the getting started guide: a picture in guide/img is missing (guide/make.py)"
elif grep -q -e 'src="img/' -e 'src="../decks/' -e 'src="logo' -e '<!-- brand -->' "$F/Getting started.html"; then
  print -u2 "build.sh: the guide still points at img/, a logo or the brand: not built"; exit 1
fi

# Every name filled in, in the files built from templates (fallback-agent.sb's @NAME@ is filled at each start).
if grep -lE '@(TITLE|NAME|AI_NAME|AI_SITE|TOPFILES|PARTS)@' "$F/start" "$F/$AGENT_TITLE.cmd" "$A/install.sh" "$F/"*.html(N) "$APP/Contents/Resources/app" ||
   grep -lE '@[A-Z_]+@' "$APP/Contents/Info.plist"; then print -u2 "build.sh: the files above have a name left unfilled: not built"; exit 1; fi

# Nothing of this Mac's in the kit: not the builder's home folder, no private network hosts (programs left out).
if grep -rlIE -e "$HOME/" -e '100\.[0-9]+\.[0-9]+\.[0-9]+' "$F" | grep -v LICENSE; then
  print -u2 "build.sh: the files above name something of this Mac's: not built"; exit 1
fi

zip=$out/${AGENT_TITLE// /-}-$version.zip
rm -f "$zip"
# No extended attributes in the zip: a zip carries each as a ._NAME file, which a Mac folds back in but Windows shows as
# a stray file beside each real one (30 Nov 2026; macOS's com.apple.provenance can't even be cleared first). The app's
# signature is files of its own (Contents/_CodeSignature), so it stays.
(cd "$stage" && ditto -c -k --norsrc --noextattr --keepParent "$AGENT_TITLE" "$zip")
sum=$(shasum -a 256 "$zip" | cut -d' ' -f1)
fill "$src/install.sh" | sed -e "s/@VERSION@/$version/" -e "s/@ZIP@/${zip:t}/" -e "s/@ZIP_SHA256@/$sum/" > "$out/install.sh"
print "folder:    ${zip#$src/} ($(( $(stat -f %z "$zip") / 1024 / 1024 )) MB zipped, $(du -sm "$F" | cut -f1) MB unzipped, sha256 $sum)"
print "installer: ${out#$src/}/install.sh"
print "app:       $( (( notarize )) && print "notarized and stapled, signed by $sign_id" || { [[ -n $sign_id ]] && print "signed by $sign_id, NOT notarized (build.sh --notarize for a release)" || print "signed ad hoc, NOT notarized"; })"
print "rules ID:  $(PATH="$K/opencode/$(uname -m):$PATH" "$A/fallback-agent.sh" --rules-id)"
