#!/bin/zsh
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# @TITLE@'s one line, for the first person to set up a folder (anyone else just gets the folder, synced or
# as a zip, and starts it):   curl -fsSL BASE_URL/install.sh | zsh
# BASE_URL is the latest GitHub release, which carries this file and the zip it names (a release holds both).
# It downloads the @TITLE@ folder (a zip, refused unless its SHA-256 is the one build.sh wrote here), puts it
# inside the folder you are in (the folder you want help with: `cd` there first), and starts it: the first start asks
# the options and the key and runs the 20-second sandbox check. Run on a folder that
# already holds the agent, it replaces only the agent's own part (.@NAME@/agent, opencode, the start file, the
# guide Getting started.html) and keeps the files and the saved conversations; the part it replaced stays in
# .@NAME@/previous, so `zsh start rollback` brings it back. Nothing
# outside the folder is installed.
# @TITLE@ lives in the folder it works in, so the installer puts the @TITLE@ folder in the current folder, and
# refuses your home folder, Desktop, Documents and Downloads, which are not one project's folder. Settings, for tests:
# FOLDERHAND_AGENT_BASE_URL (where the zip is), FOLDERHAND_FOLDER (the @TITLE@ folder itself, instead of
# ./@TITLE@), FOLDERHAND_NO_START=1. build.sh fills in the @...@ names (from NAME, through agent-env.zsh), the
# version and the checksum.
set -u
# The last two under their names before 0.10.0, still read in 0.10.x only (gone in 0.11): the guide in a 0.9.x folder
# says to update with FALLBACK_AGENT_FOLDER=FOLDER (kept for one release, Jacek's yes, 7 Dec 2026).
: ${FOLDERHAND_FOLDER:=${FALLBACK_AGENT_FOLDER:-}} ${FOLDERHAND_NO_START:=${FALLBACK_AGENT_NO_START:-}}
VERSION=@VERSION@
ZIP_SHA256=@ZIP_SHA256@
BASE_URL=${FOLDERHAND_AGENT_BASE_URL:-https://github.com/blixild-jacek/folderhand/releases/latest/download}
folder=${FOLDERHAND_FOLDER:-$PWD/@TITLE@}

fail() { print -u2 -r -- "✗ $*"; exit 1; }
[[ $(uname -s) == Darwin ]] || fail "@TITLE@ runs on macOS only: its sandbox is macOS's own."
[[ $(uname -m) == (arm64|x86_64) ]] || fail "This Mac's processor ($(uname -m)) isn't one the agent is built for."
if [[ -z ${FOLDERHAND_FOLDER:-} ]]; then
  case ${PWD:A} in
    $HOME|$HOME/Desktop|$HOME/Documents|$HOME/Downloads|/|/Applications|$HOME/Applications)
      fail "Open Terminal in the folder you want help with first (cd into it), then run this line again. ${PWD/#$HOME/~} is not one project's folder." ;;
  esac
fi
tmp=$(mktemp -d -t @NAME@-install) || fail "no temporary folder"
trap '[[ $tmp == */@NAME@-install.* ]] && command rm -rf "$tmp"' EXIT
curl -fsSL --retry 2 -o "$tmp/folder.zip" "$BASE_URL/@ZIP@" || fail "couldn't download the agent from $BASE_URL"
[[ $(shasum -a 256 "$tmp/folder.zip" | cut -d' ' -f1) == $ZIP_SHA256 ]] || fail "the download's checksum doesn't match: nothing changed"
ditto -x -k "$tmp/folder.zip" "$tmp/x" || fail "the download didn't open"
new="$tmp/x/@TITLE@"
top=(@TOPFILES@)   # the folder's own files at its top: start, the guide, the app (build.sh names them)
parts=(@PARTS@)   # the agent's own part, piece by piece (build.sh names them)
if [[ -d $folder/.@NAME@ ]]; then
  # An update: the agent's own part replaced whole, the folder's files and conversations kept. What it replaces goes
  # to .@NAME@/previous (the one kept before goes): the sandbox keeps the agent from writing anywhere in
  # .@NAME@, so it can't change the version a rollback would start. opencode and the document command's reader
  # (ocr) are kept only when the update brings others (the same 100 MB a Mac kind, twice in a synced folder, for
  # nothing).
  prev=$folder/.@NAME@/previous
  [[ -e $prev ]] && mv "$prev" "$tmp/older"
  mkdir -p "$prev"
  for part in $parts; do
    if [[ -e $folder/.@NAME@/$part ]]; then
      if [[ $part == (opencode|ocr) ]] && diff -rq "$folder/.@NAME@/$part" "$new/.@NAME@/$part" > /dev/null 2>&1
      then mv "$folder/.@NAME@/$part" "$tmp/old-$part"
      else mv "$folder/.@NAME@/$part" "$prev/$part"
      fi
    fi
    [[ -e $new/.@NAME@/$part ]] && mv "$new/.@NAME@/$part" "$folder/.@NAME@/$part"
  done
  # the folder's own files at its top (start, the guide, the app), named once in build.sh
  for f in $top; do [[ -e $folder/$f ]] && mv "$folder/$f" "$prev/$f"; done
  for f in $top; do [[ -e $new/$f ]] && mv "$new/$f" "$folder/$f"; done
  was=$(<"$prev/VERSION" 2> /dev/null)
  print "✓ @TITLE@ in ${folder/#$HOME/~} updated to $VERSION${was:+ (back to $was: zsh start rollback)}"
elif [[ -e $folder ]]; then
  # A folder of files already there: the agent added, nothing of the folder's replaced.
  [[ -d $folder ]] || fail "$folder exists and isn't a folder"
  mv "$new/.@NAME@" "$folder/.@NAME@" || fail "couldn't add the agent to $folder"
  for f in $top AGENTS.md; do [[ -e $new/$f && ! -e $folder/$f ]] && mv "$new/$f" "$folder/$f"; done
  print "✓ @TITLE@ $VERSION added to ${folder/#$HOME/~}"
else
  mkdir -p "${folder:h}" && mv "$new" "$folder" || fail "couldn't create $folder"
  print "✓ @TITLE@ $VERSION in ${folder/#$HOME/~}"
fi
print "  Next time: double-click @TITLE@ in the folder, or in Terminal:   zsh \"${folder/#$HOME/~}/start\""
[[ ${FOLDERHAND_NO_START:-0} == 1 ]] && exit 0
trap - EXIT; command rm -rf "$tmp"   # exec skips the EXIT trap
exec /bin/zsh "$folder/start" < /dev/tty
