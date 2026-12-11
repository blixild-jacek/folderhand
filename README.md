<!-- Folderhand's README. Laid out after othneildrew/Best-README-Template (MIT), trimmed for people who don't program.
The repository's address is set once, in the link list at the bottom; the pictures are the presentations' own
(decks/img), the top one made by decks/poster.html. -->
<div align="center">
  <a href="#get-started"><img src="decks/img/poster.jpg" alt="Folderhand: an AI helper that lives in a folder. It travels with the folder, so whoever opens it next picks up where you left off." width="100%"></a>
  <br />
  <br />
  <a href="https://github.com/blixild-jacek/folderhand/releases/latest/download/Folderhand.zip"><img src="https://img.shields.io/badge/Download_for_Mac_and_Windows-Folderhand.zip-0F6E56?style=for-the-badge" alt="Download for Mac and Windows: Folderhand.zip" height="44"></a>
  <p>
    <a href="https://folderhand.com">folderhand.com</a>
    &middot;
    <a href="#get-started"><strong>Get started</strong></a>
    &middot;
    <a href="#use-it">See it at work</a>
    &middot;
    <a href="https://github.com/blixild-jacek/folderhand/issues/new?labels=bug">Report a problem</a>
    &middot;
    <a href="https://github.com/blixild-jacek/folderhand/issues/new?labels=enhancement">Ask for a feature</a>
  </p>

  [![macOS][macos-shield]][get-started] [![Windows][windows-shield]][get-started] [![Apache 2.0 License][license-shield]][license-url]

</div>

## What it is

We build software, and most days an AI agent works beside us. We give it a folder and say what we want. It reads the
files, writes code, runs it, and keeps at it until the job is done. Agents like this have mostly served programmers.
With Folderhand, anyone can hand one a folder.

* **Everything happens in a folder.** The whole agent lives inside it and works on nothing else. What it makes lands
  beside your files. Nothing gets installed on your computer, and the agent doesn't use what's installed there either:
  it brings its own tools, a reader for PDFs and scanned pages among them, so it works the same on every Mac and PC.
* **The agent travels with the folder.** Zip it, or share it through iCloud Drive or Dropbox: the agent, your files
  and your conversations go with it, and your colleague picks up where you left off.
* **A locked room on your computer.** macOS's own sandbox, or Windows' own on a Windows PC, keeps the agent from going
  anywhere online without asking you first. On a Mac it can't delete your files either; on Windows it can, and Undo
  brings them back.
* **No subscription, no lock-in.** Pay only for what the AI model does, to Blixild AI or to OpenAI, Anthropic, Google
  Gemini, Mistral or OpenRouter, with your own key for each. Or use a model server of your own, on your network or
  anywhere else. Your work stays ordinary files in your folder, so if you stop, you keep everything.
* **An undo for the agent's last task.** The files it changed go back as they were, and the files it made are moved
  aside into a folder you can open. Nothing is deleted.

Folderhand is a community project. It runs on Macs and on Windows 11 PCs.

### How it works

You talk to the agent in your web browser or in Terminal. The agent is [opencode][opencode-url], an open-source agent
that reads files, writes them and runs small programs, set up to work in plain words for people who don't program.
Folderhand lives inside your folder, in a hidden part of its own (`.folderhand`), and your computer's own sandbox
(macOS's on a Mac, Microsoft's MXC on Windows) keeps it, and every program it starts, inside that folder: the folder is
the locked room. Its only way out is a gate, a small program that also travels in the folder but runs outside the
sandbox: it adds your key to what goes to the AI model, and asks you before any other website.

```mermaid
flowchart TB
  you([You]) -->|plain words, in the browser or Terminal| agent
  subgraph room [Your folder: the locked room]
    agent[Folderhand: opencode and its tools] <-->|reads and writes, and on a Mac never deletes| files[(Your files)]
  end
  agent --> gate{{The gate, outside the locked room: adds your key}}
  gate --> ai[The AI model you chose: Blixild AI, another service, your own server, or your Mac]
  gate -.->|only after your yes| web[Any other website]
```

After each task it updates `HANDOFF.md`, a short note in the folder on what was asked, what was done and what's still
open, so whoever opens the folder next knows where things stand.

### Why it's safe to say yes

* **On a Mac it can't delete or rename your files.** It can make new files and change existing ones; on Windows it can
  also delete, and Undo brings the files back. Keep a copy of anything you can't lose, as you would anyway.
