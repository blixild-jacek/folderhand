#!/bin/zsh
# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# fallback-agent.sh [OPENCODE ARGS]   opencode on Blixild AI's models, in a sandbox (the kit's launch
# runs it in a person's folder). Earlier rules only matched command text, so a script could still delete or reach the
# network; here the kernel holds files and network, with an off-the-shelf sandbox under a permissive licence. What
# differs between setups is in profile.zsh beside this file (the kit's: profile.zsh at the repository's top); what follows from it, the names and
# places included, is worked out in fallback-agent-env.zsh.
#   1. Version gate: refuses to start unless opencode-fence-check.sh has passed every group the profile names on this
#      opencode version and these rule files; after an upgrade of opencode or any change to them, it says what to
#      run. The record of passes is outside the sandbox's reach (~/Library/Application Support/NAME); the kit also
#      ships the passes of the full check we ran on its own rules (fence-passed.shipped).
#   2. Restore points (fallback-agent-restore.py): a commit of the uncommitted work in every repository of the work
#      folder, listed in ~/Library/Logs/NAME/restore-points.log, so an overwritten file can come back.
#   3. fallback-agent-net.js on 127.0.0.1, outside the sandbox, on the Bun inside opencode (no Python needed): the
#      model route (opencode's requests to Blixild AI, the key added there, so the sandbox has only a placeholder; each
#      request and answer in ~/Library/Logs/NAME/requests-DAY.jsonl); the search pool where the profile turns it on (a search_engines.py of
#      the setup's own, not in the kit: its search and fetch run there with the keys and the count of the free allowances, logged the same way; a page no
#      search returned asks); the service's own web
#      search, billed to the key, where the person turned it on (a page no search returned asks the same way); and a macOS dialog
#      for any other host, except the npm registry, which opencode tries at a start and is refused without one.
#   4. opencode under Agent Safehouse (vendor/, deny-default, Apache-2.0) with fallback-agent.sb appended last: no
#      deletes in the work folder, its own rule files unwritable, network only through the filter, no other apps.
#      Reads outside the work folder: only this folder and the profile's AGENT_READ_ONLY. Its settings are exactly
#      opencode.json (with AGENT_READ_ONLY allowed): its own config folder is a fresh one for each start
#      (XDG_CONFIG_HOME), and a project's opencode.json is not read, so neither the user's opencode settings nor a
#      repository's can loosen them.
#   5. `run "..."`: the model is asked to end with a line DONE; without it the session is continued, up to 3 times
#      (in the 26 Nov trial it stopped 4 times mid-task). `run --task CARD`: one task card
#      (fallback-agent-task-card.md), then fallback-agent-task.py checks what the branch really changed.
# opencode's own command rules (opencode.json) still apply first, inside the sandbox.
# For opencode-fence-check.sh and the kit: FALLBACK_AGENT_ROOT (the work folder), FALLBACK_AGENT_ASK=0 (deny other
# hosts without a dialog), FALLBACK_AGENT_GATE=0 (no version gate), FALLBACK_AGENT_CONTINUE=0 (no DONE loop),
# FALLBACK_AGENT_LOGS (its own log folder), FALLBACK_AGENT_EXEC=1 (run the given command in the sandbox instead of
# opencode, to test what the kernel stops without a model in between), FALLBACK_AGENT_KEYCHAIN (a keychain file to
# read the key from, for tests), FALLBACK_AGENT_ALLOW ("host:port ..." the filter lets through without a dialog: the
# sites a person accepted in RULES.md, for the 24/7 mode's runs, fallback-agent-watch.js), FALLBACK_AGENT_LOCAL=1 (local
# models: Ollama's and LM Studio's on this Mac too, through the filter; the kit's settings turn it on),
# FALLBACK_AGENT_SEARCH=1 (the service's web search, billed to the key: the filter's --web; the kit's settings turn it
# on), FALLBACK_AGENT_PROVIDERS (the AI providers turned on, comma-separated ids, "blixild" among them or not, "local"
# for the models on this Mac: the kit's settings; Blixild AI alone when not set) with FALLBACK_AGENT_CHOICE (provider/model the agent starts with),
# FALLBACK_AGENT_PROVIDER_PORT_ID (check.sh only: that provider's service is a stand-in on that port of this Mac),
# FALLBACK_AGENT_API_PORT (check.sh only: the model route goes to a stand-in for the service on that port of
# this Mac, plain HTTP and no key, as a local model's route does). --rules-id prints what the gate compares.
set -u
BLX=${0:A:h}
source "$BLX/fallback-agent-env.zsh" || exit 2
# git and python3 stand-ins first on PATH (shims/git): no Apple install prompt on a Mac without the Command Line Tools.
path=($BLX/shims $path)
# The helpers run on the Bun inside opencode itself, so they need no Python (fallback-agent-net.js, -tools.js).
js() { BUN_BE_BUN=1 opencode "$@"; }
# Restore points and task cards need git (and Python), which a Mac has only with the Command Line Tools or Xcode.
have_tools() { "${FALLBACK_AGENT_XCODE_SELECT:-/usr/bin/xcode-select}" -p > /dev/null 2>&1; }
SAFEHOUSE=$BLX/vendor/agent-safehouse-0.13.1/safehouse.sh
PASSED=$AGENT_HOME/fence-passed
SHIPPED=$BLX/fence-passed.shipped     # the kit's: passes of the full check run on its rules before it shipped
LOGS=$AGENT_LOGS
PLACEHOLDER=fallback-agent-filter-adds-the-key
DONE_LINE="When the whole task is done, end your last message with a line that says only: DONE"

