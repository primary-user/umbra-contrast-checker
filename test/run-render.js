/*
  Render test — the real panel, in a real browser.

  WHY THIS EXISTS
  ---------------
  run-panel.js drives the panel under jsdom, which has no cascade engine and no
  canvas. That is fine for wiring and logic, and useless for anything that
  depends on how a browser actually paints. It let a shipping bug through:

    .snapshot-empty { display: flex }

  Author styles beat the browser's own `[hidden] { display: none }`, so the
  "Reading the screen…" overlay could not be hidden. The loupe was drawing
  correctly the entire time, underneath an opaque grey panel. Under jsdom the
  assertion `node.hidden === true` passed happily.

  So this suite asks the questions only a browser can answer: is it visible, what
  colour is that pixel, did the magnification interpolate.

  Run:  node test/run-render.js        (needs Playwright; skips cleanly without)
*/

const fs = require('fs');
const path = require('path');
const { loupeFixture, expectedHex, FIXTURE_PX, FIXTURE_POINTS } = require('./make-fixture-png');

const ROOT = path.join(__dirname, '..');
const CLIENT = path.join(ROOT, 'client');

let pass = 0, fail = 0;
const failures = [];

function ok(cond, label, extra) {
    if (cond) { pass++; console.log('PASS  ' + label); }
    else { fail++; failures.push(label); console.log('FAIL  ' + label + (extra ? '  -> ' + extra : '')); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

// Local install first, then a global one, then whatever PLAYWRIGHT_PATH points at.
function loadPlaywright() {
    const specs = ['playwright', 'playwright-core'];
    if (process.env.PLAYWRIGHT_PATH) specs.push(process.env.PLAYWRIGHT_PATH);
    for (const spec of specs) {
        try { return require(spec); } catch (e) {}
    }
    return null;
}

(async function main() {
    const pw = loadPlaywright();
    if (!pw) {
        console.log('SKIP  Playwright is not installed — run `npm install` in test/ to enable');
        console.log('      the render suite. The other five suites cover everything else.');
        return;
    }

    const wait = (ms) => new Promise(r => setTimeout(r, ms));

    const browser = await pw.chromium.launch();
    const page = await browser.newPage({ viewport: { width: 240, height: 660 } });

    const consoleErrors = [];
    page.on('pageerror', e => consoleErrors.push(String(e.message)));

    /*
      One mock, two harnesses. mock-host.js is the same file run-panel.js uses;
      stripping its CommonJS tail lets it run verbatim inside the page.
    */
    const mockSrc = fs.readFileSync(path.join(__dirname, 'mock-host.js'), 'utf8')
        .replace(/if \(typeof module[\s\S]*$/, '');

    await page.addInitScript({
        content: mockSrc + `
            window.__host = makeHost();
            window.__host.install(window);
            window.__host.setFramePng(${JSON.stringify(loupeFixture())});
        `
    });

    await page.goto('file://' + path.join(CLIENT, 'index.html'));
    await wait(400);

    ok(consoleErrors.length === 0, 'no page errors on boot', consoleErrors.join(' | '));

    // ---------------------------------------------------------------------
    section('the hidden attribute actually hides');
    /*
      Every element the panel hides from JavaScript, checked as the browser
      resolves it rather than as the DOM property reports it.
    */
    const hideable = ['snapshot-empty', 'notice', 'capture-note', 'outline-note',
                      'marker-fg', 'marker-bg', 'fix-grid', 'pass-block', 'message-block',
                      'pick-block', 'details', 'btn-undo', 'btn-update', 'mode-chip', 'update-note'];

    for (const id of hideable) {
        const state = await page.$eval('#' + id, (el) => {
            const was = el.hidden;
            el.hidden = true;
            const box = el.getBoundingClientRect();
            const out = { display: getComputedStyle(el).display, area: box.width * box.height };
            el.hidden = was;
            return out;
        });
        ok(state.display === 'none' && state.area === 0,
            '#' + id + ' is genuinely hidden, not just flagged',
            'display:' + state.display + ' area:' + state.area);
    }

    // ---------------------------------------------------------------------
    section('the loupe actually appears in the preview');
    // The slot buttons live inside the picking view, so press it the way a
    // keyboard or the eyedropper's second step would.
    await page.evaluate(() => document.getElementById('btn-pick-bg').click());
    await wait(900);

    const pane = await page.$eval('#snapshot-frame', (frame) => {
        const canvas = frame.querySelector('#snapshot');
        const empty = frame.querySelector('#snapshot-empty');
        return {
            emptyDisplay: getComputedStyle(empty).display,
            emptyText: empty.textContent,
            canvasW: canvas.width,
            canvasH: canvas.height,
            tracking: frame.className.indexOf('tracking') >= 0,
            shown: !document.getElementById('pick-block').hidden
        };
    });

    ok(pane.shown, 'picking takes over the middle of the panel');
    ok(pane.tracking, 'the loupe is tracking');
    ok(pane.emptyDisplay === 'none',
        'the "reading the screen" overlay is gone once a frame arrives',
        pane.emptyDisplay + ' / "' + pane.emptyText + '"');
    ok(pane.canvasW >= 80 && pane.canvasH >= 80,
        'the canvas has the size of the loupe', pane.canvasW + 'x' + pane.canvasH);

    const painted = await page.$eval('#snapshot', (canvas) => {
        const ctx = canvas.getContext('2d');
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const seen = {};
        for (let i = 0; i < data.length; i += 4) {
            seen[data[i] + ',' + data[i + 1] + ',' + data[i + 2]] = true;
        }
        return Object.keys(seen).length;
    });
    ok(painted > 8, 'the canvas holds a real image, not a flat fill',
        painted + ' distinct colours');

    // ---------------------------------------------------------------------
    section('magnification shows pixels as pixels');
    const blocks = await page.evaluate(() => {
        const canvas = document.getElementById('snapshot');
        const ctx = canvas.getContext('2d');
        const mid = (x, y) => {
            const d = ctx.getImageData(x, y, 1, 1).data;
            return [d[0], d[1], d[2]];
        };
        // A point beside the crosshair, and its neighbour, inside one block.
        const cx = Math.round(canvas.width / 2), cy = Math.round(canvas.height / 2);
        const mag = Math.max(2, Math.round(canvas.width / 16));
        const x0 = cx - 2 * mag - Math.floor(mag / 2);
        return { a: mid(x0, cy - 2 * mag), b: mid(x0 + 1, cy - 2 * mag), mag };
    });
    ok(blocks.a.join(',') === blocks.b.join(','),
        'neighbouring device pixels inside one magnified block are identical',
        blocks.a.join(',') + ' vs ' + blocks.b.join(',') + ' (mag ' + blocks.mag + ')');
    ok(blocks.a[2] === 200,
        'and carry the fixture\'s blue channel, so it is the capture being drawn',
        String(blocks.a[2]));
    ok(blocks.mag >= 5, 'each source pixel is at least five screen pixels wide, big enough to aim at',
        String(blocks.mag));

    // ---------------------------------------------------------------------
    section('the view pans with the pointer, without waiting for a capture');
    const beforePan = await page.$eval('#pick-hint', el => el.textContent);
    await page.evaluate(() => window.__host.setPointerLine('104 104 0 0 1920 1080 2'));
    await page.waitForTimeout(200);
    const afterPan = await page.$eval('#pick-hint', el => el.textContent);
    ok(afterPan !== beforePan, 'the hex readout follows the pointer',
        beforePan + ' -> ' + afterPan);
    ok(afterPan.indexOf(expectedHex(136, 136)) === 0,
        'and names exactly the pixel now under it', afterPan);
    await page.evaluate(() => window.__host.setPointerLine('100 100 0 0 1920 1080 3'));
    await page.waitForTimeout(200);

    // ---------------------------------------------------------------------
    section('Enter locks the pixel under the pointer');
    await page.keyboard.press('Enter');
    await wait(300);

    const locked = await page.$eval('#hex-bg', el => el.textContent);
    ok(locked === expectedHex(128, 128),
        'locked the exact pixel under the pointer on a 2x display',
        locked + ' expected ' + expectedHex(128, 128));

    const back = await page.$eval('#mode-chip', el => ({
        label: el.textContent, hidden: el.hidden, tip: el.getAttribute('title') || ''
    }));
    ok(!back.hidden && /Back to artwork/.test(back.label),
        'the way back to the artwork colours appears in the tools row', JSON.stringify(back));
    ok(/wide-gamut/i.test(back.tip), 'and it explains where the colour came from', back.tip);
    const dotted = await page.$eval('#dot-bg', el => el.className.indexOf('set') >= 0);
    ok(dotted, 'with the background slot carrying the colour it holds');
    const closed = await page.$eval('#pick-block', el => el.hidden);
    ok(closed, 'and the picking view closes, so the answer is back in view');

    // ---------------------------------------------------------------------
    section('the panel passes its own contrast check');
    /*
      A contrast checker whose own interface fails WCAG is not a credible tool.
      This measures the RENDERED panel: every text node against the colour
      actually behind it, walking up through transparent ancestors the way a
      browser composites.
    */
    await page.keyboard.press('Escape');
    await page.evaluate(() => { window.__host.setScenario('teal'); });
    await wait(900);

    /*
      Everything the panel can show, shown at once. All four middles, the
      details, every note, the undo and update buttons, and the footnote open.
    */
    await page.click('#btn-details');
    await wait(200);
    await page.evaluate(() => {
        const showWith = (id, text) => {
            const el = document.getElementById(id);
            el.hidden = false;
            if (text && !el.textContent.trim()) el.textContent = text;
        };
        showWith('notice', 'Background assumed to be white paper');
        showWith('capture-note', 'macOS blocked the screen grab');
        showWith('appearance-note', 'Inside a group at 65%, colours shown as rendered');
        document.getElementById('pass-title').textContent = '✓ Passes AA';
        document.getElementById('pass-note').textContent = 'Fixed. Undo puts it back.';
        showWith('pass-block');
        document.getElementById('btn-aim-higher').hidden = false;
        showWith('message-block');
        document.getElementById('btn-message-retry').hidden = false;
        showWith('pick-block');
        document.getElementById('slot-fg').textContent = 'Text #FFFFFF';
        document.getElementById('btn-pick-fg').className = 'pick-slot done';
        document.getElementById('pick-hint').innerHTML =
            '<span class="live-hex">#0E8C82</span><span class="live-ratio live-fail"> · 4.12:1</span>';
        document.getElementById('undo-label').textContent = 'Undo background';
        showWith('btn-undo');
        document.getElementById('update-label').textContent = 'Update to 1.15.1';
        showWith('btn-update');
        showWith('mode-chip');
        showWith('update-note', 'You have the latest version.');
        document.getElementById('footnote').open = true;
        document.getElementById('spec-note').textContent = 'https://www.w3.org/TR/WCAG22/#contrast-minimum';
        const status = document.getElementById('status-dot');
        status.textContent = 'Not connected';
        status.className = 'status err';
        status.hidden = false;
        const outline = document.getElementById('outline-note');
        outline.hidden = false;
        if (!outline.textContent.trim()) {
            outline.innerHTML = '<span>Looks like outlined type, graded as a graphic at 3:1. ' +
                'WCAG grades type as text unless it is a logo. Grade it as</span>' +
                '<button class="link-btn">body text</button><button class="link-btn">large text</button>';
        }
    });
    await wait(200);

    const surfaces = await page.evaluate(() => ({
        details: !document.getElementById('details').hidden,
        grid: !document.getElementById('fix-grid').hidden,
        pass: !document.getElementById('pass-block').hidden,
        footnote: document.getElementById('footnote').open
    }));
    ok(surfaces.details && surfaces.grid && surfaces.pass && surfaces.footnote,
        'every collapsed surface is open before anything is measured',
        JSON.stringify(surfaces));

    const CHECKER = `(function () {
        const srgb = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (c) => 0.2126 * srgb(c[0]) + 0.7152 * srgb(c[1]) + 0.0722 * srgb(c[2]);
        const parse = (s) => (s.match(/[\\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
        const ratio = (a, b) => {
            const A = lum(a), B = lum(b);
            return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05);
        };

        // The colour actually behind an element, walking up through transparent
        // ancestors the way a browser composites. Null means nothing opaque was
        // found, which is reported rather than replaced with a guess.
        const behind = (el) => {
            let node = el;
            while (node) {
                const bg = getComputedStyle(node).backgroundColor;
                if (bg && !/rgba\\(\\s*0,\\s*0,\\s*0,\\s*0\\)/.test(bg) && bg !== 'transparent') {
                    const m = bg.match(/[\\d.]+\\)$/);
                    const alpha = m ? parseFloat(m[0]) : 1;
                    if (!(alpha < 0.95)) return parse(bg);
                }
                node = node.parentElement;
            }
            return null;
        };

        const visible = (el) => {
            const s = getComputedStyle(el);
            if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) < 0.1) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        };

        const out = [];
        const note = (what, need, r, detail) => {
            if (r === null) out.push({ what, need, ratio: null, detail: 'no opaque background found' });
            else if (r < need) out.push({ what, need, ratio: Math.round(r * 100) / 100, detail });
        };

        document.querySelectorAll('body *').forEach((el) => {
            if (!visible(el)) return;
            // The pair chip is a specimen of the user's own colours. Grading
            // the artwork is the panel's job; it is not the panel's chrome.
            if (el.closest('[data-specimen]')) return;
            const s = getComputedStyle(el);
            /*
              Named by the nearest identified ancestor as well as itself. The
              seg-control buttons and the gear's <svg> carry no id or class of
              their own, so both reported as bare tag names — which told nobody
              which control had failed, and made it impossible to attribute a
              hover result to the element being hovered.
            */
            const own = el.id ? '#' + el.id
                : ((typeof el.className === 'string' && el.className.trim())
                    ? '.' + el.className.trim().split(/\\s+/)[0]
                    : el.tagName.toLowerCase());
            const holder = el.closest ? el.closest('[id]') : null;
            const key = (holder && holder !== el) ? '#' + holder.id + ' ' + own : own;
            const bg = behind(el);

            // Text this element renders itself, not text in its children.
            const rendersText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
            if (rendersText) {
                const size = parseFloat(s.fontSize);
                const bold = parseInt(s.fontWeight, 10) >= 700;
                // WCAG large text: 18pt (24px), or 14pt (18.66px) bold.
                const large = size >= 24 || (bold && size >= 18.66);
                note(key, large ? 3 : 4.5, bg === null ? null : ratio(parse(s.color), bg),
                     s.fontSize + ' "' + el.textContent.trim().slice(0, 24) + '"');
            }

            // Icons drawn with currentColor. WCAG 1.4.11: 3:1.
            if (el.tagName.toLowerCase() === 'svg') {
                note(key + ' (icon)', 3, bg === null ? null : ratio(parse(s.color), bg), 'svg');
            }
        });
        return out;
    }())`;

    const selfCheck = await page.evaluate(CHECKER);
    selfCheck.forEach(f => console.log('      ' + String(f.what).padEnd(22) +
        (f.ratio === null ? '  ?  ' : f.ratio + ':1') + '  needs ' + f.need + '  ' + f.detail));
    ok(selfCheck.length === 0,
        'every visible text and icon in the panel clears its own threshold',
        selfCheck.length + ' failing');

    /*
      The fix grid at its least contrasting: a dashed cell and a live one, both
      measured above. And the best cell is white on the accent, 4.54:1.
    */
    const cells = await page.evaluate(() => ['fix-fg-darker', 'fix-bg-darker', 'fix-fg-lighter', 'fix-bg-lighter']
        .map(id => document.getElementById(id).className));
    ok(cells.some(c => /best/.test(c)) && cells.some(c => /off/.test(c)),
        'the sweep saw a blue best cell and a dashed one', cells.join(' | '));

    /*
      The target level's column is tinted through a <col>, which is not an
      ancestor of its cells, so the sweep above measures those cells against the
      details grey and never sees the tint. Composite it by hand.
    */
    const tinted = await page.evaluate(() => {
        const srgb = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (c) => 0.2126 * srgb(c[0]) + 0.7152 * srgb(c[1]) + 0.0722 * srgb(c[2]);
        const nums = (str) => (str.match(/[\d.]+/g) || []).map(Number);
        const out = [];
        for (const level of ['AA', 'AAA']) {
            document.getElementById(level === 'AA' ? 'level-aa' : 'level-aaa').click();
            const col = document.querySelector('.matrix col.sel');
            const tint = nums(getComputedStyle(col).backgroundColor);
            const base = nums(getComputedStyle(document.getElementById('details')).backgroundColor);
            const a = tint.length > 3 ? tint[3] : 1;
            const mixed = [0, 1, 2].map(i => tint[i] * a + base[i] * (1 - a));
            const index = [...col.parentNode.children].indexOf(col);
            document.querySelectorAll('.matrix tr').forEach((row) => {
                const cell = row.children[index];
                if (!cell || !cell.textContent.trim()) return;
                const ink = nums(getComputedStyle(cell).color);
                const A = lum(ink), B = lum(mixed);
                const r = (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05);
                out.push({ level, text: cell.textContent.trim(), ratio: Math.round(r * 100) / 100 });
            });
        }
        document.getElementById('level-aa').click();
        return out;
    });
    const weakTint = tinted.filter(t => t.ratio < 4.5);
    ok(tinted.length >= 8 && weakTint.length === 0,
        'and the highlighted column\'s marks clear 4.5:1 on its tint, at either level',
        tinted.length + ' cells, failing: ' + weakTint.map(t => t.level + ' ' + t.text + ' ' + t.ratio).join(', '));

    /*
      Hover states, measured under a real pointer. A hover colour is invisible
      to any static sweep, and the list, not the sweep, decides which hover
      states get measured, so every control with a hover rule is on it.
    */
    const HOVERABLE = ['#btn-camera', '#btn-details', '#level-aaa', '#fix-fg-darker', '#fix-bg-darker',
                       '#mode-chip', '#btn-undo', '#btn-update', '#btn-aim-higher', '#btn-message-pick',
                       '#btn-wcag-link', '#swatch-bg'];
    const hoverFails = [];
    for (const sel of HOVERABLE) {
        const there = await page.$(sel);
        if (!there) { hoverFails.push({ what: sel, detail: 'selector matched nothing' }); continue; }
        try { await page.hover(sel, { timeout: 2000 }); } catch (e) { continue; }
        await wait(60);
        const found = await page.evaluate(CHECKER);
        const base = sel.replace(/^#/, '').split(' ')[0];
        found.filter(f => f.what.indexOf(base) >= 0)
             .forEach(f => hoverFails.push({ ...f, what: sel + ':hover' }));
    }
    hoverFails.forEach(f => console.log('      ' + String(f.what).padEnd(22) +
        (f.ratio == null ? '  ?  ' : f.ratio + ':1') + '  needs ' + (f.need || '-') + '  ' + (f.detail || '')));
    ok(hoverFails.length === 0,
        'and so does every one of them with the pointer over it',
        hoverFails.length + ' failing');

    // Put the panel back the way a fresh boot would show it.
    await page.mouse.move(2, 2);
    // Details were opened for the sweep, and the panel remembers that. Start
    // the layout checks from a first run.
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await page.reload();
    await wait(900);

    // ---------------------------------------------------------------------
    section('a compact panel: the answer at the top, short enough to leave open');
    const layout = await page.evaluate(() => {
        const at = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { top: Math.round(r.top + window.scrollY), height: Math.round(r.height) };
        };
        return {
            head: at('.head'), grid: at('#fix-grid'), tools: at('.tools'), main: at('.view-main'),
            foot: at('#footnote'), details: document.getElementById('details').hidden,
            viewport: window.innerHeight
        };
    });
    ok(layout.head.top <= 12, 'the ratio is in the first row of the panel', layout.head.top + 'px');
    ok(layout.grid.top - (layout.head.top + layout.head.height) <= 10,
        'the fixes come straight under it', (layout.grid.top - layout.head.top - layout.head.height) + 'px');
    ok(layout.tools.top - (layout.grid.top + layout.grid.height) <= 10,
        'then the tools', (layout.tools.top - layout.grid.top - layout.grid.height) + 'px');
    ok(layout.details === true, 'details start closed');
    const natural = layout.main.top + layout.main.height + layout.foot.height;
    ok(natural <= 260, 'and the whole panel is short enough to leave docked open', natural + 'px');
    ok(Math.abs(layout.foot.top + layout.foot.height - layout.viewport) <= 1,
        'with the footnote at the foot of a taller dock',
        (layout.foot.top + layout.foot.height) + ' vs ' + layout.viewport);

    section('the middle keeps its height as it changes');
    const heights = await page.evaluate(async () => {
        const out = {};
        out.grid = Math.round(document.getElementById('fix-grid').getBoundingClientRect().height);
        window.__host.setScenario('blueHeading');
        await new Promise(r => setTimeout(r, 1200));
        out.pass = Math.round(document.getElementById('pass-block').getBoundingClientRect().height);
        window.__host.setScenario('none');
        await new Promise(r => setTimeout(r, 1200));
        out.message = Math.round(document.getElementById('message-block').getBoundingClientRect().height);
        window.__host.setScenario('teal');
        await new Promise(r => setTimeout(r, 1200));
        return out;
    });
    ok(heights.grid === heights.pass && heights.pass === heights.message,
        'the grid, the pass and the message are the same height, so the panel does not jump',
        JSON.stringify(heights));

    section('and the loupe takes the same room when armed');
    await page.click('#btn-camera');
    await wait(900);
    const armed = await page.evaluate(() => {
        const f = document.getElementById('snapshot-frame');
        const c = document.getElementById('snapshot');
        return { block: !document.getElementById('pick-block').hidden,
                 height: Math.round(f.getBoundingClientRect().height),
                 pick: Math.round(document.getElementById('pick-block').getBoundingClientRect().height),
                 canvasH: c.height };
    });
    ok(armed.block, 'the picking view is up once armed');
    ok(armed.height >= 80, 'the loupe is full size', armed.height + 'px');
    ok(armed.canvasH >= 80, 'and the canvas was sized at full size before drawing', armed.canvasH + 'px');
    ok(Math.abs(armed.pick - heights.grid) <= 2, 'in the same room the grid had', armed.pick + ' vs ' + heights.grid);

    await page.keyboard.press('Escape');
    await wait(300);
    const disarmed = await page.evaluate(() => document.getElementById('pick-block').hidden);
    ok(disarmed === true, 'and it goes away when the pick is cancelled');

    section('the panel can be driven from the keyboard');
    const reachable = await page.evaluate(() => {
        const wanted = ['#pair-chip', '#level-aa', '#level-aaa', '#fix-fg-darker', '#fix-bg-darker',
                        '#fix-fg-lighter', '#fix-bg-lighter', '#btn-camera', '#btn-details',
                        '#footnote > summary', '#swatch-fg', '#swatch-bg', '#btn-pick-fg', '#btn-pick-bg'];
        const missing = [];
        for (const sel of wanted) {
            const node = document.querySelector(sel);
            if (!node) { missing.push(sel + ' (absent)'); continue; }
            const native = /^(BUTTON|INPUT|SELECT|TEXTAREA|A|SUMMARY)$/.test(node.tagName);
            if (!native && node.tabIndex < 0) missing.push(sel + ' (' + node.tagName + ')');
        }
        return { missing };
    });
    ok(reachable.missing.length === 0, 'every control is in the tab order',
        reachable.missing.join(', '));

    async function boxOf(sel) {
        const r = await page.$eval(sel, (node) => {
            const b = node.getBoundingClientRect();
            return { x: b.left, y: b.top, width: b.width, height: b.height };
        });
        const pad = 6;
        return {
            x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad),
            width: r.width + pad * 2, height: r.height + pad * 2
        };
    }

    async function tabTo(id, limit) {
        await page.evaluate(() => document.body.focus());
        for (let i = 0; i < (limit || 40); i++) {
            await page.keyboard.press('Tab');
            const at = await page.evaluate(() => document.activeElement && document.activeElement.id);
            if (at === id) return true;
        }
        return false;
    }

    const noRing = [];
    const notReached = [];
    for (const id of ['btn-camera', 'fix-bg-darker', 'level-aaa', 'btn-details', 'pair-chip']) {
        const clip = await boxOf('#' + id);
        const before = (await page.screenshot({ clip })).toString('base64');
        if (!(await tabTo(id))) { notReached.push(id); continue; }
        await wait(60);
        const after = (await page.screenshot({ clip })).toString('base64');
        if (before === after) noRing.push(id);
    }
    ok(notReached.length === 0, 'every sampled control can be reached by pressing Tab',
        notReached.join(', '));
    ok(noRing.length === 0,
        'and reaching it visibly changes the pixels: there is a focus indicator',
        noRing.join(', '));

    const cssSrc = fs.readFileSync(path.join(CLIENT, 'css', 'panel.css'), 'utf8');
    const universal = cssSrc.match(/(^|\n)\s*:focus-visible\s*\{[^}]*\}/);
    ok(!!universal, 'the indicator is declared once for every control, not per element');
    ok(universal && /#ffffff|white/i.test(universal[0]),
        'drawn in white, 11.6:1 on the panel chrome and independent of the artwork',
        universal && universal[0].replace(/\s+/g, ' '));
    ok(universal && /rgba\(\s*0,\s*0,\s*0/.test(universal[0]),
        'over a dark halo, so it survives landing on a light surface too');

    section('the armed ring is actually painted');
    /*
      As an inset box-shadow on the frame it was drawn UNDERNEATH the canvas,
      which fills the frame exactly, so the one signal that the eyedropper is
      live rendered as nothing at all.
    */
    await page.click('#btn-camera');
    await wait(700);
    const ring = await page.evaluate(() => {
        const f = document.getElementById('snapshot-frame');
        const before = getComputedStyle(f, '::after');
        return {
            tracking: f.className.indexOf('tracking') >= 0,
            content: before.content,
            shadow: before.boxShadow
        };
    });
    ok(ring.tracking, 'the loupe is armed');
    ok(ring.content && ring.content !== 'none',
        'the ring exists as its own layer above the canvas', ring.content);
    ok(/inset/.test(ring.shadow) && /rgb/.test(ring.shadow),
        'and carries the accent inset shadow', ring.shadow);

    const shot = (await page.locator('#snapshot-frame').screenshot()).toString('base64');
    const pixels = await page.evaluate(async (b64) => {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const at = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
        const ratio = img.width / document.getElementById('snapshot-frame').getBoundingClientRect().width;
        const inset = Math.max(1, Math.round(ratio));
        return {
            edgeTop: at(Math.round(img.width / 2), inset),
            edgeLeft: at(inset, Math.round(img.height / 2)),
            middle: at(Math.round(img.width / 4), Math.round(img.height / 4))
        };
    }, shot);
    const isAccent = (p) => p[2] > 150 && p[2] > p[0] + 60 && p[1] > p[0];
    ok(isAccent(pixels.edgeTop), 'the top edge really is painted accent blue', pixels.edgeTop.join(','));
    ok(isAccent(pixels.edgeLeft), 'and so is the left edge', pixels.edgeLeft.join(','));
    ok(!isAccent(pixels.middle) || pixels.middle[2] === 200,
        'while inside the frame it is still the loupe image', pixels.middle.join(','));

    section('nothing wraps to an extra line at panel width');
    /*
      Measured, not eyeballed. The readout updates twenty five times a second
      while tracking, and a reflow between one and two lines made the whole
      panel jitter.
    */
    const lines = await page.evaluate(() => {
        const out = [];
        for (const id of ['head-note', 'pick-step', 'pick-hint', 'hint', 'conformance-line']) {
            const el = document.getElementById(id);
            const text = el ? el.textContent.trim() : '';
            if (!text) { out.push({ id, lines: -1, text: '' }); continue; }
            const range = document.createRange();
            range.selectNodeContents(el);
            const tops = new Set();
            for (const r of range.getClientRects()) {
                if (r.width === 0 && r.height === 0) continue;
                tops.add(Math.round(r.top));
            }
            out.push({ id, lines: tops.size, text });
        }
        return out;
    });
    lines.forEach(l => {
        ok(l.lines >= 0, '#' + l.id + ' actually has text to measure', 'it was empty');
        if (l.lines >= 0) {
            ok(l.lines <= 1, '#' + l.id + ' fits on one line at 240px',
                l.lines + ' lines: "' + l.text + '"');
        }
    });
    await page.keyboard.press('Escape');
    await wait(200);

    section('layout holds at the panel\'s minimum size');
    await page.setViewportSize({ width: 220, height: 240 });
    await wait(200);
    const narrow = await page.evaluate(async () => {
        document.getElementById('level-aaa').click();
        await new Promise(r => setTimeout(r, 80));
        const head = document.querySelector('.head');
        const foot = document.querySelector('#footnote > summary');
        const aaa = document.getElementById('level-aaa').getBoundingClientRect();
        const cellsFit = ['fix-fg-darker', 'fix-bg-darker', 'fix-fg-lighter', 'fix-bg-lighter'].every(id => {
            const el = document.getElementById(id);
            return el.scrollWidth <= el.clientWidth + 1;
        });
        const result = {
            headFits: head.scrollWidth <= head.clientWidth + 1 && aaa.right <= window.innerWidth + 0.5,
            footFits: foot.scrollWidth <= foot.clientWidth + 1,
            cellsFit,
            pageW: document.documentElement.scrollWidth
        };
        document.getElementById('level-aa').click();
        return result;
    });
    ok(narrow.footFits, 'the AAA footnote stays inside the panel at 220px', JSON.stringify(narrow));
    ok(narrow.headFits, 'the header keeps the badges in view', JSON.stringify(narrow));
    ok(narrow.cellsFit, 'and every fix button holds its words without spilling', JSON.stringify(narrow));
    const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth
    }));
    ok(overflow.scrollW <= overflow.clientW + 1,
        'nothing overflows horizontally at 220px',
        overflow.scrollW + ' > ' + overflow.clientW);

    await browser.close();

    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    if (fail) {
        console.log('\nFailures:');
        failures.forEach(f => console.log('  - ' + f));
        process.exitCode = 1;
    }
}());