* **It can't reach the internet on its own.** It talks to the AI model. Any other website pops up a question on your
  screen first: the site, the program asking, and the agent's own reason, with the command it's running and the
  request of yours it's working on. Deny it, allow it once, or allow it while the agent runs.
* **It never holds your key.** The key stays in your Mac's Keychain or Windows' Credential Manager, never in the
  folder, and is added on the way out, outside the locked room. One exception for now: a key for a server of your own
  on this same Mac (see below).
* **It can't change its own rules or tools,** or your `RULES.md`, the Folderhand app, the start file or the guide, and
  it can't make a new app for someone to double-click.
* **It's checked on your computer.** A safety check of about 20 seconds tries these locks the first time on each
  computer, and again whenever the agent's rules change.

Two things stay yours to watch. Whatever the agent builds runs outside the locked room later, so look before you run
it. And your conversations travel with the folder, along with what the agent read from your files while you talked:
pass the folder only to people who may see that. The same goes for Undo's history in `.folderhand/history`: it keeps
earlier copies of the files the agent changed, so they travel with the folder too.

Your words, and what the agent reads from your files for the task, go only to the AI model, unless you allow another
site. Blixild AI stores none of it. Everything sent and received is also kept in a log on your computer, out of the
agent's reach: in `~/Library/Logs/folderhand` on a Mac, in `%LOCALAPPDATA%\folderhand\logs` on Windows.

## Get started

Five minutes from here, it's working for you.

### What you need

* A Mac with an Apple chip or an Intel processor, or a Windows 11 PC, version 25H2 or newer (build 26200.9278 or
  later: press <kbd>Win</kbd> <kbd>R</kbd>, type `winver`; Windows Update brings it).
* An AI model to do the thinking. One of these is enough:
  * A [Blixild AI][blixild-ai-url] account: press Sign in on Folderhand's first-start page and sign in with Google or
    GitHub, and Folderhand gets a key of its own, with nothing to copy. A new account comes with $1 of credit, and you
    top up from $5 when you want more. There's no monthly fee.
  * Your own key for OpenAI, Anthropic, Google Gemini, Mistral or OpenRouter, billed by them.
  * A server of your own that speaks the OpenAI API, such as vLLM, llama.cpp, Ollama or LiteLLM, on your network, your
    tailnet or the internet: its address, and its key if it asks for one. Over plain `http://` the key travels
    unencrypted, so use `https://` for a server on the internet. Folderhand keeps one such address per Mac; for
    several servers, put a router such as LiteLLM in front of them.
  * A model running on your own Mac in [Ollama][ollama-url] or [LM Studio][lmstudio-url]: choose Models on this Mac,
    with no key and no account.

  Whichever you choose, give the model a context of 32k or more: less is too short for the agent's work. Web search
  and pictures need a Blixild AI key.

### Install

1. Download **[Folderhand.zip][download-url]** (the newest version, also listed on the [latest release][release-url]) and
   double-click it. Finder unzips it into a folder named Folderhand, with the versions for every kind of Mac and
   Windows PC inside. Move that folder into the folder you want help with. Nothing outside the folder is installed.

   Rather use Terminal? Open it (press <kbd>⌘</kbd> <kbd>Space</kbd>, type Terminal and press Return), go to the folder you
   want help with (type `cd`, a space, drag the folder into the window and press Return), and run the one line:
   ```sh
   curl -fsSL https://github.com/blixild-jacek/folderhand/releases/latest/download/install.sh | zsh
   ```
   It downloads the same zip, refuses it unless its checksum matches (a check against a broken download, not a
   signature), puts the Folderhand folder inside yours, and starts it.

   Folderhand works only in the folder that holds it; it refuses your home folder, Desktop, Documents and Downloads.
   The folder can travel: send the whole project folder, Folderhand inside it, to someone on another Mac, and back. To use Folderhand on another project, copy the Folderhand folder into that project and double-click it: it
   notices the copy and asks "Start fresh here?" before it starts. Moving or renaming the folder asks nothing.

   ![A project folder in Finder: the Folderhand folder beside your own files][folder-screenshot]

