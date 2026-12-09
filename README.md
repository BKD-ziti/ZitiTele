# ZitiTele

**A teleprompter for shooting on two cameras.** Each line pops up on cue, a tally light shows which lens to talk to, and every take logs its timing so the edit lines up on its own. By BKDziti. It runs in the browser on a laptop, a tablet or a phone, works offline, and needs no server.

Write the script once and mark which camera each line belongs to. Roll, clap on the flash, and read. The prompter keeps time, follows your voice, or waits for your clicker, and it tells you where to look before you need to turn.

## What it does

| | |
|---|---|
| **Cue the line** | The live line big, the lines either side small, a bar that fills as the line runs. Or a classic scroll that glides past an eye line. Directions, pauses (`[beat]`) and fixed holds (`(4s)`) are all part of the timing. |
| **Cue the camera** | Tag lines with `@A` / `@B`, or give each role a camera. The live camera's **tally bar** glows on its edge of the screen, the text leans toward it, the next camera **blinks just before you turn**, and the upcoming line shows *CAM B →*. |
| **A window per camera** | Open a clean prompter window for the screen at each camera (a second monitor, or the screen in a beam-splitter rig). A camera's window frames itself in red when it's live. When the other camera has the line, it shows *look at → CAM B · your next line here in 2.4s*. All windows follow one controller, and a clicker works in any of them. |
| **Three ways to move on** | **Timer**: lines change on the clock, so every take matches the timing sheet. **Voice**: your lines change when you finish saying them, while directions and other people's lines keep their time. **Clicker**: arrows, PageDown, a presentation clicker or a foot pedal. |
| **Play both parts** | Choose whose lines you're reading. In a full take the other role's lines stay on screen as timed gaps ("Noodle · stay quiet"), so you can record yourself, then the other part, and both line up. **Line by line** records one of your lines at a time, each with its own countdown. |
| **Slate** | A countdown with pips, then a full-screen **clap** flash and a **1 kHz sync beep** scheduled on the audio clock. Both cameras hear the beep, so their waveforms meet on the same spike. |
| **Take log** | Every take records when each line really started, counted from the clap. Export it as **SRT** (drop it on the timeline at the clap; each line marks where you said it, on both angles) or **CSV**. The planned timing sheet exports the same ways. |
| **Library** | Any number of scripts, saved in the browser. Import `.txt` / `.md` (or drag files in), export, duplicate. Each script keeps its own pace, so its timing sheet is the same next week. |
| **Prompter rigs** | Mirror for beam splitters, flip upside down, a pure-black theme for glass, text size, width and eye line. Each camera window keeps its own mirror and size. The screen stays awake while you roll. |

## Two-camera setups

**One screen between two cameras.** Put the laptop or monitor between the lenses. In **Screens → Camera positions**, set A to the left and B to the right (or above). The tally bar glows on the camera's side and the text leans toward it, so your eyes stay close to the lens you're talking to.

**A prompter in front of each camera.** Open **Screens → Camera A window** and **Camera B window**, drag each one to the screen in its rig, and press **F** for fullscreen. Turn on **Mirror** in each window's menu (move the mouse to see it) for beam-splitter glass, and pick the **Black** theme so the glass stays clear. Keep the main window open; it conducts the take.

**A conversation with yourself.** Write it as two roles (see *Corner Piece* in the library) and give each role a camera with `@cast YOU=A NOODLE=B`. Record **I'm reading: You** as one full take, then **Noodle** as another. Each take leaves the other part's time empty, so both drop on the timeline at their claps and the conversation lines up.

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
- `Name:` counts as a speaker when it's a single word, written in capitals (`BIG ZITI:`), or already in the cast. That keeps sentences like *"Here's the thing: …"* as dialogue.
- Other `[notes]` inside a line show quietly on the prompter, but they're not timed or read.
- A line's planned time is its words at your pace (2.5 words a second is about 150 wpm), plus a breath and any beats. Times are rounded to 0.1 s so the timing sheet always adds up.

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

Most presentation clickers and Bluetooth foot pedals send these keys out of the box, so they work without setup. In a camera window, the run keys go to the main window, while M, F and − + change only that screen.

## Use it anywhere

| Device | How |
|---|---|
| **Windows / Mac** | Chrome or Edge, then the install icon in the address bar. It opens in its own window and works offline. For two prompter screens, extend the desktop to the extra monitors and drag a camera window to each. |
| **iPad / iPhone** | Safari → Share → **Add to Home Screen**. Phones have no element fullscreen, so use **Clean view**. |
| **Android** | Chrome → ⋮ → **Install app**. |

Voice follow uses the browser's speech recognizer (Chrome, Edge, Safari). Chrome and Edge send the audio to their speech service to recognise it. Everything else (scripts, takes, settings) stays in this browser and is never uploaded.

## Deploy to GitHub Pages

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main`. `.github/workflows/deploy.yml` runs the tests, builds, and publishes.
3. The app is at `https://<user>.github.io/ZitiTele/`. Every path is relative, so a custom domain works too.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # parser, timing, voice matching and engine tests (Node's built-in runner)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

Stack: Vite, TypeScript, no UI framework, self-hosted Atkinson Hyperlegible (built for reading at a distance). No backend and no runtime dependencies. The controller is about 18 KB of script gzipped, and a camera window about 9 KB.

### How it stays fast and on time

- Text and classes change only when the line changes. Each animation frame writes just a transform (the progress bar, the scroll) and, when they change, the countdown and tally. Nothing animates while idle.
- Timed lines chain from their **planned** end times, not from when a frame happened to run. A full timed take lands exactly on the timing sheet, even after a dropped frame.
- Background windows stop drawing frames and slow their timers to about once a second. A tiny worker keeps the main window's clock ticking when it's behind a fullscreen prompter. Camera windows also work out timed lines themselves from a shared wall clock, so they stay on time whatever the main window is doing.
- The sync beep is scheduled on the audio clock and corrected for output latency, so it lands with the flash.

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
tests/*          parser, timing, matcher and engine tests
```

## Browser support

Chrome / Edge 111+, Safari 16.4+, Firefox 128+. Voice follow needs Chrome, Edge or Safari. Camera windows need pop-ups allowed for the site.

---

ZitiTele is made by **BKDziti**: rethinking food, media and interaction, online and in person.
