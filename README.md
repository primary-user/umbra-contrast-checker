# Umbra Contrast Checker

[![Download for macOS](https://img.shields.io/badge/Download-macOS-0b5cad?style=for-the-badge)](../../releases/latest/download/UmbraContrastChecker-macOS.zxp)
[![Download for Windows](https://img.shields.io/badge/Download-Windows-0b5cad?style=for-the-badge)](../../releases/latest/download/UmbraContrastChecker-Windows.zxp)
[![Support on Ko-fi](https://img.shields.io/badge/Support-Ko--fi-c13b37?style=for-the-badge)](https://ko-fi.com/artchemylabs)

A free contrast checker that lives inside Adobe Illustrator. Select your text and it tells you if it passes WCAG. If it doesn't, it shows you how to fix it and changes the color for you.

<p align="center">
  <img src="docs/images/panel.png" width="300" alt="The Umbra panel checking white text on a teal background. It reads 4.12 to 1 and fails both AA and AAA. Below are four fix buttons. Background darker to #0D857C is highlighted as the smallest change. Text darker to #131313 is a big change. Text lighter and background lighter are dashed because they can't pass.">
</p>

## Why I made this

I'm a designer, and a lot of my work has to meet WCAG AA. Checking it used to mean copying hex codes out of Illustrator and pasting them into WebAIM, one pair at a time. I hated it.

So I built the checker I wanted, right next to the artwork. It reads the colors straight from your file, so you can check while you design instead of at the very end.

If you work with government clients or state funded programs, you already know the ask. Everyone wants AA now, and contrast is where most designs fall short.

It's not perfect, but I use it every day. It's free, and it'll stay free.

## Install

1. Download the file for your computer, [macOS](../../releases/latest/download/UmbraContrastChecker-macOS.zxp) or [Windows](../../releases/latest/download/UmbraContrastChecker-Windows.zxp).
2. Open it with a free ZXP installer. [ZXP Installer](https://aescripts.com/learn/zxp-installer/) and [Anastasiy's Extension Manager](https://install.anastasiy.com/) both work on Mac and Windows.
3. Restart Illustrator and open **Window > Extensions > Umbra Contrast Checker**.

To update later, install the new file the same way. It replaces the old one. Every version is on the [Releases](../../releases) page.

Works with Illustrator 2020 or newer on macOS and Windows. No account, no subscription. It works offline, and once a day it asks GitHub if there's a newer version. You can turn that off in the panel menu.

On a Mac, the first time you use the eyedropper, macOS asks for Screen Recording permission for Illustrator. Turn it on in System Settings under Privacy & Security, then click the eyedropper again.

Stuck? [INSTALL.md](INSTALL.md) covers installing without a ZXP installer and fixes for the few things that go wrong.

## How to use it

- **Select your text.** Umbra finds the shape behind it and shows the contrast ratio.
- **Check both levels at a glance.** The AA and AAA badges show a check or a cross. Click one to make it your target.
- **Fix it your way.** Four buttons, text darker, text lighter, background darker and background lighter. Each one shows the exact color first, and the blue one is the smallest change. Click it and the color goes straight onto your artwork. Undo puts it back.
- **Fine tune in details.** The chevron opens the full results table and a brightness slider for each color, with the passing range marked.
- **Pick colors from anything.** The eyedropper asks for the text, then the background, and magnifies what's under your pointer, so you can check text over photos and gradients too.
- **Settings are in the panel menu,** at the top right of the panel, like any other Illustrator panel. Right click to copy colors, or both as CSS.

When a new version is out, an Update button shows up. One click downloads it, checks it, and opens it in your ZXP installer.

## What it handles

- Text with more than one color in it. Every part gets checked, and the weakest one decides.
- Opacity and blend modes, so the number matches what you actually see.
- Text over a gradient, checked at its worst spot instead of an average.
- Clipping masks, Draw Inside, compound paths and filled text boxes.
- Screen and print sizes. RGB files use web sizes and CMYK files use print sizes, and you can switch it in the panel menu.
- Outlined type. Umbra asks whether it's body or large text instead of guessing.
- Big, busy files. Version 1.14 reads them in a few seconds, where older versions gave up.

When Umbra can't read a color, it won't show a number. A green check on something nobody measured is worse than no check at all.

[How it works](docs/how-it-works.md) has the full details and the known limits.

## Found a bug?

[Open an issue](../../issues) with your panel version, which is at the bottom of the panel, and what was behind the text. A wrong number is the bug I want to hear about first.

## License

Free to use for anything, including paid client work, on as many machines as you like. The source is public so you can see how every number gets made, and you're welcome to change your own copy. Please don't redistribute it, sell it or post your own build. Share a link to this page instead. The details are in [LICENSE](LICENSE).

Made by [Artchemy Labs](https://artchemylabs.com). If it saves you an afternoon, my [tip jar](https://ko-fi.com/artchemylabs) is always open.
