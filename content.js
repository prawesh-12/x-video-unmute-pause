(() => {
    'use strict';

    // Guard against the script being injected twice into the same page.
    if (window.__xVideoKeysLoaded) return;
    window.__xVideoKeysLoaded = true;

    const KEY_TOGGLE_MUTE = 'u';
    const KEY_PLAY_PAUSE = 'y';
    // A mute change within this many ms of a click *on that video's player*
    // is the user's own choice (X's speaker button), so we follow it.
    const USER_GESTURE_WINDOW_MS = 1000;
    // Hard cap on automatic re-syncs per video, so we can never end up in a
    // tug-of-war loop with the page (that used to freeze the tab).
    const MAX_AUTO_SYNCS = 3;
    const AUTO_SYNC_WINDOW_MS = 5000;

    // Global sound preference. Default: videos play with sound.
    let soundOn = true;
    let lastGesture = { time: 0, target: null };
    let hadActivation = false;

    // Chrome pauses an autoplaying video if a script unmutes it before the
    // user has interacted with the page, so only unmute once that happened.
    const canUnmute = () =>
        !navigator.userActivation || navigator.userActivation.hasBeenActive;

    const isVideo = el => el instanceof HTMLVideoElement;
    const wantMuted = () => !soundOn;

    // --- Talking to X's player ----------------------------------------------
    //
    // X's player keeps its own muted state per video and re-applies it to the
    // <video> on every render. Setting video.muted directly therefore gets
    // undone within milliseconds. The reliable way is to press X's own speaker
    // button, so X's state changes too. Its controls only exist while the
    // pointer hovers the player, so we briefly simulate a hover first.

    function findPlayer(v) {
        return v.closest('[data-testid="videoPlayer"]');
    }

    function findSpeakerButton(player) {
        const buttons = [...player.querySelectorAll('button')];
        return (
            buttons.find(b => /^(un)?mute$/i.test(b.getAttribute('aria-label') || '')) ||
            // Non-English UI: the speaker button sits next to the volume slider.
            buttons.find(b => b.parentElement && b.parentElement.querySelector('[aria-valuenow]')) ||
            null
        );
    }

    // Should we press X's speaker button to reach the wanted state? The
    // button toggles X's own state, which can differ from video.muted, so go
    // by its label when we can read it.
    function shouldPressSpeaker(button, v) {
        const want = wantMuted();
        const label = (button.getAttribute('aria-label') || '').trim();
        if (/^unmute$/i.test(label)) return want === false; // X thinks: muted
        if (/^mute$/i.test(label)) return want === true;    // X thinks: unmuted
        return v.muted !== want; // unknown language: assume X matches the video
    }

    function firePointer(type, el, x, y, related) {
        const Ctor = type.startsWith('pointer') ? PointerEvent : MouseEvent;
        el.dispatchEvent(new Ctor(type, {
            bubbles: true, cancelable: true, composed: true,
            clientX: x, clientY: y, relatedTarget: related || null,
            view: window, pointerType: 'mouse', isPrimary: true
        }));
    }

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // Resolves to true if X's speaker button was found (and pressed if that
    // moves X's state toward the wanted one).
    async function clickXSpeaker(v) {
        const player = findPlayer(v);
        if (!player) return false;

        let button = findSpeakerButton(player);
        let hoverTarget = null;
        let x = 0;
        let y = 0;

        if (!button) {
            const r = v.getBoundingClientRect();
            x = r.left + r.width / 2;
            y = r.top + r.height / 2;
            if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
            hoverTarget = document.elementFromPoint(x, y);
            if (!hoverTarget || !player.contains(hoverTarget)) return false;
            firePointer('pointerover', hoverTarget, x, y, document.body);
            firePointer('mouseover', hoverTarget, x, y, document.body);
            for (let i = 0; i < 3; i++) {
                firePointer('pointermove', hoverTarget, x + i * 2, y + i * 2);
                firePointer('mousemove', hoverTarget, x + i * 2, y + i * 2);
            }
            // X renders its controls asynchronously after the hover.
            for (let i = 0; i < 8 && !button && player.isConnected; i++) {
                await sleep(50);
                button = findSpeakerButton(player);
            }
        }

        if (button && shouldPressSpeaker(button, v)) button.click();

        // Let X hide its controls again, unless the real pointer is over it.
        if (hoverTarget && hoverTarget.isConnected && !player.matches(':hover')) {
            firePointer('pointerout', hoverTarget, x, y, document.body);
            firePointer('mouseout', hoverTarget, x, y, document.body);
        }
        return !!button;
    }

    // Fallback for videos without X's controls. Our own volumechange events
    // are hidden from the page so a player can't react to them and revert.
    const ownChanges = new WeakMap(); // video -> number of our pending events

    function setMutedDirect(v, muted) {
        if (v.muted === muted) return;
        ownChanges.set(v, (ownChanges.get(v) || 0) + 1);
        v.muted = muted;
    }

    const syncing = new WeakSet();

    async function syncVideo(v) {
        if (syncing.has(v)) return;
        const muted = wantMuted();
        if (v.muted === muted) return;
        if (!muted && !canUnmute()) return;
        syncing.add(v);
        try {
            await clickXSpeaker(v);
        } finally {
            syncing.delete(v);
        }
        // X applies the click synchronously; if it didn't (or there's no X
        // button), set it directly.
        if (v.muted !== wantMuted()) setMutedDirect(v, wantMuted());
    }

    const autoSyncs = new WeakMap(); // video -> { count, since }

    function mayAutoSync(v) {
        const now = Date.now();
        let s = autoSyncs.get(v);
        if (!s || now - s.since > AUTO_SYNC_WINDOW_MS) {
            s = { count: 0, since: now };
            autoSyncs.set(v, s);
        }
        return ++s.count <= MAX_AUTO_SYNCS;
    }

    // Automatic sync (video started, page changed it): rate-limited.
    function autoSync(v) {
        if (v.muted === wantMuted() || syncing.has(v)) return;
        if (mayAutoSync(v)) syncVideo(v);
    }

    // Explicit user action (U / Y): always allowed, and resets the limit.
    function userSync(v) {
        autoSyncs.delete(v);
        syncVideo(v);
    }

    function getMostVisibleVideo() {
        let best = null;
        let bestArea = 0;
        document.querySelectorAll('video').forEach(v => {
            const r = v.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
            const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
            // Compare on-screen pixels, not ratios, so a tiny fully visible
            // video doesn't beat a large, mostly visible one.
            const area = Math.max(0, w) * Math.max(0, h);
            if (area > bestArea) {
                bestArea = area;
                best = v;
            }
        });
        return best;
    }

    // --- Gestures -----------------------------------------------------------

    // Was the latest click/key press on the player that contains this video?
    // A click elsewhere (like, reply, scrolling the feed) must not count, or X
    // auto-muting a freshly started video would flip the global preference.
    function gestureWasOnPlayer(v) {
        if (Date.now() - lastGesture.time > USER_GESTURE_WINDOW_MS) return false;
        const t = lastGesture.target;
        if (!(t instanceof Element)) return false;
        const player = t.closest('[data-testid="videoPlayer"]');
        if (player) return player.contains(v);
        // Fallback if X renames its test ids: the nearest ancestor that holds
        // exactly this one video and is roughly the size of it.
        const host = t.closest(':has(video)');
        if (!host || !host.contains(v) || host.querySelectorAll('video').length !== 1) return false;
        const hr = host.getBoundingClientRect();
        const vr = v.getBoundingClientRect();
        return hr.width * hr.height <= vr.width * vr.height * 1.5;
    }

    function noteGesture(e) {
        if (!e.isTrusted) return;
        const target = (e.composedPath && e.composedPath()[0]) || e.target;
        lastGesture = { time: Date.now(), target };
        if (!hadActivation) {
            hadActivation = true;
            // Now that the page has user activation, unmute what's playing.
            setTimeout(() => {
                document.querySelectorAll('video').forEach(v => {
                    if (!v.paused) autoSync(v);
                });
            }, 0);
        }
    }

    function isTypingTarget(e) {
        const el = (e.composedPath && e.composedPath()[0]) || e.target;
        if (!(el instanceof Element)) return false;
        if (el.isContentEditable) return true;
        const tag = el.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
        return !!el.closest('[contenteditable=""], [contenteditable="true"], [role="textbox"]');
    }

    function ourKey(e) {
        if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null;
        const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
        if (key !== KEY_TOGGLE_MUTE && key !== KEY_PLAY_PAUSE) return null;
        if (isTypingTarget(e)) return null;
        return key;
    }

    // --- Video events -------------------------------------------------------
    // Media events don't bubble, but capture-phase listeners still receive
    // them, which covers videos X adds while you scroll.

    document.addEventListener('play', e => {
        if (isVideo(e.target)) autoSync(e.target);
    }, true);

    // On window in the capture phase at document_start, so it runs before any
    // listener X adds to the video itself.
    window.addEventListener('volumechange', e => {
        const v = e.target;
        if (!isVideo(v)) return;

        const pending = ownChanges.get(v) || 0;
        if (pending > 0) {
            if (pending === 1) ownChanges.delete(v);
            else ownChanges.set(v, pending - 1);
            if (v.muted === wantMuted()) {
                // Our own direct change: keep the page from reacting to it.
                e.stopImmediatePropagation();
                return;
            }
        }

        if (v.muted === wantMuted()) return; // in sync

        if (gestureWasOnPlayer(v)) {
            // The user clicked X's own speaker button: follow it, don't fight it.
            soundOn = !v.muted;
        } else {
            // Changed by the page on its own (e.g. muted autoplay).
            autoSync(v);
        }
    }, true);

    // --- Keys ---------------------------------------------------------------

    window.addEventListener('pointerdown', noteGesture, true);

    // Registered at document_start on window in the capture phase, so this runs
    // before any of X's own key handlers. X uses "U" as its shortcut to
    // mute/unmute the focused post's ACCOUNT, so the key must never reach X.
    window.addEventListener('keydown', e => {
        const key = ourKey(e);
        if (!key) {
            noteGesture(e);
            return;
        }

        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return; // holding the key shouldn't flip-flop

        if (key === KEY_TOGGLE_MUTE) toggleMute();
        else playPauseMostVisible();
    }, true);

    // Swallow the matching keypress/keyup too, in case X listens to those.
    for (const type of ['keypress', 'keyup']) {
        window.addEventListener(type, e => {
            if (ourKey(e)) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        }, true);
    }

    // --- Actions ------------------------------------------------------------

    function toggleMute() {
        soundOn = !soundOn;
        // Playing videos now; paused ones get synced when they start.
        document.querySelectorAll('video').forEach(v => {
            if (!v.paused) userSync(v);
        });
        showIndicator(soundOn ? 'Unmuted' : 'Muted');
    }

    function playPauseMostVisible() {
        const target = getMostVisibleVideo();
        if (!target) {
            showIndicator('No video visible');
            return;
        }

        document.querySelectorAll('video').forEach(v => {
            if (v !== target && !v.paused) v.pause();
        });

        if (target.paused || target.ended) {
            soundOn = true;
            const p = target.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => showIndicator("Couldn't play video"));
            }
            userSync(target);
            showIndicator('Playing (Unmuted)');
        } else {
            target.pause();
            showIndicator('Paused');
        }
    }

    // --- On-screen indicator ------------------------------------------------

    let indicator = null;
    let indicatorAnim = null;

    function showIndicator(msg) {
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.id = 'x-video-keys-indicator';
            indicator.setAttribute('role', 'status');
            indicator.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                background: rgba(0,0,0,.8);
                color: #fff;
                padding: 12px 20px;
                font-size: 16px;
                border-radius: 8px;
                z-index: 2147483647;
                pointer-events: none;
                opacity: 0;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            `;
        }

        // In fullscreen only the fullscreen element's subtree is visible.
        const host = document.fullscreenElement || document.body || document.documentElement;
        if (indicator.parentNode !== host) host.appendChild(indicator);

        indicator.textContent = msg;
        if (indicatorAnim) indicatorAnim.cancel();
        indicatorAnim = indicator.animate([
            { opacity: 0, transform: 'translateY(-10px)' },
            { opacity: 1, transform: 'translateY(0)', offset: 0.15 },
            { opacity: 1, transform: 'translateY(0)', offset: 0.8 },
            { opacity: 0, transform: 'translateY(-10px)' }
        ], { duration: 1200, easing: 'ease' });
    }
})();