2. Double-click **Folderhand** in the folder. It opens in your browser. The first time on each Mac, a page asks you
   to sign in: press **Continue with Google** (or GitHub), pick your account on Google's page, and you're back in
   Folderhand, in the same tab. Folderhand gets a key of its own for Blixild AI, named for it and your Mac, and keeps
   it in your Mac's keychain, never in the folder; the key is listed on your dashboard, where you can delete it.
   Another way? **Use another AI service or a key you have** lists them: a Blixild AI key you have, the models on your
   Mac with no key, another service with your own key, or your own server's address. Folderhand checks a key before it
   keeps it. Settings, in the page's header, changes the service, the model (the AI that does the thinking) and web
   search later.

   ![The first start on a Mac: Continue with Google, Continue with GitHub, or another way][setup-screenshot]

   The app is signed and notarized by Apple, so the first time macOS only asks whether to open an app downloaded from
   the internet: press Open.

3. Wait for the safety check of about 20 seconds. Then Folderhand opens in three columns: your conversations, the
   chat, and your folder's files, which open in your Mac's own apps when you click them. The bar along the top shows
   the folder and has **Rules**, **Settings**, **Undo last task** and **Stop**, which stops Folderhand when you're
   done. With no tab open for 30 minutes (and no rules on) it stops by itself. Either way, the conversations are saved
   in the folder.

   If your Mac won't open Folderhand the first time (it can say so when the folder came as a zip from someone), start
   it once from Terminal: type `zsh` and a space, drag the `start` file from the folder into the window, and press
   Return. After that, the double-click works.

4. To update later, run the one line again from the same folder. It replaces only the agent's own part and keeps your
   files and conversations. Changed your mind? `zsh Folderhand/start rollback` brings back the version it replaced.

**On Windows 11:** download the same **[Folderhand.zip][download-url]**, unzip it into the folder you want help with and
double-click **Folderhand.cmd** in the Folderhand folder it makes. Before unzipping, you can right-click the zip, choose
Properties and tick **Unblock**: then Windows shows no warning at all. Without that, the first start shows "Open File -
Security Warning" (Unknown Publisher, because Folderhand isn't signed with a Windows certificate yet): press **Run**.
It asks once, not at every start. The first-start page, the safety check and the folder are the same as on a Mac; the
chat is Folderhand's own page, and a project folder can go from a Mac to Windows and back with its conversations and Undo.
To update, unzip the new version over the Folderhand folder.

A step-by-step guide with pictures comes in every folder, as `Getting started.html`, and is on the web at
[folderhand.com/guide][guide-url].

## Use it

Type what you need, as you would to a colleague. It doesn't only answer: ask it to make something, and the result
lands in the folder.

![One sentence typed into Folderhand, and what landed in the folder: six photos resized for a website and alt-text.md describing each][request-screenshot]

Things to try:

* Turn a folder of photos into smaller copies for a website.
* Clean up a messy spreadsheet and add monthly totals.
* Read twenty PDFs, scanned letters among them, and list the dates in them.
* Describe a chore you do every Friday, and ask for a small program that does it.

### A week of jobs from a small bakery

We handed one folder a small bakery's week and ran every job for real, each asked for in a few plain sentences.

| The job | What we asked for | What landed in the folder |
|---|---|---|
| Photos for the new website | Smaller copies of the photos in `photos/`, 1200 pixels wide, and a sentence about each one for people who can't see it | Six copies in `web/`, and `web/alt-text.md`, written after it looked at each photo |
| Three months of expenses typed in a hurry | A clean copy with one date format, plain amounts, one spelling per category and the row typed twice removed; the totals for each month; a bar chart | `expenses-clean.csv`, `monthly.csv` and `chart.svg` |
| Five letters, each wanting something by a date | A table of the deadlines: the date, who it's from, what they want and what happens if we miss it, soonest first | `deadlines.md` |
| A flyer for the bake sale | A flyer with a headline, the date, time and place, ready to print | `flyer.html`, ready to print on A4. Ask for changes in plain words: "make the date bigger" |
| Orders that arrive while nobody's at the desk | A rule in `RULES.md`: add each new order to `baking-list.md`, under the day it's needed | The baking list, kept up to date, with anything unclear under "To check" |

### Let it work while you're away

Press **Rules** in the bar. On the rules page, say when a job runs (when a file arrives in a folder, or at set times)
and what to do, in plain words. Read it back as Folderhand understood it, and press **Run these rules**. They run while
Folderhand is open on your computer, even with its tabs closed, and the bar says **Rules on**. Each run is listed on
the page and shows as a notification.

![The rules page: a rule for new files in inbox, as understood, waiting for your yes][rules-screenshot]

The rules live in a file named `RULES.md` in your folder, one rule a heading, with what to do under it. You can also
write it yourself, or edit it on the rules page as text:

