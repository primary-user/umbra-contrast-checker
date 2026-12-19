/*
  Umbra Contrast Checker — updates
  Copyright (c) 2026 Artchemy Labs LLC. All rights reserved.
  Use of this file is governed by the licence in LICENSE at the root of this
  project. Not for redistribution.

  Once a day the panel asks GitHub whether a newer release exists. If one does,
  an Update button appears, and one click takes it from there:

    1. The signed .zxp for this platform opens in the user's own browser, which
       downloads it. The panel cannot fetch it itself: GitHub serves release
       files without the CORS header a webview needs, and turning on Node in the
       panel to get around that would hand every page the panel ever renders
       full access to the machine. The browser is the safe pair of hands.
    2. The panel watches the Downloads folder for that exact file at that exact
       size, written after the click.
    3. It hashes what arrived and compares it with the SHA-256 GitHub publishes
       for the release asset. A file that does not match is never opened.
    4. Only then does the host open it, which hands it to whatever opens .zxp
       files, normally the ZXP installer the user installed Umbra with.

  The check sends nothing about the user or their artwork. It is one anonymous
  GET to the public releases API, at most once a day, and it can be turned off.

  Pure functions plus one small controller with its dependencies passed in, so
  every step runs under Node in the tests.
*/
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.UmbraUpdate = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var REPO = 'primary-user/umbra-contrast-checker';
    var LATEST_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
    var DOWNLOAD_PREFIX = 'https://github.com/' + REPO + '/releases/download/';

    // Twenty hours, not twenty four, so a check made at 9am on Monday is due
    // again when Illustrator opens at 9am on Tuesday instead of drifting later.
    var CHECK_EVERY_MS = 20 * 60 * 60 * 1000;
    // How long to wait for the browser to finish the download.
    var WATCH_FOR_MS = 3 * 60 * 1000;
    var WATCH_EVERY_MS = 1500;
    // A file written a moment before the click still counts: clocks and file
    // systems round, and the browser may start writing before the panel notes
    // the time.
    var CLOCK_SLACK_MS = 5000;

    function parseVersion(text) {
        var m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(text || '').replace(/^\s+|\s+$/g, ''));
        return m ? [+m[1], +m[2], +m[3]] : null;
    }

    // -1, 0 or 1. Anything unparseable compares as equal, so a strange tag can
    // never announce an update.
    function compareVersions(a, b) {
        var x = parseVersion(a), y = parseVersion(b);
        if (!x || !y) return 0;
        for (var i = 0; i < 3; i++) {
            if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
        }
        return 0;
    }

    function assetBase(isMac) {
        return 'UmbraContrastChecker-' + (isMac ? 'macOS' : 'Windows');
    }

    /*
      What the releases API said, reduced to what the panel needs, and checked.

      The answer comes over HTTPS from GitHub, but it is still parsed as if it
      could be wrong: the download has to be a file in THIS repository's
      releases, the hash has to be a real SHA-256, and the size has to be a
      positive number. Anything else and there is no update on offer.
    */
    function readRelease(json, current, isMac) {
        if (!json || typeof json !== 'object') return { ok: false, error: 'no release' };
        var version = String(json.tag_name || '').replace(/^v/, '');
        if (!parseVersion(version)) return { ok: false, error: 'bad tag' };
        if (json.draft || json.prerelease) return { ok: false, error: 'not a release' };

        var name = assetBase(isMac) + '.zxp';
        var assets = json.assets || [];
        var asset = null;
        for (var i = 0; i < assets.length; i++) {
            if (assets[i] && assets[i].name === name) { asset = assets[i]; break; }
        }
        if (!asset) return { ok: false, error: 'no file for this platform' };

        var url = String(asset.browser_download_url || '');
        if (url.indexOf(DOWNLOAD_PREFIX) !== 0) return { ok: false, error: 'unexpected download address' };
        var digest = /^sha256:([0-9a-f]{64})$/i.exec(String(asset.digest || ''));
        if (!digest) return { ok: false, error: 'no checksum' };
        var size = Number(asset.size);
        if (!(size > 0)) return { ok: false, error: 'no size' };

        return {
            ok: true,
            newer: compareVersions(version, current) > 0,
            version: version,
            page: String(json.html_url || ''),
            asset: { name: name, url: url, size: size, sha256: digest[1].toLowerCase() }
        };
    }

    function dueForCheck(prefs, now) {
        if (!prefs || prefs.enabled === false) return false;
        var last = Number(prefs.lastCheck) || 0;
        // A clock set back past the last check counts as due, not as never.
        return !last || now < last || now - last >= CHECK_EVERY_MS;
    }

    function base64ToBytes(b64) {
        var bin = atob(String(b64 || '').replace(/\s+/g, ''));
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    function hex(buffer) {
        var bytes = new Uint8Array(buffer), s = '';
        for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
        return s;
    }

    // Resolves to true only for a byte for byte match.
    function verify(b64, sha256, subtle) {
        if (!subtle) return Promise.resolve(false);
        var bytes;
        try { bytes = base64ToBytes(b64); } catch (e) { return Promise.resolve(false); }
        return subtle.digest('SHA-256', bytes).then(function (buf) {
            return hex(buf) === String(sha256).toLowerCase();
        }, function () { return false; });
    }

    /*
      The controller.

      deps:
        now()                      ms
        isMac                      boolean, or a function returning one
        current()                  the running version, '' until the host says
        fetchJson(url)             Promise of parsed JSON
        openExternal(url)          opens the user's browser
        findDownload(prefix, sinceMs, size)   Promise of a path or ''
        readBase64(path)           base64 of the file, or null
        openFile(path)             Promise of true when the file was handed off
        subtle                     crypto.subtle
        prefs                      { enabled, lastCheck }, mutated and saved
        savePrefs()
        setTimeout, clearTimeout
        onChange(view)             called with the state below on every change

      view.phase is one of
        idle, checking, current, available, downloading, verifying,
        opened, missing, mismatch, failed
    */
    function createUpdater(deps) {
        var view = { phase: 'idle', version: '', message: '', release: null };
        var watchTimer = null;
        var watchStarted = 0;

        // Asked each time: the platform is only certain once the host has said.
        function macNow() { return typeof deps.isMac === 'function' ? !!deps.isMac() : !!deps.isMac; }

        function set(phase, extra) {
            view.phase = phase;
            view.message = (extra && extra.message) || '';
            if (extra && extra.release !== undefined) view.release = extra.release;
            if (view.release) view.version = view.release.version;
            deps.onChange(view);
        }

        function check(force) {
            var now = deps.now();
            if (!force && !dueForCheck(deps.prefs, now)) return Promise.resolve(view);
            var current = deps.current();
            if (!current) return Promise.resolve(view);
            /*
              'checking' belongs in this guard. Without it, a second check
              started while the first was still in flight ran its own request,
              and a network that drops packets rather than refusing them holds a
              fetch open for a long time. Pressing "Check for updates now"
              twice should not open two connections.
            */
            if (view.phase === 'checking' || view.phase === 'downloading' ||
                view.phase === 'verifying') return Promise.resolve(view);

            /*
              The attempt is recorded BEFORE the request, not after a successful
              one. Recorded only on success, a failure left `lastCheck` where it
              was, so the panel was still due on the next launch and asked again
              every single time Illustrator opened. Offline that is merely
              wasteful. Against a wrong repository name, which answers 404
              forever, it is an unthrottled request on every launch, and the
              unauthenticated API allows sixty an hour per address, which a
              studio behind one address shares.

              One attempt per window, whatever the outcome. Asking explicitly
              still works, because `force` skips `dueForCheck` entirely.
            */
            deps.prefs.lastCheck = now;
            deps.savePrefs();

            set('checking');
            return deps.fetchJson(LATEST_URL).then(function (json) {
                var r = readRelease(json, current, macNow());
                if (!r.ok) { set(force ? 'failed' : 'idle', { message: force ? 'Couldn’t read the latest release.' : '' }); return view; }
                if (r.newer) set('available', { release: r });
                // Up to date says so only when asked. A daily check that finds
                // nothing new should leave no trace on the panel.
                else if (force) set('current', { release: null, message: 'You have the latest version.' });
                else set('idle', { release: null });
                return view;
            }, function () {
                // Offline is normal. Say nothing unless the user asked.
                set(force ? 'failed' : 'idle', { message: force ? 'Couldn’t reach GitHub. Check your connection.' : '' });
                return view;
            });
        }

        function stopWatching() {
            if (watchTimer !== null) { deps.clearTimeout(watchTimer); watchTimer = null; }
        }

        function watch(release) {
            watchTimer = null;
            if (view.phase !== 'downloading') return;
            if (deps.now() - watchStarted > WATCH_FOR_MS) {
                set('missing', { message: 'Couldn’t find the download. Open it from your Downloads folder with your ZXP installer.' });
                return;
            }
            var prefix = assetBase(macNow());
            deps.findDownload(prefix, watchStarted - CLOCK_SLACK_MS, release.asset.size).then(function (path) {
                if (view.phase !== 'downloading') return;
                if (!path) { watchTimer = deps.setTimeout(function () { watch(release); }, WATCH_EVERY_MS); return; }
                set('verifying');
                var b64 = deps.readBase64(path);
                return verify(b64, release.asset.sha256, deps.subtle).then(function (good) {
                    if (!good) {
                        set('mismatch', { message: 'The download didn’t match the release, so Umbra didn’t open it.' });
                        return;
                    }
                    return deps.openFile(path).then(function (opened) {
                        if (opened) set('opened', { message: 'Install it, then restart Illustrator.' });
                        else set('missing', { message: 'Open the file in your Downloads folder with your ZXP installer.' });
                    });
                });
            }, function () {
                watchTimer = deps.setTimeout(function () { watch(release); }, WATCH_EVERY_MS);
            })
            /*
              The handler above belongs to findDownload alone. Everything after
              it, hashing the file and handing it to the installer, had nothing
              catching a rejection, so a host call that failed rather than
              answering false left the button reading "Checking the file…" with
              no way forward and an unhandled rejection behind it.

              Every path out of this function now ends somewhere the user can
              act on.
            */
            .then(null, function () {
                if (view.phase === 'verifying' || view.phase === 'downloading') {
                    set('missing', { message: 'Umbra could not open the download. Open it from your Downloads folder with your ZXP installer.' });
                }
            });
        }

        function install() {
            var release = view.release;
            if (!release || view.phase === 'downloading' || view.phase === 'verifying') return false;
            stopWatching();
            watchStarted = deps.now();
            deps.openExternal(release.asset.url);
            set('downloading', { message: 'Downloading ' + release.version + ' in your browser.' });
            watchTimer = deps.setTimeout(function () { watch(release); }, WATCH_EVERY_MS);
            return true;
        }

        function cancel() {
            stopWatching();
            set(view.release ? 'available' : 'idle');
        }

        function setEnabled(on) {
            deps.prefs.enabled = !!on;
            deps.savePrefs();
        }

        return { check: check, install: install, cancel: cancel, setEnabled: setEnabled, view: view };
    }

    return {
        LATEST_URL: LATEST_URL,
        CHECK_EVERY_MS: CHECK_EVERY_MS,
        WATCH_FOR_MS: WATCH_FOR_MS,
        parseVersion: parseVersion,
        compareVersions: compareVersions,
        assetBase: assetBase,
        readRelease: readRelease,
        dueForCheck: dueForCheck,
        base64ToBytes: base64ToBytes,
        verify: verify,
        createUpdater: createUpdater
    };
}));
