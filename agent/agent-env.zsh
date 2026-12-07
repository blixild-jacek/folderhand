# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# agent-env.zsh   what every part of the agent takes from its setup, worked out in one place. Sourced with BLX
# set (the folder of profile.zsh) by agent.sh, opencode-fence-check.sh and the kit's launch; build.sh,
# check.sh and guide/make.py read the kit's names through it too. It reads the setup's profile.zsh (the kit's,
# whose name is written only in NAME) and works out from the one name there
# everything named after it.
# Part of the rules ID: the name goes into the sandbox's rules.
source "$BLX/profile.zsh" || return 2

# Its names. AGENT_TITLE, the profile's, is the one people see (messages, the network dialog, notifications, the
# guide). AGENT_NAME is the same in lower case with hyphens: its messages' prefix, its own part in a folder
# (AGENT_PART), its settings, record of passed checks and data (AGENT_HOME), its logs (AGENT_LOGS). Letters, digits and
# hyphens only, as it goes into the sandbox's rules.
AGENT_NAME=${${(L)AGENT_TITLE}// /-}
[[ $AGENT_NAME =~ '^[a-z0-9][a-z0-9-]*$' ]] || { print -u2 "profile.zsh: \"$AGENT_TITLE\" makes no usable name"; return 2; }
AGENT_PART=.$AGENT_NAME                                 # a folder's own part: the agent, its opencode, the conversations
AGENT_HOME_IN="Library/Application Support/$AGENT_NAME" # under a home folder (check.sh's people have their own)
AGENT_LOGS_IN="Library/Logs/$AGENT_NAME"
AGENT_HOME=$HOME/$AGENT_HOME_IN
AGENT_LOGS=${FOLDERHAND_LOGS:-$HOME/$AGENT_LOGS_IN}
# A start's own folder in the temporary folder (AGENT_RUN.XXXXXXXX: the filled-in rules, the filter's port, opencode's
# settings, the app's status), which agent.sb keeps every agent from writing by the pattern *-agent-run.*: this
# agent's and any other's on the Mac that names its run folders the same way. A name without "-agent-run" would
# slip out of that rule (28 Nov 2026).
AGENT_RUN=$AGENT_NAME-agent-run
# The key the agent's sandbox holds in place of the person's: the network filter puts the real one in, outside it.
AGENT_PLACEHOLDER=$AGENT_NAME-filter-adds-the-key
# Its conversations in a database of its own where the profile says so (the kit's).
(( ${AGENT_OWN_DATA:-0} )) && AGENT_DATA_HOME=$AGENT_HOME/data

# The model service, Blixild AI: its name in messages, its address, where a person gets a key, and the Keychain item
# the key is kept in (filled by the first start on a person's Mac).
source "${0:A:h}/service.env" || return 2   # (beside this file: $0 while sourced; not %x, whose prompt expansion mangles a path with ę or ż in it) AI_NAME, AI_API, AI_SITE, AI_KEY_ITEM, written once (Windows reads the same file)
# The key, from the Keychain (FOLDERHAND_KEYCHAIN: another keychain file, for tests).
agent_key() { security find-generic-password -s $AI_KEY_ITEM -w ${FOLDERHAND_KEYCHAIN:+"$FOLDERHAND_KEYCHAIN"} 2>/dev/null; }

# The other AI providers' keys (providers.json): one Keychain item
# each, named after the agent and the provider (folderhand-openai); agent-providers.js names them the same way
# from this prefix.
AGENT_KEY_PREFIX=$AGENT_NAME-
provider_key() { security find-generic-password -s $AGENT_KEY_PREFIX$1 -w ${FOLDERHAND_KEYCHAIN:+"$FOLDERHAND_KEYCHAIN"} 2>/dev/null; }

# For the helpers on Bun (agent-tools.js, -watch.js), which name things the same way.
export AGENT_TITLE AGENT_NAME AGENT_PART AGENT_HOME AGENT_KEY_PREFIX AGENT_RUN AI_NAME AI_API
