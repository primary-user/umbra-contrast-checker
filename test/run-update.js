/*
  The update check and the one click install.

  Everything here runs without a network or a real Illustrator: the releases API,
  the browser, the Downloads folder and the clock are all stand ins. What is
  being tested is the decisions. When to ask GitHub, what counts as newer, which
  file to wait for, and above all that a file whose hash does not match is never
  opened.

  Run:  node test/run-update.js
*/

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const U = require('../client/js/update.js');
const HOST = fs.readFileSync(path.join(__dirname, '..', 'host', 'index.jsx'), 'utf8');

let pass = 0, fail = 0;
function ok(cond, label, extra) {
    if (cond) { pass++; console.log('PASS  ' + label); }
    else { fail++; console.log('FAIL  ' + label + (extra !== undefined ? '  -> ' + extra : '')); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

const ZXP = Buffer.from('PK\u0003\u0004 pretend this is the signed 1.15.1 package');
const SHA = crypto.createHash('sha256').update(ZXP).digest('hex');

function release(over) {
    const r = {
        tag_name: 'v1.15.1', draft: false, prerelease: false,
        html_url: 'https://github.com/primary-user/umbra-contrast-checker/releases/tag/v1.15.1',
        assets: [
            { name: 'SHA256SUMS.txt', size: 196, digest: 'sha256:' + '0'.repeat(64),
              browser_download_url: 'https://github.com/primary-user/umbra-contrast-checker/releases/download/v1.15.1/SHA256SUMS.txt' },
            { name: 'UmbraContrastChecker-macOS.zxp', size: ZXP.length, digest: 'sha256:' + SHA,
              browser_download_url: 'https://github.com/primary-user/umbra-contrast-checker/releases/download/v1.15.1/UmbraContrastChecker-macOS.zxp' },
            { name: 'UmbraContrastChecker-Windows.zxp', size: 999, digest: 'sha256:' + 'a'.repeat(64),
              browser_download_url: 'https://github.com/primary-user/umbra-contrast-checker/releases/download/v1.15.1/UmbraContrastChecker-Windows.zxp' }
        ]
    };
    return Object.assign(r, over || {});
}

// ---------------------------------------------------------------------------
section('versions');

ok(U.compareVersions('1.15.1', '1.15.0') === 1, '1.15.1 is newer than 1.15.0');
ok(U.compareVersions('v1.15.0', '1.15.0') === 0, 'a leading v is ignored');
ok(U.compareVersions('1.9.0', '1.10.0') === -1, '1.9.0 is older than 1.10.0, compared as numbers');
ok(U.compareVersions('2.0.0', '1.99.99') === 1, 'a major version beats any minor');
ok(U.compareVersions('banana', '1.0.0') === 0, 'an unreadable tag never counts as newer');
ok(U.compareVersions('1.15.1-beta', '1.15.0') === 0, 'a pre release tag never counts as newer');

// ---------------------------------------------------------------------------
section('reading the release');

let r = U.readRelease(release(), '1.15.0', true);
ok(r.ok && r.newer, 'a newer release is offered');
ok(r.asset.name === 'UmbraContrastChecker-macOS.zxp', 'the Mac gets the Mac file', r.asset && r.asset.name);
ok(r.asset.sha256 === SHA && r.asset.size === ZXP.length, 'with its hash and size');
r = U.readRelease(release(), '1.15.0', false);
ok(r.ok && r.asset.name === 'UmbraContrastChecker-Windows.zxp', 'Windows gets the Windows file');
ok(U.readRelease(release(), '1.15.1', true).newer === false, 'the same version is not an update');
ok(U.readRelease(release(), '1.16.0', true).newer === false, 'an older release is not an update');

const elsewhere = release();
elsewhere.assets[1].browser_download_url = 'https://example.com/UmbraContrastChecker-macOS.zxp';
ok(!U.readRelease(elsewhere, '1.15.0', true).ok, 'a download from anywhere but this repository is refused');
const forked = release();
forked.assets[1].browser_download_url = 'https://github.com/someone-else/umbra-contrast-checker/releases/download/v1.15.1/UmbraContrastChecker-macOS.zxp';
ok(!U.readRelease(forked, '1.15.0', true).ok, 'and so is a download from a fork');
const unhashed = release();
delete unhashed.assets[1].digest;
ok(!U.readRelease(unhashed, '1.15.0', true).ok, 'a file without a published hash is never offered');
const shortHash = release();
shortHash.assets[1].digest = 'sha256:abc';
ok(!U.readRelease(shortHash, '1.15.0', true).ok, 'nor one with a hash that is not SHA-256');
ok(!U.readRelease(release({ prerelease: true }), '1.15.0', true).ok, 'a pre release is never offered');
ok(!U.readRelease(release({ draft: true }), '1.15.0', true).ok, 'nor a draft');
ok(!U.readRelease(release({ assets: [] }), '1.15.0', true).ok, 'a release without the file is not offered');
ok(!U.readRelease(null, '1.15.0', true).ok, 'nothing at all is not an update');

// ---------------------------------------------------------------------------
section('once a day, and only when allowed');

const H = 60 * 60 * 1000;
ok(U.dueForCheck({ enabled: true, lastCheck: 0 }, 1e12), 'never checked means due');
ok(!U.dueForCheck({ enabled: true, lastCheck: 1e12 }, 1e12 + H), 'an hour later is not due');
ok(U.dueForCheck({ enabled: true, lastCheck: 1e12 }, 1e12 + 21 * H), 'the next morning is due');
ok(U.dueForCheck({ enabled: true, lastCheck: 1e12 }, 1e12 - H), 'a clock set back counts as due');
ok(!U.dueForCheck({ enabled: false, lastCheck: 0 }, 1e12), 'turned off is never due');

// ---------------------------------------------------------------------------
section('the controller, end to end');

function harness(opts) {
    opts = opts || {};
    const t = { now: 1e12, timers: [], opened: [], browser: [], fetches: 0, views: [] };
    const prefs = { enabled: opts.enabled !== false, lastCheck: opts.lastCheck || 0 };
    const files = opts.files || {};
    let findCalls = 0;
    const u = U.createUpdater({
        now: () => t.now,
        isMac: true,
        current: () => opts.current === undefined ? '1.15.0' : opts.current,
        fetchJson: () => { t.fetches++; return opts.offline ? Promise.reject(new Error('offline')) : Promise.resolve(opts.json || release()); },
        openExternal: (url) => t.browser.push(url),
        findDownload: (prefix, since, size) => {
            findCalls++;
            t.lastFind = { prefix, since, size };
            return Promise.resolve(findCalls >= (opts.arrivesOnTry || 2) && opts.download ? opts.download : '');
        },
        readBase64: (p) => files[p] ? files[p].toString('base64') : null,
        openFile: (p) => {
            t.opened.push(p);
            // A host call that fails outright, rather than answering false.
            if (opts.openThrows) return Promise.reject(new Error('host call failed'));
            return Promise.resolve(opts.openWorks !== false);
        },
        subtle: crypto.webcrypto.subtle,
        prefs,
        savePrefs: () => { t.saved = Object.assign({}, prefs); },
        setTimeout: (fn) => { t.timers.push(fn); return t.timers.length; },
        clearTimeout: () => {},
        onChange: (v) => t.views.push(v.phase)
    });
    t.u = u; t.prefs = prefs;
    // Run queued timers, letting promises settle between them.
    t.tick = async (n) => {
        for (let i = 0; i < (n || 1); i++) {
            const fn = t.timers.shift();
            if (!fn) break;
            fn();
            // Hashing is asynchronous, so let it finish before the next step.
            for (let k = 0; k < 4; k++) await new Promise(res => setTimeout(res, 2));
        }
    };
    return t;
}

(async () => {
    let t = harness();
    await t.u.check();
    ok(t.u.view.phase === 'available' && t.u.view.version === '1.15.1', 'a daily check finds 1.15.1', t.u.view.phase);
    ok(t.saved && t.saved.lastCheck === 1e12, 'and remembers when it looked');

    t.now += H;
    await t.u.check();
    ok(t.fetches === 1, 'an hour later it does not ask again', t.fetches);
    await t.u.check(true);
    ok(t.fetches === 2, 'unless the user asks');

    t = harness({ enabled: false });
    await t.u.check();
    ok(t.fetches === 0 && t.u.view.phase === 'idle', 'with the daily check off it never goes online by itself');
    await t.u.check(true);
    ok(t.fetches === 1, 'but Check for updates now still works');

    t = harness({ current: '' });
    await t.u.check();
    ok(t.fetches === 0, 'it waits until it knows its own version');

    t = harness({ offline: true });
    await t.u.check();
    ok(t.u.view.phase === 'idle' && t.u.view.message === '', 'offline on a daily check says nothing');
    await t.u.check(true);
    ok(t.u.view.phase === 'failed' && /connection/.test(t.u.view.message), 'offline when asked says so', t.u.view.message);

    t = harness({ json: release({ tag_name: 'v1.15.0' }) });
    await t.u.check(true);
    ok(t.u.view.phase === 'current', 'up to date when asked says so');

    // The happy path.
    const DL = '/Users/<you>/Downloads/UmbraContrastChecker-macOS.zxp';
    t = harness({ download: DL, files: { [DL]: ZXP } });
    await t.u.check();
    ok(t.u.install() === true, 'Update starts the install');
    ok(t.browser[0] === release().assets[1].browser_download_url, 'the browser downloads the signed Mac file', t.browser[0]);
    ok(t.u.view.phase === 'downloading', 'and the panel says it is downloading');
    ok(t.u.install() === false, 'a second click does not start a second download');
    await t.tick();
    ok(t.lastFind.prefix === 'UmbraContrastChecker-macOS' && t.lastFind.size === ZXP.length,
        'it looks for that exact file at that exact size', JSON.stringify(t.lastFind));
    ok(t.lastFind.since <= 1e12 && t.lastFind.since > 1e12 - 60000, 'written after the click', t.lastFind.since);
    ok(t.opened.length === 0, 'nothing is opened before the file has arrived');
    await t.tick();
    ok(t.opened[0] === DL, 'a matching file is handed to the installer', t.opened[0]);
    ok(t.u.view.phase === 'opened' && /restart Illustrator/.test(t.u.view.message), 'and the panel says what to do next', t.u.view.message);

    // A tampered or wrong file.
    t = harness({ download: DL, files: { [DL]: Buffer.from('something else entirely') } });
    await t.u.check();
    t.u.install();
    await t.tick(2);
    ok(t.opened.length === 0, 'a file whose hash does not match is never opened');
    ok(t.u.view.phase === 'mismatch', 'and the panel says why', t.u.view.phase);

    // An unreadable file.
    t = harness({ download: DL, files: {} });
    await t.u.check();
    t.u.install();
    await t.tick(2);
    ok(t.opened.length === 0 && t.u.view.phase === 'mismatch', 'a file it cannot read is never opened either');

    // The download never shows up.
    t = harness({ download: '' });
    await t.u.check();
    t.u.install();
    for (let i = 0; i < 200 && t.u.view.phase === 'downloading'; i++) {
        t.now += 1500;
        await t.tick();
    }
    ok(t.u.view.phase === 'missing' && /Downloads/.test(t.u.view.message), 'a download that never arrives gets a way forward', t.u.view.phase);
    ok(t.opened.length === 0, 'and nothing is opened');

    // No installer to open it with.
    t = harness({ download: DL, files: { [DL]: ZXP }, openWorks: false });
    await t.u.check();
    t.u.install();
    await t.tick(2);
    ok(t.u.view.phase === 'missing' && /ZXP installer/.test(t.u.view.message), 'with nothing to open a .zxp, it points at the file instead');

    t = harness({ download: '' });
    await t.u.check();
    t.u.install();
    t.u.cancel();
    ok(t.u.view.phase === 'available', 'Cancel goes back to offering the update');

    // -----------------------------------------------------------------------
    section('a failed check still counts as a check');
    /*
      The attempt used to be recorded only when the request succeeded, so a
      failure left the panel due again immediately. Offline that meant a
      pointless request on every launch. Against a repository name that answers
      404 forever it meant an unthrottled request on every launch, and sixty an
      hour per address is all the unauthenticated API allows a whole studio.
    */
    t = harness({ offline: true });
    await t.u.check();
    ok(t.prefs.lastCheck === 1e12, 'a failed check records the attempt', t.prefs.lastCheck);
    ok(t.saved && t.saved.lastCheck === 1e12, 'and writes it to disk');
    const fetchesAfterFailure = t.fetches;
    t.now += 60 * 60 * 1000;
    await t.u.check();
    ok(t.fetches === fetchesAfterFailure, 'so an hour later it does not ask again', t.fetches);
    t.now += 20 * 60 * 60 * 1000;
    await t.u.check();
    ok(t.fetches === fetchesAfterFailure + 1, 'but the next day it does');

    t = harness({ offline: true });
    await t.u.check();
    await t.u.check(true);
    ok(t.fetches === 2, 'asking explicitly still works inside the window', t.fetches);

    // -----------------------------------------------------------------------
    section('one request at a time');
    /*
      A network that drops packets rather than refusing them holds a fetch open
      for a long time. Pressing the menu item twice should not open a second
      connection to the same address.
    */
    let release2 = null;
    t = harness({});
    t.u.check(true);
    const inFlight = t.fetches;
    t.u.check(true);
    ok(t.fetches === inFlight, 'a check started while one is in flight does not start another', t.fetches);
    ok(t.u.view.phase === 'checking', 'and the panel still says it is checking', t.u.view.phase);

    // -----------------------------------------------------------------------
    section('the install hands back control however it fails');
    /*
      The rejection handler covered only the search for the file. A host call
      that threw after that left the button reading "Checking the file…"
      forever, with an unhandled rejection behind it.
    */
    t = harness({ download: DL, files: { [DL]: ZXP }, openThrows: true });
    await t.u.check();
    t.u.install();
    await t.tick(2);
    ok(t.u.view.phase !== 'verifying', 'a host call that throws does not leave it stuck on verifying', t.u.view.phase);
    ok(t.u.view.phase === 'missing' && /Downloads/.test(t.u.view.message),
        'it points at the Downloads folder instead', t.u.view.message);

    // -----------------------------------------------------------------------
    section('the host side');

    function hostWith(fs) {
        function File(p) { this.fsName = p; const e = fs[p]; this.exists = !!e; this.name = p.split('/').pop();
            this.length = e ? e.size : 0; this.modified = e ? new Date(e.time) : null;
            this.parent = { fsName: p.split('/').slice(0, -1).join('/') }; }
        File.prototype.execute = function () { fs.__opened = this.fsName; return fs.__executeWorks !== false; };
        function Folder(p) { this.fsName = p.replace('~', '/Users/<you>'); this.exists = true; }
        Folder.prototype.getFiles = function (mask) {
            const re = new RegExp('^' + mask.replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$');
            return Object.keys(fs).filter(k => k.indexOf(this.fsName + '/') === 0 && re.test(k.split('/').pop()))
                .map(k => new File(k));
        };
        Folder.prototype.execute = function () { fs.__revealed = this.fsName; return true; };
        Folder.desktop = new Folder('/Users/<you>/Desktop');
        const src = HOST + '\nreturn { find: wcagFindDownload, open: wcagOpenDownload, reveal: wcagRevealDownloads };';
        return new Function('File', 'Folder', 'app', '$', src)(File, Folder, {}, { global: {} });
    }

    const disk = {
        '/Users/<you>/Downloads/UmbraContrastChecker-macOS.zxp': { size: 100, time: 5000 },
        '/Users/<you>/Downloads/UmbraContrastChecker-macOS (1).zxp': { size: 135023, time: 9000 },
        '/Users/<you>/Downloads/UmbraContrastChecker-macOS (2).zxp': { size: 40, time: 9500 },
        '/Users/<you>/Downloads/Something-else.zxp': { size: 135023, time: 9900 }
    };
    let h = hostWith(disk);
    let res = JSON.parse(h.find('UmbraContrastChecker-macOS', 8000, 135023));
    ok(res.path === '/Users/<you>/Downloads/UmbraContrastChecker-macOS (1).zxp',
        'the finder picks the complete file written after the click, even renamed by the browser', res.path);
    res = JSON.parse(h.find('UmbraContrastChecker-macOS', 9800, 135023));
    ok(res.ok && res.path === '', 'an older file does not count');
    res = JSON.parse(h.find('../../etc/passwd', 0, 0));
    ok(!res.ok, 'the finder refuses any other name');

    res = JSON.parse(h.open('/Users/<you>/Downloads/UmbraContrastChecker-macOS (1).zxp'));
    ok(res.ok && disk.__opened === '/Users/<you>/Downloads/UmbraContrastChecker-macOS (1).zxp', 'the opener opens the verified file');
    disk.__opened = '';
    res = JSON.parse(h.open('/Users/<you>/Downloads/Something-else.zxp'));
    ok(!res.ok && !disk.__opened, 'the opener refuses a file with another name');
    disk['/Users/<you>/Desktop/UmbraContrastChecker-macOS.zxp'] = { size: 1, time: 1 };
    res = JSON.parse(h.open('/Users/<you>/Desktop/UmbraContrastChecker-macOS.zxp'));
    ok(!res.ok && !disk.__opened, 'and a file outside Downloads');
    disk['/Users/<you>/Downloads/UmbraContrastChecker-macOS.command'] = { size: 1, time: 1 };
    res = JSON.parse(h.open('/Users/<you>/Downloads/UmbraContrastChecker-macOS.command'));
    ok(!res.ok && !disk.__opened, 'and anything that is not a .zxp');
    res = JSON.parse(h.reveal());
    ok(res.ok && disk.__revealed === '/Users/<you>/Downloads', 'Show Downloads opens the Downloads folder');

    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    if (fail) process.exit(1);
})();
