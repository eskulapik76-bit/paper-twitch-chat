# Native Liquid Glass: OBS 32.2.1 / Windows x64

## Adaptive text update

The latest build samples a separate white-on-transparent browser text mask and chooses near-black or white per pixel based on the luminance of the finished glass. The same word can contain light and dark sections. Twitch badges remain in the visible browser and retain their colors. The text mask is a separate browser source called `Liquid Glass - text mask`, with URL `http://127.0.0.1:8765/overlay.html?theme=glass&mask=1`, dimensions 500 x 700. Do not add the mask scene on top of the final scene.

`setup-obs-test.py` creates an isolated adaptive test arrangement. It requires the NEW plugin DLL, not just the older registered filter. The latest DLL cannot replace an in-use DLL: close OBS normally, run install-plugin.ps1, then reopen OBS. The package ZIP contains the latest build. Browser layout and mask receive shared messages from the local server; restart start.bat to load the updated server code.

Current native mode intentionally disables entrance animations to avoid independently animated mask/text positions. Live end-to-end rendering was verified in OBS Studio preview: the same message renders white on the black half of the scene and dark on the white half, and card treatment stays within its rounded boundary. The test scene must be showing (e.g. Studio preview); a screenshot of an inactive browser may be empty. Keep the mask source showing off-canvas at X=-2000 as done by setup-obs-test.py; the compiled next-version source also adds showing-reference management, but the currently loaded DLL uses the off-canvas arrangement. This is not an exact recreation of iOS adaptive material rendering.

Typography reference: https://developer.apple.com/fonts/ identifies SF Pro as the system typeface. SF Pro is not bundled or downloaded due to its restricted license. Windows uses a Segoe UI fallback, with 15px/20px regular body, 600-weight nickname and -0.24px tracking: an approximation, not identical glyph outlines or iPhone rasterization.

## Current status

DLL built against OBS 32.2.1 headers and the installed obs.dll export library. Shader successfully compiled with the installed libobs D3D11 backend in a standalone test. Browser layout delivery and server validation tested. Installed at `C:\ProgramData\obs-studio\plugins\liquid-chat-glass`.

Verified in OBS: per-pixel text adaptation on a split black/white background, including reversing the background without refreshing the chat source. The same text changed from white to dark and back according to the background. This is an experimental plugin, not a signed release. Live Twitch delivery and arbitrary moving video still require separate verification.

## Automatic isolated test setup

After restarting OBS normally, run `python obs-status.py`. It should report `pluginAvailable: true`. These helper scripts require `obsws-python` in `.build-tools` and read the existing local OBS WebSocket configuration without printing the password.

Run `python setup-obs-test.py` to create **Liquid Glass - TEST** with a lined test background, native filter and chat. It refuses to modify scenes during streaming/recording, does not replace existing scenes and does not switch the active scene. Select the new scene manually to inspect it. Send a new Twitch message to populate the chat. Do not keep another native=1 browser preview open concurrently.

A ready-to-install experimental archive is included at `obs-plugin/liquid-chat-glass-windows-x64.zip`. Extract its `liquid-chat-glass` folder into `%ProgramData%\obs-studio\plugins` while OBS is closed. The archive includes the built DLL and effect file.

## Configure

1. Stop streaming/recording before restarting OBS. Restart it normally (third-party plugins must be enabled).
2. Start `start.bat` in the project folder.
3. Make a separate background scene containing game, camera, and other content that should appear behind the chat. Do not put the chat browser in that background scene.
4. In a separate final scene, add that background scene as a full-canvas, unrotated source at X=0, Y=0, scale=1.
5. Open Filters for the background scene source. Add **Жидкое стекло чата (фон)**.
6. Select the layout file:

   `C:\Users\PC\Desktop\chattwitch\runtime\layout.txt`

7. Add a browser source ABOVE the background scene in the final scene, with URL:

   `http://127.0.0.1:8765/overlay.html?channel=strypoff13&theme=glass&native=1`

8. Browser source dimensions: 500 x 700. Keep it unrotated and unscaled for the first test. Set its top-left X/Y as desired.
9. Enter the same X/Y in the filter's overlay position fields. Set overlay width=500 and height=700. These values refer to pixels in the background scene's native coordinate space, not necessarily the output resolution.
10. Send a new Twitch message. Empty chat produces no glass regions.

The shader modifies actual background pixels only within the rounded card boundaries. In native mode the visible browser retains colored badges, while a separate transparent text mask provides glyph alpha to the shader. Text color is selected per pixel on every rendered frame from the finished glass luminance; there is no dark inner text backing. The mask follows the current `/api/state` snapshot, including removals and badge-row widths. The publisher refreshes the snapshot every two seconds so it recovers after a local server restart.

## Starting settings

- Corner radius: 28 px
- Refraction: 12 px
- Blur: 5 px
- Tint: 0.18
- Edge highlight: 0.35

Do not apply the filter to the final scene containing the browser: that would distort the text too. Do not add the final scene to its own background scene (recursive composition).

## Limitations

- One native browser instance / one shared layout file. Do not leave a second `native=1` preview open while OBS uses it; they would overwrite each other's positions.
- Up to 16 cards. Layout polling is 10 Hz, so fast animations can show a small alignment lag. Refraction is not frame-synchronized with CEF.
- Rotation/cropping/nonuniform scaling require manual mapping and are not automatically handled.
- Layout older than 3 seconds is ignored, preventing frozen glass regions after the browser stops publishing.
- First release targets SDR; HDR color behavior and GPU cost have not been benchmarked.
- If the filter is missing, inspect the OBS log for liquid-chat-glass. Installed files do not prove successful module loading.

## Remove / rebuild

Close OBS and remove `C:\ProgramData\obs-studio\plugins\liquid-chat-glass` to uninstall. No scene files are changed by the installer.

The local build used `python build-plugin.py` with Zig from `.build-tools`, OBS 32.2.1 sources in `.build-sdk`, and the installed OBS DLL. These downloaded dependencies are git-ignored. The CMake alternative is described in `obs-plugin/README.md`.
