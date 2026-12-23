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

## Bone-animated characters (2D skeleton)

**Kiko the fox** shows this: the character is made of separate layers joined at
pivot points, so the head, arms, forearms, legs, shins and tail each rotate on
their own when walking, waving, dangling from the cursor or sitting on a window.

To make your own:

1. In a drawing program, split the character into layers and export **every
   layer as a PNG at the full canvas size** (same width and height for all), so
   the parts stay lined up. Paint a little extra where parts overlap (the top of
   an arm under the shoulder, the neck under the head) so no gaps show when a
   joint bends. A relaxed standing pose with arms slightly away from the body
   works best.
2. Name the layers and put them in `characters/<name>/parts/`:

   | Layer file | Moves as |
   |---|---|
   | `body` | Torso (root) |
   | `head` | Head, turns toward the cursor |
   | `arm_l`, `forearm_l`, `arm_r`, `forearm_r` | Upper and lower arms (`_l` = viewer's left) |
   | `leg_l`, `shin_l`, `leg_r`, `shin_r` | Upper and lower legs |
   | `eyes_open`, `eyes_closed` | Swapped to blink |
   | `mouth_closed`, `mouth_open` | Swapped while talking |
   | anything else (`hair_back`, `hair_front`, `tail`, `cape`…) | Follows its parent; swings if given a sway value |

   Forearms and shins are optional; without them the whole arm or leg moves as one piece.
3. Right-click the character → **Joint editor (bone characters)…**. Pick your
   character, select each layer and click where it joins its parent (shoulder,
   elbow, hip, knee, neck). Set the ground line at the feet and the top line at
   the top of the head, then **Save**. This writes `rig.json`.
4. Choose the character from the **Character** menu. Voice clips and
   `character.json` work the same as for image characters.

If your layers are separate cut-outs of different sizes (not full-canvas
exports), the editor lays them out in a grid. Switch **Click sets** to **move
layer**, drag each part into place (mouse wheel resizes it), then set the joints.
