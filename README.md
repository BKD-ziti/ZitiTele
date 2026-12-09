# ZitiTele

**A teleprompter for shooting on two cameras.** Each line comes up on cue, a tally light shows which lens to talk to, and every take logs its timing so the edit lines up on its own.

It runs in the browser on a laptop, a tablet or a phone. It works offline and needs no account and no server.

**Open it: [bkd-ziti.github.io/ZitiTele](https://bkd-ziti.github.io/ZitiTele/)**

![The ZitiTele controller mid-take: the live line large on the left with a red tally bar on camera A's side, the next line marked "CAM B", and the timing sheet on the right](docs/controller.jpg)

Write the script once and mark which camera each line belongs to. Roll, clap on the flash, and read. The prompter keeps time, follows your voice, or waits for your clicker. It tells you where to look before you need to turn.

## What it does

| | |
|---|---|
| **Cue the line** | The live line is big and the lines either side are small. A bar fills as the line runs. You can switch to a classic scroll that glides past an eye line instead. Directions, pauses (`[beat]`) and fixed holds (`(4s)`) all count toward the timing. |
| **Cue the camera** | Tag lines with `@A` / `@B`, or give each role a camera. A **tally bar** glows on the edge nearest the live camera, and the text leans toward it. The next camera's bar **blinks just before you turn**, and the upcoming line is marked *CAM B →*. |
| **A window per camera** | Open a clean prompter window for the screen at each camera: a second monitor, or the screen in a beam-splitter rig. A camera's window frames itself in red when it's live. When the other camera has the line, it shows *look at → CAM B · your next line here in 2.4s*. Every window follows one controller, and a clicker works in any of them. |
| **Three ways to move on** | **Timer**: lines change on the clock, so every take matches the timing sheet. **Voice**: your lines change when you finish saying them, while directions and other people's lines keep their time. **Clicker**: arrows, PageDown, a presentation clicker or a foot pedal. |
| **Play both parts** | Choose whose lines you're reading. In a full take, the other role's lines stay on screen as timed gaps ("Noodle · stay quiet"). Record yourself, then the other part, and both line up. **Line by line** records one of your lines at a time, each with its own countdown. |
| **Slate** | A countdown with pips, then a full-screen **clap** flash and a **1 kHz sync beep** timed on the audio clock. Both cameras record the beep, so their waveforms line up on the same spike. |
| **Take log** | Every take records when each line actually started, counted from the clap. Export it as **SRT**: drop it on the timeline at the clap and each line marks where you said it, on both angles. **CSV** works too. The planned timing sheet exports the same ways. |
| **Library** | Save as many scripts as you like in the browser. Import `.txt` / `.md` (or drag files in), export, duplicate. Each script keeps its own pace, so its timing sheet is the same next week. |
| **Prompter rigs** | Mirror for beam splitters, flip upside down, a pure-black theme for glass, text size, width and eye line. Each camera window keeps its own mirror and size. The screen stays awake while you roll. |

### The camera windows

Each camera gets its own window: it knows when it's live, and when it isn't, it tells you where to look.

| Camera A has the line | Camera B is waiting |
|---|---|
| ![Camera A's prompter window, framed in red because it is live, showing the line in large type](docs/camera-a-live.jpg) | ![Camera B's prompter window while camera A is live: "look at ← CAM A", the current line dimmed, and "your next line here in 1.7s"](docs/camera-b-waiting.jpg) |

### Cue cards or scroll

Press **V** to switch between cue cards and a scroll that glides past an eye line. Each line is labelled with its speaker and camera, and each role has its own colour.

![The scroll view: lines labelled "YOU · A" and "NOODLE · B" moving past a red eye-line marker, the current line bright, Noodle's lines in amber](docs/scroll-view.jpg)

## A shoot, start to finish

1. **Write or pick a script.** Open **Script**, paste or type, and mark cameras (see [Writing a script](#writing-a-script)). Two samples are in the library to start from.
2. **Read the timing sheet.** **Run** shows where every line lands, counted from the clap. Use **[** and **]** to change the pace until it sounds like you.
3. **Place the screens.** Use one screen between the lenses, or open a window per camera from **Screens → Prompter windows** (see [Two-camera setups](#two-camera-setups)).
4. **Choose how lines move on.** Set **Lines move on** to Timer, Voice or Clicker, and **I'm reading** to your role.
5. **Start both cameras, then roll.** Press **Space**. A countdown with pips runs, then the screen flashes and the sync beep sounds. That's your clap.
6. **Read.** Look where the tally points. When a turn is coming, the next camera blinks and the line ahead tells you which way to look.
7. **End the take.** Press **Esc**. The take is saved under **Takes**, with when each line really started.
8. **In the edit.** Line up both angles on the beep's spike in the audio. Drop the take's SRT on the timeline at the clap, and each subtitle sits where you said that line.

## Two-camera setups

**One screen between two cameras.** Put the laptop or monitor between the lenses. In **Screens → Camera positions**, set A to the left and B to the right (or above). The tally bar glows on that camera's side and the text leans toward it, so your eyes stay near the lens you're talking to.

**A prompter in front of each camera.** Open **Screens → Camera A window** and **Camera B window**. Drag each one to the screen in its rig and press **F** for fullscreen. For beam-splitter glass, turn on **Mirror** in each window's menu (move the mouse to show it), and pick the **Black** theme so the glass stays clear. Keep the main window open: it runs the take.

**A conversation with yourself.** Write it as two roles (see *Corner Piece* in the library) and give each role a camera with `@cast YOU=A NOODLE=B`. Set **I'm reading** to You and record one full take, then switch to Noodle and record another. Each take leaves the other part's time empty, so when you drop both on the timeline at their claps, the conversation lines up.

## Writing a script

```text
# Comments start with # and never reach the prompter.
@cast YOU=A NOODLE=B          each role's camera (write it again later to swap)

[warm light, wide shot] (2s)  a direction, held for 2 s (1.5 s if no time)
YOU: some people just have it.
NOODLE: have what.
lines without a name keep the last speaker
YOU: wait for it [beat] there.   a pause inside a line (0.9 s, or [beat 2s])
YOU: this one holds exactly (4s)

@B                            every line from here goes to camera B
YOU: still me, now on B.
@A YOU: just this line on A.
@-                            back to each role's own camera
```

- A script with no names is all yours: every line is read by **You**.
- `Name:` counts as a speaker if it's a single word, written in capitals (`BIG ZITI:`), or already in the cast. That keeps sentences like *"Here's the thing: …"* as dialogue.
- Other `[notes]` inside a line show quietly on the prompter. They aren't timed or read.
- A line's planned time is its words at your pace, plus a breath and any beats. The default pace, 2.5 words a second, is about 150 words a minute. Times are rounded to 0.1 s so the timing sheet always adds up.

## Keys, clickers and pedals

| Key | Does |
|---|---|
| Space · B · . | Roll / pause (clickers send B or . from their blank-screen button) |
| → ↓ PageDown | Next line, or finish the line while rolling |
| ← ↑ PageUp | Previous line, or re-read the current one while rolling |
| Esc | End the take |
| R | Back to the top |
| [ ] | Slower / faster pace |
| − + | Smaller / bigger text |
| V | Cue cards / scroll |
| M | Mirror |
| F | Fullscreen |
| H | Clean view (hide the controls) |
| ? | Show the keys |

Most presentation clickers and Bluetooth foot pedals send these keys already, so they work without setup. In a camera window, the run keys go to the main window, while M, F and − + change only that screen.

## Use it anywhere

| Device | How |
|---|---|
| **Windows / Mac** | Open it in Chrome or Edge and click the install icon in the address bar. It opens in its own window and works offline. For two prompter screens, extend the desktop to the extra monitors and drag a camera window to each. |
| **iPad / iPhone** | Safari → Share → **Add to Home Screen**. iPhone has no page fullscreen, so use **Clean view** there. |
| **Android** | Chrome → ⋮ → **Install app**. |

Once it's loaded, it works without a connection. Updates arrive the next time you open it online.

<p align="center"><img src="docs/phone.jpg" width="300" alt="ZitiTele on a phone: the live line in large type with a camera A tally on the left edge and the timing sheet below"></p>

### Privacy

Scripts, takes and settings stay in this browser. They're never uploaded, and there are no accounts or analytics.

The one exception is voice follow. It uses the browser's own speech recognizer, which can send the audio to the browser maker's speech service (Chrome and Edge do). Timer and Clicker modes never touch the microphone.

## Put it on GitHub Pages

The repo builds and publishes itself. Every push to `main` runs the tests, builds the app and publishes it to GitHub Pages with the workflow in `.github/workflows/deploy.yml`. You only switch it on once.

### First time

1. **Get the code onto `main`.** Merge the pull request, or push `main` from GitHub Desktop. On a free plan the repo has to be **public** for Pages.
2. **Point Pages at the workflow.** Open the repo on github.com, then **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**. There's nothing else to set: no branch, no folder.
3. **Run the first deploy.** Open the **Actions** tab and pick **Deploy to GitHub Pages**.
   - If it ran before step 2 and failed, open that run and click **Re-run all jobs**.
   - If it never ran, click **Run workflow** on `main`.
4. **Wait for the green check** (about a minute). The address appears on the run's **deploy** job and at the top of **Settings → Pages**:

   ```
   https://bkd-ziti.github.io/ZitiTele/
   ```

5. **Open it and install it** (see [Use it anywhere](#use-it-anywhere)).

### After that

Push to `main` and it publishes. If a test fails, nothing is published and the live site stays on the last good version. The Actions run shows which test failed.

An open copy picks up the new version the next time it's reloaded. An installed app picks it up the next time it's opened. Scripts and takes are kept through updates.

### Your own domain (optional)

1. At your DNS provider, add a **CNAME** record for a subdomain, for example `tele` → `bkd-ziti.github.io`.
2. In **Settings → Pages → Custom domain**, enter `tele.yourdomain.com` and save. Once the DNS check passes, tick **Enforce HTTPS**.
3. That's all. Deploying with Actions doesn't need a `CNAME` file, and every path in the build is relative, so the same build works at both addresses.

It's also worth verifying the domain under your **account** settings (**Settings → Pages → Add a domain**), so no other repository can claim it.

### If something's off

| What you see | What to do |
|---|---|
| **404** at the address | Pages isn't switched on, or the first deploy hasn't finished. Check step 2, then the Actions tab. |
| A blank page, or a page of code | The Source is set to **Deploy from a branch**, which serves the raw source. Switch it to **GitHub Actions** and re-run the deploy. |
| The run fails at **Configure Pages** ("Get Pages site failed") | Pages wasn't on when it ran. Do step 2, then **Re-run all jobs**. |
| The run fails at **npm test** or **npm run build** | Something in the code broke. Run `npm test` locally to see what. The live site is unchanged. |
| "not allowed to deploy to github-pages" | Deploys only run from `main`. Merge the branch first. |
| Camera windows don't open | Allow pop-ups for the site (the icon at the right of the address bar). |
| Still seeing the old version | Reload once. For an installed app, close it and open it again. |

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # parser, timing, voice matching and engine tests (Node's built-in runner)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

Stack: Vite and TypeScript, no UI framework. The typeface is self-hosted Atkinson Hyperlegible, which was designed for reading at a distance. There's no backend and no runtime dependency beyond the font. The controller is about 18 KB of script gzipped, and a camera window about 9 KB.

### How it stays fast and on time

- Text and classes change only when the line changes. Each animation frame writes just a transform (the progress bar, the scroll), plus the countdown and tally when they change. Nothing animates while idle.
- Timed lines chain from their **planned** end times, not from whenever a frame happened to run. A full timed take lands exactly on the timing sheet, even after a dropped frame.
- Background windows stop drawing frames and slow their timers to about once a second. A tiny worker keeps the main window's clock ticking when it's behind a fullscreen prompter. Camera windows also work out timed lines themselves from a shared wall clock, so they stay on time whatever the main window is doing.
- The sync beep is timed on the audio clock and corrected for output latency, so it lands with the flash.

### Layout

```
src/script.ts    script format → cue lines, timing, @cast editing
src/engine.ts    take state machine (full / line by line × timer / voice / clicker), take log
src/stage.ts     the prompter renderer, shared by the controller and camera windows
src/match.ts     voice follow: forgiving in-order word matching
src/voice.ts     speech recognizer wrapper (keeps listening across restarts)
src/slate.ts     countdown pips + sync beep on the audio clock
src/channel.ts   controller ⇄ camera windows (BroadcastChannel)
src/ticker.ts    worker metronome for background timing
src/main.ts      controller UI: library, run panel, screens, takes
src/display.ts   camera window
public/          icons, web app manifest, offline service worker
tests/*          parser, timing, matcher and engine tests
docs/            screenshots for this page
```

## Browser support

Chrome / Edge 111+, Safari 16.4+, Firefox 128+. Voice follow needs Chrome, Edge or Safari. Camera windows need pop-ups allowed for the site.

## License

Released under the MIT License. See [LICENSE](LICENSE).

---

ZitiTele is made by **BKDziti**: rethinking food, media and interaction, online and in person.
