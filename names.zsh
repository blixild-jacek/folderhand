# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# names.zsh   the kit's names for the scripts here (build.sh, check.sh, guide/make.py), sourced: the agent's own
# fallback-agent-env.zsh with the kit's profile, so they name things exactly as the agent does (AGENT_TITLE from NAME,
# AGENT_NAME, AGENT_PART, AGENT_HOME_IN, AGENT_LOGS_IN, AI_NAME, AI_SITE, AI_KEY_ITEM, agent_key).
() { local BLX=${1:A:h}; source "$BLX/agent/fallback-agent-env.zsh"; } "$0"   # (not %x: its prompt expansion mangled a path with ę or ż in it)
# The names into a kit file that has @TITLE@, @NAME@, @AI_NAME@ or @AI_SITE@ in it (start, install.sh, the guide, the
# app's Info.plist and program; build.sh, and folderhand.com's guide page, which is made from guide/index.html). The
# app's first-start page and bar (web/) keep theirs: the door fills them as it serves. @TOPFILES@ and @PARTS@ come
# from build.sh's top and parts, read when fill runs.
fill() { sed -e "s|@TITLE@|$AGENT_TITLE|g" -e "s|@NAME@|$AGENT_NAME|g" -e "s|@AI_NAME@|$AI_NAME|g" -e "s|@AI_SITE@|$AI_SITE|g" \
  -e "s|@TOPFILES@|${(j: :)${(@qq)top}}|g" -e "s|@PARTS@|${(j: :)parts}|g" "$@"; }
