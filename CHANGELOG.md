# Changelog

## 1.15.2

**Two shapes of one graphic were graded against each other.** Select a teal
cross drawn as two overlapping shapes, on a black page, and Umbra read 1.00:1
and failed it. It had taken the shape underneath as the shape on top's
background.

The reading was true and useless. Teal against teal is 1.00:1, and no change to
either side improves it, because they are not a foreground and a backdrop. They
are one graphic you happened to select two pieces of. Meanwhile the thing you
wanted to know, whether that teal reads on a black page, was never measured.

Two things were wrong, and both had to change. A selected shape sharing the
foreground's colour is no longer offered as its background. And the automatic
search now skips everything in the selection, not just the foreground, so it
carries on past the rest of the graphic to whatever the graphic is sitting on.
Skipping it in the first place alone was not enough, because the search found
it again a moment later.

The rule it settles on: **what you select is the thing being measured, and the
backdrop is what sits behind all of it.** The one exception is a selected shape
that genuinely covers another, which is the card you select along with what is
on top of it. That still wins, and selecting text with its card is unchanged.

One deliberate change of behaviour falls out of this. Two shapes of different
colours that merely cross are now measured against the page rather than against
each other. Neither is behind the other in any meaningful sense, and the old
answer depended on which one happened to be chosen as the foreground.

When a shape is passed over for sharing the foreground's colour, the panel says
so, rather than quietly measuring something other than what is under the
pointer.

## 1.15.1

Two fixes in the panel and four in the update check. Nothing in the measuring
engine changed.

### In the panel

- **A note saying nothing could be fixed outlived the artwork it described.**
  The line is written only when no single change reaches the target, and
  nothing cleared it when one did. So it sat under a grid plainly offering a
  fix, still quoting the target from a reading that was gone: on large text
  needing 3:1 it read "No single change reaches 4.5:1", two contradictory
  statements about the same artwork with a number belonging to neither.
- **"Blue is the smallest change" named a colour.** In a panel whose entire
  subject is colour, beside a grid of swatches and hex values, that reads as a
  statement about the artwork, and the obvious reply is that no blue is
  selected. The highlight is a state, so the legend now describes the state:
  "Highlighted is the smallest change."

### In the update check

- **A failed update check now counts as a check.** The attempt was recorded only
  when the request succeeded, so a failure left Umbra due again immediately and
  it asked GitHub on every single launch. Offline that was merely wasteful.
  Against an address that answers 404 it was an unthrottled request every time
  Illustrator opened, and the unauthenticated API allows sixty an hour per
  address, which a studio behind one address shares. One attempt per window now,
  whatever the outcome. Asking from the menu still works immediately.
- **The check gives up after ten seconds.** A refused connection fails fast. A
  network that drops packets instead, which is what a captive portal or a
  company filter usually does, left the request open with no deadline and the
  button reading "checking" for the rest of the session.
- **Two checks at once became one.** Pressing Check for updates now twice opened
  two connections to the same address.
- **The install always hands back control.** Only the search for the downloaded
  file had anything catching a failure. A host call that failed after that left
  the button reading "Checking the file…" with no way forward. Every path out
  now ends somewhere you can act on.

Also: the version is read from the manifest in the tests rather than typed into
them, and the hygiene suite now holds the mock host to the same version as the
manifest and the host. A version left behind in the mock did not fail anything
on its own, it just quietly made "is there a newer release" compare the new
version against the old one.

## 1.15.0

- **A new, smaller panel.** The face of the panel is now the answer and the
  fixes. It shows the colours as a specimen, the ratio, and an AA and an AAA
  badge that each show pass or fail and set your target. It is short enough to leave
  docked open all day.
- **Four fixes, and you pick which colour moves.** Text darker, text lighter,
  background darker, background lighter. Each button shows the exact colour it
  would apply and how big a change that is. The smallest change is blue. A
  move that cannot pass is dashed and says why.
- **Undo.** After a fix, an Undo button names the side it will put back.
- **Details on demand.** The results table, both colours with a copy button,
  and a brightness slider for each side open from the chevron or the colour
  chip. Hue and saturation sliders are gone; the four fixes cover them.
- **The eyedropper walks you through it.** One click asks for the text, then
  the background, in a bigger loupe beside the instruction.
- **Settings live in the panel menu.** Target level, text size, medium,
  rendered colour, details and updates are in the menu at the top right of the
  panel, like every other Illustrator panel. The gear is gone.
- **Right click to copy.** Copy the text colour, the background, or both as
  CSS.