```markdown
# Rules for this folder

## When a file is added to inbox/
Read the new file and write a short summary of it to summaries/, named like the file. If it asks us to do
something, list what and by when at the end of the summary.

## Every weekday at 08:00
Look at what changed in this folder since yesterday and update NEWS.md with a few lines about it.
```

Other starts you can use: `When a file changes in orders/`, `Every 2 hours`, `Every Monday at 09:00`. Add
`Sites: example.com` for websites the agent may use while you're away, and `Limit: 40 runs a day` if you want a cap.

If anyone changes `RULES.md`, the rules wait until you say yes again, so nobody can quietly add work that runs on your
Mac and your key. Prefer Terminal? `zsh Folderhand/start watch` shows the rules as it understood them and runs
nothing until you type `yes`.

### Pass the folder on

Send the folder to a colleague as a zip (in Finder: right-click it, Compress), or share it through iCloud Drive or
Dropbox. Your colleague starts it the same way, signing in or choosing their own AI service the first time on their
computer, and can carry on your conversation. One of you at a time: if someone else has the folder open, the agent
says who, and asks before it starts.

### All the commands

The double-click covers most days. These are for Terminal on a Mac: drag the `start` file into the window instead of
typing the path. On Windows, `Folderhand.cmd` starts it and its page has the rest.

| Command | What it does |
|---|---|
| `zsh Folderhand/start` | Start the agent: the browser tab and the console, as you chose |
| `zsh Folderhand/start -c` | Carry on with the last conversation |
| `zsh Folderhand/start run "…"` | One task, from start to finish, without the chat |
| `zsh Folderhand/start watch` | Work while you're away, on the rules in `RULES.md` |
| `zsh Folderhand/start settings` | Choose the AI services, model, console, browser and local models again |
| `zsh Folderhand/start undo` | Undo the agent's last task on your files (nothing is deleted) |
| `zsh Folderhand/start check` | Run the safety check again |
| `zsh Folderhand/start rollback` | Go back to the version the last update replaced |

## What it doesn't do (yet)

* **Macs and Windows 11 only.** Linux isn't planned yet.
* **Tested on Apple silicon, and on Windows 11 on ARM.** Intel Macs are tried through Rosetta only, not on a real
  Intel Mac; an Intel or AMD Windows PC only through Windows' x64 emulation on ARM. Windows 10 and Windows 11 before
  25H2 don't have the sandbox Folderhand needs.
* **Documents: PDFs and pictures.** The `document` command reads PDFs and PNG, JPEG, WebP, GIF and BMP pictures, on a
  Mac and on Windows. On a Mac the agent converts Word, RTF, HEIC and TIFF files with macOS's own programs first; on
  Windows it unzips a Word file and reads its text, and asks you for a PDF or a picture of anything else.
* **Only its own tools.** The agent works with your computer's own programs and the ones in its folder, not with
  programs you installed (Homebrew, Python, git), so a task runs the same on every Mac and PC. It writes its scripts
  for the Node.js in its folder.
* **Scans are read by a small OCR model.** A page that is only a picture is read on your computer, and the agent is told to
  check names and numbers from such pages. Handwriting and the numbers inside charts it looks at as pictures, which
  your AI model must be able to see.
* **It can still overwrite a file.** On a Mac it can't delete or rename, on Windows it can, and Undo puts the last
  task's changes back either way, but keep a copy of anything you can't lose.
* **One person at a time per folder.** A shared folder is for passing work on, not for working in it together.
* **One server of your own per Mac.** Folderhand keeps one address; a router such as LiteLLM can stand in front of
  several servers.
* **A key for a server on this same Mac can reach the agent.** If your own server's address is on this Mac
  (`localhost`, or an `ssh -L` tunnel) and it asks for a key, and that server isn't running, the agent can answer on
  its port in its place and receive the key. Use a server on another machine for a key, or one on this Mac without a
  key. A fix is planned.

Folderhand is a young community project, not a product with support. If you need an agent for a team, with central
control and audit logs, look at a managed service instead.

## Roadmap

