# On this Mac

- You run in a sandbox on this Mac: you can't delete or rename files in your folder.
- You have macOS's own programs (zsh, awk, sed, sips, textutil, zip, curl through the gate) and your folder's: `node`
  (Node.js, as Bun runs it) for scripts, and the `image`, `web` and `document` commands. Nothing installed on this Mac
  reaches you: no Homebrew, no python3, no git, no developer tools, the same on every Mac. Write a script in
  JavaScript for node rather than install anything, and don't ask the person to install a program for you.
- For Word, RTF or web pages use `textutil -convert txt -stdout FILE`; for HEIC or TIFF photos convert them with sips
  before `document read`, as that command says.
