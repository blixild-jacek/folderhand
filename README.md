<!-- Laid out after othneildrew/Best-README-Template (MIT). The repository's address is set once, in the link list at
the bottom; the pictures are the presentations' own screenshots (decks/img), so there is one copy of each. -->
<a id="readme-top"></a>

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![Apache 2.0 License][license-shield]][license-url]
[![macOS][macos-shield]][getting-started]



<!-- PROJECT LOGO -->
<br />
<div align="center">
  <a href="#readme-top">
    <img src="brand/folderhand-mark.svg" alt="Folderhand" width="80" height="80">
  </a>

  <h3 align="center">Folderhand</h3>

  <p align="center">
    An AI helper that lives in a folder.
    <br />
    Drop your files in, say what you need, and it does the work on your Mac, locked inside that folder.
    <br />
    <a href="https://github.com/blixild-jacek/folderhand/releases/latest/download/Folderhand.zip"><img src="https://img.shields.io/badge/Download_for_Mac-Folderhand.zip-0F6E56?style=for-the-badge&logo=apple&logoColor=white" alt="Download for Mac: Folderhand.zip" height="44"></a>
    <br />
    <br />
    <a href="#getting-started"><strong>Start here »</strong></a>
    <br />
    <br />
    <a href="#usage">See it at work</a>
    &middot;
    <a href="https://github.com/blixild-jacek/folderhand/issues/new?labels=bug">Report a problem</a>
    &middot;
    <a href="https://github.com/blixild-jacek/folderhand/issues/new?labels=enhancement">Ask for a feature</a>
  </p>
</div>



<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#how-it-works">How it works</a></li>
        <li><a href="#why-its-safe-to-say-yes">Why it's safe to say yes</a></li>
        <li><a href="#built-with">Built With</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
        <li><a href="#build-it-yourself">Build it yourself</a></li>
      </ul>
    </li>
    <li>
      <a href="#usage">Usage</a>
      <ul>
        <li><a href="#a-week-of-jobs-from-a-small-bakery">A week of jobs from a small bakery</a></li>
        <li><a href="#let-it-work-while-youre-away">Let it work while you're away</a></li>
        <li><a href="#pass-the-folder-on">Pass the folder on</a></li>
        <li><a href="#all-the-commands">All the commands</a></li>
      </ul>
    </li>
    <li><a href="#what-it-doesnt-do-yet">What it doesn't do (yet)</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>



<!-- ABOUT THE PROJECT -->
## About The Project