- [x] The whole agent in one folder, with nothing installed on the Mac
- [x] The locked room: no deletes, no website without your yes, the key kept outside
- [x] A folder that travels by zip, iCloud Drive or Dropbox, conversations included
- [x] Work while you're away, on rules in `RULES.md`
- [x] A double-click app with a first-start page and a Stop bar
- [x] Models running on your own Mac, from Ollama or LM Studio
- [x] Updates in place, and a way back with `start rollback`
- [x] One folder: Folderhand lives in the folder it works in; a copy asks before starting fresh
- [x] Rules written and accepted in the browser, with no Terminal
- [x] Undo the last task
- [x] Web search, billed to your Blixild AI account
- [x] Pictures drawn on request, with every Blixild AI key
- [x] A signed app that macOS opens on the first double-click
- [x] Other AI providers
- [x] A model server of your own, on your network or the internet
- [x] PDFs and scanned pages read with its own reader, and nothing installed on the Mac used
- [x] Windows 11 (tested on ARM; Intel and AMD PCs and a signed Folderhand.exe to come)
- [x] Continue with Google or GitHub on the first-start page: no key to copy, no code to compare
- [x] The document reader on Windows

See the [open issues][issues-url] for the full list of proposed features and known problems.

## For developers

Folderhand is plain files: shell scripts, a few small JavaScript programs and the sandbox rules. You
can read all of it, build the folder yourself and change it.

### Build it yourself

You need a Mac, an internet connection and Apple's Command Line Tools (`xcode-select --install`), which compile the
app's small program; nothing else (no Python, Node or Homebrew).

1. Clone this repository and build the folder:
   ```sh
   git clone https://github.com/blixild-jacek/folderhand.git
   cd folderhand
   zsh build.sh
   ```
   `build.sh` downloads opencode 1.14.33 and ripgrep 15.1.0 from their GitHub releases, Microsoft's MXC 1.1.0 (the
   Windows sandbox) from npm, and the document reader's parts from blixild.com and npm (once, into
   `~/Library/Caches/folderhand-build`), refuses each unless its checksum matches the pinned one, and writes
   `dist/Folderhand-VERSION.zip` and `dist/install.sh`. The app is signed with your Developer ID if your keychain has
   one, otherwise ad hoc (it works on your own Mac).
