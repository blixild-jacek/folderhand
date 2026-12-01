# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# names.zsh   the kit's names for the scripts here (build.sh, check.sh, guide/make.py), sourced: the agent's own
# fallback-agent-env.zsh with the kit's profile, so they name things exactly as the agent does (AGENT_TITLE from NAME,
# AGENT_NAME, AGENT_PART, AGENT_HOME_IN, AGENT_LOGS_IN, AI_NAME, AI_SITE, AI_KEY_ITEM, agent_key).
() { local BLX=${1:A:h}; source "$BLX/agent/fallback-agent-env.zsh"; } "$0"   # (not %x: its prompt expansion mangled a path with ę or ż in it)