- **Update button.** Once a day Umbra asks GitHub whether a newer version is
  out. If one is, an Update button appears. One click downloads it in your
  browser, checks it against the release, and opens it in your ZXP installer.
  You can turn the daily check off in the panel menu.
- **Pasting into text works while picking.** A pick that lands in a text box
  no longer pulls you out of it, and the eyedropper's second step stops on its
  own after 15 seconds.

## 1.14.0

- **Fast on real files.** On a 293 object flyer, reading one text frame took
  67 seconds, so the panel gave up and showed "Select artwork" with the text
  selected, and Illustrator stalled every few seconds while it kept trying.
  Umbra now looks straight behind the text in stacking order instead of
  reading every object in the file, samples long text instead of reading it
  letter by letter, and stops each search on a time budget.
- **A shape in front of the text is never taken for its background.** The old
  search picked the smallest shape that covered the text, wherever it sat.
- **A failed read says why.** A timeout or an error now says what happened and
  what to do, instead of asking you to select something you already selected.
- **The panel backs off on heavy files.** It polls and re-reads less often when
  Illustrator is slow to answer, so it never becomes the busiest thing in the
  app.
- **A search that runs out of time says so** rather than measuring against a
  guess.

## 1.13.0

- **A compact header.** AA and AAA now sit side by side as a switch, with the
  level in use filled blue, so it is clear there are two levels and which one
  every verdict means. The results table tints that level's column.
- **The header only speaks when something needs saying.** The green "live"
  and the "Contrast" title are gone. Status appears while a fix is being
  written, when one fails, or when the panel loses Illustrator.
- **The conformance line is a footnote.** It sits at the bottom of the panel,
  follows the target level, and opens to show the thresholds. It used to sit
  between the header and the verdict on every reading.
- **No empty loupe strip.** The loupe opens when you eyedrop. While idle it
  takes no room, unless it has something to tell you.
- **A grey gear.** Red means fail in this panel, so the gear no longer uses it.
- **The verdict starts 54px higher** as a result.

## 1.12.0

- **Text with more than one colour is graded at its weakest part.** A frame
  with a grey caption and one dark word used to be graded on whichever came
  first. Every colour, size and weight in the frame is now checked against its
  own threshold, the verdict is the part closest to failing, and a notice says
  the text is mixed. A fix recolours only that part and leaves the rest alone.
- **Mixed sizes count too.** A 24px headline and a 12px line in one frame need
  3:1 and 4.5:1. The 12px line is no longer passed on the headline's size.
- **Filled text boxes are found as the background.** Area type with a fill on
  its box is measured against that fill.
- **Draw Inside shapes and filled clipping paths are found.** Their fill is
  painted behind what they hold, and the panel now reads it, while a photo
  placed inside the shape still counts as nearer.
- **Shapes with holes and Pathfinder results are found.** Compound paths were
  read as having no fill at all.
- **A text frame larger than its card is measured against the card.** A shape
  now counts when it sits behind most of the text, not only when it encloses
  the whole frame. Selecting the text and the card together works the same way.
- **Cropped artwork only counts where it shows.** A shape cut down by a mask
  is no longer treated as the background beside the mask.
- **The eyedropper lands on the right pixel at Windows display scaling.** At
  125% or 150% it captured somewhere other than under the pointer.
- **Every Retina pixel can be picked.** The pointer was rounded to whole
  points, which left every other row and column out of reach.
- **A quick trackpad tap picks.** Taps shorter than the panel's sampling were
  missed and went straight to Illustrator.
- **The warning about unreadable gradient stops stays on screen.** It was
  cleared a moment after it appeared.

## 1.11.0

The first public release.

- **Gradients are graded along their whole length.** Text can pass against both
  ends of a gradient and still disappear in the middle. The panel now checks the
  full ramp and reports the worst point, so that text fails as it should.
- **Screen or print decides what counts as large text.** A new Medium setting,
  under the gear, uses 24px or 18.66px bold on screen and 18pt or 14pt bold in
  print. Auto picks Screen for RGB documents and Print for CMYK. The verdict shows
  which rule it used, for example "18px body text".
- **Outlined type gets asked about.** When a selection looks like outlined text,
  the panel asks whether to grade it as body or large text. The answer applies to
  that selection only.
- **Fewer buttons.** The Render button, Diagnose and the document scan are gone.
  The eyedropper covers what Render did.
- **Version and links in the gear menu.** The panel version, Artchemy Labs and
  Ko-fi sit at the bottom of the gear menu.

## Earlier versions

1.0.0 through 1.10.0 were private builds and were not released publicly.
