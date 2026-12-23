# Desktop Mate

A small companion that lives on your Windows desktop. It comes with two original
characters: **Lumi the lantern mage** (drawn and animated in code) and **Pip the
sprout** (an example of a character made from image files).

## Start

Double-click **Start Desktop Mate.bat**. The first run installs Electron (needs
[Node.js](https://nodejs.org)). Or run `npm install` then `npm start`.

## What it does

| Action | Result |
|---|---|
| Click | Waves and says something |
| Double-click | Casts a sparkle spell |
| Drag | Dangles from the cursor, then falls onto the taskbar or the top of a window below her |
| Drop above a window | Sits on its top edge with legs dangling and follows it when it moves |
| Right-click (or the tray icon) | Menu: say something, spell, nap, character, size, walk, voice, sounds, quit |
| Leave it alone | Walks around, talks now and then, falls asleep after 3 minutes |

Empty space around the character is click-through. The voice uses the Windows
speech voices installed on your PC, with a mouth that moves while speaking.

## Add your own character

Make a folder in `characters/`, for example `characters/mychar/`, and put in
images you own or have the right to use (PNG with transparent background, SVG,
WebP or GIF). Only `idle` is required:

    idle.png   blink.png   talk.png   happy.png   sleep.png   drag.png   walk.png   sit.png

`sit.png` is shown when the character is on top of a window. In `character.json`,
`"anchor": {"sit": 0.575}` says how far down the image the seat is, so the legs
hang below the edge, and `"spriteScale": {"sleep": 0.75}` resizes one pose.

Optional voice clips go in `characters/mychar/sounds/`, named by the event they
play on: `greet`, `click`, `idle`, `drag`, `drop`, `sleep`, `wake`, `spell`,
`late` (for example `click1.mp3`, `click2.wav`). The mouth follows the clip's
volume. Without clips, the lines in `character.json` are spoken by the Windows
voice.

Optional `character.json`:

    {
      "name": "My character",
      "voice": { "pitch": 1.2, "rate": 1.0, "name": "Zira" },
      "lines": { "greet": ["Hello!"], "click": ["Hi."] },
      "captions": { "click1.mp3": "Text shown while this clip plays" }
    }

Pick the character from the right-click menu under **Character**.

## Test

`npm test` runs a self-test that exercises every animation and saves
screenshots to `test-out/`.
