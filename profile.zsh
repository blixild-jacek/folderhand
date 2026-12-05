# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# The kit's profile: the agent in a folder of its own on a person's Mac. build.sh ships it in the folder's own part, agent/profile.zsh, beside fallback-agent.sh;
# fallback-agent-env.zsh sources it with BLX set and works out the rest; part of the kit's rules ID, the same on every
# Mac, so the passes of the full check we run on it before shipping (fence-passed.shipped) hold there.

AGENT_TITLE=$(<"$BLX/NAME")            # its name, written only in NAME; build.sh ships NAME beside this file
AGENT_ROOT=${BLX:h:h}                  # where it works: the folder that holds it (FOLDER/.NAME/agent)
AGENT_READ_ONLY=("${BLX:h}/opencode" "${BLX:h}/ocr")
                                       # nothing else read outside the folder: the folder's own opencode, which the
                                       # web, image, node and document commands run on, and the document command's
                                       # reader (ocr), also where the work folder is elsewhere (the first start's quick
                                       # check); without it a Mac with no opencode of its own failed that check
AGENT_SEARCH_POOL=0                    # no search pool of the user's own engine keys in the kit
AGENT_SELF_CONTAINED=1                 # nothing installed on the Mac within the sandbox's reach, the same on every Mac
                                       # (fallback-agent.sb's @SELF-CONTAINED@ block, since 0.9.0)
AGENT_CHECKS=(ask rm sandbox quick)    # ask, rm, sandbox: shipped with the kit; quick: run on each Mac at the first start
AGENT_CHECK_CMD="zsh \"${AGENT_ROOT:t}/start\" check"   # what the gate tells the person to run
AGENT_OWN_DATA=1                       # its conversations in a database of its own, so another opencode on the same
                                       # Mac never migrates it
