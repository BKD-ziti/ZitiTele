# ZitiTele

**A teleprompter for recording on camera.** It holds two scripts, handles one voice or two, and keeps a timing sheet so every take lines up in the edit.

It runs in the browser on a phone, a tablet or a laptop. It works offline, with no account and no server.

**Open it: [bkd-ziti.github.io/ZitiTele](https://bkd-ziti.github.io/ZitiTele/)**

![ZitiTele on a laptop mid-take: the live line large on the left with its time bar filling, the next line in the noodle's gold below, and the setup and timing sheet on the right](docs/desktop.jpg)

It grew out of the prompter used to shoot *Corner Piece*, a short where a person argues with a baked ziti noodle.

## What it does

| | |
|---|---|
| **Bring your script** | Both slots start empty. Open a text file, paste from the clipboard, or type it in. On a computer you can also drop a file onto the window. |
| **Two scripts** | Keep two scripts loaded and switch between them with one tap (or the **1** and **2** keys). Each script keeps its own name and text, saved in this browser. |
| **One voice or two** | Write plain lines for a piece to camera. For a two-hander, start each line with a name (`ME:`, `NOODLE:`). Read both parts, or just one: the other part's lines stay on screen as timed gaps, so takes recorded separately still line up. |
| **Full run or line by line** | **Full run** moves through the script on a clock, so every take matches the timing sheet. **Line by line** records one line at a time, each with its own countdown. |
| **Reset** | The ↺ button stops the prompter and takes it back to the first line with the clock at 0:00, ready for the next take. It works mid-take too, and in fullscreen it sits in the top-left corner, since the control row is hidden there. Your scripts and settings stay as they are. |
| **Countdown and clap** | Roll counts 3, 2, 1, then the screen flashes. Clap on the flash: every camera picks it up, and that's your sync point in the edit. |
| **Timing sheet** | Shows where every line lands, counted from the clap. Tap a line to start from there, or tap its time to change how long it stays up. **Copy** puts the whole sheet on your clipboard, ready to paste into your editing notes. |
| **Made for the screen at the lens** | Pace, text size, mirror for beam-splitter glass, fullscreen. Long lines shrink to fit the screen, and the screen stays awake while you roll. |

### Getting a script in

An empty slot asks for a script. **Open a file** reads a plain text file (`.txt` or `.md`); the file's name becomes the script's name. **Paste** takes whatever is on your clipboard. **Type it** opens the editor. Scripts from Word or Google Docs: copy the text and paste it.

![An empty slot: "script 1 is empty" with three buttons, open a file, paste and type it, and a note on the format](docs/start.jpg)

### Reading one part

Set **reading** to one voice. The other voice's lines still run, marked *stay quiet*, so you can record yourself, then the other part, and the two takes line up at their claps.

![Reading the noodle's part: a line belonging to "you" is dimmed with a red tag that says "your line · noodle stays quiet"](docs/one-part.jpg)

### On a phone

Controls sit at the bottom, in reach of your thumb. Setup, the script and the timing sheet live in a sheet that slides up.

| Rolling | Setup |
|---|---|
| <img src="docs/phone.jpg" width="300" alt="ZitiTele on a phone mid-take: the noodle's line large in gold with its time bar, the lines before and after small, and the controls at the bottom"> | <img src="docs/phone-setup.jpg" width="300" alt="The setup sheet on a phone: take, reading, pace, size and mirror controls, then edit script and the timing sheet"> |

## Writing a script

Type or paste into **edit script**, or open a text file. Changes save as you type, and loading a file into a slot that already has a script asks first.

```text
[warm clean light. you on the left third] (1s)   a direction, held 1 s (1.5 s if no time)
ME: some people just have it. you can tell.      a line for you
NOODLE: have what.                                a line for the noodle
NOODLE: [beat] yeah. that's the part.             a pause inside a line (0.9 s, or [beat 2s])
ME: hold this one (4s)                            a line held exactly 4 s
```

- **Writing for one voice?** Skip the names. One line per cue.
- `ME:` and `YOU:` are both **you**. Other names can be anything: a single word (`Noodle:`) used more than once, or a name in capitals (`BIG ZITI:`). A line like *"Here's the thing: …"* stays a sentence.
- A line with no name belongs to whoever spoke last.
- Other `[notes]` inside a line show quietly on the prompter. They aren't read or timed.
- A long paragraph is split into cues at sentence ends. If a line is still long, it shrinks to fit.
- **Pace** sets how fast you read, in words a second (2.5 is about 150 words a minute). Each line's time is its words at your pace, plus a breath and any beats.
- A line that ends in a time, like `(4s)`, stays up for exactly that long whatever the pace. You can type these yourself or set them from the timing sheet.

### Changing the timing

Every line starts with an automatic time. To change one, open the timing sheet and tap the line's time:

- **−** and **+** move it by half a second, or type the exact time. On a keyboard, the ↑ and ↓ keys nudge it by a tenth.
- **auto** puts it back to the automatic time, which the button shows.
- **done** (or Enter) closes the editor, and Escape closes it without applying what you typed.

A time you set shows in gold, and every line after it moves to match. It's saved in the script as `(4s)` at the end of the line, so it stays with the script when you copy it out or load it somewhere else. Pace changes don't move it. A long paragraph the prompter splits into several cues gets one line per cue when you time one of them, so each can have its own time.

<img src="docs/timing.jpg" width="380" alt="The timing sheet with one line open for editing: minus and plus buttons around 3.5 seconds, an auto 2.5s button and done. The direction at the top, timed by hand, shows its time in gold.">

## Keys, clickers and pedals

| Key | Does |
|---|---|
| Space · B · . | Roll / pause (clickers send B or . from their blank-screen button) |
| → ↓ PageDown | Next line |
| ← ↑ PageUp | Previous line |
| R | Reset: stop and go back to the first line (same as the ↺ button) |
| 1 · 2 | Script 1 / script 2 |
| − + | Smaller / bigger text |
| M | Mirror |
| F | Fullscreen (in fullscreen, tap anywhere to roll or pause, or tap ↺ in the corner to reset) |

Most presentation clickers and Bluetooth foot pedals send these keys already, so they work without setup.

## Shooting on two cameras

1. **Put the prompter near the lens you're talking to.** A phone or tablet just under the lens works. In a beam-splitter rig, turn on **mirror**.
2. **Start both cameras, then press roll.** Clap when the screen flashes.
3. **In the edit, line up both angles on the clap.** The timing sheet tells you where each line lands from there.
4. **For a two-hander, record one part per pass.** Set **reading** to that voice, take it, then switch. Drop each take at its clap and the conversation lines up.

## Use it anywhere

| Device | How |
|---|---|
| **Windows / Mac** | Chrome or Edge → install icon in the address bar. It opens in its own window and works offline. |
| **iPhone / iPad** | Safari → Share → **Add to Home Screen**. |
| **Android** | Chrome → ⋮ → **Install app**. |

Scripts and settings stay in the browser on that device. Nothing is uploaded, and there are no accounts or analytics.

## Put it on GitHub Pages

ZitiTele is plain HTML, CSS and JavaScript with no build step, so GitHub Pages can serve the repo exactly as it is.

1. In the repo on github.com, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**. Set **Branch** to **main** and the folder to **/ (root)**, then click **Save**.
3. Wait about a minute. The **Actions** tab shows a run called *pages build and deployment*, and the address appears at the top of **Settings → Pages**:

   ```
   https://bkd-ziti.github.io/ZitiTele/
   ```

After that, every push to `main` updates the site within a minute or two. An open copy picks up the new version the next time it's reloaded.

| What you see | What to do |
|---|---|
| **404** at the address | Pages isn't on yet, or the first deploy hasn't finished. Check step 2, then the Actions tab. |
| A huge logo and no controls | That's an old version that needed a build step. Reload the page; if it persists, clear the site's data in the browser. |
| The old version after an update | Reload once. For an installed app, close it and open it again. |

**Your own domain (optional).** At your DNS provider, add a CNAME record pointing a subdomain to `bkd-ziti.github.io`. Enter that subdomain under **Settings → Pages → Custom domain**, then tick **Enforce HTTPS** once the check passes. Every path is relative, so nothing else changes.

## Run it locally

Browsers won't load the app's modules from a file opened by double-clicking, so serve the folder instead:

```bash
npx serve .
```

Then open the address it prints. `python -m http.server` works too.

To run the tests for the script format and timing (Node 20 or newer):

```bash
npm test
```

## What's in the repo

```
index.html            the page
style.css             layout and look (phones and tablets below 900px, desktop above)
app.js                the prompter: scripts, takes, controls, saving
script.js             the script format and timing, shared with the tests
sw.js                 offline support
manifest.webmanifest  install details and icons
favicon.svg / .ico     the browser-tab icon (app icons are icon*.png, icon.svg)
fonts/                Atkinson Hyperlegible, self-hosted (SIL Open Font License)
tests/                script format and timing tests
docs/                 screenshots for this page
```

## License

MIT. See [LICENSE](LICENSE).

---

ZitiTele is made by **BKDziti**: rethinking food, media and interaction, online and in person.
