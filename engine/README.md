# Fraymus Character Studio

Open **Fraymus Character Studio.html** for the offline editor. Use a modern browser with WebGL 2. Portrait fitting, the timeline, motion commands, project files, GLB, GIF and sprite export all run in your browser. The app makes no model requests in file mode.

For the prompt builder and live dialogue, run `npm start` from this engine folder with Node 22+ and Ollama running, then visit [the local studio](http://127.0.0.1:4816/). The prebuilt editor and the local server need no npm install. Ctrl+C stops the server. The model service uses Ollama on this machine at port 11434. It selects an installed model, preferring `llama3.2:latest`. Set `FRAYMUS_MODEL` to another installed local model tag before starting to change it. No model or account credentials are included.

## Make a first performance

1. Choose **Muse** to start with the supplied stylized beanie head. **Photo** applies the local portrait filter to the source photo. **Pi • Ink** uses the original fedora cutout. **Mira**, **Pi** and **Nova** are modeled figures, and **Sol** is a customizable 3D emoji.
2. Choose **Body** or **Studio** and the **Welcome** take to see the wave. Drag to orbit, use the wheel or plus and minus to zoom, and use the center framing button to reset. The four color dots change the backdrop outside the room.
3. Click a cell in **Expressions** to preview it. **Edit pose** changes any of 18 channels in the selected cell. Every occurrence in the take uses the new values. **Restore original** recovers its initial values. **Add cue** appends the current pose for the chosen duration.
4. Play, pause, scrub, step or use Space with the page background focused. Type a sequence in **Cue sequence** and use the return arrow to compile and play. Turn off **Smooth** for held flipbook frames. Set **Motion strength** to scale the take.
5. Use **Save** for a portable JSON project. **Open** restores the actor, controls, personality, pose library, camera and take. An imported portrait is embedded in this file. Keep it private if the image is private. Saving a project omits chat history. The editor has no autosave.

## Work with an image

**Import portrait** accepts JPEG, PNG and WebP up to 16 MiB and 40 megapixels. Use a front-facing portrait in even light against a simple background. The fitter estimates a silhouette and eye landmarks, normalizes the head, applies an optional clay finish and builds a UV-mapped front surface with profile depth, nose and cheek relief, a separate lower jaw, eyelid lines and an estimated rounded back.

For opaque inputs, use the sliders and **Refit portrait** to try different finishes. The original **Pi Portrait Studio.html** one directory up has manual guides and mask brushes for difficult photos. Export a transparent head there and bring it back with **Import portrait**. Transparent imports preserve their matte. The supplied Muse and Pi cutouts preserve their finished color.

A single photo gives no view of the back of the head. Small turns and front views work best. Blink and mouth motion depend on alignment, and large combined pose values may cause stretching or seams. The procedural figures have fully modeled heads, separate accessories and articulated bodies. Their proportions and costumes come from a fixed collection of shapes. They are illustrative likenesses.

## Animate and direct

The 4 × 4 grid groups eyelids in row A, smiles and cheeks in B, gaze and head direction in C, and approximate mouth shapes in D. Cue durations are milliseconds. The parser accepts spaces, commas and arrows. A bare ID lasts 180 ms. Each cue can last 20–10,000 ms. A take has at most 256 cues and 60 seconds.

```text
A1:600 A2:60 A3:90 A2:60 A1:380 B1:350 B2:650 C4:240 A1:600
```

The nine presets include idle, welcome, smile, talk, dance, walk, wink, sad and surprise. They layer head motion and gestures over the sequence. Compiling a hand-edited sequence selects **Custom** and uses your channels directly. Use **Edit pose** to add gestures to a custom cell.

**AI agent** supports three performance modes.

- **Motion commands** understands actions such as “wave hello”, “wink”, “walk”, “dance” and timed sequences offline.
- **Read my script** converts the first 160 characters to approximate English mouth shapes. Text cues do not measure phonemes in an audio track.
- **Local AI dialogue** uses the current name, personality, message and up to six previous messages to request a line and action. Explicit recognized motion directions take priority. Only text goes to the local model. Switching characters clears chat history.

Select **Voice** to preview a spoken line once through an installed local English browser voice. The motion loops independently. Voice availability and timing depend on the operating system. Video and GIF exports are silent.

When an Ollama model is detected, **Design with local AI** appears under Import portrait. Describe a character, for example “Tavi, a playful jazz singer with a purple fedora, yellow jacket and green eyes who likes to dance.” The model picks a base, wardrobe, colors, personality and signature take. You can change the result in the editor. Save the current design before creating a new one.

## Files and formats

| Export | Result |
| --- | --- |
| Current frame | 1024 × 1024 PNG of the current camera, with a clean backdrop or the room |
| Transparent emoji | 1024 × 1024 front-facing PNG of the current facial pose |
| Animated loop | 352 × 352 GIF at up to 15 fps, capped at 200 frames |
| Video loop | Silent 640 × 640 at about 24 fps via WebCodecs, H.264 MP4 when supported or VP9 WebM |
| Sprite pack | ZIP with a transparent 1024 × 1024 atlas, 16 separate 256 px PNGs and take.json with cell poses, timings and rectangles |
| Animated character | Binary glTF with embedded materials and a baked take sampled at about 30 fps. Head exports the head only. Body and Studio export the figure. |
| Geometry and color | JSON for the selected head pose. Includes triangle count, shape keys, silhouette bounds, coverage, three color zones and local luminance detail. Zones are approximate. |

The animation exports use the active take from the beginning, regardless of the preview playhead. For a static pose, use a single repeated cell as your custom take. The GLB uses object transforms for the articulated body and morph weights for the face. It contains no studio, humanoid skeleton mapping, or VRM metadata.

The **examples** directory includes the supplied portrait as Muse.glb, a five-second Muse.mp4, an atlas and a sprite pack, the animated Mira.glb, Welcome.mp4, Sol.gif and ready-to-open project files. The **evidence** folder includes desktop and phone captures, local dialogue and design tests, and Blender motion checks.

## Blender

Open **Fraymus Character Studio.blend** to play the 132-frame figure performance or **Muse - Performance.blend** to play the 150-frame beanie portrait. Both use 30 fps and the approved Pi studio. Press Space to play and F12 to render. Mesh shape keys, animated pivot objects, materials, lighting and cameras remain editable. The original portrait plane is hidden in each file. Both files contain packed textures.

To import another take, use Blender's glTF importer or run the helper in a fresh background process. Starting in the engine folder on Windows with the Blender executable on PATH, run the following command. Change the GLB path to the desired character. The helper saves a new scene named after the GLB. Repeating it with the same filename replaces that generated scene.

```powershell
blender -b "..\Pi Portrait Studio.blend" --python-exit-code 1 --python .\tools\blender.py -- .\examples\Muse.glb
```

## Use the engine in a game

The bundled **Fraymus.mjs** exposes the actor builder through Performer, Stage, the sample and compile functions, the cell library, photo fitting and telemetry. Serve it as a JavaScript module alongside your app. Set the canvas size with CSS. This minimal example uses your game's clock.

```js
import { Performer } from './Fraymus.mjs'
const actor = new Performer(document.querySelector('canvas'), 'mira')
actor.stage.full = true
actor.cue('Welcome')
const started = performance.now()
function tick(now) {
  actor.render(now - started)
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
window.addEventListener('resize', () => actor.stage.resize())
```

Use `actor.cue('Custom', 'A1:400 B2:500 A1:400')` for explicit timing. `actor.sheet(256)` returns a canvas. `await actor.glb()` returns an ArrayBuffer. Stop your render loop and call `actor.dispose()` when the scene closes.

## Source build and local agent tools

Use Node 22 or later. Run the following from the directory **above** engine. The first installation provides Three.js, esbuild, the fonts, icons and Playwright. The second provides the media, ZIP and MCP dependencies.

```powershell
npm ci
npx playwright install chromium
Set-Location engine
npm ci
npm run build
npm test
node tests/runtime.mjs
```

With the server and Ollama running, `node tests/local.mjs` checks dialogue, prompt generation and local origin restrictions. `npm run examples` also requires FFmpeg and regenerates the sample exports. The two Blender validation scripts use Blender 5.3.

To connect your own MCP host, register a local stdio server. Use an absolute path to tools/agent.mjs on your machine. The example below is for the installed project.

```json
{
  "mcpServers": {
    "fraymus": {
      "command": "node",
      "args": ["C:/Users/eyeka/Pi-Portrait-Room/engine/tools/agent.mjs"]
    }
  }
}
```

The server creates a separate headless studio per process. Its session is independent of the open editor. The server accepts filenames under **inputs** and writes newly named assets under **outputs**. No host registration is performed automatically.

| Task | Tools |
| --- | --- |
| Discover and choose | get_filter_schema, select_character, design_character |
| Fit and measure | deserialize_image, apply_pure_code_pipeline, run_single_stage, evaluate_against_target, build_blind_spec_prompt |
| Direct a take | hotswap_sprite_cell, compile_cypher_sequence, perform_take, agent_dialogue |
| Produce assets | generate_sprite_atlas, export_character |

A typical call sequence is select_character with preset mira and view body, perform_take with take Welcome and view body, then export_character with type glb. To continue in the visual editor, export a project and open the resulting JSON. Numeric comparisons use equal framing and compare sRGB values. They are not identity tests.

The editor and archive contain the supplied reference images. Review them before sharing. Dependency notices are in the standalone build and the top-level NOTICE.txt. The room uses the original local procedural geometry. No external 3D generation, hosted video service, or paid API is required.

