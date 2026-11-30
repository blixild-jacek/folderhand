# Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
# SPDX-License-Identifier: Apache-2.0
# opencode sends nothing to anyone but Blixild AI. Off: the update check (it ran brew, which reported to analytics.brew.sh), the models.dev
# catalog, session sharing to opencode.ai, plugin and language-server downloads. Sourced by fallback-agent.sh (so it
# holds for the agent on any Mac, the kit's too).
export OPENCODE_DISABLE_AUTOUPDATE=1 OPENCODE_DISABLE_MODELS_FETCH=1 OPENCODE_DISABLE_SHARE=1 \
  OPENCODE_DISABLE_LSP_DOWNLOAD=1 OPENCODE_DISABLE_DEFAULT_PLUGINS=1
