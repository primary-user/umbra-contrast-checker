# Installing Umbra Contrast Checker

Two ways in. Almost everyone wants the first one.

---

## The .zxp, for everyone

1. Download the file for your computer from the
   [latest release](../../releases/latest).
   `UmbraContrastChecker-macOS.zxp` on a Mac,
   `UmbraContrastChecker-Windows.zxp` on Windows. Each one is signed on its own
   platform, so take the one that matches.
2. Get a free ZXP installer if you do not already have one.
   [ZXP Installer](https://aescripts.com/learn/zxp-installer/) from aescripts
   and [Anastasiy's Extension Manager](https://install.anastasiy.com/) both run
   on macOS and Windows.
3. Drag the `.zxp` onto the installer, or use its install button and pick the
   file.
4. Restart Illustrator.
5. Open **Window**, then **Extensions**, then **Umbra Contrast Checker**.

That is the whole thing. The `.zxp` is signed, so you do not have to enable
Illustrator's debug mode or move any files by hand.

Some installers show a note about an unverified publisher. That is expected. The
extension is signed with our own certificate rather than through Adobe Exchange,
which is a listing channel, not a safety rating.

macOS asks for one permission the first time you use the eyedropper. See
**First run** below.

To update, do the same with the newer file. It replaces the version you have.

### No installer?

A `.zxp` is a zip file with its signature inside, so you can put it in place by
hand and it still loads without debug mode.

1. Quit Illustrator.
2. Rename the file so it ends in `.zip` instead of `.zxp`, and unzip it.
3. Rename the unzipped folder `Umbra Contrast Checker` and move it into the
   extensions folder shown under **The folder, for development** below. Create
   the `extensions` folder if it is not there. `CSXS`, `client`, `host` and
   `META-INF` should sit directly inside `Umbra Contrast Checker`.
4. Open Illustrator.

Skip the debug mode step in that section. It is only for the unsigned source.

---

## The folder, for development

Skip this unless you are working on the panel itself.

Illustrator loads unpackaged extensions from one specific place:

```
macOS    ~/Library/Application Support/Adobe/CEP/extensions/
Windows  C:\Users\<you>\AppData\Roaming\Adobe\CEP\extensions\
```

Copy the project folder there, keeping the name `Umbra Contrast Checker`, so
that `CSXS`, `client` and `host` sit **directly** inside it. A nested
`Umbra Contrast Checker/Umbra Contrast Checker/CSXS` will not appear in the
menu.

An unpackaged extension is unsigned, so Illustrator will not load it until debug
mode is on.

macOS:

```bash
for v in 10 11 12; do defaults write com.adobe.CSXS.$v PlayerDebugMode 1; done
killall cfprefsd
```

Setting all three covers whichever CEP version your Illustrator uses. The
`killall cfprefsd` matters on recent macOS, because without it the preference
may not stick.

Windows: open `regedit` and, for each of
`HKEY_CURRENT_USER\Software\Adobe\CSXS.12`, `CSXS.11` and `CSXS.10`, add a
**string** value named `PlayerDebugMode` set to `1`.

Restart Illustrator either way.

---

## First run

1. Open a document.
2. Click a piece of text with the black arrow (Selection tool, **V**).
3. The ratio appears within about a second.

**Photos, patterns and placed images have no colour the panel can read**, so it shows no ratio
at all rather than guessing. That is what the eyedropper is for. Gradients are read, and graded
along their whole length.

### Fixing a colour

When the selection fails your target, the middle of the panel shows four buttons, **Text
darker**, **Text lighter**, **Background darker** and **Background lighter**. Each shows the
exact colour it would apply and how big a change that is. The smallest change is filled blue.
A move that cannot pass is dashed and says why, for example white text that cannot get any
lighter. Click a button and the colour goes onto your artwork. **Undo** in the tools row puts
it back, and Cmd/Ctrl+Z in Illustrator works too.

For finer control, click the chevron, or the colour chip at the top left, to open the
details. Each colour has a brightness slider with the passing range painted on its track.
Click a mark to land exactly on a threshold, or drag.

### Using the eyedropper

1. Click the **eyedropper** in the tools row. The middle of the panel turns into a
   **loupe** with the step you are on beside it, first the text, then the background.
2. **Move the mouse** anywhere on screen. The loupe follows, with the hex and the live
   contrast ratio of the pixel under the crosshair.
3. **Click, or press Enter**, to lock that pixel. The background step starts by itself.
   When both are locked the loupe closes and the answer is back.

To pick just one side, click its slot in the loupe. **Esc** cancels.

A click also reaches Illustrator. The panel cannot intercept it, because CEP has no way to
put a transparent window over the screen the way a native picker does. So it puts your
selection back afterwards, and selection changes are not undo steps, so nothing is left
behind. If the click left a text cursor in a text frame, it is left where it is. **With a
drawing tool active the click really does draw**, and nothing can undo that for you. Switch to
the Selection tool, or use Enter.

While the eyedropper is on, your next click anywhere is a pick. A session you started stops
after 45 seconds, and the background step, which starts by itself, stops after 15.

If nothing seems to happen when you press Enter, click once on the panel first. It needs
keyboard focus, and clicking inside Illustrator's canvas takes that away. The reverse is also
true. After you click a button in the panel, Cmd/Ctrl+V goes to the panel, so click into your
text frame before pasting.

The first time you use the eyedropper, macOS will ask for **Screen Recording** permission for
Illustrator. Grant it in System Settings, Privacy & Security, Screen Recording, then click the
eyedropper again.

While a picked colour is in use, **Back to artwork colors** appears in the tools row. Click it,
or press Esc, to hand both colours back to the artwork. Hover it to see where the picked
colour came from.

### The panel menu

Settings are in the panel's own menu, at the top right of the panel's tab.

- **Aim for AA** or **Aim for AAA**. The AA and AAA badges in the panel do the same. Each
  badge also shows whether the selection passes at that level.
- **Treat text as** Auto, Body text, Large text or Icon or graphic.
- **Text sizes for** decides what counts as large text. WCAG's sizes are CSS points, so on
  **Screen** large text starts at 24px, or 18.66px bold; in **Print** it is 18pt, or 14pt
  bold. **Auto** uses Screen for RGB documents and Print for CMYK.
- **Measure what renders** applies opacity and blend modes. Turn it off to measure the
  authored fills.
- **Show details**, **Check for updates daily** and **Check for updates now**.
- Links to how Umbra measures, Artchemy Labs, Ko-fi and the releases page.

Right click anywhere in the panel to copy the text colour, the background, or both as CSS.

When a selection looks like outlined type, a group of same-coloured paths with holes in them,
the panel asks whether to grade it as body or large text. That answer is for the one selection
and is never saved. Everything else above is remembered between sessions.

The tools row stays quiet while everything works. It shows **Applying…** while a fix is being
written, **Not applied** if a write fails, and **Not connected** if the panel loses touch
with Illustrator.

### Updating

Once a day the panel asks GitHub whether a newer version is out. If one is, an **Update**
button appears in the tools row. Click it and your browser downloads the signed file. Umbra
waits for it in your Downloads folder, checks it against the release, and opens it in your ZXP
installer. Install, then restart Illustrator. If no installer opens, the button turns into
**Show Downloads**; open the file there with your ZXP installer.

The footnote at the bottom names the standard and the success criteria your target level
applies, and the version you are running. Click it for the thresholds and a link to the
specification.

---

## If nothing appears

**The panel is not in the Extensions menu at all.**

If you installed the `.zxp`, check that it actually landed. Your installer lists
what it has installed, and the files end up in the extensions folder shown
above. Reinstalling over the top is safe.

If you installed the folder by hand, it is almost always the path or debug mode.
Confirm that `Umbra Contrast Checker/CSXS/manifest.xml` exists exactly where you
put it, then check the setting took:

```bash
defaults read com.adobe.CSXS.12 PlayerDebugMode
```

It should print `1`. An error means the write did not land, so run the debug
mode step again including `killall cfprefsd`.

**The panel installed but shows a blank white box.**

The signature did not verify. This usually means the `.zxp` for the other
platform was installed: the macOS file on Windows, or the reverse. Download the
one for your computer and install it over the top.

**The panel is an empty grey box.**

Illustrator 2026 and later on Apple silicon sometimes leave a panel grey for the rest of the
session. Adobe's panel engine draws it but never puts it on screen, and other panels do the
same. Closing and reopening the panel does not clear it. Quit Illustrator completely and open
it again.

**The panel says "Not connected".**

It loaded but cannot reach Illustrator's scripting engine. Close the panel, quit and reopen
Illustrator, and open it again. If that does not clear it, reinstall.

**The panel says Illustrator took too long.**

On a very heavy file a read can run past the panel's limit. Select the text and the shape
behind it together, which skips the search, or eyedrop the colors.

**The panel opens but the ratio stays blank.**

Check that something is actually selected, and that it has a solid fill. Gradients are read
too, but patterns and placed images are not: use the eyedropper for those.

---

## Still stuck

Open an issue. Include the panel version from the bottom of the panel, your Illustrator
version, your OS, and what the artwork was. If Illustrator crashed, attach the newest Adobe
Illustrator `.ips` file from `~/Library/Logs/DiagnosticReports`. A gradient behind text and a flat fill behind text are different code paths, and
knowing which one you were on saves the first two replies.

If the panel measured something wrong, that is the bug worth reporting fastest. A wrong number
in an accessibility tool is worse than no number, and it is the one class of defect this project
treats as urgent.

Umbra Contrast Checker is developed by [Artchemy Labs](https://artchemylabs.com). If it saved
you an afternoon, you can [support it on Ko-fi](https://ko-fi.com/artchemylabs).
