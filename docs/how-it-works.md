# How Umbra works

The [README](../README.md) is the short version. This page has the details, for anyone who wants to know exactly what the panel measures and where it stops.

One rule runs through all of it. **When Umbra can't read a color, it shows no number at all.** An accessibility tool that guesses is worse than no tool, because a confident green check on artwork nobody measured is the exact outcome everyone was trying to avoid.

## What it measures

**The selection.** Click a text object and the ratio appears, graded against WCAG 2.2 AA and AAA for body text, large text and non text contrast. Umbra finds the background for you and works through opacity and blend modes, so the number reflects what renders, not just what was authored. It finds shapes, compound paths, filled text boxes and Draw Inside frames, and counts cropped artwork only where its mask lets it show.

**Every color in the text.** When one text frame mixes colors, sizes or weights, each part is checked against its own threshold and the weakest one sets the verdict. A fix recolors that part and nothing else.

**Screen versus print.** WCAG's large text is 18pt, or 14pt bold, in CSS points. On screen that's 24px, or 18.66px bold. An Illustrator web document counts one pixel as one point, so 18px type there is body text and needs 4.5:1, not 3:1. Umbra reads an RGB document as screen and a CMYK one as print, shows which rule it used next to the size, and lets you change it under **Text sizes for** in the panel menu.

**Surprises, explained.** Black text inside a group at 50% opacity renders as mid gray. Instead of just showing a low number, the panel tells you the text is #000000 but renders #7B7A75, names the group and its opacity, and offers a link to measure the authored colors instead.

**Anything on screen.** The eyedropper asks for the text, then the background. A loupe beside the instruction magnifies the pixels around your pointer, with a live hex and a live contrast ratio. Hover across a photo or a gradient to see where text would start passing. Click, or press Enter, to lock a color. Your selection comes back afterwards, so the click leaves nothing behind, unless the click left a text cursor, which Umbra leaves where it is. Esc cancels. To pick just one side, click its slot. While a picked color is in use, **Back to artwork colors** in the tools row hands both sides back.

**Text on a gradient.** Umbra grades the worst point along the whole ramp and tells you the range. It never averages, and it doesn't stop at the color stops, because the stops miss the middle. #767676 text on a white to black ramp is 4.54:1 against both ends and 1.00:1 a little past halfway, where the ramp turns the same gray. A red to green ramp is darker in the middle than at either end, so black text that passes at both stops can still fail in between. Umbra catches both.

## How it fixes

**Four fixes, and you pick which color moves.** Text darker, text lighter, background darker, background lighter. Each button is the smallest change in that one direction that passes your target. Darker and lighter mean luminance, the thing contrast is made of. Hue stays put and saturation may shift a little, because the nearest passing shade is often a touch grayer. Each button shows the exact color and how big a change it is, from barely visible to big change. The smallest of the four is blue.

**A move that can't pass says why.** White text can't get lighter. A lighter background under white text only moves toward the text. Through a semi transparent object some colors can't render at all. A gradient has no single fill to write. Each of those is a dashed button with the reason on it, and more in its tooltip.

**Undo.** After a fix, an Undo button in the tools row names the side it will put back, and writes the color that was there before. Cmd Z, or Ctrl Z on Windows, works too.

**Sliders, in details.** Each color gets a brightness slider. The 3:1, 4.5:1 and 7:1 thresholds are drawn on the track with the passing stretch painted in, so you can see where a color starts passing before you touch it. Click a mark to move the shortest distance that clears it. Dragging previews in the panel. Letting go writes to the artwork once, as a single undo step.

**Written back for you.** A fix recolors every object that shares that color, outlined text included.

## The small stuff

**It states what it checks against.** A footnote at the bottom reads *WCAG 2.2 AA · 1.4.3, 1.4.11*, the success criteria for your target level. Switch to AAA and it adds 1.4.6. Click it to see the thresholds. WCAG 2.2 has been the W3C Recommendation since December 2024, and its contrast rules are the same as 2.1 and 2.0, so a requirement written against any of the three is met by this reading.

**Settings live in the panel menu.** The menu at the top right of the panel holds the target level, Treat text as, Text sizes for, Measure what renders, Show details, the update options, and links. Right click anywhere in the panel to copy the text color, the background, or both as CSS.

**It remembers your settings.** Target level, size override, the rendered color option and whether details are open all survive a restart.

**It keeps itself current.** Once a day Umbra asks GitHub's public releases API whether a newer version is out. It sends nothing about you or your artwork. If there is one, an Update button appears. One click opens the signed file in your browser. Umbra waits for it in your Downloads folder, checks its SHA-256 against the one GitHub publishes, and only then opens it in your ZXP installer. Restart Illustrator to finish. Turn the daily check off with **Check for updates daily** in the panel menu.

**It passes its own audit.** Every control is reachable from the keyboard. Results are announced to screen readers. Pass and fail never rely on color alone, and every piece of text and every icon in the panel clears the same thresholds the panel asks of your artwork.

## Known limits

Worth knowing before you rely on it.

- **Busy files are read at sample points.** Text with many color runs is checked at up to 16 spots spread across it, and the panel tells you when it did that. The search for what's behind your text stops after a second and a half on a crowded file and says so. Selecting the text and its background together always gets a full reading.
- **The loupe lives in the panel, not at the cursor.** A magnifier that follows the pointer needs a floating window that stays on top, and Adobe's extension runtime can't make one.
- **A pick click reaches Illustrator.** Your selection comes back afterwards, but with a drawing tool active the click will draw, and Umbra can't undo that for you. Use the Selection tool, or press Enter instead of clicking. While the eyedropper is on, your next click anywhere is a pick, so the background step turns itself off after 15 seconds.
- **A text cursor can't be restored.** If you had a cursor blinking inside a text frame instead of objects selected, the panel leaves it alone rather than guessing where it was.
- **Deeply nested blend groups are approximated.** The panel names the container it used, so you can always see what it assumed.
- **Screen samples are display color.** On a wide gamut monitor the eyedropper reads your display's color space, not the document's sRGB, and the panel says so. Plain solid fills never need the eyedropper. Umbra reads those straight from the document.
- **CMYK documents** are converted to sRGB for measuring, which is an approximation. The panel notes this in the details.
- **Area type is judged by its box.** Illustrator doesn't report where the letters sit inside an area type frame, so Umbra looks for the shape behind most of the frame. A frame drawn much larger than its text can still land on the wrong shape. Select the text and its background together to settle it.
- **A hole is part of its shape.** Text placed inside the hole of a ring or a cut out letter is measured against the ring's fill.
- **Outlined text is paths, not text.** Umbra can't tell a headline from an icon set, so when a selection looks like outlined type it asks. One tap grades it as body or large text, because WCAG treats images of text as text unless they're a logo. That answer holds for that one selection and isn't saved. A fix still recolors every letter.
- **The panel can go blank on Apple silicon Macs.** That's a known Adobe bug in Illustrator's panel runtime. Quit Illustrator completely and reopen it. [INSTALL.md](../INSTALL.md) has more.

## Reporting a bug

Open an issue with the panel version, which is at the bottom of the panel, and what the artwork was. A gradient behind text and a flat fill behind text take different paths through the code. If Illustrator crashed on a Mac, attach the newest Adobe Illustrator `.ips` file from `~/Library/Logs/DiagnosticReports`. It names the exact place it failed.

**A wrong number gets fixed first.** Everything else in the panel is a convenience. A confident ratio for artwork it never measured is the one failure that makes the tool worse than not having it.