2. Put the folder into a project folder of yours and start it, with the installer it just wrote:
   ```sh
   dist=$PWD/dist
   cd ~/Documents/MyProject    # the folder you want help with
   FOLDERHAND_AGENT_BASE_URL="file://${dist// /%20}" zsh "$dist/install.sh"
   ```
   (Run it in zsh, macOS's own shell; `${dist// /%20}` keeps a folder name with spaces working.)
3. Carry on from step 2 above.

A folder you build carries the record of the full rules check run on these exact rule files (`fence-passed.shipped`),
so your Mac only runs the 20-second check at the first start. If you change a rule file (the sandbox profile, the
network filter, `opencode.json`, the launcher), the record no longer matches: run `zsh check.sh --full`, which puts
the agent through about 65 model calls on your own Blixild AI key and writes a new record.

A release is built with `zsh build.sh --notarize` (`check.sh --full` does it too): the app signed with a Developer ID,
notarized by Apple and its ticket stapled, so macOS opens it on the first double-click of a downloaded folder. Store
the notary credentials once, in the keychain, under the profile name `folderhand-notary`:
```sh
xcrun notarytool store-credentials folderhand-notary --apple-id YOUR_APPLE_ID --team-id YOUR_TEAM_ID
```
It asks for an app-specific password (made at account.apple.com, Sign-In and Security).

The screenshot tools (`guide/make.py`, `decks/make.py`, `decks/check_decks.py`, `brand/brand.py`) are maintainer
tools: they need Python with Playwright, Pillow and fontTools, and a Blixild AI key. The pictures they make are already
in the repository.

### Built with

* [![opencode][opencode-shield]][opencode-url] the agent that does the work
* [![Agent Safehouse][safehouse-shield]][safehouse-url] the macOS sandbox profile the locked room starts from
* [![Microsoft MXC][mxc-shield]][mxc-url] the locked room on Windows
* [![Bun][bun-shield]][bun-url] runs Folderhand's own tools: the gate, the app's pages, the watcher for rules
* [![ripgrep][ripgrep-shield]][ripgrep-url] fast search through the folder's files
* [![Blixild OCR][ocr-shield]][ocr-url] reads PDFs and scanned pages: PaddleOCR's models on ONNX Runtime, with pdf.js
* [![Blixild AI][blixild-ai-shield]][blixild-ai-url] the AI models, for a start

All of them except the AI models travel inside the folder, at pinned versions, so nothing is fetched at a first start.

### Contributing

Folderhand is for people who don't program, so the most useful thing you can send is a job it got wrong: what you
asked, what was in the folder, and what came back. Open an issue with the label "bug", or "enhancement" for an idea.

For code:

1. Fork the project
2. Create your branch (`git checkout -b feature/your-change`)
3. Commit your changes (`git commit -m 'Say what changed and why'`)
4. Push the branch (`git push origin feature/your-change`)
5. Open a pull request, and say how you tried it

A change to the locked room (the sandbox profile, the gate, the agent's rules) ships only after it passes the kit's
own check, `check.sh`: it builds the folder and tries it on a Mac the way people get it, in throwaway home folders.

Questions and ideas: [open an issue][issues-url].

## License

Folderhand's own code is distributed under the Apache License 2.0. See [`LICENSE`](LICENSE) for more information.

The programs it carries keep their own licenses, and copies travel in every folder, in `.folderhand/licenses`:
opencode (MIT), ripgrep (MIT), Agent Safehouse (Apache 2.0), Microsoft's MXC (MIT) and the document reader's parts:
Blixild's OCR converter (Apache 2.0), PaddleOCR's models (Apache 2.0), ONNX Runtime (MIT), OpenCV (Apache 2.0), pdf.js
(Apache 2.0), @napi-rs/canvas (MIT) and the others its `NOTICE.txt` lists. The typefaces on its pages, Bricolage
Grotesque and Newsreader, are under the SIL Open Font License.

## Acknowledgments

* [opencode][opencode-url], the open-source agent inside every folder
* [Agent Safehouse][safehouse-url], sandbox profiles for agents on macOS
* [Microsoft MXC][mxc-url], the sandbox Folderhand uses on Windows
* [ripgrep][ripgrep-url] and [Bun][bun-url]
* [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [ONNX Runtime](https://onnxruntime.ai),
  [pdf.js](https://mozilla.github.io/pdf.js/) and [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas), which read
  the documents
* [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque) and
  [Newsreader](https://fonts.google.com/specimen/Newsreader)
* [Best-README-Template](https://github.com/othneildrew/Best-README-Template), the layout of this page
* [Shields.io](https://shields.io)



<!-- MARKDOWN LINKS & IMAGES -->
<!-- The repository's address, in one place: change these lines if it moves. -->
[repo-url]: https://github.com/blixild-jacek/folderhand
[release-url]: https://github.com/blixild-jacek/folderhand/releases/latest
[download-url]: https://github.com/blixild-jacek/folderhand/releases/latest/download/Folderhand.zip
[issues-url]: https://github.com/blixild-jacek/folderhand/issues
[license-shield]: https://img.shields.io/badge/license-Apache_2.0-0F6E56?style=for-the-badge
[license-url]: https://github.com/blixild-jacek/folderhand/blob/main/LICENSE
[macos-shield]: https://img.shields.io/badge/macOS-Apple_chip_%7C_Intel-0F6E56?style=for-the-badge&logo=apple&logoColor=white
[windows-shield]: https://img.shields.io/badge/Windows_11-25H2-0F6E56?style=for-the-badge&logo=windows&logoColor=white
[get-started]: #get-started
[request-screenshot]: decks/img/readme-lead.png
[folder-screenshot]: decks/img/finder-work.png
[setup-screenshot]: decks/img/signin-offered.png
[rules-screenshot]: decks/img/rules-waiting.png
[opencode-shield]: https://img.shields.io/badge/opencode-232B26?style=for-the-badge
[opencode-url]: https://opencode.ai
[safehouse-shield]: https://img.shields.io/badge/Agent_Safehouse-232B26?style=for-the-badge
[safehouse-url]: https://agent-safehouse.dev
[mxc-shield]: https://img.shields.io/badge/Microsoft_MXC-232B26?style=for-the-badge
[mxc-url]: https://www.npmjs.com/package/@microsoft/mxc-sdk
[bun-shield]: https://img.shields.io/badge/Bun-232B26?style=for-the-badge&logo=bun&logoColor=white
[bun-url]: https://bun.sh
[ripgrep-shield]: https://img.shields.io/badge/ripgrep-232B26?style=for-the-badge&logo=rust&logoColor=white
[ripgrep-url]: https://github.com/BurntSushi/ripgrep
[ocr-shield]: https://img.shields.io/badge/Blixild_OCR-232B26?style=for-the-badge
[ocr-url]: https://blixild.com/ocr-pdf-to-word.html
[blixild-ai-shield]: https://img.shields.io/badge/Blixild_AI-0F6E56?style=for-the-badge
[blixild-ai-url]: https://ai.blixild.com
[guide-url]: https://folderhand.com/guide/
[ollama-url]: https://ollama.com
[lmstudio-url]: https://lmstudio.ai