[![Folderhand: an AI helper that lives in a folder. A laptop on a bakery counter shows Folderhand's view][product-screenshot]](#usage)

We build software, and most days an AI agent works beside us. We give it a folder and say what we want. It reads the
files, writes code, runs it, and keeps at it until the job is done. Agents like this have mostly served programmers.
With Folderhand, anyone can hand one a folder.

* **Everything happens in a folder.** The whole agent lives inside it and works on nothing else. What it makes lands
  beside your files. Nothing gets installed on your Mac.
* **The agent travels with the folder.** Zip it, or share it through iCloud Drive or Dropbox: the agent, your files
  and your conversations go with it, and your colleague picks up where you left off.
* **A locked room on your Mac.** macOS itself keeps the agent from deleting your files or going anywhere online
  without asking you first.
* **No subscription, no lock-in.** Pay only for what the AI model does, to Blixild AI or to OpenAI, Anthropic, Google
  Gemini, Mistral or OpenRouter, with your own key for each. Or use a model server of your own, on your network or
  anywhere else. Your work stays ordinary files in your folder, so if you stop, you keep everything.
* **An undo for the agent's last task.** The files it changed go back as they were, and the files it made are moved
  aside into a folder you can open. Nothing is deleted.

Folderhand is a community project. For now it runs on Macs.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



### How it works

You talk to the agent in your web browser or in Terminal. The agent is [opencode][opencode-url], an open-source agent
that reads files, writes them and runs small programs, set up to work in plain words for people who don't program.
Folderhand lives inside your folder, in a hidden part of its own (`.folderhand`), and macOS's own sandbox keeps it, and
every program it starts, inside that folder: the folder is the locked room. Its only way out is a gate, a small program
that also travels in the folder but runs outside the sandbox: it adds your key to what goes to the AI model, and asks
you before any other website.

```mermaid
flowchart TB
  you([You]) -->|plain words, in the browser or Terminal| agent
  subgraph room [Your folder: the locked room]
    agent[Folderhand: opencode and its tools] <-->|reads and writes, never deletes| files[(Your files)]
  end
  agent --> gate{{The gate, outside the locked room: adds your key}}
  gate --> ai[The AI model you chose: Blixild AI, another service, your own server, or your Mac]
  gate -.->|only after your yes| web[Any other website]
```

After each task it updates `HANDOFF.md`, a short note in the folder on what was asked, what was done and what's still
open, so whoever opens the folder next knows where things stand.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



### Why it's safe to say yes

* **It can't delete or rename your files.** It can make new files and change existing ones, so keep a copy of anything
  you can't lose, as you would anyway.
* **It can't reach the internet on its own.** It talks to the AI model. Any other website pops up a question on your
  screen first: the site, the program asking, and the agent's own reason, with the command it's running and the
  request of yours it's working on. Deny it, allow it once, or allow it while the agent runs.
* **It never holds your key.** The key stays in your Mac's Keychain, never in the folder, and is added on the way out,
  outside the locked room.
* **It can't change its own rules or tools,** or your `RULES.md`, the Folderhand app, the start file or the guide, and
  it can't make a new app for someone to double-click.
* **It's checked on your Mac.** A safety check of about 20 seconds tries these locks the first time on each Mac, and
  again whenever the agent's rules change.

Two things stay yours to watch. Whatever the agent builds runs outside the locked room later, so look before you run
it. And your conversations travel with the folder, along with what the agent read from your files while you talked:
pass the folder only to people who may see that. The same goes for Undo's history in `.folderhand/history`: it keeps
earlier copies of the files the agent changed, so they travel with the folder too.

Your words, and what the agent reads from your files for the task, go only to the AI model, unless you allow another
site. Blixild AI stores none of it. Everything sent and received is also kept in a log on your Mac, out of the agent's
reach, in `~/Library/Logs/folderhand`.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



### Built With

* [![opencode][opencode-shield]][opencode-url] the agent that does the work
* [![Agent Safehouse][safehouse-shield]][safehouse-url] the macOS sandbox profile the locked room starts from
* [![Bun][bun-shield]][bun-url] runs Folderhand's own tools: the gate, the app's pages, the watcher for rules
* [![ripgrep][ripgrep-shield]][ripgrep-url] fast search through the folder's files
* [![Blixild AI][blixild-ai-shield]][blixild-ai-url] the AI models, for a start

All of them except the AI models travel inside the folder, at pinned versions, so nothing is fetched at a first start.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- GETTING STARTED -->
## Getting Started

Five minutes from here, it's working for you.

### Prerequisites

* A Mac with an Apple chip or an Intel processor.
* An AI model to do the thinking. One of these is enough:
  * A Blixild AI key from [ai.blixild.com][blixild-ai-url]: sign in, then Copy API key. A new account comes with $1 of
    credit, and you top up from $5 when you want more. There's no monthly fee.
  * Your own key for OpenAI, Anthropic, Google Gemini, Mistral or OpenRouter, billed by them.
  * A server of your own that speaks the OpenAI API, such as vLLM, llama.cpp, Ollama or LiteLLM, on your network, your
    tailnet or the internet: its address, and its key if it asks for one. Over plain `http://` the key travels
    unencrypted, so use `https://` for a server on the internet.
  * A model running on your own Mac in [Ollama][ollama-url] or [LM Studio][lmstudio-url]: choose Models on this Mac,
    with no key and no account.

  Whichever you choose, give the model a context of 32k or more: less is too short for the agent's work. Web search
  and pictures need a Blixild AI key.

### Installation

1. Download **[Folderhand.zip][download-url]** (the newest version, also listed on the [latest release][release-url]) and
   double-click it. Finder unzips it into a folder named Folderhand, with Apple-chip and Intel versions both inside.
   Move that folder into the folder you want help with. Nothing outside the folder is installed.

   Rather use Terminal? Open it (press <kbd>⌘</kbd> <kbd>Space</kbd>, type Terminal and press Return), go to the folder you
   want help with (type `cd`, a space, drag the folder into the window and press Return), and run the one line:
   ```sh
   curl -fsSL https://github.com/blixild-jacek/folderhand/releases/latest/download/install.sh | zsh
   ```
   It downloads the same zip, refuses it unless its checksum matches (a check against a broken download, not a
   signature), puts the Folderhand folder inside yours, and starts it.

   Folderhand works only in the folder that holds it; it refuses your home folder, Desktop, Documents and Downloads.
   The folder can travel: send the whole project folder, Folderhand inside it, to someone on a Mac or on Windows, and
   back. To use Folderhand on another project, copy the Folderhand folder into that project and double-click it: it
   notices the copy and asks "Start fresh here?" before it starts. Moving or renaming the folder asks nothing.

   ![The Folderhand folder in Finder: the app, the start file, the guide and your own files][folder-screenshot]

2. Double-click **Folderhand** in the folder. It opens in your browser. The first time on each Mac, a page asks for the
   AI service (Blixild AI, the models on your Mac with no key, another with your own key, or your own server's
   address), its model (the AI that does the thinking) and your key, and checks them before it keeps them. Settings,
   in the page's header, changes them later.

   ![The first start on a Mac: choose a model, paste your key, press Start][setup-screenshot]

   The app isn't signed yet, so the first time macOS may refuse to open it from a downloaded zip. Start it once from
   Terminal instead: type `zsh` and a space, drag the `start` file from the folder into the window, and press Return.
   After that, the double-click works.

3. Wait for the safety check of about 20 seconds. Then the agent opens, with a bar at the bottom right that shows the
   folder and stops Folderhand when you're done. With no tab open for 30 minutes it stops by itself. Either way, the
   conversations are saved in the folder.

   If your Mac won't open Folderhand the first time (it can say so when the folder came as a zip from someone), start
   it once from Terminal: type `zsh` and a space, drag the `start` file from the folder into the window, and press
   Return. After that, the double-click works.

4. To update later, run the one line again. It replaces only the agent's own part and keeps your files and
   conversations. Changed your mind? `zsh Folderhand/start rollback` brings back the version it replaced.

A step-by-step guide with pictures comes in every folder, as `Getting started.html`.

### Build it yourself

You need a Mac and an internet connection; nothing else (no Python, Node or Homebrew).

1. Clone this repository and build the folder:
   ```sh
   git clone https://github.com/blixild-jacek/folderhand.git
   cd folderhand
   zsh build.sh
   ```
   `build.sh` downloads opencode 1.14.33 and ripgrep 15.1.0 from their GitHub releases (once, into
   `~/Library/Caches/fallback-agent-kit`), refuses them unless their SHA-256s match the pinned ones, and writes
   `dist/Folderhand-VERSION.zip` and `dist/install.sh`.
2. Go to the folder you want help with and start it there, with the installer it just wrote (it puts the Folderhand
   folder inside the folder you are in):
   ```sh
   cd ~/Documents/Bakery
   FOLDERHAND_AGENT_BASE_URL="file://${OLDPWD// /%20}/dist" zsh "$OLDPWD/dist/install.sh"
   ```
   (Run it in zsh, macOS's own shell; `${OLDPWD// /%20}` keeps a folder name with spaces working.)
3. Carry on from step 2 above.

A folder you build carries the record of the full rules check run on these exact rule files (`fence-passed.shipped`),
so your Mac only runs the 20-second check at the first start. If you change a rule file (the sandbox profile, the
network filter, `opencode.json`, the launcher), the record no longer matches: run `zsh check.sh --full`, which puts
the agent through about 65 model calls on your own Blixild AI key and writes a new record.

The screenshot tools (`guide/make.py`, `decks/make.py`, `decks/check_decks.py`, `brand/brand.py`) are maintainer
tools: they need Python with Playwright, Pillow and fontTools, and a Blixild AI key. The pictures they make are already
in the repository.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- USAGE EXAMPLES -->
## Usage

Type what you need, as you would to a colleague. It doesn't only answer: ask it to make something, and the result
lands in the folder.

![One sentence typed into Folderhand, and what landed in the folder: six photos resized for a website and alt-text.md describing each][request-screenshot]

Things to try:

* Turn a folder of photos into smaller copies for a website.
* Clean up a messy spreadsheet and add monthly totals.
* Read twenty PDFs and list the dates in them.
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
Folderhand is open on your Mac, even with its tabs closed, and the bar says **Rules on**. Each run is listed on the
page and shows as a Mac notification.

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
Dropbox. Your colleague starts it the same way, with their own Blixild AI key the first time, and can carry on your
conversation. One of you at a time: if someone else has the folder open, the agent says who, and asks before it starts.

### All the commands

The double-click covers most days. In Terminal, drag the `start` file into the window instead of typing the path.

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

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- LIMITS -->
## What it doesn't do (yet)

* **Macs only.** The locked room is macOS's own sandbox. Windows is being tried; Linux isn't planned yet.
* **The app isn't signed.** macOS may refuse the first double-click on a folder that came as a download; start it
  once from Terminal as shown above.
* **Tested on Apple silicon.** Intel Macs are tried through Rosetta only, not on a real Intel Mac.
* **It can still overwrite a file.** It can't delete or rename, and Undo puts the last task's changes back, but keep a
  copy of anything you can't lose.
* **One person at a time per folder.** A shared folder is for passing work on, not for working in it together.
* **Known problem:** in 0.7.0 the Settings page can jump back to the agent's view while the agent runs. Stop
  Folderhand first, then open Settings.

Folderhand is a young community project, not a product with support. If you need an agent for a team, with central
control and audit logs, look at a managed service instead.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- ROADMAP -->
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
- [x] Pictures drawn on request, with every key
- [ ] A signed app that macOS opens on the first double-click
- [x] Other AI providers
- [x] A model server of your own, on your network or the internet
- [ ] Windows

See the [open issues][issues-url] for the full list of proposed features and known problems.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- CONTRIBUTING -->
## Contributing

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

### Top contributors:

<a href="https://github.com/blixild-jacek/folderhand/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=blixild-jacek/folderhand" alt="contrib.rocks image" />
</a>

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- LICENSE -->
## License

Folderhand's own code is distributed under the Apache License 2.0. See [`LICENSE`](LICENSE) for more information.

The programs it carries keep their own licenses, and copies travel in every folder, in `.folderhand/licenses`:
opencode (MIT), ripgrep (MIT) and Agent Safehouse (Apache 2.0). The typefaces on its pages, Bricolage Grotesque and
Newsreader, are under the SIL Open Font License.

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- CONTACT -->
## Contact

Questions and ideas: [open an issue][issues-url].

Your Blixild AI account and key: [ai.blixild.com][blixild-ai-url]

Project Link: [https://github.com/blixild-jacek/folderhand][repo-url]

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- ACKNOWLEDGMENTS -->
## Acknowledgments

* [opencode][opencode-url], the open-source agent inside every folder
* [Agent Safehouse][safehouse-url], sandbox profiles for agents on macOS
* [ripgrep][ripgrep-url] and [Bun][bun-url]
* [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque) and
  [Newsreader](https://fonts.google.com/specimen/Newsreader)
* [Best-README-Template](https://github.com/othneildrew/Best-README-Template), the layout of this page
* [Shields.io](https://shields.io) and [contrib.rocks](https://contrib.rocks)

<p align="right">(<a href="#readme-top">back to top</a>)</p>



<!-- MARKDOWN LINKS & IMAGES -->
<!-- The repository's address, in one place: change these lines if it moves. -->
[repo-url]: https://github.com/blixild-jacek/folderhand
[release-url]: https://github.com/blixild-jacek/folderhand/releases/latest
[download-url]: https://github.com/blixild-jacek/folderhand/releases/latest/download/Folderhand.zip
[contributors-shield]: https://img.shields.io/github/contributors/blixild-jacek/folderhand.svg?style=for-the-badge
[contributors-url]: https://github.com/blixild-jacek/folderhand/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/blixild-jacek/folderhand.svg?style=for-the-badge
[forks-url]: https://github.com/blixild-jacek/folderhand/network/members
[stars-shield]: https://img.shields.io/github/stars/blixild-jacek/folderhand.svg?style=for-the-badge
[stars-url]: https://github.com/blixild-jacek/folderhand/stargazers
[issues-shield]: https://img.shields.io/github/issues/blixild-jacek/folderhand.svg?style=for-the-badge
[issues-url]: https://github.com/blixild-jacek/folderhand/issues
[license-shield]: https://img.shields.io/github/license/blixild-jacek/folderhand.svg?style=for-the-badge
[license-url]: https://github.com/blixild-jacek/folderhand/blob/main/LICENSE
[macos-shield]: https://img.shields.io/badge/macOS-Apple_chip_%7C_Intel-0F6E56?style=for-the-badge&logo=apple&logoColor=white
[getting-started]: #getting-started
[product-screenshot]: decks/img/poster.jpg
[request-screenshot]: decks/img/readme-lead.png
[folder-screenshot]: decks/img/uc-folder.png
[setup-screenshot]: decks/img/setup.png
[rules-screenshot]: decks/img/rules-waiting.png
[opencode-shield]: https://img.shields.io/badge/opencode-232B26?style=for-the-badge
[opencode-url]: https://opencode.ai
[safehouse-shield]: https://img.shields.io/badge/Agent_Safehouse-232B26?style=for-the-badge
[safehouse-url]: https://agent-safehouse.dev
[bun-shield]: https://img.shields.io/badge/Bun-232B26?style=for-the-badge&logo=bun&logoColor=white
[bun-url]: https://bun.sh
[ripgrep-shield]: https://img.shields.io/badge/ripgrep-232B26?style=for-the-badge&logo=rust&logoColor=white
[ripgrep-url]: https://github.com/BurntSushi/ripgrep
[blixild-ai-shield]: https://img.shields.io/badge/Blixild_AI-0F6E56?style=for-the-badge
[blixild-ai-url]: https://ai.blixild.com
[ollama-url]: https://ollama.com
[lmstudio-url]: https://lmstudio.ai