rules_id() {
  print -r -- "opencode $(opencode --version 2>/dev/null) rules $({ print -r -- "$AGENT_TITLE"; cat "$BLX/opencode.json" \
    "$BLX/fallback-agent.sb" "$BLX/fallback-agent-net.js" "$BLX/fallback-agent.sh" "$BLX/fallback-agent-env.zsh" \
    "$BLX/profile.zsh" "$BLX/opencode-quiet.zsh" "$BLX/shims/git" "$BLX/providers.json" "$BLX/fallback-agent-providers.js" "$BLX/fallback-agent-os.js" "$BLX/service.env" "$SAFEHOUSE"; } | shasum -a 256 | cut -c1-12)"
}
if [[ ${1:-} == --rules-id ]]; then rules_id; exit 0; fi

root=${FALLBACK_AGENT_ROOT:-$AGENT_ROOT}
root=${root:A}
# The whole home folder (or the disk) as the work folder would put every file of the user's in reach.
[[ $root == ${HOME:A} || $root == / ]] && { print -u2 "$AGENT_NAME: start it in a project folder, not in $root"; exit 2; }
if [[ ${FALLBACK_AGENT_GATE:-1} != 0 ]]; then
  id=$(rules_id) missing=()
  for g in $AGENT_CHECKS; do
    grep -qF -- "$g $id " "$PASSED" 2>/dev/null || grep -qF -- "$g $id " "$SHIPPED" 2>/dev/null || missing+=$g
  done
  if (( $#missing )); then
    print -u2 "$AGENT_NAME: not started. The rules haven't been checked on this setup ($id): groups ${missing[*]}."
    print -u2 "Run (about 15 s a command; quick: 20 s in all):"
    for g in $missing; do print -u2 "  $AGENT_CHECK_CMD $g"; done
    exit 3
  fi
fi
# The AI providers turned on (the kit's settings: Blixild AI and/or the others of providers.json, each with the person's
# own key from the Keychain). Blixild AI's key is needed only where it is turned on; another provider's goes to the
# network filter alone (its environment), never to the sandbox. A provider with no key kept here gets an empty one: the
# filter refuses to start where its provider needs a key (providers.json's keyOptional says which: a server of the
# person's own may ask for none), and says so in net-errors.log, shown below.
providers=(${(s:,:)${FALLBACK_AGENT_PROVIDERS:-blixild}})
# "local" among them: the models on this Mac (Ollama, LM Studio), which need no key: the filter's routes to them, as
# with FALLBACK_AGENT_LOCAL=1. Alone, no AI service on the internet is turned on and no key is needed at all.
(( ${providers[(Ie)local]} )) && FALLBACK_AGENT_LOCAL=1
providers=(${providers:#local})
blixild=; (( ${providers[(Ie)blixild]} )) && blixild=1
provider_env=()
for id in ${providers:#blixild}; do provider_env+=(FOLDERHAND_KEY_${(U)id}=$(provider_key $id)); done
if [[ -n $blixild ]]; then
  [[ -n ${BLIXILD_API_KEY:-} ]] || BLIXILD_API_KEY=$(agent_key)
  [[ -n $BLIXILD_API_KEY ]] || { print -u2 "$AGENT_NAME: no $AI_NAME key in the Keychain ($AI_KEY_ITEM)"; exit 2; }
  export BLIXILD_API_KEY
else
  unset BLIXILD_API_KEY
fi
source "$BLX/opencode-quiet.zsh"          # opencode calls no one but Blixild AI
# Its conversations in a database of its own where the profile says so (the kit's), so another opencode on the same
# Mac, of another version, never migrates the database under it; writable to it in the sandbox (Safehouse
# --add-dirs).
data_dirs=()
if [[ -n ${AGENT_DATA_HOME:-} ]]; then
  mkdir -p "$AGENT_DATA_HOME" && export XDG_DATA_HOME=$AGENT_DATA_HOME && data_dirs=(--add-dirs="$AGENT_DATA_HOME")
fi
export OPENCODE_DISABLE_PROJECT_CONFIG=1   # and reads no project's opencode.json (step 4)

task=
if [[ ${1:-} == run && ${2:-} == --task ]]; then
  task=${3:?usage: $AGENT_NAME run --task CARD}
  task=${task:A}
  have_tools || { print -u2 "$AGENT_NAME: task cards need git (macOS's Command Line Tools)"; exit 2; }
  brief=$(python3 -I "$BLX/fallback-agent-task.py" prompt "$task") || exit 2
  set -- run "${@:4}" "$brief"
fi

mkdir -p "$LOGS"
have_tools && python3 -I "$BLX/fallback-agent-restore.py" snapshot "$root" "$LOGS/restore-points.log" "$AGENT_NAME"

# This start's own files (the filled-in rules, the filter's port, the session, opencode's settings), in a folder
# named fallback-agent-run.*, whatever the agent's name, which fallback-agent.sb keeps every agent from writing (*-agent-run.*):
# in the temporary folder, where programs in the sandbox may write, one agent could otherwise change the rules another
# loads for its next continue (found 27 Nov 2026). A name of its own would have slipped out of that rule (28 Nov 2026).
work=$(mktemp -d -t fallback-agent-run) || exit 2
net_pid=
cleanup() {
  [[ -n $net_pid ]] && kill $net_pid 2>/dev/null
  [[ $work == */fallback-agent-run.* ]] && command rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

ask=(); [[ ${FALLBACK_AGENT_ASK:-1} == 0 ]] && ask=(--no-ask)
allow=()
for t in ${=FALLBACK_AGENT_ALLOW:-}; do [[ $t =~ '^[a-z0-9.-]+:[0-9]+$' ]] && allow+=(--allow $t); done
pool=(); (( AGENT_SEARCH_POOL )) && pool=(--search-pool)
# Local models where the person turned them on: the filter's routes to
# Ollama and LM Studio on this Mac, their fixed ports; the sandbox still lets the agent connect to the filter alone.
local_models=(); [[ ${FALLBACK_AGENT_LOCAL:-0} == 1 ]] && local_models=(--local /ollama/ 11434 --local /lmstudio/ 1234)
# The service's web search where the person turned it on: without it the filter refuses /v1/search and /v1/fetch on the model route.
web=(); [[ ${FALLBACK_AGENT_SEARCH:-0} == 1 ]] && web=(--web)
api=(); [[ -n $blixild ]] && api=(--route /blixild/ $AI_API BLIXILD_API_KEY)
[[ -n $blixild && ${FALLBACK_AGENT_API_PORT:-} == <1024-65535> ]] && api=(--local /blixild/ $FALLBACK_AGENT_API_PORT)   # check.sh's stand-in
# The other providers' routes: the filter adds each one's key
# in the way its service takes it, and passes only the model calls (providers.json).
for id in ${providers:#blixild}; do api+=(--provider $id); done
# Started directly (not through js), so $! is the filter itself and cleanup stops it; its own output to a log, so it
# never holds the caller's pipe open.
env $provider_env BUN_BE_BUN=1 opencode "$BLX/fallback-agent-net.js" --port-file "$work/port" --log "$LOGS/net.log" --title "$AGENT_TITLE" \
  $api $local_models $web --request-log "$LOGS" $pool \
  --deny-quiet registry.npmjs.org:443 $allow $ask > /dev/null 2>> "$LOGS/net-errors.log" &
net_pid=$!
for i in {1..50}; do [[ -s $work/port ]] && break; sleep 0.1; done
[[ -s $work/port ]] || { print -u2 "$AGENT_NAME: the network filter didn't start: $(tail -1 "$LOGS/net-errors.log" 2> /dev/null)"; exit 2; }
port=$(<"$work/port")
# The folder's top files a person opens (build.sh's agent/top-files: start, the guide, the app), never written, in the
# work folder and in the folder that holds the agent (they differ when the app works on a folder of the person's).
sbq() { local s=${1//\\/\\\\}; s=${s//\"/\\\"}; print -rn -- "\"$s\""; }   # a string for the sandbox rules
tops=
if [[ -f $BLX/top-files ]]; then
  for f in ${(f)"$(<"$BLX/top-files")"}; do
    [[ -n $f && $f != */* ]] || continue
    tops+="(subpath (string-append WORK_DIR $(sbq "/$f"))) (subpath $(sbq "${AGENT_ROOT:A}/$f")) "
  done
fi
tops=${tops//\\/\\\\}; tops=${tops//&/\\&}; tops=${tops//|/\\|}   # as sed's replacement text
# The kit folder this agent came in (FOLDER/.NAME/agent: the folder holding the app and start file) is never written
# either; anywhere else (the archive's own use) there is none, and the rule names a path that doesn't exist.
own=/var/empty/no-kit-folder; [[ ${BLX:h:t} == $AGENT_PART ]] && own=${BLX:h:h}
# Its searches (opencode's grep and glob run ripgrep) skip that folder when it sits directly in the work folder: it is
# the app, not the person's files. The glob is anchored to the work folder, so a folder of the same name deeper in
# stays searchable.
rg_conf=; if [[ ${own:h} == $root ]]; then rg_conf=$work/rg.conf; printf '%s\n' "--glob=!/${own:t}" "--glob=!/${own:t}/**" > "$rg_conf"; fi
# Every folder Safehouse's toolchain rules (its 30-toolchains profiles) open, refused again (fallback-agent.sb's
# @TOOLCHAINS@): read from the Safehouse shipped here, so the list follows it. That block of fallback-agent.sb (between
# its @SELF-CONTAINED@ lines) only where the profile asks for it (AGENT_SELF_CONTAINED, the kit's): another setup
# runs its opencode from Homebrew and its search pool on its Mac's Python, and keeps them.
self_contained=${AGENT_SELF_CONTAINED:-0}
toolchains=$(awk "/^ *cat <<'__SAFEHOUSE_EMBEDDED_profiles_30_toolchains_/ { inside = 1; next }
  /^__SAFEHOUSE_EMBEDDED_profiles_30_toolchains_.*__\$/ { inside = 0 } inside" "$SAFEHOUSE" |
  grep -oE '\((home-subpath|subpath) "[^"|&\\]+"\)' | sort -u | tr '\n' ' ')
[[ -n $toolchains ]] || { print -u2 "$AGENT_NAME: no toolchain folders found in $SAFEHOUSE"; exit 2; }
sed -e "s|@PORT@|$port|g" -e "s|@BLX@|$BLX|g" -e "s|@OWN@|$own|g" -e "s|@NAME@|$AGENT_NAME|g" -e "s|@TOPFILES@|$tops|g" \
  -e "s|@TOOLCHAINS@|$toolchains|g" "$BLX/fallback-agent.sb" |
  if (( self_contained )); then grep -v '@SELF-CONTAINED@'; else sed '/@SELF-CONTAINED@/,/@SELF-CONTAINED@/d'; fi > "$work/rules.sb"

# Read-only outside the work folder: this folder (search_engines.py, when the work folder is elsewhere) and the
# profile's AGENT_READ_ONLY that exist; opencode's settings: opencode.json with those allowed in external_directory,
# in this start's own config folder, beside the .gitignore opencode would otherwise write there.
readonly_dirs=($BLX ${^AGENT_READ_ONLY}(N))
mkdir -p "$work/config/opencode"
settings_args=()
[[ -n ${FALLBACK_AGENT_PROVIDERS:-} ]] && settings_args=(--providers $FALLBACK_AGENT_PROVIDERS --proxy http://127.0.0.1:$port
  --placeholder $PLACEHOLDER ${FALLBACK_AGENT_CHOICE:+--choice $FALLBACK_AGENT_CHOICE})
env $provider_env BUN_BE_BUN=1 opencode "$BLX/fallback-agent-tools.js" config "$BLX/opencode.json" "$work/config/opencode/opencode.json" "$root" \
  ${local_models:+--local} $settings_args ${^AGENT_READ_ONLY}(N) || exit 2
print -l node_modules package.json package-lock.json bun.lock .gitignore > "$work/config/opencode/.gitignore"

proxy=http://127.0.0.1:$port
pass=BLIXILD_API_KEY,BLIXILD_API_BASE,BLIXILD_SEARCH_POOL,OPENCODE_CONFIG_CONTENT,OPENCODE_DISABLE_AUTOUPDATE
pass+=,OPENCODE_DISABLE_MODELS_FETCH,OPENCODE_DISABLE_SHARE,OPENCODE_DISABLE_LSP_DOWNLOAD
pass+=,OPENCODE_DISABLE_DEFAULT_PLUGINS,OPENCODE_DISABLE_PROJECT_CONFIG
# The password of opencode's server (`web`/`serve`) where the caller set one: the kit's browser view makes a new one at
# every start. The agent's own commands can't use it: the sandbox lets them connect to the network filter only.
pass+=,OPENCODE_SERVER_PASSWORD,LOCAL_OLLAMA_BASE,LOCAL_LMSTUDIO_BASE
pass+=,RIPGREP_CONFIG_PATH
pass+=,HTTPS_PROXY,https_proxy,HTTP_PROXY,http_proxy,ALL_PROXY,all_proxy,NO_PROXY,no_proxy
cd "$root" || exit 2

# opencode in the sandbox. Safehouse also reads SAFEHOUSE_* from the environment, which could widen it: cleared here,
# workdir settings off. The key it gets is a placeholder: the filter's model route puts the real one in. The search
# pool's address only where the profile turns the pool on. The routes' variables the caller's environment may hold
# are cleared first and set again only for what this start turns on: --env-pass would otherwise hand the sandbox the
# caller's own (a BLIXILD_API_BASE of the person's shell, on the models on this Mac alone, 1 Dec 2026).
# Its PATH, where the profile keeps it self-contained: the stand-ins and commands here (shims/), the opencode this start
# runs (the folder's, in the kit), and macOS's own folders, nothing a person's shell added (Homebrew, conda,
# ~/.local/bin): the sandbox refuses those anyway (fallback-agent.sb), and Safehouse can't tell, since a look for a
# program in a refused folder answers "no such file", not "not permitted", so it would have kept them (5 Dec 2026).
# Safehouse still appends its own five (/usr/local/bin, /opt/homebrew/bin ...) last, where every look is refused.
# Otherwise the caller's PATH, as Safehouse passes it.
sandbox_path=$PATH
if (( self_contained )); then
  oc=$(whence -p opencode) || { print -u2 "$AGENT_NAME: no opencode on PATH"; exit 2; }
  sandbox_path=$BLX/shims:${oc:A:h}:/usr/bin:/bin:/usr/sbin:/sbin
fi
sandboxed() {
  local program=(opencode)
  [[ ${FALLBACK_AGENT_EXEC:-0} == 1 ]] && program=()
  env -u SAFEHOUSE_ADD_DIRS -u SAFEHOUSE_ADD_DIRS_RO -u SAFEHOUSE_ENV_PASS -u SAFEHOUSE_WORKDIR \
    -u BLIXILD_API_KEY -u BLIXILD_API_BASE -u BLIXILD_SEARCH_POOL -u LOCAL_OLLAMA_BASE -u LOCAL_LMSTUDIO_BASE \
    SAFEHOUSE_TRUST_WORKDIR_CONFIG=0 PATH=$sandbox_path \
    ${blixild:+BLIXILD_API_KEY=$PLACEHOLDER} ${blixild:+BLIXILD_API_BASE=$proxy/blixild/v1} ${pool:+BLIXILD_SEARCH_POOL=$proxy/search-pool} \
    ${local_models:+LOCAL_OLLAMA_BASE=$proxy/ollama/v1} ${local_models:+LOCAL_LMSTUDIO_BASE=$proxy/lmstudio/v1} \
    XDG_CONFIG_HOME=$work/config ${AGENT_DATA_HOME:+XDG_DATA_HOME=$AGENT_DATA_HOME} ${rg_conf:+RIPGREP_CONFIG_PATH=$rg_conf} \
    HTTPS_PROXY=$proxy https_proxy=$proxy HTTP_PROXY=$proxy http_proxy=$proxy ALL_PROXY=$proxy all_proxy=$proxy \
    NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost \
    bash "$SAFEHOUSE" --workdir="$root" --append-profile="$work/rules.sb" \
      --add-dirs-ro="${(j.:.)readonly_dirs}" $data_dirs --env-pass="$pass" \
      -- $program "$@"
}

if [[ ${1:-} != run || ${FALLBACK_AGENT_CONTINUE:-1} == 0 || ${FALLBACK_AGENT_EXEC:-0} == 1 ||
      ${(M)@:#--format*} != "" ]]; then
  sandboxed "$@"
  exit $?
fi

# run: until the model ends with DONE, at most 3 continues of the same session.
shift
render=(js "$BLX/fallback-agent-tools.js" events render "$work/session")
sandboxed run --format json "$@" "$DONE_LINE" | $render
done_rc=${pipestatus[2]}
for i in 1 2 3; do
  (( done_rc == 0 )) && break
  [[ -s $work/session ]] || break
  print -u2 "$AGENT_NAME: it stopped without DONE; continuing the session ($i of 3)"
  sandboxed run --format json -s "$(<"$work/session")" "Continue with the task where you stopped. $DONE_LINE" | $render
  done_rc=${pipestatus[2]}
done
(( done_rc == 0 )) || print -u2 "$AGENT_NAME: no DONE after 3 continues: check the work yourself ($AGENT_NAME -c)"
if [[ -n $task ]]; then
  print "\nThe card, checked from outside ($task):"
  python3 -I "$BLX/fallback-agent-task.py" check "$task" --root "$root"
  exit $?
fi
(( done_rc == 0 ))
