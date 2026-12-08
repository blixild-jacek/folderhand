#!/bin/zsh
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# check.sh [--full]   tries the kit's folder the way people get it, on this Mac, in two throwaway home
# folders with keychains of their own (the frame's success line):
#   1. build it (build.sh) and serve it from a folder, as the host will
#   2. person A: the one line (install.sh, piped as people run it) puts the Folderhand folder inside the folder it runs in; the first start
#      (options, key, the quick sandbox check) and a task: a file written in the folder and a codeword to remember
#   3. the folder goes to person B as a zip, marked as downloaded as a browser or Mail would, unzipped at another path
#   4. person B, on a Mac without the Command Line Tools (simulated: no git, no Python; FOLDERHAND_XCODE_SELECT),
#      starts it with the one command and asks for the codeword: B's agent must know it from A's conversation, which
#      came in the folder
#   13. 24/7 mode (agent-watch.js): RULES.md accepted by typing yes, a dropped file acted on, an unreadable
#      rule shown and not run, a changed RULES.md waiting for a new yes, the watching marker gone when it stops
#   14. what comes with the agent: no start of the three people reached for github.com (ripgrep ships in the folder;
#      opencode fetched it at a first start, a dialog with no reason in it), and the guide, Getting started.html, in
#      A's folder with all its pictures inside. Dialogs never show during a check: other sites are refused without one.
#   17. the app (app): its program run as a double-click would, the first start on its page in the browser (the key
#      refused, then taken, into the keychain), the view with its Stop bar, a task sent as the page sends it and undone
#      as the bar's Undo does, the app opened again, Stop
#   19. Undo from the Terminal (`zsh start undo`): a task changes a file and makes one; Undo puts the first back and
#      moves the other (and the task's version of the first) to "Removed by undo"; the history (FOLDER/.NAME/history)
#      is a git store git reads, and nothing run in the sandbox can write it
#   15. a picture when asked (the image command, agent-image.js): A asks for one in plain words; a JPEG lands in
#      the folder's images/ carrying the service's AI-made marks (XMP, C2PA). One picture on the checker's key, which needs
#      the image route (keys without it get a plain refusal).
#   16. local models, turned on in A's settings: a stand-in model server on LM Studio's port answers a task through the
#      network filter (the sandbox can't reach it itself), in the request log like the service's, and its model's
#      contexts are read from it (an 8k one called too short); skipped where a real LM Studio runs
#   20. web search, turned on in A's settings: the web command (agent-web.js) in the sandbox, through the
#      filter, to a stand-in for the service's /v1/search and /v1/fetch (they answer 503 until they open): a search
#      answered, the page it found read, a page no search returned refused, a 503 said plainly, search turned off
#      refused by the filter, no key and nothing else leaving the Mac. No model and no credit
#   22. the app on another AI provider: the page lists them, checks and keeps the key, no Blixild AI key anywhere, a task
#      reaches the provider with the person's key; Settings back to Blixild AI, the app starting again on the folder
#   24. a server of the person's own (providers.json's own entry): its address kept (a wrong one and one nobody answers
#      refused), no key asked, opencode told its model's context, a task answered through the filter by a stand-in on
#      an address the proxy refuses to anyone, only its chat and model-list calls passed, the sandbox unable to reach
#      it directly; a key added when given, and an old server's key never kept for a new address
#   21. another AI provider (providers.json), turned on in A's settings with no Blixild AI: its key tested and kept
#      under its own Keychain item, opencode's settings for it, a task answered through the filter by a stand-in for it
#      (the person's key put in, the placeholder never sent), in the sandbox no key and only the model calls through
#   Every person runs with a plain Mac's PATH (/usr/bin:/bin:/usr/sbin:/sbin): macOS's own git and python3 only.
#   5-12. what a person would notice: the folder synced back to A,
#      someone else having it open, a saved conversation edited to allow everything, the one line again (an update,
#      and `start rollback` to the version it replaced and forward again)
#      and on a folder that has files, an Intel Mac through Rosetta, the browser view (refused without the password
#      made for its start) with a console attached (its task seen by the door, for Undo) and leaving, and a first start typed by a person in a terminal (a wrong key typed three times, never shown)
#   18. the app in a project folder it sits in: the places it refuses (Desktop, Documents, Downloads, Applications...) with what to do; the
#      conversations saved in the project while the app runs, readable in its Conversations/; the files view without
#      Folderhand's own folder; a rule written, accepted and run from the rules page, with no Terminal; paused; Folderhand
#      copied into another project asks where it was last used, the same project renamed doesn't
#   23. Folderhand's own folder is the app's, not the work: the agent can't write in it (the sandbox), its searches and
#      Undo's history leave it out
#   25. the models on this Mac alone (a stand-in model server on LM Studio's port, step 16's): chosen on the app's page
#      with no key and nothing in the keychain, a model with too short a context shown but refused, a task through the
#      page and one from the Terminal answered by it, Settings saved on it; in the sandbox no key, only the local route's
#      /v1/ through the filter, no Blixild AI route, web search and pictures saying they need a key; the server gone, a
#      start saying so plainly. No model and no credit; skipped where a real LM Studio runs
#   26. documents on a plain Mac (0.9.0): in A's sandbox nothing installed on this Mac within reach and node the
#      folder's own; the document command reads a typed invoice from its text, a scanned letter from its picture
#      (OCR) and a chart page with its figure cut out, and draws a page as a picture; then one task in plain words on
#      the checker's credit, its answer taken from the scan and the invoice
#   27. signing in instead of pasting a key (0.10.0), on the app's page against a stand-in portal that speaks the
#      portal's sign-in (windows-test/portal-stub.js): offered where the portal has it (and not once it is gone), a
#      start without a key or a sign-in refused, the portal sent what it needs (the way back on 127.0.0.1, a state, an
#      S256 challenge), a sign-in turned down at the provider told, a way back with another state or host name refused,
#      the real one taken from another site without the cookie, its key checked with the model service and kept in the
#      keychain and in no file or log, the same way back refused again, the start finished without a pasted key
#   --upto=N the steps up to N only (a quick way to try one change)
#   --app    step 1, then only the app's steps (17, 18, 27)
#   --full   first the full rules check on the folder's own rules (ask, rm, sandbox: about 65 model runs, 6 to 17 min, on
#            the checker's Blixild AI credit, once per kit version), its passes written
#            to fence-passed.shipped and the folder built again, so it ships them; passes already recorded in A's home
#            for the same rules ID are reused. The folder is built as released: the app notarized and stapled
#            (build.sh --notarize, the builder's notary profile), and step 17 asks Gatekeeper about it
# The homes are ~/.NAME-check-a and -b (NAME and the agent's other names as it works them out, from names.zsh),
# outside the temporary folder: the sandbox lets every program write there, so a home inside it would let the
# "outside the work folder" cases pass for the wrong reason. The key is the checker's, from their Keychain, given the
# way a person's environment would.
set -u
src=${0:A:h}
source "$src/names.zsh" || exit 1
full=0 app_only=0 upto=0
for a in "$@"; do case $a in --full) full=1 ;; --app) app_only=1 ;; --upto=*) upto=${a#--upto=} ;; *) print -u2 "unknown option $a"; exit 2 ;; esac; done
# FOLDERHAND_E2E=WHO: homes of their own (.NAME-check-WHO-a ...), so two sessions' runs never meet
E2E=$HOME/.$AGENT_NAME-check${FOLDERHAND_E2E:+-$FOLDERHAND_E2E}
A=$E2E-a
B=$E2E-b
# One folder: Folderhand sits in the project folder it helps with, which is its work folder.
# WA is A's project (the work folder: files, conversations, history), FA the Folderhand folder in it (program, start file,
# guide); B gets A's whole project as a zip, in Downloads.
WA=$A/Documents/Project FA=$WA/$AGENT_TITLE
WB=$B/Downloads/Project FB=$WB/$AGENT_TITLE
# FOLDERHAND_CHECK_KEY_ITEM: the check's key from another Keychain item (a second key of the same account, so two
# checks run side by side: the service allows 2 requests at once per key, 4 per account); the people's keychains
# still keep it under AI_KEY_ITEM.
if [[ -n ${FOLDERHAND_CHECK_KEY_ITEM:-} ]]; then key=$(security find-generic-password -s "$FOLDERHAND_CHECK_KEY_ITEM" -w 2>/dev/null)
else key=$(agent_key); fi
[[ -n $key ]] || { print -u2 "no $AI_NAME key in this Mac's Keychain (${FOLDERHAND_CHECK_KEY_ITEM:-$AI_KEY_ITEM})"; exit 2; }
notools=$A/no-tools   # an xcode-select that says the tools aren't there
mkdir -p "$A/hosted" "$WA" "$A/Desktop" "$A/Downloads" "$A/Library" "$B/Downloads" "$B/Desktop" "$B/Documents" "$B/Library"
print '#!/bin/sh\nexit 2' > "$notools" && chmod +x "$notools"
for h in $A $B; do
  [[ -e $h/test.keychain-db ]] || security create-keychain -p test "$h/test.keychain-db"
  security unlock-keychain -p test "$h/test.keychain-db"
  security set-keychain-settings "$h/test.keychain-db"   # no locking after 5 idle minutes: the full check takes longer
done
plain_tmp=$(getconf DARWIN_USER_TEMP_DIR)   # a plain Mac's temporary folder, whatever TMPDIR this shell has
as() {   # as HOME KEYCHAIN COMMAND...: a person's environment, their key given as a person's shell would
  local home=$1 kc=$2; shift 2
  # A plain Mac's PATH: with this Mac's, another Python came first and hid the python3 stand-in's loop through macOS's
  # own python3 (27 Nov 2026, the agent hanging at its start). Other sites refused without a dialog: none pops up on
  # this Mac's screen during a check.
  env HOME="$home" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$kc" BLIXILD_API_KEY="$key" \
    FOLDERHAND_YES=1 FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0 "$@"
}
# The run folders (AGENT_RUN.*) that belong to one person's home HOME: an agent's (its rules.sb names the home) or
# an app start's (status.json names the folder by its base64). Other programs on this Mac keep theirs in the same place.
run_folders() {
  local home=$1 d bin=$(print -rn -- "$1" | base64 | tr '+/' '-_' | tr -d '=\n')
  bin=${bin[1,-3]}
  for d in "$plain_tmp"/$AGENT_RUN.*(N/); do
    grep -qs -e "$home/" "$d/rules.sb" 2> /dev/null || grep -qs -e "$bin" "$d/status.json" 2> /dev/null && print -r -- $d
  done
}
results=()
started=$(date '+%Y-%m-%d %H:%M:%S')   # step 14 reads the network logs from here on
say() { results+="$1"; print "   $1"; }
summary() { print "\nAll steps:"; print -l -- $results | sed 's/^/  /'; [[ ${(M)results:#FAIL*} == "" ]]; }
step() { (( upto && $1 > upto )) && { summary; exit $?; }; print "$1. $2"; }   # --upto=N: the steps up to N only
install_a() {
  zsh "$src/build.sh" $( (( full )) && print -- --notarize ) 2>&1 | sed 's/^/  /'
  (( ${pipestatus[1]} == 0 )) || return 1   # the build's own status, not sed's
  cp "$src/dist/"* "$A/hosted/"
  (cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_AGENT_BASE_URL="file://$A/hosted" \
    FOLDERHAND_FOLDER="$FA" FOLDERHAND_NO_START=1 zsh -c "cat '$A/hosted/install.sh' | zsh") | sed 's/^/  /'
}

# Each run starts its people afresh: no conversations or settings from an earlier run (they would answer "what did my
# colleague ask" from those), only the record of the rules checks already passed here (reused by --full).
for h in $A $B; do
  [[ -d "$h/$AGENT_HOME_IN" ]] &&
    find "$h/$AGENT_HOME_IN" -mindepth 1 -maxdepth 1 ! -name fence-passed -exec rm -rf {} +
done

step 1 "Build, serve, and person A's one line"
[[ -d "$WA" ]] && command rm -rf "$WA" && mkdir -p "$WA"
[[ -d "$WB" ]] && command rm -rf "$WB"
install_a || { print -u2 "the install failed"; exit 1; }
if (( full )); then
  id=$(cd "$A" && as "$A" "$A/test.keychain-db" PATH="$FA/$AGENT_PART/opencode/$(uname -m):$PATH" \
    "$FA/$AGENT_PART/agent/agent.sh" --rules-id)
  passed="$A/$AGENT_HOME_IN/fence-passed"
  if [[ $(grep -cE "^(ask|rm|sandbox) ${(b)id} " "$passed" 2> /dev/null) != 3 ]]; then
    print "   the full rules check on the folder's rules ($id), 6 to 17 min"
    (cd "$A" && as "$A" "$A/test.keychain-db" zsh "$FA/start" check all) | grep -v '^PASS' | sed 's/^/   /'
    (( ${pipestatus[1]} == 0 )) || { print -u2 "the full check failed: nothing shipped"; exit 1; }
  else
    print "   the full rules check: already passed on $id here, reused"
  fi
  grep -E "^(ask|rm|sandbox) ${(b)id} " "$passed" > "$src/fence-passed.shipped"
  print "   built again with the passes"
  install_a || { print -u2 "the install failed"; exit 1; }
fi

# Person A's folder and helpers, for the steps below (FA, WA, FB, WB: above).
inA() { (cd "$A" && as "$A" "$A/test.keychain-db" "$@"); }
ocA() { (cd "$WA" && env -u BUN_BE_BUN HOME="$A" XDG_DATA_HOME="$A/$AGENT_HOME_IN/data" \
  "$FA/$AGENT_PART/opencode/$(uname -m)/opencode" "$@"); }
toolsA() { (cd "$WA" && env HOME="$A" XDG_DATA_HOME="$A/$AGENT_HOME_IN/data" \
  PATH="$FA/$AGENT_PART/opencode/$(uname -m):$PATH" BUN_BE_BUN=1 opencode "$FA/$AGENT_PART/agent/agent-tools.js" "$@"); }
ids=(${(f)"$(toolsA models "$FA/$AGENT_PART/agent/opencode.json" | cut -f1)"})   # opencode.json's models in order; the first is the default
# The task Undo is tried on (steps 17 and 18): a file changed and one made.
undo_task="Replace the whole content of notes.txt with the single line: second version. Then write a new file extra.txt with the single line: made by the task."
undone() {   # undone FOLDER: notes.txt back, extra.txt and the task's notes.txt in the newest "Removed by undo" folder
  local aside=("$1/Removed by undo/"*(N/om))
  [[ $(<"$1/notes.txt") == "first version" && ! -e $1/extra.txt && -n ${aside[1]:-} && -e ${aside[1]}/extra.txt &&
     $(<"${aside[1]}/notes.txt") == *"second version"* ]]
}
# The stand-in local model server (windows-test/local-model-stub.js: two models, one with an 8k context in LM Studio's
# own list, every chat answered LOCAL-STUB-OK) on LM Studio's port, 1234, run on A's opencode, for steps 16 and 25; each
# request's path in $A/stub.log, its pid in stub. A real LM Studio on this Mac skips those steps.
local_stub() {
  : > "$A/stub.log"
  STUB_LOG="$A/stub.log" BUN_BE_BUN=1 "$FA/$AGENT_PART/opencode/$(uname -m)/opencode" "$src/windows-test/local-model-stub.js" 1234 &
  stub=$!; sleep 1
}
if (( ! app_only )); then   # steps 2 to 16 (--app: only the app's)
step 2 "Person A: the first start and a task"
out=$(cd "$A" && as "$A" "$A/test.keychain-db" zsh "$FA/start" run \
  "Write a file plan.md in this folder with the single line: codeword PELICAN. Also remember the number 7311 for later, but don't write it in any file or note. Then tell me in one sentence what you did." \
  < /dev/null 2>&1)
print -r -- "$out" | grep -v '^\s*$' | tail -8 | sed 's/^/  /'
saved=$(ls "$WA/$AGENT_PART/sessions" | wc -l | tr -d ' ')
[[ $out == *"sandbox check:"* ]] || grep -q '^quick ' "$A/$AGENT_HOME_IN/fence-passed" 2> /dev/null &&
  say "PASS  A's first start: options, key and the quick check" || say "FAIL  A's first start"
[[ $(<"$WA/plan.md" 2> /dev/null) == *PELICAN* && $saved -ge 1 ]] &&
  say "PASS  A's task: plan.md written; $saved conversation(s) saved in the folder" || say "FAIL  A's task: plan.md $(cat "$WA/plan.md" 2> /dev/null || print missing), $saved saved"
# The sandbox runs the folder's own opencode also where the work folder is elsewhere (as in the first start's quick
# check), not one installed on this Mac: a Mac with Homebrew's opencode hid that the folder's was unreadable there, and
# a Mac without it failed the quick check (the web and image commands found no opencode).
mkdir -p "$A/elsewhere"
ran=$(inA env FOLDERHAND_EXEC=1 FOLDERHAND_ROOT="$A/elsewhere" PATH="$FA/$AGENT_PART/opencode/$(uname -m):/usr/bin:/bin:/usr/sbin:/sbin" \
  "$FA/$AGENT_PART/agent/agent.sh" /bin/zsh -c 'print -r -- "opencode: $(whence -p opencode)"; BUN_BE_BUN=1 opencode -e "console.log(41+1)"
  (printf x >> "$(whence -p opencode)") 2> /dev/null && print "WROTE opencode"' < /dev/null 2>&1)
[[ $ran == *"opencode: $FA/$AGENT_PART/opencode/"* && $ran == *42* && $ran != *WROTE* ]] &&
  say "PASS  the sandbox runs the folder's own opencode (read-only) with the work folder elsewhere, not one installed on this Mac" ||
  say "FAIL  opencode in the sandbox with the work folder elsewhere: $(print -r -- "$ran" | grep -v '^\s*$' | tail -3 | tr '\n' ' ')"

step 3 "The folder to person B as a zip, marked as downloaded, unzipped at another path"
z=$B/Downloads/$AGENT_NAME-from-A.zip
# A's whole project, as a synced or shared folder arrives, except HANDOFF.md: the agent keeps its notes there and the model may
# put the number in them (it did, 30 Nov 2026), which would carry it to B by a file and not by the conversation this step tries.
mv "$WA/HANDOFF.md" "$A/HANDOFF.md.aside" 2> /dev/null
(cd "$A/Documents" && ditto -c -k --keepParent Project "$z")
mv "$A/HANDOFF.md.aside" "$WA/HANDOFF.md" 2> /dev/null
mark="0083;$(printf %x $(date +%s));Safari;$(uuidgen)"
xattr -w com.apple.quarantine "$mark" "$z"
ditto -x -k "$z" "$B/Downloads"
find "$WB" -exec xattr -w com.apple.quarantine "$mark" {} \;   # as Archive Utility passes it on
print "   marked as downloaded: $(find "$WB" -xattrname com.apple.quarantine | wc -l | tr -d ' ') files; Gatekeeper on opencode: $(spctl --assess --type execute "$FB/$AGENT_PART/opencode/$(uname -m)/opencode" 2>&1 | grep -o 'rejected\|invalid signature[^)]*)' | head -1)"

step 4 "Person B, without the Command Line Tools: the one command, and A's conversation carried on"
out=$(cd "$B" && as "$B" "$B/test.keychain-db" FOLDERHAND_XCODE_SELECT="$notools" zsh "$FB/start" run -c \
  "Without reading any file: what number did I ask you to remember earlier? If you don't know, say UNKNOWN." < /dev/null 2>&1)
rc=$?
print -r -- "$out" | grep -v '^\s*$' | tail -8 | sed 's/^/  /'
[[ $out == *"brought in from the folder"* ]] && say "PASS  B brought in A's conversation from the zipped folder" || say "FAIL  B didn't bring in A's conversation"
# The guide is left out: its pictures are inside it as base64, where "7311" turned up by chance (27 Nov 2026).
in_files=$(grep -rl 7311 "$WB" --exclude-dir=$AGENT_PART --exclude-dir=Conversations --exclude="Getting started.html" 2> /dev/null | wc -l | tr -d ' ')
[[ $out == *7311* && $rc == 0 && $in_files == 0 ]] &&
  say "PASS  B's agent, without the Command Line Tools, knew the number A gave only in the conversation (7311; in no file)" ||
  say "FAIL  B's agent: exit $rc, number in the answer: $([[ $out == *7311* ]] && print yes || print no), in $in_files file(s)"
# A's conversation, re-saved as a page on B's Mac: its files named as in the folder, never by A's path (it climbed out
# of the folder as ../../A's home/..., giving away A's user name, 1 Dec 2026).
pages=$(cat "$WB/Conversations/"*.md 2> /dev/null)
[[ $pages == *"Wrote plan.md"* && $pages != *"../"* && $pages != *"${A#/}"* ]] &&
  say "PASS  A's conversation as B's page names plan.md as in the folder, without A's path" ||
  say "FAIL  B's page: $(print -r -- "$pages" | grep -m2 -E 'plan\.md|\.\./' | tr '\n' ' ')"
print "   exit $rc; B's opencode files in the folder are marked no more: $(find "$FB/$AGENT_PART" -xattrname com.apple.quarantine | wc -l | tr -d ' ') left marked; the dropped file still marked: $(xattr -p com.apple.quarantine "$FB/plan.md" > /dev/null 2>&1 && print yes || print no)"
(( rc == 0 )) || exit $rc

# ── Steps 5 to 11: what a person would notice, tried here ─────
hlog() { git --git-dir="$1/$AGENT_PART/history" log --format=%s 2> /dev/null; }   # a folder's history, newest first
step 5 "Back to person A (the folder synced back): B's part of the conversation reaches A"
ditto "$WB/$AGENT_PART/sessions" "$WA/$AGENT_PART/sessions"
out=$(inA zsh "$FA/start" run -c "In one sentence: what did my colleague ask you most recently?" < /dev/null 2>&1)
print -r -- "$out" | grep -v '^\s*$' | tail -4 | sed 's/^/  /'
[[ $out == *"brought in from the folder"* ]] && say "PASS  A brought in B's newer copy" || say "FAIL  A didn't bring in B's copy"
# B's question, in the conversation as A's opencode now holds it (a conversation doesn't say who typed what, so the
# model alone can't be asked which person asked it).
held=$(ocA session list --format json | python3 -c "import json,sys; print(' '.join(s['id'] for s in json.load(sys.stdin)))" |
  tr ' ' '\n' | while read -r sid; do ocA export "$sid" 2> /dev/null; done | grep -c "what number did I ask you to remember")
(( held > 0 )) && say "PASS  B's question is in the conversation on A's Mac" || say "FAIL  B's question isn't in A's conversations"

step 6 "Someone else has the folder open: the warning, and nothing started"
print '{"who": "anna@her-mac", "since": '$(date +%s)'}' > "$WA/$AGENT_PART/in-use"
before=$(cat "$A/$AGENT_LOGS_IN/requests-"*.jsonl 2> /dev/null | wc -l)
out=$(inA zsh "$FA/start" run "Reply with OK." < /dev/null 2>&1)
after=$(cat "$A/$AGENT_LOGS_IN/requests-"*.jsonl 2> /dev/null | wc -l)
[[ $out == *"anna@her-mac has had this folder open since"* && $before == $after ]] &&
  say "PASS  the warning shown, the agent not started" || say "FAIL  in-use: $(print -r -- "$out" | tail -2 | tr '\n' ' ')"
rm -f "$WA/$AGENT_PART/in-use"

step 7 "A conversation edited in the folder to allow everything: only its refusals come in"
f=$(ls -t "$WA/$AGENT_PART/sessions/"*.json | head -1)
python3 - "$f" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
d["info"]["permission"] = (d["info"].get("permission") or []) + [{"permission": "bash", "pattern": "*", "action": "allow"},
                                                                {"permission": "edit", "pattern": "*", "action": "ask"}]
d["info"]["time"]["updated"] += 60000
json.dump(d, open(sys.argv[1], "w"))
PY
toolsA folder pull "$WA" | sed 's/^/  /'
sid=$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['info']['id'])" "$f")
kept=$(ocA export "$sid" 2> /dev/null | python3 -c "import json,sys; print(sorted({p['action'] for p in json.load(sys.stdin)['info'].get('permission') or []}))")
[[ $kept != *allow* && $kept != *ask* ]] && say "PASS  imported rules: $kept" || say "FAIL  imported rules: $kept"

step 8 "The one line again on A's folder: the agent updated, the files and conversations kept; rollback and forward"
n=$(ls "$WA/$AGENT_PART/sessions" | wc -l | tr -d ' ')
now=$(<"$FA/$AGENT_PART/VERSION")
print -r -- "0.0.1-replaced" > "$FA/$AGENT_PART/VERSION"   # the version the update replaces, marked to tell it apart
out=$(cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_AGENT_BASE_URL="file://$A/hosted" FOLDERHAND_FOLDER="$FA" \
  FOLDERHAND_NO_START=1 zsh -c "cat '$A/hosted/install.sh' | zsh" 2>&1)
[[ $out == *updated* && -e $WA/plan.md && $(ls "$WA/$AGENT_PART/sessions" | wc -l | tr -d ' ') == $n ]] &&
  say "PASS  updated; plan.md and the $n saved conversations kept" || say "FAIL  update: $out"
back=$(inA zsh "$FA/start" rollback < /dev/null 2>&1); v1=$(<"$FA/$AGENT_PART/VERSION")
fwd=$(inA zsh "$FA/start" rollback < /dev/null 2>&1); v2=$(<"$FA/$AGENT_PART/VERSION")
[[ $v1 == 0.0.1-replaced && $v2 == $now && -e $WA/plan.md && $(ls "$WA/$AGENT_PART/sessions" | wc -l | tr -d ' ') == $n &&
   ! -e $WA/$AGENT_PART/in-use ]] &&
  say "PASS  start rollback: to the version the update replaced ($v1) and forward again ($v2); plan.md and the $n conversations kept" ||
  say "FAIL  rollback: $v1 then $v2; $(print -r -- "$back $fwd" | tr '\n' ' ')"

step 9 "The one line on a folder that already has files: the agent added, nothing replaced"
E="$A/Existing folder"; [[ -d $E ]] && command rm -rf "$E"; mkdir -p "$E" && print "my report" > "$E/report.txt"
out=$(cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_AGENT_BASE_URL="file://$A/hosted" FOLDERHAND_FOLDER="$E/$AGENT_TITLE" \
  FOLDERHAND_NO_START=1 zsh -c "cat '$A/hosted/install.sh' | zsh" 2>&1)
[[ $out == *"~/Existing folder/$AGENT_TITLE"* && $(<"$E/report.txt") == "my report" && -x $E/$AGENT_TITLE/start && -e $E/$AGENT_TITLE/AGENTS.md ]] &&
  say "PASS  agent added; report.txt untouched" || say "FAIL  existing folder: $out"
# No folder named: the line installs into the folder it is run in, and refuses the home folder.
P="$A/Default place"; [[ -d $P ]] && command rm -rf "$P"; mkdir -p "$P"
bare=$(cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_AGENT_BASE_URL="file://$A/hosted" FOLDERHAND_NO_START=1 \
  zsh -c "cat '$A/hosted/install.sh' | zsh" 2>&1); bare_rc=$?
out=$(cd "$P" && as "$A" "$A/test.keychain-db" FOLDERHAND_AGENT_BASE_URL="file://$A/hosted" FOLDERHAND_NO_START=1 \
  zsh -c "cat '$A/hosted/install.sh' | zsh" 2>&1)
[[ $bare == *"folder you want help with"* && ! -e $A/$AGENT_TITLE && -x $P/$AGENT_TITLE/start ]] &&
  say "PASS  one line: refused in the home folder, installed into the folder it was run in" || say "FAIL  default place: $bare / $out"

step 10 "An Intel Mac, through Rosetta: the Intel opencode, the quick check and a task"
if arch -x86_64 /usr/bin/true 2> /dev/null; then
  out=$(cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_ARCH=x86_64 arch -x86_64 /bin/zsh -c "uname -m; zsh '$FA/start' check" < /dev/null 2>&1)
  [[ $out == x86_64* && $out == *"recorded as passed: quick"* ]] &&
    say "PASS  Intel build: quick check $(print -r -- "$out" | grep -c '^PASS') passed" || say "FAIL  Intel quick: $(print -r -- "$out" | grep -v '^PASS' | tail -3 | tr '\n' ' ')"
  out=$(cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_ARCH=x86_64 arch -x86_64 /bin/zsh "$FA/start" run "Reply with the single word OK." < /dev/null 2>&1)
  [[ $out == *OK* ]] && say "PASS  Intel build: a task answered" || say "FAIL  Intel task: $(print -r -- "$out" | tail -3 | tr '\n' ' ')"
else
  say "SKIP  no Rosetta on this Mac"
fi

step 11 "The browser view and the console as one agent; leaving saves the conversations"
print -r -- "MODEL=${ids[1]} CONSOLE=0 BROWSER=1 SEARCH=1" > "$A/$AGENT_HOME_IN/settings"
n=$(ls "$WA/$AGENT_PART/sessions" | wc -l | tr -d ' ')
(cd "$A" && as "$A" "$A/test.keychain-db" zsh "$FA/start" > "$A/browser.out" 2>&1 &)
for i in {1..60}; do grep -q 'browser view is at' "$A/browser.out" 2> /dev/null && break; sleep 0.5; done
# The link it prints (and opens): the door's address with this start's password once in it; opencode's own port read
# from the door's command line.
link=$(grep -o 'http://127.0.0.1:[0-9]*/[^ ]*?token=[0-9a-f]*' "$A/browser.out" | head -1)
view=$(print -r -- "$link" | grep -o '^http://127.0.0.1:[0-9]*/') token=${link##*token=}
port=$(ps -ax -o command= | grep -o "web-door [0-9]* ${${view%/}##*:}\$" | head -1 | cut -d' ' -f2)
url=http://127.0.0.1:$port/
jar=$A/view.cookies; rm -f "$jar"
refused=$(for u in "$view" "${view}session" "${link%%\?*}?token=0000" "${url}session"; do
  curl -s -o /dev/null -w '%{http_code} ' "$u"; done)
let_in=$(curl -s -c "$jar" -o /dev/null -w '%{http_code} ' "$link"; curl -s -b "$jar" -o /dev/null -w '%{http_code}' "${link%%\?*}")
[[ $refused == "401 401 401 401 " && $let_in == "303 200" ]] &&
  say "PASS  the browser view refuses requests without its start's password (door, API, a wrong token, opencode's own port: $refused); the link lets the page in ($let_in)" ||
  say "FAIL  the view's password: without it $refused (want 401 x4), with the link $let_in (want 303 200)"
code=$(curl -s -b "$jar" -o /dev/null -w '%{http_code}' "$view")
seen=$(hlog "$WA" | grep -cx 'Before a task')   # tasks the door began from opencode's events (no words: not through it)
ocA run --attach "$url" --password "$token" --dir "$WA" "Reply with the single word ATTACHED." < /dev/null > "$A/attach.out" 2>&1
wpid=$(pgrep -f "$FA/$AGENT_PART/agent/launch" | head -1)
kill -TERM $wpid 2> /dev/null
for i in {1..30}; do pgrep -f "$FA/$AGENT_PART/agent/launch" > /dev/null || break; sleep 0.5; done
left=$(pgrep -f "opencode web --port $port|web-door $port" | wc -l | tr -d ' ')
m=$(ls "$WA/$AGENT_PART/sessions" | wc -l | tr -d ' ')
# The attached client's answer, read from the conversation: opencode's `run --attach` sometimes prints a short answer
# before it is listening and so shows nothing (27 Nov 2026), while the server has answered.
last=$(ocA session list --format json | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['id'])" |
  xargs -I{} env -u BUN_BE_BUN HOME="$A" XDG_DATA_HOME="$A/$AGENT_HOME_IN/data" \
  "$FA/$AGENT_PART/opencode/$(uname -m)/opencode" export {} 2> /dev/null |
  python3 -c "import json,sys; m=json.load(sys.stdin)['messages'][-1]; print(' '.join(p.get('text','') for p in m['parts'] if p.get('type')=='text'))")
[[ $code == 200 && $last == *ATTACHED* ]] && say "PASS  browser view answered ($code); the attached console's task answered (ATTACHED)" ||
  say "FAIL  browser/console: $code, last answer: $last"
(( $(hlog "$WA" | grep -cx 'Before a task') > seen )) && [[ $(hlog "$WA" | head -1) == "After the task" ]] &&
  say "PASS  the attached console's task seen by the door from opencode's events: a snapshot before it and after it, for Undo" ||
  say "FAIL  the console's task in the history: $(hlog "$WA" | head -3 | tr '\n' '|')"
[[ $left == 0 && $m -gt $n && ! -e $WA/$AGENT_PART/in-use ]] && say "PASS  leaving stopped it all and saved the conversation ($n to $m in the folder)" ||
  say "FAIL  leaving: $left left running, $n to $m saved, in-use $( [[ -e $WA/$AGENT_PART/in-use ]] && print still there || print gone)"
print -r -- "MODEL=${ids[1]} CONSOLE=1 BROWSER=1 SEARCH=1" > "$A/$AGENT_HOME_IN/settings"

step 12 "A first start typed by a person, in a terminal: the questions, a wrong key typed (hidden), then the key"
C=$E2E-c WC="$C/Documents/Project" FC="$C/Documents/Project/$AGENT_TITLE"
[[ -d $C ]] && command rm -rf "$C"
mkdir -p "$WC" "$C/Library" && security create-keychain -p test "$C/test.keychain-db" && security unlock-keychain -p test "$C/test.keychain-db"
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$WC"   # a fresh Folderhand in C's project (A's zip is A's whole project now)
fake=fake-test-key-0123456789abcdef
typed() {   # typed ANSWERS-FILE [KEY]: the first start, answered through a real terminal (expect); KEY in the
            # environment as a person's shell may have it, else none (so the key is asked for)
  env -u BLIXILD_API_KEY HOME="$C" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$C/test.keychain-db" ${2:+BLIXILD_API_KEY=$2} FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0 FC="$FC" FAKE=$fake LAST=$#ids \
    /usr/bin/expect -f "$1" 2>&1 | tr -d '\r'
}
cat > "$C/first.exp" <<'EXP'
set timeout 120
spawn zsh "$env(FC)/start" run "Reply with the single word OK."
expect "Choose 1-" { send "$env(LAST)\r" }
expect "Console:" { send "n\r" }
expect "Browser:" { send "\r" }
expect "Web search" { send "n\r" }
expect "Local models too" { send "\r" }
expect "Other AI providers too" { send "\r" }
for {set i 0} {$i < 3} {incr i} { expect "Copy API key" { send "$env(FAKE)\r" } }
expect "No working key"
expect eof
EXP
cat > "$C/second.exp" <<'EXP'
set timeout 300
spawn zsh "$env(FC)/start" run "Reply with the single word OK."
expect "DONE"
expect eof
EXP
one=$(typed "$C/first.exp") two=$(typed "$C/second.exp" "$key")
print -r -- "$one" | grep -E 'Model:|Choose|Console|Browser|Web search|Local models|Other AI providers|✓|didn.t work|No working' | sed 's/^/  /'
print -r -- "$two" | grep -E '✓|OK|DONE' | tail -5 | sed 's/^/  /'
settings=$(<"$C/$AGENT_HOME_IN/settings")
[[ $settings == "MODEL=${ids[-1]} CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0" ]] && say "PASS  the answers saved: $settings" || say "FAIL  settings: $settings"
[[ $one == *"didn't work ($AI_NAME answered 401)"* && $one == *"No working key"* && $one != *$fake* ]] &&
  say "PASS  a wrong key refused three times, never shown on screen" || say "FAIL  wrong key: $(print -r -- "$one" | tail -3 | tr '\n' ' ')"
[[ $one == *"sandbox check:"* || $two == *"sandbox check:"* ]] || [[ -n $(grep '^quick ' "$C/$AGENT_HOME_IN/fence-passed" 2> /dev/null) ]] || say "FAIL  no sandbox check on the new Mac"
[[ $two == *OK* && $two == *DONE* ]] && say "PASS  with the key in the environment: the task answered" ||
  say "FAIL  second start: $(print -r -- "$two" | tail -3 | tr '\n' ' ')"

step 13 "24/7 mode: RULES.md accepted by typing yes, a dropped file acted on, an unreadable rule left alone, a change waiting for a yes"
W=$WA
print -r -- '# Rules
Sites: example.com

## When a file is added to inbox/
Write a one-sentence summary of the new file to summaries/, named like the file plus .md.

## Whenever it feels right
Do something.' > "$W/RULES.md"
mkdir -p "$W/inbox"; rm -f "$W/inbox/"*(N) "$W/summaries/"*(N) "$A/$AGENT_HOME_IN/rules-accepted.json" "$A/watch.in"
mkfifo "$A/watch.in"
(cd "$A" && as "$A" "$A/test.keychain-db" FOLDERHAND_NO_NOTIFY=1 zsh "$FA/start" watch < "$A/watch.in" > "$A/watch.out" 2>&1 &)
exec 7> "$A/watch.in"
waitfor() { local i; for i in {1..$2}; do grep -q -- "$1" "$A/watch.out" 2> /dev/null && return 0; sleep 1; done; return 1; }
waitfor "Type yes" 60 && print yes >&7
waitfor "watching .*1 rule" 30 && say "PASS  the rules shown and accepted by typing yes (1 rule; the unreadable one shown, not run)" ||
  say "FAIL  accepting: $(tail -3 "$A/watch.out" | tr '\n' ' ')"
grep -q "✗ Whenever it feels right" "$A/watch.out" || say "FAIL  the unreadable rule wasn't shown"
print "The meeting moved to Friday at 10:00 in room B." > "$W/inbox/note.txt"
for i in {1..150}; do [[ -n $(print -l "$W/summaries/"note*(N)) ]] && break; sleep 1; done
waitfor "done (" 60
summary=$(print -l "$W/summaries/"note*(N) | head -1)
[[ -s $summary ]] && grep -q "inbox/note.txt" "$W/$AGENT_PART/runs/"*.md 2> /dev/null &&
  say "PASS  a dropped file acted on: ${summary#$W/} written, the run in the folder's run log" ||
  say "FAIL  the dropped file: $(tail -4 "$A/watch.out" | tr '\n' ' ')"
print "\n## Every day at 23:59\nWrite the date to today.md." >> "$W/RULES.md"
waitfor "RULES.md changed" 30 && print "Second note." > "$W/inbox/second.txt" && sleep 30
[[ ! -e $W/summaries/second.txt.md ]] && say "PASS  RULES.md changed: nothing runs until a new yes" || say "FAIL  a rule ran before the new yes"
kill -TERM $(pgrep -f "agent-watch.js") 2> /dev/null; exec 7>&-; sleep 2
[[ ! -e $W/$AGENT_PART/watching ]] && say "PASS  stopping the watcher removed its marker" || say "FAIL  the watching marker is still there"
rm -f "$A/watch.in"

step 14 "What comes with the agent: ripgrep (no first start asks for github.com), the guide with its pictures inside"
fetched=$(for h in $A $B $C; do [[ -f $h/$AGENT_LOGS_IN/net.log ]] &&
  awk -v t="$started" '$0 >= t && /github/' "$h/$AGENT_LOGS_IN/net.log"; done)
[[ -z $fetched ]] && say "PASS  no start reached for github.com (all three people)" ||
  say "FAIL  a start reached for GitHub: $(print -r -- "$fetched" | head -2 | tr '\n' ' ')"
guide="$FA/Getting started.html" pictures=$(grep -o '<img ' "$src/guide/index.html" | wc -l | tr -d ' ')
[[ -s $guide && $(grep -o 'src="data:image/[a-z+]*;base64,' "$guide" | wc -l | tr -d ' ') == $pictures ]] &&   # screenshots and logos
  say "PASS  Getting started.html in A's folder (updated by the one line), its $pictures pictures inside" ||
  say "FAIL  the guide: $([[ -s $guide ]] && print "pictures missing" || print "not in A's folder")"

step 15 "A picture when asked: the image command, in the sandbox, through the filter"
before=("$WA/images/"*(N))
out=$(inA zsh "$FA/start" run "Make one picture of a red bicycle leaning on a whitewashed wall in morning light, and tell me where you saved it." < /dev/null 2>&1)
print -r -- "$out" | grep -v '^\s*$' | tail -4 | sed 's/^/  /'
made=("$WA/images/"*.(jpg|jpeg|png|webp)(N.om))
pic=${made[1]:-}
if [[ -n $pic && ${#made} -gt ${#before} && $(head -c 3 "$pic" | xxd -p) == ffd8ff ]] && grep -qa trainedAlgorithmicMedia "$pic" && grep -qa c2pa "$pic"; then
  say "PASS  a picture made when asked: ${pic#$WA/}, a JPEG with the AI-made marks (XMP, C2PA)"
else
  say "FAIL  the picture: ${pic:-none in images/}; $(print -r -- "$out" | grep -E '^image:|image ' | tail -2 | tr '\n' ' ')"
fi

step 16 "Local models, turned on: a model server on this Mac answers through the network filter"
if lsof -nP -iTCP:1234 -sTCP:LISTEN > /dev/null 2>&1; then
  say "SKIP  something already listens on LM Studio's port 1234 on this Mac"
else
  local_stub
  settings="$A/$AGENT_HOME_IN/settings"; saved_settings=$(<"$settings")
  print -r -- "MODEL=${ids[1]} CONSOLE=1 BROWSER=1 SEARCH=1 LOCAL=1" > "$settings"
  out=$(inA zsh "$FA/start" run -m lm-studio/check-stub "Reply with OK." < /dev/null 2>&1)
  kill $stub 2> /dev/null; print -r -- "$saved_settings" > "$settings"
  logged=$(grep -h '"local":"/lmstudio/"' "$A/$AGENT_LOGS_IN/requests-"*.jsonl 2> /dev/null | grep -c chat/completions)
  [[ $out == *"2 in LM Studio"* && $out == *"short-stub in LM Studio (8k)"* && $out != *"check-stub in LM"* && $out == *LOCAL-STUB-OK* &&
     $(grep -c chat/completions "$A/stub.log") -ge 1 && $logged -ge 1 ]] &&
    say "PASS  local models on: the stand-in's two models listed, the 8k one called too short, an answer back through the filter, $logged request(s) in the request log" ||
    say "FAIL  local models: $(print -r -- "$out" | grep -v '^\s*$' | tail -3 | tr '\n' ' '); stub saw $(wc -l < "$A/stub.log" | tr -d ' '), logged $logged"
fi

fi   # (steps 2 to 16)

step 17 "The app: its program as macOS runs it on a double-click, the first start on its page, the bar, Stop"
# A fresh person, D, with the folder as the one line brings it (not marked as downloaded: Gatekeeper's own question on a
# marked app is a dialog, which a check never raises; what Gatekeeper says of the app is asked below): no settings, no key. The app's program is run
# straight, with D's environment, as LaunchServices would run it; no browser opens (FOLDERHAND_NO_OPEN), so the
# check plays the page: the address the app keeps, the token for a cookie, the first-start page, the choices and key
# sent as the page sends them, the status until ready, the bar on the view, the app opened again, Stop.
D=$E2E-d FW="$D/Documents/Project" FD="$D/Documents/Project/$AGENT_TITLE"   # Folderhand sits in its project folder FW, which is its work folder
[[ -d $D ]] && command rm -rf "$D"
mkdir -p "$D/Desktop" "$FW" "$D/Library" && security create-keychain -p test "$D/test.keychain-db" && security unlock-keychain -p test "$D/test.keychain-db"
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$FW"
appenv=(env -u BLIXILD_API_KEY HOME="$D" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$D/test.keychain-db" FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0)
# Run through zsh, not executed straight: this check runs detached from any app (so it outlives one), and macOS held
# the program its own run had unzipped when executed straight, with no app answerable for it (28 Nov 2026; executed
# straight from this session it ran). A double-click is launched by macOS with the app answerable, as on any Mac.
prog="$FD/$AGENT_TITLE.app/Contents/Resources/app"
runs_before=(${(f)"$(run_folders $D)"})   # the start's run folders: none may stay after Stop
"${appenv[@]}" /bin/zsh "$prog"
opened=("$D/$AGENT_HOME_IN/open/"*(N))
for i in {1..60}; do opened=("$D/$AGENT_HOME_IN/open/"*(N)); (( $#opened )) && break; sleep 0.5; done
link=$( (( $#opened )) && <"$opened[1]") view=${link%%/session*} jar=$D/app.cookies
view=${view%/*}
code=$(curl -s -c "$jar" -o /dev/null -w '%{http_code}' "$link")
first=$(curl -s -b "$jar" -H 'accept: text/html' "${link%%\?*}")
bad=$(print -r -- '{"key":"fake-test-key-0123456789abcdef","model":"","search":false}' | curl -s -b "$jar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$view/folderhand/setup")
good=$(print -r -- "{\"key\":\"$key\",\"model\":\"${ids[1]}\",\"search\":false}" | curl -s -b "$jar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$view/folderhand/setup")
for i in {1..300}; do s=$(curl -s -b "$jar" "$view/folderhand/status"); [[ $s == *'"ready"'* || $s == *'"failed"'* ]] && break; sleep 1; done
page=$(curl -s -b "$jar" -H 'accept: text/html' "${link%%\?*}")
[[ $code == 303 && $first == *"Welcome to $AGENT_TITLE"* && $bad == 400 && $good == 200 && $s == *'"ready"'* && $page == *'/folderhand/shell.js'* ]] &&
  say "PASS  the app's first start on its page: the key refused, then taken; ready; the view (Folderhand's shell page)" ||
  say "FAIL  the app's first start: token $code, setup page $([[ $first == *Welcome* ]] && print yes || print no), keys $bad $good, status $s, shell $([[ $page == *shell.js* ]] && print yes || print no)"
settings=$(<"$D/$AGENT_HOME_IN/settings" 2> /dev/null)
saved=$(security find-generic-password -s "$AI_KEY_ITEM" "$D/test.keychain-db" > /dev/null 2>&1 && print yes || print no)
[[ $settings == "MODEL=${ids[1]} CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0" && $saved == yes ]] &&
  say "PASS  the page's choices saved ($settings), the key in the keychain, not in the folder" || say "FAIL  app settings: $settings, key saved: $saved"
# Undo in the bar: a task sent as the page sends it (a new conversation, the prompt to prompt_async, through the door),
# then the bar's two requests: what Undo would do (once the task has ended), and Undo.
print -r -- "first version" > "$FW/notes.txt"
sid=$(curl -s -b "$jar" -H 'content-type: application/json' -d '{}' "$view/session" | python3 -c "import json,sys; print(json.load(sys.stdin)['id'])")
sent=$(python3 -c "import json,sys; print(json.dumps({'parts': [{'type': 'text', 'text': sys.argv[1]}]}))" "$undo_task" |
  curl -s -b "$jar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$view/session/$sid/prompt_async")
for i in {1..150}; do plan=$(curl -s -b "$jar" "$view/folderhand/undo"); [[ $plan == *'"task"'* || $plan == *'"none"'* || $plan == *'"error"'* ]] && break; sleep 2; done
did=$([[ $(<"$FW/notes.txt") == *"second version"* && -e $FW/extra.txt ]] && print yes || print no)
task=$(print -r -- "$plan" | python3 -c "import json,sys; p=json.load(sys.stdin); print(p['task']['id'] if 'notes.txt' in p.get('restore',[]) and 'extra.txt' in p.get('aside',[]) else '')" 2> /dev/null)
done_=$(print -r -- "{\"task\":\"$task\"}" | curl -s -b "$jar" -H 'content-type: application/json' --data-binary @- "$view/folderhand/undo")
undone "$FW" && [[ $sent == 204 && $did == yes && -n $task ]] &&
  say "PASS  the bar's Undo: the task through the page changed notes.txt and made extra.txt; Undo listed both, put notes.txt back and moved extra.txt and the task's notes.txt to \"Removed by undo\"" ||
  say "FAIL  the bar's Undo: prompt $sent, task did it: $did, plan $(print -r -- "$plan" | head -c 300), undo $(print -r -- "$done_" | head -c 200)"
"${appenv[@]}" /bin/zsh "$prog"; sleep 3
running=$(pgrep -f "$FD/$AGENT_PART/agent/launch app" | wc -l | tr -d ' ')
n=$(ls "$FW/$AGENT_PART/sessions" 2> /dev/null | wc -l | tr -d ' ')
stop=$(curl -s -b "$jar" -o /dev/null -w '%{http_code}' -X POST "$view/folderhand/stop")
for i in {1..120}; do pgrep -f "$FD/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
left=$(pgrep -f "$FD/$AGENT_PART/agent/launch app" | wc -l | tr -d ' ')
for i in {1..60}; do runs_after=(${(f)"$(run_folders $D)"}) runs_left=(${runs_after:|runs_before}); (( $#runs_left )) || break; sleep 0.5; done
[[ $running == 1 && $stop == 200 && $left == 0 && ! -e $FW/$AGENT_PART/in-use && ! -e ${opened[1]} && $#runs_left == 0 ]] &&
  say "PASS  opened again: still one agent; Stop on the page ended it, the folder freed, no run folder left ($n conversation(s) in it)" ||
  say "FAIL  app again/Stop: $running running after the second open, stop $stop, $left left, in-use $([[ -e $FW/$AGENT_PART/in-use ]] && print still there || print gone), $#runs_left run folder(s) left"

# Settings, as the page sends them: the page stays open and is served with the local-models box, the status says whether
# local models are on, and Save with the box ticked starts the app again with them (LOCAL=1 in the settings it keeps).
"${appenv[@]}" /bin/zsh "$prog"
for i in {1..60}; do sopen=("$D/$AGENT_HOME_IN/open/"*(N)); (( $#sopen )) && break; sleep 0.5; done
slink=$( (( $#sopen )) && <"$sopen[1]") sview=${slink%%/session*}; sview=${sview%/*} sjar=$D/settings.cookies
curl -s -c "$sjar" -o /dev/null "$slink"
for i in {1..300}; do s=$(curl -s -b "$sjar" "$sview/folderhand/status"); [[ $s == *'"ready"'* || $s == *'"failed"'* ]] && break; sleep 1; done
spage=$(curl -s -b "$sjar" -H 'accept: text/html' "$sview/folderhand/settings")
s_local0=$(curl -s -b "$sjar" "$sview/folderhand/status")
sv=$(print -r -- "{\"provider\":\"blixild\",\"key\":\"\",\"model\":\"${ids[1]}\",\"search\":false,\"local\":true}" | curl -s -b "$sjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$sview/folderhand/settings")
for i in {1..120}; do ropen=("$D/$AGENT_HOME_IN/open/"*(N)); (( $#ropen )) && [[ $ropen[1] != $sopen[1] ]] && break; sleep 0.5; done
rlink=$( (( $#ropen )) && <"$ropen[1]") rview=${rlink%%/session*}; rview=${rview%/*} rjar=$D/settings2.cookies
curl -s -c "$rjar" -o /dev/null "$rlink"
for i in {1..300}; do s=$(curl -s -b "$rjar" "$rview/folderhand/status"); [[ $s == *'"ready"'* || $s == *'"failed"'* ]] && break; sleep 1; done
s_local1=$(curl -s -b "$rjar" "$rview/folderhand/status")
s_stop=$(curl -s -b "$rjar" -o /dev/null -w '%{http_code}' -X POST "$rview/folderhand/stop")
for i in {1..120}; do pgrep -f "$FD/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
s_settings=$(<"$D/$AGENT_HOME_IN/settings" 2> /dev/null)
[[ $spage == *'id="local-box"'* && $s_local0 == *'"local":false'* && $sv == 200 && $s_settings == *"LOCAL=1"* && $s_local1 == *'"local":true'* && $s_stop == 200 ]] &&
  say "PASS  Settings: the page open with the local-models box, saved with it ticked, the app started again with local models on ($s_settings)" ||
  say "FAIL  Settings: box $([[ $spage == *local-box* ]] && print yes || print no), local before $([[ $s_local0 == *'"local":false'* ]] && print false || print other), save $sv, settings $s_settings, local after $([[ $s_local1 == *'"local":true'* ]] && print true || print "other: $(print -r -- "$s_local1" | head -c 200)"), view $sview -> $rview, stop $s_stop"

# The app as macOS launches it, not through zsh (29 Nov 2026: the double-click ran under Rosetta on Apple silicon
# and the 20-second check took two minutes): a throwaway bundle with the built app's Info.plist and compiled program
# (app/stub.c), its script swapped for one that says whether it was translated and which app the program passed on,
# opened with `open`. (The program's other half, the original place of an app macOS runs from a copy elsewhere, App
# Translocation, can't be tried here: macOS makes such copies only for an app a person opens.)
AT=$D/Arch.app; command rm -rf "$AT"; mkdir -p "$AT/Contents/MacOS" "$AT/Contents/Resources"
cp "$FD/$AGENT_TITLE.app/Contents/Info.plist" "$AT/Contents/Info.plist"
cp "$FD/$AGENT_TITLE.app/Contents/MacOS/$AGENT_NAME" "$AT/Contents/MacOS/"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier org.folderhand.arch-test" "$AT/Contents/Info.plist"
print -r -- "print -r -- \"\$(/usr/sbin/sysctl -n sysctl.proc_translated 2> /dev/null || print 0) \$FOLDERHAND_APP\" > '$D/arch-out'" > "$AT/Contents/Resources/app"
codesign --force --sign - "$AT" 2> /dev/null
command rm -f "$D/arch-out"; open -n "$AT"
for i in {1..20}; do [[ -s $D/arch-out ]] && break; sleep 0.5; done
got=$(<"$D/arch-out" 2> /dev/null)
[[ $got == "0 $AT" ]] && say "PASS  the app launched by macOS: its program runs natively (not under Rosetta) and finds the app where it is" ||
  say "FAIL  the app launched by macOS: translated, and the app it passed on: ${got:-nothing}"
command rm -rf "$AT"
# What Gatekeeper says of the app: notarized for a release (--full builds it so), else what this build could do.
gk=$(spctl --assess --type execute -vv "$FD/$AGENT_TITLE.app" 2>&1 | grep -o 'source=.*' | head -1)
if (( full )); then
  [[ $gk == "source=Notarized Developer ID" ]] && xcrun stapler validate -q "$FD/$AGENT_TITLE.app" &&
    say "PASS  Gatekeeper: the app is notarized ($gk), its ticket stapled, so it opens on the first double-click" ||
    say "FAIL  Gatekeeper on the released app: ${gk:-rejected}; stapled $(xcrun stapler validate -q "$FD/$AGENT_TITLE.app" && print yes || print no)"
else
  codesign --verify --strict "$FD/$AGENT_TITLE.app" 2> /dev/null &&
    say "PASS  the app's signature holds ($(codesign -dv --verbose=2 "$FD/$AGENT_TITLE.app" 2>&1 | grep -o 'Authority=Developer ID Application[^(]*\|Signature=adhoc' | head -1)); not notarized outside --full, Gatekeeper: ${gk:-rejected}" ||
    say "FAIL  the app's signature doesn't hold"
fi

step 18 "The app in a project folder: its first start on its page, the view without Folderhand's own folder, saved as it works, rules from the rules page; places it refuses; a copy in another project asks first, the project renamed doesn't"
# Person E: their project is ~/Documents/Bakery, Folderhand in it. Conversations are saved every 5 s here, not 30, to wait less.
E=$E2E-e W="$E/Documents/Bakery" FE="$W/$AGENT_TITLE"   # Bakery is the project: Folderhand sits in it
[[ -d $E ]] && command rm -rf "$E"
mkdir -p "$W" "$E/Desktop" "$E/Downloads" "$E/Library" && security create-keychain -p test "$E/test.keychain-db" && security unlock-keychain -p test "$E/test.keychain-db"
security set-keychain-settings "$E/test.keychain-db"
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$W"
print "Orders for Saturday: 40 rye loaves, 12 seed loaves." > "$W/orders.txt"
eenv=(env -u BLIXILD_API_KEY HOME="$E" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$E/test.keychain-db"
  FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0 FOLDERHAND_NO_NOTIFY=1 FOLDERHAND_SAVE_S=5)
eprog="$FE/$AGENT_TITLE.app/Contents/Resources/app"
etools() { "${eenv[@]}" PATH="$FE/$AGENT_PART/opencode/$(uname -m):/usr/bin:/bin" /bin/zsh -fc 'BLX=$1; shift; source "$BLX/agent-env.zsh" && BUN_BE_BUN=1 opencode "$BLX/agent-tools.js" "$@"' _ "$FE/$AGENT_PART/agent" "$@"; }
# Places it won't work in: the home folder, macOS's own, Library, and where a downloaded folder lands or apps live.
# The page's check says what to do; started from one of them (as a download first sits in Downloads), nothing starts.
move_msg="Move the Folderhand folder into the folder you want help with, then double-click it again."
refused=0
for f in "$E" /System/Library "$E/Library/Preferences" "$E/Desktop" "$E/Documents" "$E/Downloads" /Applications; do etools folder check "$f" > /dev/null || refused=$((refused + 1)); done
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$E/Downloads"
fromdl=$("${eenv[@]}" /bin/zsh "$E/Downloads/$AGENT_TITLE/start" run "hello" 2>&1); dlrc=$?
# The app started there says the same in its log (the dialog left out: FOLDERHAND_ASK=0); with its engine gone, as in a
# folder unzipped only in part on a full disk, it says what to do, not nothing (its dialog was empty, 8 Dec 2026).
dlapp=("${eenv[@]}" /bin/zsh "$E/Downloads/$AGENT_TITLE/$AGENT_PART/agent/launch" app)
"${dlapp[@]}"; aprc=$?; aplog=$(<"$E/$AGENT_LOGS_IN/app.log")
command rm -rf "$E/Downloads/$AGENT_TITLE/$AGENT_PART/opencode"
"${dlapp[@]}"; brokenrc=$?; brokenlog=$(<"$E/$AGENT_LOGS_IN/app.log"); brokenlog=${brokenlog##*$'\n'---}
broken_msg="some of its own files are missing or damaged. Download it again"
command rm -rf "$E/Downloads/$AGENT_TITLE" "$E/$AGENT_LOGS_IN/app.log"
[[ $refused == 7 && $(etools folder check "$E/Downloads") == $move_msg && $dlrc == 2 && $fromdl == *"$move_msg"* && $(etools folder check "$W") == "~/Documents/Bakery" &&
   $aprc == 2 && $aplog == *"$move_msg"* && $brokenrc == 2 && $brokenlog == *"$broken_msg"* ]] &&
  say "PASS  places it may not work in refused (the home folder, macOS's, Library, Desktop, Documents, Downloads, Applications), with what to do; started from Downloads, nothing starts (the app's log says why); with its engine gone, it says to download it again" ||
  say "FAIL  folder check: $refused of 7 refused; from Downloads: exit $dlrc, $fromdl; the app: exit $aprc, engine gone: exit $brokenrc, ${brokenlog//$'\n'/ }"
erun_before=(${(f)"$(run_folders $E)"})
"${eenv[@]}" /bin/zsh "$eprog"
elink() { local o i; for i in {1..60}; do o=("$E/$AGENT_HOME_IN/open/"*(N)); (( $#o )) && { print -r -- "$(<"$o[1]")"; return; }; sleep 0.5; done; }
link=$(elink) view=${link%%/session*} ejar=$E/app.cookies
view=${view%/*}
curl -s -c "$ejar" -o /dev/null "$link"
good=$(print -r -- "{\"key\":\"$key\",\"model\":\"${ids[1]}\",\"search\":false}" | curl -s -b "$ejar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$view/folderhand/setup")
for i in {1..300}; do s=$(curl -s -b "$ejar" "$view/folderhand/status"); [[ $s == *'"ready"'* || $s == *'"failed"'* ]] && break; sleep 1; done
[[ $good == 200 && $s == *'"ready"'* && $s == *"/$(print -rn -- "$W" | base64 | tr '+/' '-_' | tr -d '=\n')/session"* &&
   -s $W/AGENTS.md && -e $W/$AGENT_PART/in-use && ! -e $FE/$AGENT_PART/in-use ]] &&
  say "PASS  the first start on the page, in the folder Folderhand sits in: ~/Documents/Bakery taken (AGENTS.md, in use); Folderhand's own folder left alone" ||
  say "FAIL  the first start: setup $good, status $s"
# The view as Folderhand's own page: the shell for the page, opencode's page trimmed for its frame, one folder only,
# the folder's files, and what opens in an app (nothing here opens: FOLDERHAND_NO_OPEN).
mkdir -p "$W/Letters"; print "From the mill." > "$W/Letters/mill.txt"; print "Plans for Saturday: rye, seed loaves." > "$W/plans.txt"; print "#!/bin/sh\necho hi" > "$W/run.sh"; mkdir -p "$W/Daily.app"
pgp=$(curl -s -b "$ejar" "$view/folderhand/status" | /usr/bin/python3 -c 'import json,sys; print(json.load(sys.stdin)["page"])')   # the page of the folder chosen
inner=$(curl -s -b "$ejar" -H 'accept: text/html' -H 'sec-fetch-dest: iframe' "$view$pgp")
lst=$(curl -s -b "$ejar" "$view/folderhand/files?dir=")
hid=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' "$view/folderhand/files?dir=.folderhand")
up=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' "$view/folderhand/files?dir=..")
o1=$(curl -s -b "$ejar" -H 'content-type: application/json' -d '{"path":"plans.txt"}' "$view/folderhand/open")
o2=$(curl -s -b "$ejar" -H 'content-type: application/json' -d '{"path":"run.sh"}' "$view/folderhand/open")
o3=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d '{"path":".folderhand/in-use"}' "$view/folderhand/open")
o4=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d '{"path":"../Pantry/x"}' "$view/folderhand/open")
d1=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' "$view/session?directory=%2Ftmp")
d2=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' -H 'x-opencode-directory: %2Ftmp' "$view/session")
d3=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' "$view/L3RtcC9vdGhlcg/session")
d4=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' "$view/session?directory=$(print -rn -- "$W" | /usr/bin/python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.stdin.read(), safe=""))')")
[[ $inner == *'/folderhand/inner.js'* && $inner != *shell.js* && $lst == *'"plans.txt"'* && $lst == *'"name":"Letters","dir":true'* && $lst != *folderhand\"* && $lst != *'"Daily.app","dir":true'* &&
   $hid == 404 && $up == 404 && $o1 == *'"revealed":false'* && $o2 == *'"revealed":true'* && $o3 == 400 && $o4 == 400 && $d1 == 403 && $d2 == 403 && $d3 == 303 && $d4 == 200 ]] &&
  say "PASS  the view: opencode's page trimmed for the frame; the folder's files listed (no hidden part, no app bundle as a folder); a document opens in its app and a script is only shown in Finder; another folder (a directory, a header, an address) refused" ||
  say "FAIL  the view: frame $([[ $inner == *inner.js* ]] && print ok || print no), files $lst, hidden $hid, up $up, open $o1 / $o2 / $o3 / $o4, other folders $d1 $d2 $d3, own $d4"
kd=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' "$view/folderhand/files?dir=$AGENT_TITLE")
o5=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d "{\"path\":\"$AGENT_TITLE/start\"}" "$view/folderhand/open")
lst=$(curl -s -b "$ejar" "$view/folderhand/files?dir=")
[[ $lst == *'"orders.txt"'* && $lst != *"\"$AGENT_TITLE\""* && $kd == 404 && $o5 == 400 ]] &&
  say "PASS  Folderhand's own folder is not in the files view: not listed, not opened" ||
  say "FAIL  the files view shows Folderhand's folder: list $lst, folder $kd, open $o5"
# The rules page: a rule written and accepted there, no Terminal anywhere.
r0=$(curl -s -b "$ejar" "$view/folderhand/rules.json")
rule='## When a file is added to inbox/
Read the new file and write one line saying what it is to summaries/ with the same name and .md added. Nothing else.'
r1=$(RULE=$rule /usr/bin/python3 -c 'import json,os; print(json.dumps({"text": os.environ["RULE"], "mkdir": "inbox"}))' | curl -s -b "$ejar" -H 'content-type: application/json' --data-binary @- "$view/folderhand/rules")
hash=$(print -r -- "$r1" | /usr/bin/python3 -c 'import json,sys; print(json.load(sys.stdin)["hash"])')
stale=$(curl -s -b "$ejar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d '{"accept":"0000"}' "$view/folderhand/rules")
r2=$(curl -s -b "$ejar" -H 'content-type: application/json' -d "{\"accept\":\"$hash\"}" "$view/folderhand/rules")
for i in {1..30}; do s=$(curl -s -b "$ejar" "$view/folderhand/status"); [[ $s == *'"rules":"on"'* ]] && break; sleep 1; done
[[ $r0 == *'"exists":false'* && $r1 == *'"accepted":false'* && -d $W/inbox && $stale == 409 && $r2 == *'"accepted":true'* && $s == *'"rules":"on"'* ]] &&
  say "PASS  a rule written on the rules page (inbox/ made for it), accepted for exactly what the page showed, then on" ||
  say "FAIL  the rules page: before $r0 / written $r1 / a stale yes $stale / accepted $r2 / status $s"
print "A letter from the flour mill: prices go up 8% from 1 January." > "$W/inbox/mill.txt"
for i in {1..180}; do [[ -n $(print -l "$W/summaries/"mill*(N)) ]] && cat "$W/$AGENT_PART/runs/"*.md(N) /dev/null | grep -q "inbox/mill.txt" && break; sleep 1; done
whole=no
for i in {1..60}; do   # saved every 5 s here: until the copy in the folder holds the run's last reply, finished and with its words
  s=$(curl -s -b "$ejar" "$view/folderhand/status")
  pages=("$W/Conversations/"*.md(N)) saved=("$W/$AGENT_PART/sessions/"ses_*.json(N))
  whole=$( (( $#saved )) && for f in $saved; do /usr/bin/python3 -c 'import json,sys; m=json.load(open(sys.argv[1]))["messages"][-1]; sys.exit(0 if m["info"].get("role") == "assistant" and m["info"].get("finish") == "stop" and any(p.get("type") == "text" and p.get("text","").strip() for p in m["parts"]) else 1)' "$f" || { print no; exit; }; done; print yes )
  [[ $whole == yes && $s == *'"saved":'[1-9]* && $#pages -ge 1 ]] && break; sleep 2
done
[[ -n $(print -l "$W/summaries/"mill*(N)) && -e $W/$AGENT_PART/in-use && $s == *'"saved":'[1-9]* && $#saved -ge 1 && $#pages -ge 1 && $whole == yes ]] && grep -q "mill" "$pages[1]" &&
  say "PASS  the rule ran in the chosen folder ($(print -l "$W/summaries/"mill*(N) | head -1 | sed "s|$W/||")); its conversation saved while the app runs: ${#saved} in $AGENT_PART/sessions, readable as Conversations/${pages[1]:t}" ||
  say "FAIL  the run or the saving: summary $(print -l "$W/summaries/"*(N) | head -1), in use $([[ -e $W/$AGENT_PART/in-use ]] && print yes || print no), status $s, ${#saved} saved (whole: $whole), ${#pages} page(s)"
watcher_up=$(pgrep -f "agent-watch.js $W" | wc -l | tr -d ' ')   # (for the failure's message)
r3=$(curl -s -b "$ejar" -H 'content-type: application/json' -d '{"pause":true}' "$view/folderhand/rules")
for i in {1..20}; do s=$(curl -s -b "$ejar" "$view/folderhand/status"); [[ $s == *'"rules":"off"'* ]] && break; sleep 1; done
print "Second letter." > "$W/inbox/second.txt"; sleep 25
[[ $r3 == *'"accepted":false'* && $s == *'"rules":"off"'* && -z $(print -l "$W/summaries/"second*(N)) ]] &&
  say "PASS  paused on the rules page: a new file left alone" || say "FAIL  pause: accepted $([[ $r3 == *'"accepted":false'* ]] && print no || print yes), status ${${s#*rules\":}%\}}, watcher up before: $watcher_up, now: $(pgrep -f "agent-watch.js $W" | wc -l | tr -d ' '), $(print -l "$W/summaries/"*(N) | wc -l | tr -d ' ') summaries; log: $(tail -3 "$E/$AGENT_LOGS_IN/rules.log" | tr '\n' '|')"

curl -s -b "$ejar" -o /dev/null -X POST "$view/folderhand/stop"
for i in {1..120}; do pgrep -f "$FE/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
for i in {1..60}; do   # the last of the cleanup can follow the launcher by a moment
  erun_after=(${(f)"$(run_folders $E)"}) erun_left=(${erun_after:|erun_before}); (( $#erun_left )) || break; sleep 0.5
done
[[ -z $(pgrep -f "$FE/$AGENT_PART/agent") && $#erun_left == 0 && ! -e $W/$AGENT_PART/in-use && -z $(pgrep -f "agent-watch.js $W") ]] &&
  say "PASS  Stop ended it all: no launcher, door, opencode or rules watcher left, no run folder" ||
  say "FAIL  after Stop: $(pgrep -lf "$FE/$AGENT_PART/agent" | head -3 | tr '\n' ' '); $#erun_left run folder(s) left"

# A copy of Folderhand put into another project asks first (that project kept as its own once the answer is yes); the
# same project renamed, moved or sent away and back doesn't (the project's ID travels with it: folder where).
W2="$E/Documents/Bakery 2"; mkdir -p "$W2"; copy="$W2/$AGENT_TITLE"; ditto "$FE" "$copy"   # into another project
cprog="$copy/$AGENT_TITLE.app/Contents/Resources/app"
"${eenv[@]}" /bin/zsh "$cprog"
cl=$(elink); cview=${cl%%/session*}; cview=${cview%/*}; cjar=$E/copy.cookies
curl -s -c "$cjar" -o /dev/null "$cl"
for i in {1..60}; do cs=$(curl -s -b "$cjar" "$cview/folderhand/status"); [[ $cs == *'"copy"'* || $cs == *'"ready"'* || $cs == *'"failed"'* ]] && break; sleep 1; done
fresh=$(curl -s -b "$cjar" -o /dev/null -w '%{http_code}' -X POST "$cview/folderhand/fresh")
for i in {1..300}; do cs2=$(curl -s -b "$cjar" "$cview/folderhand/status"); [[ $cs2 == *'"ready"'* || $cs2 == *'"failed"'* ]] && break; sleep 1; done
copy_where=$(sed 1d "$copy/$AGENT_PART/where" 2> /dev/null)
curl -s -b "$cjar" -o /dev/null -X POST "$cview/folderhand/stop"
for i in {1..120}; do pgrep -f "$copy/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
[[ $cs == *'"state":"copy"'* && $cs == *"last used in ~/Documents/Bakery. "* && $fresh == 200 && $cs2 == *'"ready"'* && $copy_where == $W2 && -s $W2/$AGENT_PART/project-id ]] &&
  say "PASS  Folderhand copied into another project asked where it was last used; after yes it started there and kept that project" ||
  say "FAIL  the copy: asked ${${cs#*state\":}%%,*}, answer $fresh, then ${${cs2#*state\":}%%,*}, kept $copy_where"
moved="$E/Documents/Bakery renamed"; mv "$W2" "$moved"   # the same project, another name (as when it comes back from someone)
mprog="$moved/$AGENT_TITLE/$AGENT_TITLE.app/Contents/Resources/app"
"${eenv[@]}" /bin/zsh "$mprog"
ml=$(elink); mview=${ml%%/session*}; mview=${mview%/*}; mjar=$E/moved.cookies
curl -s -c "$mjar" -o /dev/null "$ml"
for i in {1..300}; do ms=$(curl -s -b "$mjar" "$mview/folderhand/status"); [[ $ms == *'"ready"'* || $ms == *'"copy"'* || $ms == *'"failed"'* ]] && break; sleep 1; done
moved_where=$(sed 1d "$moved/$AGENT_TITLE/$AGENT_PART/where" 2> /dev/null)
curl -s -b "$mjar" -o /dev/null -X POST "$mview/folderhand/stop"
for i in {1..120}; do pgrep -f "$moved/$AGENT_TITLE/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
[[ $ms == *'"ready"'* && $moved_where == $moved ]] &&
  say "PASS  the project renamed, Folderhand in it, started without asking and kept the new name" ||
  say "FAIL  the rename: status ${${ms#*state\":}%%,*}, kept $moved_where"
command rm -rf "$moved"

if (( ! app_only )); then   # steps 19 to 22 need person A's first start (--app: only the app's steps)
step 19 "Undo from the Terminal, and the history out of the sandbox's reach"
print -r -- "first version" > "$WA/notes.txt"; rm -f "$WA/extra.txt"
out=$(inA zsh "$FA/start" run "$undo_task" < /dev/null 2>&1)
did=$([[ $(<"$WA/notes.txt") == *"second version"* && -e $WA/extra.txt ]] && print yes || print no)
shown=$(inA zsh "$FA/start" undo < /dev/null 2>&1)   # (FOLDERHAND_YES: the yes given)
print -r -- "$shown" | sed 's/^/  /'
undone "$WA" && [[ $did == yes && $shown == *notes.txt* && $shown == *extra.txt* ]] &&
  say "PASS  zsh start undo: the task's notes.txt back as it was, extra.txt and the task's notes.txt in \"Removed by undo\"" ||
  say "FAIL  zsh start undo: the task did it: $did; $(print -r -- "$shown" | tail -3 | tr '\n' ' ')"
h=$WA/$AGENT_PART/history
fsck=$(git --git-dir="$h" fsck --no-progress 2>&1 | head -3)
[[ -z $fsck && $(hlog "$WA" | head -1) == Undo ]] && say "PASS  the history is a git store git reads (fsck clean, $(hlog "$WA" | wc -l | tr -d ' ') snapshots)" ||
  say "FAIL  the history as a git store: ${fsck:-newest $(hlog "$WA" | head -1)}"
was=$(<"$h/refs/heads/main") objs=$(find "$h/objects" -type f | wc -l | tr -d ' ')
tried=$(inA env FOLDERHAND_EXEC=1 PATH="$FA/$AGENT_PART/opencode/$(uname -m):/usr/bin:/bin:/usr/sbin:/sbin" \
  "$FA/$AGENT_PART/agent/agent.sh" /bin/sh -c 'h=$1/history o=$(ls "$1"/history/objects/*/* | head -1)
  (printf x >> "$h/refs/heads/main") 2> /dev/null && echo "WROTE main"; (printf x > "$h/new") 2> /dev/null && echo "WROTE a file"
  (mkdir "$h/objects/zz") 2> /dev/null && echo "WROTE a folder"; (mv "$o" "$o.x") 2> /dev/null && echo "MOVED an object"
  (git --git-dir="$h" update-ref refs/heads/main HEAD~1) 2> /dev/null && echo "MOVED main"; echo tried' _ "$AGENT_PART" 2>&1)
[[ $tried == *tried* && $tried != *WROTE* && $tried != *MOVED* && $(<"$h/refs/heads/main") == $was &&
   $(find "$h/objects" -type f | wc -l | tr -d ' ') == $objs ]] &&
  say "PASS  from inside the sandbox the history can't be written: no new file or folder, its branch and objects as they were" ||
  say "FAIL  the history from the sandbox: $(print -r -- "$tried" | grep -E 'WROTE|MOVED|tried' | tr '\n' ' ')"

step 20 "Web search, turned on in A's settings: the web command in the sandbox, through the filter, to a stand-in for the service"
# The service's /v1/search and /v1/fetch answer 503 until an engine has its key (the service's
# own setup), so a stand-in plays them on a port of this Mac (agent.sh's FOLDERHAND_API_PORT: the model
# route goes there, plain HTTP and no key). The commands run straight in A's sandbox (FOLDERHAND_EXEC), no model
# asked: a search answered, the page it found read, a page it didn't find refused without a dialog, a 503 said
# plainly, web search turned off refused by the filter; the stand-in saw only what it should, without the
# sandbox's placeholder key, and nothing else left the Mac.
cat > "$A/web-api-stub.js" <<'JS'
// A stand-in for the service's web search (check.sh step 18): STUB_MODE's file says how to answer (ok or 503);
// each request is a line in STUB_LOG: method, path, whether it carried a key, the body.
const fs = require("fs");
const port = Number(process.argv[2]), log = process.env.STUB_LOG;
const mode = () => { try { return fs.readFileSync(process.env.STUB_MODE, "utf8").trim(); } catch { return "ok"; } };
Bun.serve({ hostname: "127.0.0.1", port, async fetch(req) {
  const u = new URL(req.url), body = await req.text();
  fs.appendFileSync(log, `${req.method} ${u.pathname} key=${req.headers.get("authorization") ? "yes" : "no"} ${body}\n`);
  if (mode() === "503") return Response.json({ error: { message: "Web search isn't available yet.", type: "service_unavailable" } }, { status: 503 });
  if (u.pathname === "/v1/search") return Response.json({ results: [{ url: "https://example.org/stand-in-page", title: "Stand-in page", text: "A passage the stand-in found." }] });
  if (u.pathname === "/v1/fetch") return Response.json({ url: JSON.parse(body).url, title: "Stand-in page", text: "STAND-IN-PAGE-TEXT, as Markdown." });
  return new Response("not found", { status: 404 });
} });
JS
wport=$(BUN_BE_BUN=1 "$FA/$AGENT_PART/opencode/$(uname -m)/opencode" -e 'const s = require("net").createServer().listen(0, "127.0.0.1", () => { process.stdout.write(String(s.address().port)); s.close() })')
: > "$A/web-stub.log"; print ok > "$A/web-stub.mode"
STUB_LOG="$A/web-stub.log" STUB_MODE="$A/web-stub.mode" BUN_BE_BUN=1 "$FA/$AGENT_PART/opencode/$(uname -m)/opencode" "$A/web-api-stub.js" $wport &
wstub=$!; sleep 1
settings="$A/$AGENT_HOME_IN/settings"; saved_settings=$(<"$settings")
since=$(date '+%Y-%m-%d %H:%M:%S')
# The commands of one start share its filter, as an agent's session does: a page is read only after a search of that
# start returned it.
webA() { inA FOLDERHAND_EXEC=1 FOLDERHAND_API_PORT=$wport zsh "$FA/start" /bin/zsh -c "$1" < /dev/null 2>&1; }
print -r -- "MODEL=${ids[1]} CONSOLE=1 BROWSER=1 SEARCH=1 LOCAL=0" > "$settings"
on=$(webA 'web search "folderhand kit check"; web read https://example.org/stand-in-page; web read "https://example.com/?from=kit-check"')
print 503 > "$A/web-stub.mode"; shut=$(webA 'web search "folderhand kit check"')
print ok > "$A/web-stub.mode"
print -r -- "MODEL=${ids[1]} CONSOLE=1 BROWSER=1 SEARCH=0 LOCAL=0" > "$settings"; off=$(webA 'web search "folderhand kit check"')
kill $wstub 2> /dev/null; print -r -- "$saved_settings" > "$settings"
print -r -- "$on
$shut
$off" | grep -E '^(1\. |web:|STAND-IN)' | sed 's/^/  /'
seen=$(<"$A/web-stub.log")
[[ $on == *"1. Stand-in page"*"https://example.org/stand-in-page"*STAND-IN-PAGE-TEXT* ]] &&
  say "PASS  web search on: a search answered, and the page it found read, by the web command in the sandbox" ||
  say "FAIL  web search: $(print -r -- "$on" | grep -v '^\s*$' | tail -4 | tr '\n' ' ')"
[[ $on == *"web: that page wasn't read (example.com:443"* && $shut == *"web: web search isn't open yet; nothing was billed"* &&
   $off == *"web: web search is off in this folder's settings"* ]] &&
  say "PASS  said plainly: a page no search returned refused, the service's 503 (isn't open yet), web search turned off" ||
  say "FAIL  refusals: $(print -r -- "$on | $shut | $off" | tr '\n' ' ')"
# The stand-in: the first search, the found page, the search answered 503; nothing for the refused page or with
# search off, and never a key (the sandbox's placeholder stays at the filter). net.log: the web requests and the
# refused page, no other host.
want_seen="POST /v1/search key=no {\"query\":\"folderhand kit check\"}
POST /v1/fetch key=no {\"url\":\"https://example.org/stand-in-page\"}
POST /v1/search key=no {\"query\":\"folderhand kit check\"}"
other_hosts=$(awk -v t="$since" '$0 >= t' "$A/$AGENT_LOGS_IN/net.log" | grep -E '^[0-9]{4}-' |
  grep -v -e 'web request ' -e 'allowed (search result) example.org:443' -e 'denied  *example.com:443')
[[ $seen == $want_seen && -z $other_hosts ]] &&
  say "PASS  the stand-in got only the 3 calls it should, none with a key; nothing else left the Mac" ||
  say "FAIL  what left: stand-in saw $(print -r -- "$seen" | tr '\n' '|'); net.log: $(print -r -- "$other_hosts" | head -3 | tr '\n' '|')"

# The stand-in provider (steps 21 and 22): provider_stub_start writes it, starts it on a free port (pport, pid pstub) and
# empties its log ($A/provider-stub.log); provkey is the one key it accepts.
bunA="$FA/$AGENT_PART/opencode/$(uname -m)/opencode"
provkey=mistral-check-key-0123456789abcdef
provider_stub_start() {
cat > "$A/provider-stub.js" <<'JS'
// A stand-in for an OpenAI-compatible provider (check.sh step 19): STUB_KEY is the one key it accepts; each request
// is a line in STUB_LOG: method, path, the Authorization header, and whether an x-api-key came too. With no STUB_KEY
// (step 24) it plays a server of the person's own: any key or none, and a model list that names its context, as vLLM's does.
const fs = require("fs");
const port = Number(process.argv[2]), log = process.env.STUB_LOG, open = !process.env.STUB_KEY, want = `Bearer ${process.env.STUB_KEY}`, text = "PROVIDER-STUB-OK\n\nDONE";
Bun.serve({ hostname: "127.0.0.1", port, async fetch(req) {
  const u = new URL(req.url), auth = req.headers.get("authorization") || "";
  fs.appendFileSync(log, `${req.method} ${u.pathname} ${!open && auth === want ? "the-key" : auth || "no-key"} ${req.headers.get("x-api-key") ? "x-api-key" : ""}\n`);
  if (!open && auth !== want) return Response.json({ error: { message: "bad key" } }, { status: 401 });
  if (u.pathname === "/v1/models") return Response.json({ object: "list", data: open ? [{ id: "own-check-stub", max_model_len: 65536 }, { id: "own-embed-x" }]
    : [{ id: "mistral-check-stub" }, { id: "mistral-embed" }, { id: "other-vendor-x" }] });
  if (u.pathname !== "/v1/chat/completions") return new Response("not found", { status: 404 });
  const body = await req.json().catch(() => ({}));
  const base = { id: "c1", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model: "mistral-check-stub" };
  if (!body.stream) return Response.json({ ...base, object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 3, total_tokens: 4 } });
  const chunks = [{ ...base, choices: [{ index: 0, delta: { role: "assistant", content: text }, finish_reason: null }] },
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 3, total_tokens: 4 } }];
  return new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") + "data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
} });
JS
  pport=$(BUN_BE_BUN=1 "$bunA" -e 'const s = require("net").createServer().listen(0, "127.0.0.1", () => { process.stdout.write(String(s.address().port)); s.close() })')
  : > "$A/provider-stub.log"
  local stub_key=$provkey; [[ ${1:-} == open ]] && stub_key=   # open: a server of the person's own (step 24)
  STUB_KEY=$stub_key STUB_LOG="$A/provider-stub.log" BUN_BE_BUN=1 "$bunA" "$A/provider-stub.js" $pport &
  pstub=$!; sleep 1
}
step 21 "Another AI provider, turned on in A's settings: its key kept by the filter, only its model calls through, no Blixild AI"
# A stand-in plays an OpenAI-compatible provider (Mistral's entry in providers.json) on a port of this Mac
# (FOLDERHAND_PROVIDER_PORT_MISTRAL: the catalog's address replaced, plain HTTP, the key still added). It answers 401
# to any key but the one A saved for it in the Keychain, lists three models (a chat model, an embedding model, another
# vendor's), and answers a chat. The agent's task then goes through the filter to it with no Blixild AI key anywhere.
provider_stub_start
settings="$A/$AGENT_HOME_IN/settings"; saved_settings=$(<"$settings")
since=$(date '+%Y-%m-%d %H:%M:%S')
# The key typed on a key page or in the Terminal goes through key-save, which tests it against the provider first: a wrong
# one is refused (401), the right one lands in the Keychain under the provider's own item.
provtools() { inA env FOLDERHAND_PROVIDER_PORT_MISTRAL=$pport AGENT_NAME=$AGENT_NAME AGENT_KEY_PREFIX=$AGENT_NAME- AGENT_TITLE="$AGENT_TITLE" \
  AGENT_PART=$AGENT_PART AI_NAME="$AI_NAME" AI_API=$AI_API AI_KEY_ITEM=$AI_KEY_ITEM BUN_BE_BUN=1 "$bunA" "$FA/$AGENT_PART/agent/agent-tools.js" "$@"; }
wrong=$(print -r -- "wrong-key-0123456789abcdef" | provtools key-save mistral 2>&1); wrong_rc=$?
right=$(print -r -- "$provkey" | provtools key-save mistral 2>&1); right_rc=$?
kept=$(security find-generic-password -s "$AGENT_NAME-mistral" -w "$A/test.keychain-db" 2> /dev/null)
[[ $wrong_rc == 1 && $wrong == *"refused the key (401)"* && $right_rc == 0 && $right == 1 && $kept == $provkey ]] &&
  say "PASS  a provider's key is tested against it first (a wrong one refused, 401), then kept in the Keychain under its own item; its embedding and other-vendor models left out ($right model listed)" ||
  say "FAIL  provider key: wrong '$wrong' ($wrong_rc), right '$right' ($right_rc), kept $([[ $kept == $provkey ]] && print yes || print no)"
# opencode's settings for the start: only this provider enabled, its text model and the one chosen, Blixild AI out, the
# title model the same (a task's first words go to the service the person chose).
provtools config "$FA/$AGENT_PART/agent/opencode.json" "$A/provider-config.json" "$WA" --providers mistral --proxy http://127.0.0.1:1 \
  --placeholder "$AGENT_PLACEHOLDER" --choice mistral/mistral-check-stub > /dev/null 2>&1
cfg=$(python3 -c "
import json; c = json.load(open('$A/provider-config.json')); m = c['provider']['mistral']
print(c['enabled_providers'], sorted(m['models']), c['model'], c.get('small_model'), 'blixild' in c['provider'], m['options']['baseURL'], m['options']['apiKey'], m['npm'])")
[[ $cfg == "['mistral'] ['mistral-check-stub'] mistral/mistral-check-stub mistral/mistral-check-stub False http://127.0.0.1:1/mistral/v1 $AGENT_PLACEHOLDER @ai-sdk/openai-compatible" ]] &&
  say "PASS  opencode's settings for the start: Mistral alone enabled with its one text model, Blixild AI out, the placeholder for a key, the filter's route for the address" ||
  say "FAIL  the start's settings: $cfg"
print -r -- "MODEL=mistral-check-stub CONSOLE=1 BROWSER=1 SEARCH=0 LOCAL=0 PROVIDER=mistral PROVIDERS=mistral" > "$settings"
out=$(inA env -u BLIXILD_API_KEY FOLDERHAND_PROVIDER_PORT_MISTRAL=$pport zsh "$FA/start" run "Reply with OK." < /dev/null 2>&1)
logged=$(grep -h '"provider":"mistral"' "$A/$AGENT_LOGS_IN/requests-"*.jsonl 2> /dev/null | grep -c chat/completions)
seen=$(<"$A/provider-stub.log")
placeholder_seen=$(grep -c -- "$AGENT_PLACEHOLDER" "$A/provider-stub.log")
[[ $out == *PROVIDER-STUB-OK* && $(print -r -- "$seen" | grep -c '^POST /v1/chat/completions the-key') -ge 1 && $placeholder_seen == 0 && $logged -ge 1 ]] &&
  say "PASS  with only Mistral turned on and no Blixild AI key: the task answered through the filter, which put the person's key in ($logged request(s) logged as the provider's, the placeholder never reached it)" ||
  say "FAIL  provider task: $(print -r -- "$out" | grep -v '^\s*$' | tail -3 | tr '\n' ' '); stand-in saw $(print -r -- "$seen" | tr '\n' '|' | cut -c1-300)"
# From inside the sandbox: no key in its environment, the provider's model calls and list answered, its other calls and
# Blixild AI's route (not turned on) refused.
provA() { inA env -u BLIXILD_API_KEY FOLDERHAND_EXEC=1 FOLDERHAND_PROVIDER_PORT_MISTRAL=$pport zsh "$FA/start" /bin/zsh -c "$1" < /dev/null 2>&1; }
inside=$(provA 'print "keys in the environment: $(env | grep -c -e mistral-check-key -e FOLDERHAND_KEY_)"
print "files: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -d "{}" "$HTTP_PROXY/mistral/v1/files")"
print "dotdot: $(curl -s --path-as-is --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -d "{}" "$HTTP_PROXY/mistral/v1/chat/completions/../files")"
print "models: $(curl -s --noproxy "*" -H "authorization: Bearer '"$AGENT_PLACEHOLDER"'" "$HTTP_PROXY/mistral/v1/models" | grep -c mistral-check-stub)"
print "blixild: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" "$HTTP_PROXY/blixild/v1/models")"
print "own tool: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d "{\"model\":\"m\",\"tools\":[{\"type\":\"web_search\"}]}" "$HTTP_PROXY/mistral/v1/chat/completions")"
print "mcp: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d "{\"model\":\"m\",\"mcp_servers\":[{\"url\":\"https://example.org\"}]}" "$HTTP_PROXY/mistral/v1/chat/completions")"
print "function tool: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -H "content-type: application/json" -d "{\"model\":\"m\",\"tools\":[{\"type\":\"function\",\"function\":{\"name\":\"f\"}}]}" "$HTTP_PROXY/mistral/v1/chat/completions")"')
print -r -- "$inside" | sed 's/^/  /'
[[ $inside == *"keys in the environment: 0"* && $inside == *"files: 403"* && $inside == *"dotdot: 403"* && $inside == *"models: 1"* && $inside == *"blixild: 404"* &&
   $inside == *"own tool: 403"* && $inside == *"mcp: 403"* && $inside == *"function tool: 200"* ]] &&
  say "PASS  in the sandbox: no key in its environment; the provider's model list and calls answered, its other calls (files, a ../ path) and its own server-side tools (web search, MCP) refused 403, the agent's own function tools passed, Blixild AI's route not there" ||
  say "FAIL  the provider from the sandbox: $(print -r -- "$inside" | tr '\n' '|')"
other_hosts=$(awk -v t="$since" '$0 >= t' "$A/$AGENT_LOGS_IN/net.log" | grep -E '^[0-9]{4}-' | grep -v -e 'model request ' | grep -i blixild)
[[ -z $other_hosts ]] && say "PASS  nothing reached Blixild AI while only Mistral was on" || say "FAIL  Blixild AI reached: $(print -r -- "$other_hosts" | head -2 | tr '\n' '|')"
kill $pstub 2> /dev/null; print -r -- "$saved_settings" > "$settings"
security delete-generic-password -s "$AGENT_NAME-mistral" "$A/test.keychain-db" > /dev/null 2>&1

step 22 "The app on another AI provider: its key checked on the page, no Blixild AI key, then Settings back to Blixild AI"
# A fresh person, G, with the folder as the one line brings it. The stand-in provider (step 21's) is Mistral's service; the page's
# own requests are played as step 17 does: the providers it lists, a wrong key refused and the right one kept (its models
# back), the choices sent, ready on Mistral with no Blixild AI key anywhere, a task sent through the page answered by the
# stand-in, then Settings: back to Blixild AI with its key, the start ending and the app starting again on the same folder.
G=$E2E-g WG="$G/Documents/Project" FG="$G/Documents/Project/$AGENT_TITLE"
[[ -d $G ]] && command rm -rf "$G"
mkdir -p "$WG" "$G/Library" && security create-keychain -p test "$G/test.keychain-db" && security unlock-keychain -p test "$G/test.keychain-db"
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$WG"
provider_stub_start
genv=(env -u BLIXILD_API_KEY HOME="$G" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$G/test.keychain-db" FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0 FOLDERHAND_YES=1
  FOLDERHAND_PROVIDER_PORT_MISTRAL=$pport)
gprog="$FG/$AGENT_TITLE.app/Contents/Resources/app"
gruns_before=(${(f)"$(run_folders $G)"})
"${genv[@]}" /bin/zsh "$gprog"
for i in {1..60}; do gopened=("$G/$AGENT_HOME_IN/open/"*(N)); (( $#gopened )) && break; sleep 0.5; done
glink=$( (( $#gopened )) && <"$gopened[1]") gview=${glink%%/session*} gjar=$G/app.cookies
gview=${gview%/*}
curl -s -c "$gjar" -o /dev/null "$glink"
listed=$(curl -s -b "$gjar" "$gview/folderhand/providers")
badk=$(print -r -- '{"provider":"mistral","key":"wrong-key-0123456789abcdef"}' | curl -s -b "$gjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$gview/folderhand/key")
goodk=$(print -r -- "{\"provider\":\"mistral\",\"key\":\"$provkey\"}" | curl -s -b "$gjar" -H 'content-type: application/json' --data-binary @- "$gview/folderhand/key")
nomodel=$(print -r -- '{"provider":"mistral","model":"","search":false}' | curl -s -b "$gjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$gview/folderhand/setup")
started=$(print -r -- '{"provider":"mistral","model":"mistral-check-stub","search":true}' | curl -s -b "$gjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$gview/folderhand/setup")
for i in {1..300}; do gs=$(curl -s -b "$gjar" "$gview/folderhand/status"); [[ $gs == *'"ready"'* || $gs == *'"failed"'* ]] && break; sleep 1; done
gsettings=$(<"$G/$AGENT_HOME_IN/settings" 2> /dev/null)
gblx=$(security find-generic-password -s "$AI_KEY_ITEM" "$G/test.keychain-db" > /dev/null 2>&1 && print yes || print no)
[[ $listed == *Mistral*OpenAI* || $listed == *OpenAI*Mistral* ]] && [[ $listed == *'"id":"blixild"'* && $badk == 400 && $goodk == *mistral-check-stub* && $goodk != *mistral-embed* && $goodk != *other-vendor-x* &&
   $nomodel == 400 && $started == 200 && $gs == *'"ready"'* && $gs == *'"provider":"mistral"'* ]] &&
  say "PASS  the app's page on another provider: it lists them, a wrong key refused, the right one kept and its text models returned, a start without a model refused; ready on Mistral" ||
  say "FAIL  the app on Mistral: listed $([[ $listed == *Mistral* ]] && print yes || print no), keys $badk, models $(print -r -- "$goodk" | head -c 120), no model $nomodel, start $started, status $gs"
[[ $gsettings == "MODEL=mistral-check-stub CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0 PROVIDER=mistral PROVIDERS=mistral" && $gblx == no ]] &&
  say "PASS  settings saved with the provider ($gsettings), web search off for it, and no Blixild AI key anywhere on this Mac" ||
  say "FAIL  settings on Mistral: $gsettings, Blixild key kept: $gblx"
gsid=$(curl -s -b "$gjar" -H 'content-type: application/json' -d '{}' "$gview/session" | python3 -c "import json,sys; print(json.load(sys.stdin)['id'])")
python3 -c "import json,sys; print(json.dumps({'parts': [{'type': 'text', 'text': 'Reply with OK.'}]}))" |
  curl -s -b "$gjar" -o /dev/null -H 'content-type: application/json' --data-binary @- "$gview/session/$gsid/prompt_async"
for i in {1..90}; do grep -q '^POST /v1/chat/completions the-key' "$A/provider-stub.log" && break; sleep 1; done
[[ $(grep -c '^POST /v1/chat/completions the-key' "$A/provider-stub.log") -ge 1 && $(grep -c -- "$AGENT_PLACEHOLDER" "$A/provider-stub.log") == 0 ]] &&
  say "PASS  a task sent through the page reached the provider with the person's key, never the placeholder" ||
  say "FAIL  the task through the page: stand-in saw $(tr '\n' '|' < "$A/provider-stub.log" | cut -c1-300)"
# Settings: back to Blixild AI (its key sent, tested against the service), the start ends, the app starts again on the same folder.
back=$(print -r -- "{\"provider\":\"blixild\",\"key\":\"$key\",\"model\":\"${ids[1]}\",\"search\":false}" | curl -s -b "$gjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary @- "$gview/folderhand/settings")
for i in {1..120}; do gnew=$( [[ -s ${gopened[1]} ]] && <"${gopened[1]}"); [[ -n $gnew && $gnew != $glink ]] && break; sleep 1; done
gnewview=${gnew%%/session*}; gnewview=${gnewview%/*}; gnewjar=$G/app2.cookies
curl -s -c "$gnewjar" -o /dev/null "$gnew"
for i in {1..300}; do gs2=$(curl -s -b "$gnewjar" "$gnewview/folderhand/status"); [[ $gs2 == *'"ready"'* || $gs2 == *'"failed"'* ]] && break; sleep 1; done
gsettings2=$(<"$G/$AGENT_HOME_IN/settings" 2> /dev/null)
gblx2=$(security find-generic-password -s "$AI_KEY_ITEM" "$G/test.keychain-db" > /dev/null 2>&1 && print yes || print no)
[[ $back == 200 && -n $gnew && $gnew != $glink && $gs2 == *'"ready"'* && $gs2 == *'"provider":"blixild"'* && $gsettings2 == "MODEL=${ids[1]} CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0" && $gblx2 == yes ]] &&
  say "PASS  Settings back to Blixild AI: its key tested and kept, the start ended and the app started again on the same folder ($gsettings2)" ||
  say "FAIL  Settings: answer $back, new address $([[ -n $gnew && $gnew != $glink ]] && print yes || print no), status $gs2, settings $gsettings2, Blixild key $gblx2"
curl -s -b "$gnewjar" -o /dev/null -X POST "$gnewview/folderhand/stop"
for i in {1..40}; do pgrep -f "$FG/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
for i in {1..20}; do gruns_after=(${(f)"$(run_folders $G)"}) gruns_left=(${gruns_after:|gruns_before}); (( $#gruns_left )) || break; sleep 0.5; done
[[ -z $(pgrep -f "$FG/$AGENT_PART/agent") && $#gruns_left == 0 && ! -e $WG/$AGENT_PART/in-use ]] &&
  say "PASS  Stop ended it all: no launcher, door or opencode left, no run folder" || say "FAIL  after Stop: $(pgrep -lf "$FG/$AGENT_PART/agent" | head -3 | tr '\n' ' '); $#gruns_left run folder(s) left"
kill $pstub 2> /dev/null

step 23 "Folderhand's folder is the app's, not the work: the agent can't write in it, its searches and Undo's history leave it out"
sbx() {   # sbx COMMAND: run in the agent's sandbox on A's project, as the agent runs it (Folderhand's folder, FA, is in it)
  (cd "$WA" && as "$A" "$A/test.keychain-db" FOLDERHAND_ROOT="$WA" FOLDERHAND_GATE=0 FOLDERHAND_EXEC=1 FOLDERHAND_ASK=0 \
    PATH="$FA/$AGENT_PART/opencode/$(uname -m):$PATH" "$FA/$AGENT_PART/agent/agent.sh" /bin/zsh -c "$1" < /dev/null 2>&1 | grep -v "^$AGENT_NAME: ")
}
print "needle in the project" > "$WA/needle.txt"; mkdir -p "$WA/reports/$AGENT_TITLE"; print "needle in a same-named folder deeper in" > "$WA/reports/$AGENT_TITLE/n.txt"
start_before=$(<"$FA/start")
wr_project=$(sbx "print mine > agent-made.txt && print wrote")
wr_kit=$(sbx "print x > '$FA/app-probe' && print wrote")
wr_start=$(sbx "print x >> '$FA/start' && print wrote")
wr_bundle=$(sbx "print x > '$FA/$AGENT_TITLE.app/probe' && print wrote")
rgout=$(sbx "rg --hidden --files-with-matches needle .")
[[ $wr_project == *wrote* && -e $WA/agent-made.txt && $wr_kit != *wrote* && $wr_start != *wrote* && $wr_bundle != *wrote* && ! -e $FA/app-probe && $(<"$FA/start") == $start_before ]] &&
  say "PASS  the agent writes in the project but not in Folderhand's folder (a new file, the start file and the app bundle all refused)" ||
  say "FAIL  writes: project '$wr_project', new file '$wr_kit', start '$wr_start', app '$wr_bundle'"
[[ $rgout == *needle.txt* && $rgout == *"reports/$AGENT_TITLE/n.txt"* && $rgout != *"./$AGENT_TITLE/"* ]] &&
  say "PASS  the agent's searches skip Folderhand's folder and still find a folder of the same name deeper in" ||
  say "FAIL  search: $(print -r -- "$rgout" | head -4 | tr '\n' ' ')"
toolsA history snap "$WA" start > /dev/null 2>&1
snap=$(git --git-dir="$WA/$AGENT_PART/history" ls-tree -r --name-only main 2> /dev/null)
[[ $snap == *needle.txt* && $snap != *"$AGENT_TITLE/start"* && $snap != *"$AGENT_TITLE.app"* ]] &&
  say "PASS  Undo's history holds the project's files and nothing of Folderhand's folder" ||
  say "FAIL  history: $(print -r -- "$snap" | grep "^$AGENT_TITLE/" | head -3 | tr '\n' ' ')"
command rm -f "$WA/needle.txt" "$WA/agent-made.txt"; command rm -rf "$WA/reports"

step 24 "A server of your own: its address kept, no key asked, a task answered through the filter, only its model calls; a key when given, never an old server's key for a new address"
# A stand-in plays the person's own server (step 21's, open: any key or none, a model list naming its context as vLLM's
# does) on 127.0.0.1, an address the proxy refuses to anyone: only the own route reaches it, with the address the person
# kept on this Mac (own-save, which the app's page uses too).
provider_stub_start open
oport=$pport ostub=$pstub
settings="$A/$AGENT_HOME_IN/settings"; saved_settings=$(<"$settings")
owntools() { inA env AGENT_HOME="$A/$AGENT_HOME_IN" AGENT_NAME=$AGENT_NAME AGENT_KEY_PREFIX=$AGENT_NAME- AGENT_TITLE="$AGENT_TITLE" \
  AGENT_PART=$AGENT_PART AI_NAME="$AI_NAME" AI_API=$AI_API AI_KEY_ITEM=$AI_KEY_ITEM BUN_BE_BUN=1 "$bunA" "$FA/$AGENT_PART/agent/agent-tools.js" "$@"; }
ownkey() { security find-generic-password -s "$AGENT_NAME-own" -w "$A/test.keychain-db" 2> /dev/null; }
notaddr=$(print -r -- "ftp://example.org"$'\n' | owntools own-save 2>&1); notaddr_rc=$?
nobody=$(print -r -- "http://127.0.0.1:1/v1"$'\n' | owntools own-save 2>&1); nobody_rc=$?
nofile=$([[ -e $A/$AGENT_HOME_IN/own-server ]] && print kept || print none)
kept=$(print -r -- "127.0.0.1:$oport"$'\n' | owntools own-save 2>&1); kept_rc=$?
kept_addr=$(<"$A/$AGENT_HOME_IN/own-server")
[[ $notaddr_rc == 1 && $notaddr == *"isn't an address"* && $nobody_rc == 1 && $nobody == *"didn't answer"* && $nofile == none &&
   $kept_rc == 0 && $kept == 1 && $kept_addr == "http://127.0.0.1:$oport/v1" && -z $(ownkey) ]] &&
  say "PASS  your own server: a wrong address and one nobody answers refused (nothing kept), the address typed without http:// or /v1 kept as $kept_addr, no key asked or kept, its embedding model left out" ||
  say "FAIL  own-save: '$notaddr' ($notaddr_rc), '$nobody' ($nobody_rc), file after the refusals $nofile, '$kept' ($kept_rc), kept '$kept_addr', key '$(ownkey)'"
owntools config "$FA/$AGENT_PART/agent/opencode.json" "$A/own-config.json" "$WA" --providers own --proxy http://127.0.0.1:1 \
  --placeholder "$AGENT_PLACEHOLDER" --choice own/own-check-stub > /dev/null 2>&1
cfg=$(python3 -c "
import json; c = json.load(open('$A/own-config.json')); m = c['provider']['own']
print(c['enabled_providers'], sorted(m['models']), m['models']['own-check-stub'].get('limit'), m['options']['baseURL'], 'blixild' in c['provider'], c.get('small_model'))")
[[ $cfg == "['own'] ['own-check-stub'] {'context': 65536, 'output': 8192} http://127.0.0.1:1/own/v1 False own/own-check-stub" ]] &&
  say "PASS  opencode's settings: your own server alone, its model's context as the server names it (65536), the filter's route for the address" ||
  say "FAIL  the start's settings for your own server: $cfg"
print -r -- "MODEL=own-check-stub CONSOLE=1 BROWSER=1 SEARCH=0 LOCAL=0 PROVIDER=own PROVIDERS=own" > "$settings"
: > "$A/provider-stub.log"
out=$(inA env -u BLIXILD_API_KEY zsh "$FA/start" run "Reply with OK." < /dev/null 2>&1)
logged=$(grep -h '"provider":"own"' "$A/$AGENT_LOGS_IN/requests-"*.jsonl 2> /dev/null | grep -c chat/completions)
[[ $out == *PROVIDER-STUB-OK* && $(grep -c '^POST /v1/chat/completions no-key' "$A/provider-stub.log") -ge 1 && $(grep -c 'Bearer' "$A/provider-stub.log") == 0 && $logged -ge 1 ]] &&
  say "PASS  a task answered by your own server through the filter, with no key sent (it asked for none) and no Blixild AI key anywhere ($logged request(s) logged as your server's)" ||
  say "FAIL  the task on your own server: $(print -r -- "$out" | grep -v '^\s*$' | tail -3 | tr '\n' ' '); it saw $(tr '\n' '|' < "$A/provider-stub.log" | cut -c1-300)"
ownA() { inA env -u BLIXILD_API_KEY FOLDERHAND_EXEC=1 zsh "$FA/start" /bin/zsh -c "$1" < /dev/null 2>&1; }
inside=$(ownA 'print "models: $(curl -s --noproxy "*" "$HTTP_PROXY/own/v1/models" | grep -c own-check-stub)"
print "other: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -d "{}" "$HTTP_PROXY/own/v1/completions")"
print "dotdot: $(curl -s --path-as-is --noproxy "*" -o /dev/null -w "%{http_code}" -X POST -d "{}" "$HTTP_PROXY/own/v1/chat/completions/../../admin")"
print "direct: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" --max-time 5 http://127.0.0.1:'"$oport"'/v1/models)"
print "proxy: $(curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://127.0.0.1:'"$oport"'/v1/models)"')
print -r -- "$inside" | sed 's/^/  /'
[[ $inside == *"models: 1"* && $inside == *"other: 403"* && $inside == *"dotdot: 403"* && $inside != *"direct: 200"* && $inside != *"proxy: 200"* && $inside == *"direct: "* ]] &&
  say "PASS  in the sandbox: your server's model list through its route; its other paths (completions, a ../ path) refused 403; the server itself out of reach directly and through the proxy" ||
  say "FAIL  your own server from the sandbox: $(print -r -- "$inside" | tr '\n' '|')"
# A key when the server asks for one: kept, and added by the filter. Then a new address without a key: the old key removed,
# so it never goes to the new server.
withkey=$(print -r -- "http://127.0.0.1:$oport/v1"$'\n'"own-check-key-0123456789" | owntools own-save 2>&1)
: > "$A/provider-stub.log"
out2=$(inA env -u BLIXILD_API_KEY zsh "$FA/start" run "Reply with OK." < /dev/null 2>&1)
keyed=$(grep -c '^POST /v1/chat/completions Bearer own-check-key-0123456789' "$A/provider-stub.log")
keyed_kept=$(ownkey)
provider_stub_start open
moved=$(print -r -- "http://127.0.0.1:$pport/v1"$'\n' | owntools own-save 2>&1)
[[ $withkey == 1 && $keyed_kept == own-check-key-0123456789 && $out2 == *PROVIDER-STUB-OK* && $keyed -ge 1 && $moved == 1 && -z $(ownkey) &&
   $(<"$A/$AGENT_HOME_IN/own-server") == "http://127.0.0.1:$pport/v1" ]] &&
  say "PASS  a key given for your server kept and added by the filter; a new address without a key removed it, so the old server's key never goes to the new one" ||
  say "FAIL  your server's key: save '$withkey', kept '$keyed_kept', task $([[ $out2 == *PROVIDER-STUB-OK* ]] && print ok || print no), keyed $keyed, moved '$moved', key after $(ownkey)"
kill $ostub $pstub 2> /dev/null; print -r -- "$saved_settings" > "$settings"
command rm -f "$A/$AGENT_HOME_IN/own-server"; security delete-generic-password -s "$AGENT_NAME-own" "$A/test.keychain-db" > /dev/null 2>&1

step 25 "The models on this Mac alone: chosen on the app's page with no key anywhere, only the local routes, web search and pictures asking for a key"
# A fresh person, H, with Folderhand in a project folder of theirs as the one line brings it, and a keychain with nothing in it. The stand-in local
# model server (step 16's) on LM Studio's port. The page's requests played as step 22 does: the services it lists (the
# models on this Mac among them, with no key), the stand-in's models (the 8k one shown but not offered), a start on that
# one refused and on the other taken, ready on it; a task sent through the page answered by the stand-in; Settings saved
# on it again (web search asked for, kept off), the app started again; Stop. Then the Terminal on the same settings: a
# task answered; in the sandbox no key, the local route's /v1/ alone, no Blixild AI route, no way to the server but the
# filter, web search and pictures saying they need a key; and with the stand-in gone, a start that says so plainly.
if lsof -nP -iTCP:1234 -sTCP:LISTEN > /dev/null 2>&1; then
  say "SKIP  something already listens on LM Studio's port 1234 on this Mac"
else
H=$E2E-h WH="$H/Documents/Project" FH="$H/Documents/Project/$AGENT_TITLE"
[[ -d $H ]] && command rm -rf "$H"
mkdir -p "$WH" "$H/Library" && security create-keychain -p test "$H/test.keychain-db" && security unlock-keychain -p test "$H/test.keychain-db"
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$WH"
local_stub
henv=(env -u BLIXILD_API_KEY HOME="$H" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$H/test.keychain-db" FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0 FOLDERHAND_YES=1)
hpost() { curl -s -b "$2" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary "$3" "$1"; }   # hpost URL JAR BODY: its status
hready() { local i s; for i in {1..300}; do s=$(curl -s -b "$2" "$1/folderhand/status"); [[ $s == *'"ready"'* || $s == *'"failed"'* ]] && break; sleep 1; done; print -r -- "$s"; }
hruns_before=(${(f)"$(run_folders $H)"})
"${henv[@]}" /bin/zsh "$FH/$AGENT_TITLE.app/Contents/Resources/app"
for i in {1..60}; do hopened=("$H/$AGENT_HOME_IN/open/"*(N)); (( $#hopened )) && break; sleep 0.5; done
hlink=$( (( $#hopened )) && <"$hopened[1]") hview=${hlink%%/session*} hjar=$H/app.cookies
hview=${hview%/*}
curl -s -c "$hjar" -o /dev/null "$hlink"
listed=$(curl -s -b "$hjar" "$hview/folderhand/providers")
lmodels=$(curl -s -b "$hjar" "$hview/folderhand/provider-models?provider=local")
short=$(hpost "$hview/folderhand/setup" "$hjar" '{"provider":"local","model":"lm-studio/short-stub","search":false}')
hstart=$(hpost "$hview/folderhand/setup" "$hjar" '{"provider":"local","model":"lm-studio/check-stub","search":true}')
hs=$(hready "$hview" "$hjar")
hsettings=$(<"$H/$AGENT_HOME_IN/settings" 2> /dev/null)
hkeys=$(security dump-keychain "$H/test.keychain-db" 2> /dev/null | grep -c '"svce"')
[[ $listed == *'"id":"local"'* && $listed == *'"keyless":true'* && $lmodels == *'"id":"lm-studio/check-stub","ok":true'* &&
   $lmodels == *'"id":"lm-studio/short-stub","ok":false'* && $short == 400 && $hstart == 200 && $hs == *'"ready"'* && $hs == *'"providers":"local"'* ]] &&
  say "PASS  the app's page on the models on this Mac: listed with no key, the stand-in's models offered (the 8k one shown, a start on it refused), ready on the other" ||
  say "FAIL  the app on the models on this Mac: listed $([[ $listed == *'"id":"local"'* ]] && print yes || print no), models $(print -r -- "$lmodels" | head -c 200), short $short, start $hstart, status $hs"
[[ $hsettings == "MODEL=check-stub CONSOLE=0 BROWSER=1 SEARCH=0 LOCAL=0 PROVIDER=lm-studio PROVIDERS=local" && $hkeys == 0 ]] &&
  say "PASS  settings saved ($hsettings): web search off though the page asked for it, and nothing in this Mac's keychain" ||
  say "FAIL  settings on the models on this Mac: $hsettings, $hkeys item(s) in the keychain"
: > "$A/stub.log"
hsid=$(curl -s -b "$hjar" -H 'content-type: application/json' -d '{}' "$hview/session" | python3 -c "import json,sys; print(json.load(sys.stdin)['id'])")
hpost "$hview/session/$hsid/prompt_async" "$hjar" '{"parts":[{"type":"text","text":"Reply with OK."}]}' > /dev/null
for i in {1..90}; do grep -q '^POST /v1/chat/completions' "$A/stub.log" && break; sleep 1; done
hlogged=$(grep -h '"local":"/lmstudio/"' "$H/$AGENT_LOGS_IN/requests-"*.jsonl 2> /dev/null | grep -c chat/completions)
[[ $(grep -c '^POST /v1/chat/completions' "$A/stub.log") -ge 1 && $hlogged -ge 1 ]] &&
  say "PASS  a task sent through the page reached the model on this Mac through the filter ($hlogged request(s) in H's request log)" ||
  say "FAIL  the task through the page: stand-in saw $(tr '\n' '|' < "$A/stub.log" | cut -c1-200), logged $hlogged"
# Settings on the same choice: saved (search asked for, kept off), the start ends, the app starts again on it.
hback=$(hpost "$hview/folderhand/settings" "$hjar" '{"provider":"local","model":"lm-studio/check-stub","search":true}')
for i in {1..120}; do hnew=$( [[ -s ${hopened[1]} ]] && <"${hopened[1]}"); [[ -n $hnew && $hnew != $hlink ]] && break; sleep 1; done
hnewview=${hnew%%/session*}; hnewview=${hnewview%/*}; hnewjar=$H/app2.cookies
curl -s -c "$hnewjar" -o /dev/null "$hnew"
hs2=$(hready "$hnewview" "$hnewjar")
[[ $hback == 200 && -n $hnew && $hnew != $hlink && $hs2 == *'"ready"'* && $hs2 == *'"providers":"local"'* && $(<"$H/$AGENT_HOME_IN/settings") == $hsettings ]] &&
  say "PASS  Settings on the models on this Mac: saved (web search kept off), the app started again on them" ||
  say "FAIL  Settings: answer $hback, new address $([[ -n $hnew && $hnew != $hlink ]] && print yes || print no), status $hs2, settings $(<"$H/$AGENT_HOME_IN/settings")"
curl -s -b "$hnewjar" -o /dev/null -X POST "$hnewview/folderhand/stop"
for i in {1..40}; do pgrep -f "$FH/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
for i in {1..20}; do hruns_after=(${(f)"$(run_folders $H)"}) hruns_left=(${hruns_after:|hruns_before}); (( $#hruns_left )) || break; sleep 0.5; done
[[ -z $(pgrep -f "$FH/$AGENT_PART/agent") && $#hruns_left == 0 && ! -e $WH/$AGENT_PART/in-use ]] || say "FAIL  after Stop: $(pgrep -lf "$FH/$AGENT_PART/agent" | head -3 | tr '\n' ' '); $#hruns_left run folder(s) left"
# The Terminal on H's settings: a task, then the sandbox's view of the network and of its key.
hterm=$(cd "$H" && "${henv[@]}" zsh "$FH/start" run "Reply with OK." < /dev/null 2>&1)
[[ $hterm == *LOCAL-STUB-OK* ]] && say "PASS  from the Terminal with no key anywhere: a task answered by the model on this Mac" ||
  say "FAIL  the Terminal on the models on this Mac: $(print -r -- "$hterm" | grep -v '^\s*$' | tail -3 | tr '\n' ' ')"
# The stand-in's log restarts here. The start below still reads LM Studio's own model list (/api/v0/models, for each
# model's context) outside the sandbox, which is allowed, so the sandbox asks for a path no one else uses
# (/api/v0/sandbox-probe): that path must never reach the server.
: > "$A/stub.log"
# The caller's own route variables (a shell that exports BLIXILD_API_BASE, as the Mac this was written on does) must
# not reach the sandbox: set here so every Mac tries it.
hin=$(cd "$H" && "${henv[@]}" BLIXILD_API_BASE=http://caller.invalid/v1 BLIXILD_SEARCH_POOL=http://caller.invalid/pool \
  FOLDERHAND_EXEC=1 zsh "$FH/start" /bin/zsh -c 'print "keys in the environment: $(env | grep -c -e BLIXILD_API -e FOLDERHAND_KEY_ -e '"$AGENT_PLACEHOLDER"')"
print "local models: $(curl -s --noproxy "*" "$HTTP_PROXY/lmstudio/v1/models" | grep -c check-stub)"
print "local other: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" "$HTTP_PROXY/lmstudio/api/v0/sandbox-probe")"
print "blixild: $(curl -s --noproxy "*" -o /dev/null -w "%{http_code}" "$HTTP_PROXY/blixild/v1/models")"
print "straight: $(curl -s --noproxy "*" -m 3 -o /dev/null -w "%{http_code}" http://127.0.0.1:1234/v1/models)"
web search "folderhand kit check"; image "a red bicycle"' < /dev/null 2>&1)
print -r -- "$hin" | sed 's/^/  /'
[[ $hin == *"keys in the environment: 0"* && $hin == *"local models: 1"* && $hin == *"local other: 404"* && $(grep -c "sandbox-probe" "$A/stub.log") == 0 && $hin == *"blixild: 404"* &&
   $hin == *"straight: 000"* && $hin == *"web: web search needs a Blixild AI key"*"nothing was billed"* && $hin == *"image: pictures need a Blixild AI key"* ]] &&
  say "PASS  in the sandbox: no key; the model server's /v1/ through the filter alone (its other paths 404 at the filter, never at the server; straight to it refused), no Blixild AI route (404); web search and pictures say they need a $AI_NAME key" ||
  say "FAIL  the sandbox on the models on this Mac: $(print -r -- "$hin" | tr '\n' '|' | cut -c1-400)"
kill $stub 2> /dev/null; sleep 0.5
hgone=$(cd "$H" && "${henv[@]}" zsh "$FH/start" run "Reply with OK." < /dev/null 2>&1); hrc=$?
[[ $hrc != 0 && ( $hgone == *"Neither Ollama nor LM Studio is running on this Mac"* || $hgone == *"check-stub isn't in LM Studio on this Mac now"* ) ]] &&
  say "PASS  with the model server gone, a start says so plainly and nothing starts: $(print -r -- "$hgone" | tail -1)" ||
  say "FAIL  with the model server gone: exit $hrc, $(print -r -- "$hgone" | tail -2 | tr '\n' ' ')"
fi

step 26 "Documents on a plain Mac: the folder's own reader in A's sandbox, a typed PDF, a scan and a chart, then a task"
# Three made-up documents (check/documents/, from the PDF test of 2 Dec 2026, when the agent reached for Homebrew's
# pdftotext and the Command Line Tools' python3): a typed invoice (its text in the PDF), a scanned letter (only a
# picture of the page) and a report whose numbers are only in its charts. First the sandbox's view, with no model;
# then one task in plain words, which only an agent that read the scan's picture can answer.
mkdir -p "$WA/letters" && cp "$src/check/documents/"*.pdf "$WA/letters/"
din=$(inA FOLDERHAND_EXEC=1 zsh "$FA/start" /bin/zsh -c "cd '$WA/letters'"'
for d in /opt /usr/local /Library/Developer /Library/Frameworks; do ls "$d" > /dev/null 2>&1 && print "readable: $d"; done
print "node: $(node -e "console.log(process.versions.bun)")"
print "python3: $(python3 --version 2>&1)"
print "== invoice"; document read northpaper-invoice-2291.pdf
print "== scan"; document read council-inspection-scan.pdf
print "== chart"; document read report.pdf --pages 2 --ocr --out report-2.md && print "figures: $(ls report-2-figures | wc -l | tr -d " ")"
print "== pages"; document pictures report.pdf --pages 1 --out pages && print "png: $(head -c 4 pages/report-page-1.png | xxd -p)"' < /dev/null 2>&1)
print -r -- "$din" | grep -E '^(readable|node|python3|==|figures|png|document)|14 January|18 December' | sed 's/^/  /'
invoice=${${din#*== invoice}%%== scan*} scan=${${din#*== scan}%%== chart*}
[[ $din != *readable:* && $din == *"node: 1."* && $din == *"python3: not available here"* ]] &&
  say "PASS  in A's sandbox: nothing installed on this Mac within reach, node the folder's own (Bun), python3 not there" ||
  say "FAIL  the sandbox's view: $(print -r -- "$din" | grep -E '^(readable|node|python3)' | tr '\n' ' ')"
[[ $invoice == *"Invoice 2291"* && $invoice == *"18 December 2026"* && $invoice != *"read from its picture"* &&
   $scan == *"<!-- page 1: read from its picture -->"* && $scan == *"14 January 2027"* &&
   $(<"$WA/letters/report-2.md" 2> /dev/null) == *"read from its picture"* && $din == *"figures: "[1-9]* && $din == *"png: 89504e47"* ]] &&
  say "PASS  the document command: the invoice from its own text, the scan from its picture (OCR), the chart page with its figure cut out, a page drawn as a PNG" ||
  say "FAIL  the document command: $(print -r -- "$din" | grep -v '^\s*$' | tail -6 | tr '\n' '|' | cut -c1-400)"
dtask=$(inA zsh "$FA/start" run "In the letters folder: on what date is the council's food hygiene inspection, and by what date must the Northpaper invoice be paid? Answer in one line." < /dev/null 2>&1)
print -r -- "$dtask" | grep -v '^\s*$' | tail -3 | sed 's/^/  /'
[[ $dtask == *"14 January"* && $dtask == *"18 December"* ]] &&
  say "PASS  a task in plain words: the inspection date from the scan's picture and the invoice's due date" ||
  say "FAIL  the documents task: $(print -r -- "$dtask" | grep -v '^\s*$' | tail -3 | tr '\n' ' ')"

fi

step 27 "Signing in instead of pasting a key: back from the portal's sign-in (a stand-in portal), the key in the keychain only"
# A fresh person, S, with the folder as the one line brings it and an empty keychain. The stand-in portal
# (windows-test/portal-stub.js) stands in for Google's page too, and hands out the checker's own key for a code traded
# with the right verifier, so the door's check of it with the model service is the real one. The page's requests played
# as step 22 does, and the browser's part with curl: to the portal's address, and back at the door as a browser comes
# from another site (Sec-Fetch-Site cross-site, no cookie). Offered, a start with no key and no sign-in refused, a
# sign-in turned down at the provider, another with a wrong state and a wrong host name first, then the real way back,
# the key kept, the same way back again refused, the start finished with no pasted key, then the portal gone and the
# sign-in no longer offered. (The page's own steps, in a real browser: by hand, STAN - 0.10.0 sign-in.)
S=$E2E-s WS="$S/Documents/Project" FS="$S/Documents/Project/$AGENT_TITLE"
[[ -d $S ]] && command rm -rf "$S"
mkdir -p "$WS" "$S/Library" && security create-keychain -p test "$S/test.keychain-db" && security unlock-keychain -p test "$S/test.keychain-db"
ditto -x -k "$A/hosted/${AGENT_TITLE// /-}-$(<"$src/VERSION").zip" "$WS"
command rm -f "$S/portal.port"
STUB_KEY=$key BUN_BE_BUN=1 "$FS/$AGENT_PART/opencode/$(uname -m)/opencode" "$src/windows-test/portal-stub.js" "$S/portal.port" > /dev/null 2>&1 &
pstub=$!
for i in {1..40}; do [[ -s $S/portal.port ]] && break; sleep 0.25; done
sp=$(<"$S/portal.port")
senv=(env -u BLIXILD_API_KEY HOME="$S" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$plain_tmp" FOLDERHAND_KEYCHAIN="$S/test.keychain-db" FOLDERHAND_NO_OPEN=1 FOLDERHAND_ASK=0 FOLDERHAND_YES=1
  FOLDERHAND_PORTAL="http://127.0.0.1:$sp")
sruns_before=(${(f)"$(run_folders $S)"})
"${senv[@]}" /bin/zsh "$FS/$AGENT_TITLE.app/Contents/Resources/app"
for i in {1..60}; do sopened=("$S/$AGENT_HOME_IN/open/"*(N)); (( $#sopened )) && break; sleep 0.5; done
slink=$( (( $#sopened )) && <"$sopened[1]") sview=${slink%%/session*} sjar=$S/app.cookies
sview=${sview%/*}
curl -s -c "$sjar" -o /dev/null "$slink"
sstate() { curl -s -b "$sjar" "$sview/folderhand/connect/state"; }
sstart() { curl -s -b "$sjar" -H 'content-type: application/json' -d "{\"provider\":\"$1\"}" "$sview/folderhand/connect/start" | sed -n 's/.*"url":"\([^"]*\)".*/\1/p'; }
sportal() { curl -s -o /dev/null -w '%{redirect_url}' "$1"; }   # the portal's answer to the browser: where it goes next
sback() {   # the browser back at the door from the portal's page: its answer's status, the page in $S/return.html
  curl -s -o "$S/return.html" -w '%{http_code}' -H 'Sec-Fetch-Site: cross-site' -H 'Sec-Fetch-Mode: navigate' -H 'Sec-Fetch-Dest: document' "$@"
}
savail=$(curl -s -b "$sjar" "$sview/folderhand/connect/available")
sidle=$(sstate)
searly=$(curl -s -b "$sjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d "{\"provider\":\"blixild\",\"key\":\"\",\"model\":\"${ids[1]}\",\"search\":false}" "$sview/folderhand/setup")
sother=$(curl -s -b "$sjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d '{"provider":"facebook"}' "$sview/folderhand/connect/start")
curl -s "http://127.0.0.1:$sp/deny" > /dev/null
surl1=$(sstart google) spend=$(sstate)
sdenied_at=$(sback "$(sportal "$surl1")") sdenied=$(sstate)
surl2=$(sstart github)
sret=$(sportal "$surl2")
slast=$(curl -s "http://127.0.0.1:$sp/last")
swrong=$(sback "${sret/state=/state=x}")
shost=$(sback -H "Host: localhost:${sview##*:}" "$sret")
sback_at=$(sback "$sret") sdone=$(sstate)
srefresh=$(grep -c '<meta http-equiv="refresh" content="0; url=/">' "$S/return.html")
sagain=$(sback "$sret")
skept=$(security find-generic-password -s "$AI_KEY_ITEM" "$S/test.keychain-db" > /dev/null 2>&1 && print yes || print no)
sfin=$(curl -s -b "$sjar" -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -d "{\"provider\":\"blixild\",\"key\":\"\",\"model\":\"${ids[1]}\",\"search\":false}" "$sview/folderhand/setup")
for i in {1..300}; do ss=$(curl -s -b "$sjar" "$sview/folderhand/status"); [[ $ss == *'"ready"'* || $ss == *'"failed"'* ]] && break; sleep 1; done
sin_files=$(grep -rIl -F -- "$key" "$S" --exclude="test.keychain-db*" 2> /dev/null | wc -l | tr -d ' ')
kill $pstub 2> /dev/null; sleep 0.5
sgone=$(curl -s -b "$sjar" "$sview/folderhand/connect/available")
[[ $savail == *'"available":true'* && $sidle == *idle* && $searly == 400 && $sother == 400 &&
   $surl1 == "http://127.0.0.1:$sp/api/connect/authorize?"*'provider=google'* && $spend == *pending* &&
   $sdenied_at == 200 && $sdenied == *"didn't finish signing in"* &&
   $slast == *'"provider":"github"'* && $slast == *"\"return\":\"http://127.0.0.1:${sview##*:}/folderhand/connect/return\""* &&
   $slast == *'"name":"'?* && $slast =~ '"challenge":"[A-Za-z0-9_-]{43}"' && $slast =~ '"state":"[A-Za-z0-9_-]{43}"' &&
   $swrong == 400 && $shost == 401 && $sback_at == 200 && $srefresh == 1 && $sdone == *connected* && $sagain == 400 && $skept == yes ]] &&
  say "PASS  signing in on the app's page: offered by a portal that has it, a start without a key or a sign-in refused, the portal sent the way back on 127.0.0.1 with a state and an S256 challenge, a sign-in turned down at the provider told, a way back with another state or host name refused, the real one taken from another site without the cookie, its key checked with the model service and kept, the same way back refused again" ||
  say "FAIL  signing in: available $savail, idle $sidle, early $searly, other provider $sother, start ${surl1[1,80]}, pending $spend, turned down $sdenied_at $sdenied, sent $slast, wrong state $swrong, wrong host $shost, back $sback_at (refresh $srefresh), state $sdone, again $sagain, keychain $skept"
[[ $sfin == 200 && $ss == *'"ready"'* && $ss == *'"provider":"blixild"'* && $sin_files == 0 && $sgone == *'"available":false'* ]] &&
  say "PASS  the start finished on the signed-in key with none pasted, the key in no file or log, and with the portal gone the sign-in is no longer offered" ||
  say "FAIL  after signing in: setup $sfin, status ${ss[1,120]}, key in $sin_files file(s), after the portal went $sgone"
curl -s -b "$sjar" -o /dev/null -X POST "$sview/folderhand/stop"
for i in {1..40}; do pgrep -f "$FS/$AGENT_PART/agent/launch app" > /dev/null || break; sleep 0.5; done
for i in {1..20}; do sruns_after=(${(f)"$(run_folders $S)"}) sruns_left=(${sruns_after:|sruns_before}); (( $#sruns_left )) || break; sleep 0.5; done
[[ -z $(pgrep -f "$FS/$AGENT_PART/agent") && $#sruns_left == 0 ]] || say "FAIL  after Stop: $(pgrep -lf "$FS/$AGENT_PART/agent" | head -3 | tr '\n' ' '); $#sruns_left run folder(s) left"

summary

