# Live characters

A live character is one file, `renderer/live/<id>.js`, that calls `Live.register('<id>', model)`, plus `characters/<id>/character.json` and `characters/<id>/lines.json`.
`engine.js` owns the skeleton, blending, physics and state poses; the model owns the art, the personality and the motions. `sample.js` is a small working example of every helper: read it first.

## Space
Canvas units, x right, y down. The floor is y = 0, so the figure is at negative y (about 440 tall). z points to the viewer. In the app the drawing area is x -210..210, y -560..220: nothing may leave it, in any pose.
`L` / `R` always mean the left / right side **of the screen**. Points are `[x, y, z, corner]`; `corner = 1` makes a sharp point, otherwise curves are smooth.

## draw(ctx, rig, L) -> { special: [x, y] }
Draw back to front, only from rig points, so every part deforms with the pose. Never use fixed screen positions. `special` is where sparkles start.
- `rig.head(x,y,z)`: point relative to the head centre (chin about y +52, crown about -56, half width 47). Turns, nods, tilts.
- `rig.face(x,y,dz)`: point on the face surface (use for all face features). `rig.body(x,y,z)`: torso point; y is the standing height (neck -334, waist about -250, hips -208).
- `rig.arms.L/R`: `{shoulder, elbow, wrist, j, ang, front, z}`; draw arms with `front` false before the torso, others after it (after the head if the hand is near the face).
- `rig.legs.L/R`: `{hip, knee, ankle, toe, j, z, kneel}`; sort by `z`. `kneel` (0..1): shins are folded behind, so draw the foot first.
- `rig.headYaw`, `rig.bodyYaw`: the turn actually drawn, limited to `dims.maxHeadYaw` / `dims.maxBodyYaw` because the art is one front view. Arms and legs still use the full walking direction. Use these, not `rig.q.yaw` / `rig.q.bodyYaw`, for anything you warp yourself.
- `rig.breath` 0..1, `rig.t`, `rig.q` (all parameters), `rig.hands` (pass to `L.hand`), `rig.prop.<name>` (0..1, faded amounts you set in poses), `rig.S` (pass to physics), `rig.mem` (your state from `init`).
Helpers: `shape stroke curve ink ribbon limb limbPart bend lin rad eye brow mouth blush hand Chain Skirt lerp lerpP env ease noise`. `Chain.update(restPoints, S)` returns lagging points for hair, ribbons, earrings, coat tails. `Skirt` follows the legs. `model.dims` overrides `DIMS`.

## Painted layers (how the real characters are drawn)
Pictures in `characters/<id>/parts/*.png` are bent over the skeleton with WebGL meshes. `mikan.js` is a full example. Queue meshes back to front; before drawing anything with the 2D context on top of them call `L.flush(ctx)`.
- `L.headPatch(rig, name, {x,y,w,h,lift,curve,shell}, opts)`: head and front hair wrapped round the skull. `shell` (hair width / face width) puts wide hair on a larger skull so it turns with the face; `rig.shellZ(x, y, s)` gives the same depth for your own meshes. `L.patch(name, rig.body, {x,y,w,h,z: L.dome(front, edge), warp}, opts)`: torso and other surfaces.
- `L.limbTex(name, joints, halfWidth, {k0, k1, flip, uv})`: arm, leg, sleeve along the bones. `L.strip(name, points, halfWidth, opts)`: hair lock, ribbon, tail on a Chain (picture top = first point).
- `L.mesh(name, grid[row][col], opts)` with `L.refine(grid, rows, cols)`: a sheet over several Chains (back hair). `L.skirtTex(name, skirt.update(r, S))`. `L.sprite(name, p, w, angle, {ax, ay})`: rigid picture (shoe, prop, charm).
- `L.paintedEye / paintedBrow / paintedMouth / paintedHand`: see `paint.js` for options. `L.onFace(rig, name, x, y, w, {a, h, sy, alpha})`: any small picture on the face (glasses, beauty mark).
- opts: `alpha`, `tint: [r,g,b]` (darken far limbs, shadows), `flip`, `mask: n` / `masked: n` (draw only inside another picture's area: soft shadow of the fringe on the face, of the head on the neck, of an arm on the dress).

## The face
Her design picture (`characters/<id>/source/design.png`) decides the face. Cut face, open eyes, brows, nose, mouth and front hair straight out of it and put them back at the same places and sizes: faces assembled from separately painted features look wrong however good each feature is. Paint extra layers only for what the picture does not show (closed eye, other mouths, skin under the hair), and solve colour and opacity against the paper white so thin strands get no pale edge.
Everything on the face lies on one surface (`rig.face`), front hair on a slightly larger one (`shell`), back hair behind it. Then a turn is one movement.

## Poses and motions
`pose(g, I, t, A)` runs every frame after the shared state pose: add personality to the targets `g` (see `REST` for all parameters). `I.st` is one of idle walk wave act pat sleep wake drag fall land; `I.support` = sitting on a window edge; `I.high` = big fall.
`motions: { name: { dur, pose(g, t, I, A) } }`. Angles are absolute (see `REST` comment). `g.hands.L = 'open'` picks a hand shape: relax open fist point peace hold. `g.prop.x = 1` fades a prop in.
You only set targets; the engine springs towards them, so start and end every motion with `Live.env` and never switch art by `if`. Anything that appears, disappears or changes in `draw` must depend on a continuous 0..1 value (scale or alpha from `rig.prop`, `rig.q`, `rig.legs.*.kneel`). While sitting the engine keeps the legs seated, so motions must also work from the waist up.

## Checks
    python tools/check_face.py <id>                          her resting face against the design picture, and how far each part moves in a turn
    npx electron tools/preview.js <id>                       all states and motions
    npx electron tools/preview.js <id> --only idle,sit       large
    npx electron tools/preview.js <id> --face --only idle,talk,pat
    npx electron tools/preview.js <id> --face --only design,turnL,halfL,idle,halfR,turnR,lookup,lookdown    (design = exact rest pose)
    npx electron tools/preview.js <id> --strip special       10 frames through a motion
    npx electron tools/preview.js <id> --smooth              every transition at 60 fps; must print SMOOTHNESS PASSED

## lines.json
Array of `{ id, event, ja, en, zh, emotion, direction, motion }`. `id` is the event plus a number and is also the audio file name: `sounds/greet1.mp3`. `motion` is optional.
Events: greet morning afternoon evening late click pat idle walk sit drag droplow drophigh sleep wake special alarm.
