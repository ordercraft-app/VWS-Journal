// ==UserScript==
// @name         Tradovate · size and symbol keys
// @namespace    order-craft
// @version      3.9.2
// @description  Ctrl+Shift+1 puts the cursor in the Quantity field of the DOM your hotkeys work on. Ctrl+Shift+2 followed by a symbol root (MNQ, MES, NQ, ES, …) switches to that DOM and moves the hotkeys (H) there; Ctrl+Shift+3 / 4 go to the next / previous DOM. With two or more DOM panels, the one with the hotkeys stays framed in blue. Any layout: tabs, side by side or both. Mac and Windows, QWERTY and AZERTY; every browser with Tampermonkey (Chrome, Edge, Opera, Firefox, Safari).
// @author       Order Craft
// @match        https://*.tradovate.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // ---------- settings ----------
    const SIZE_DIGIT = '1';     // Ctrl + Shift + 1: jump to the Quantity field, then type the size
    const SYMBOL_DIGIT = '2';   // Ctrl + Shift + 2, then type a symbol root (e.g. MNQ) and Enter
    const NEXT_DIGIT = '3';     // Ctrl + Shift + 3: next DOM (left to right, top to bottom, tabs in order)
    const PREV_DIGIT = '4';     // Ctrl + Shift + 4: previous DOM
    const BLUR_DELAY = 150;     // ms after Enter before the cursor leaves the Quantity field
    const GUARD_MS = 1500;      // after a failed size jump: ignore the size + Enter that follow
    const SYMBOL_WAIT = 1500;   // ms to type the symbol after Ctrl + Shift + 2
    const SYMBOL_IDLE = 400;    // without Enter: the symbol is done after this pause
    const DOM_WAIT = 4000;      // ms to wait for a DOM to load after opening its tab
    // A blue frame around the DOM panel your hotkeys work on (the panel with H), for as long as it has them.
    // Only when two or more panels show a DOM: with one DOM panel (DOMs as tabs) it is clear anyway.
    const FRAME = true;         // false: no frame
    const FRAME_COLOR = '#386af5';
    const FRAME_WIDTH = 3;      // px
    // Safety lock: when a symbol key could not move the hotkeys (H) to the DOM you chose, these
    // Tradovate hotkeys (Ctrl + Shift + key position) are blocked, so they can't act on another symbol.
    // Clicking an H yourself, or a symbol key that works, lifts the lock. Set LOCK to false to turn it off.
    const LOCK = true;
    const LOCK_KEYS = ['Digit6', 'Digit7', 'Digit8', 'Digit9', 'KeyG', 'KeyH']; // Buy Mkt, Sell Mkt, Join Bid, Join Ask, Flatten, Cancel all (Center on 5 stays free)
    const QTY = [               // the Quantity field in the DOM header (first match wins)
        '.info-column-qty .select-input.combobox input',
        '.info-column-qty input',
    ];
    const MONTHS = 'FGHJKMNQUVXZ'; // futures month codes: MNQ + Z + 6 = MNQZ6

    // Always work on the main Tradovate page, also when the key arrives in a frame of it.
    const top = (() => { try { void window.top.document; return window.top; } catch (e) { return window; } })();
    const doc = top.document;
    const S = top.__ocQty || (top.__ocQty = {});
    Object.assign(S, Object.assign({ lastDom: null, armed: null, guardUntil: 0, watching: false, sym: null, lockRoot: null, swallow: new Set() }, S));

    // Remember the DOM you last clicked in (used when no DOM has its hotkeys on).
    // Clicking an H yourself lifts the safety lock.
    if (!S.watching) {
        S.watching = true;
        doc.addEventListener('pointerdown', (e) => {
            const t = e.target;
            if (!t || !t.closest || !e.isTrusted) return;
            const d = t.closest('.module-dom');
            if (d) S.lastDom = d;
            if (t.closest('.lm_controls')) S.lockRoot = null;
        }, true);
    }

    const visible = (el) => el && el.isConnected && el.getClientRects().length > 0;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    // ---------- the layout: panels (stacks), their tabs and the DOM in each ----------
    const stacks = () => [...doc.querySelectorAll('.lm_stack')];
    const tabsOf = (st) => [...st.querySelectorAll(':scope > .lm_header .lm_tab')]
        .filter((li) => !li.classList.contains('tab_hotkey') && !li.classList.contains('tab_add'));
    const containersOf = (st) => [...st.querySelectorAll(':scope > .lm_items > .lm_item_container')];
    const hasHotkeys = (st) => !!st.querySelector(':scope > .lm_header .lm_tab.tab_hotkey');
    const symbolOf = (li) => { const s = li.querySelector('[data-testid="contract-symbol"]'); return s ? s.textContent.trim().toUpperCase() : ''; };
    const shownDom = (st) => { const d = [...st.querySelectorAll('.module-dom')].find(visible); return d || null; };
    const activeTab = (st) => tabsOf(st).find((li) => li.classList.contains('lm_active')) || null;
    const hotkeyStack = () => stacks().find((st) => hasHotkeys(st) && visible(st)) || null;
    const rootOf = (contract) => { const m = new RegExp('^([A-Z0-9]+?)[' + MONTHS + ']\\d{1,2}$').exec(contract); return m ? m[1] : contract; };
    const matches = (contract, root) => contract === root || new RegExp('^' + root + '[' + MONTHS + ']\\d{1,2}$').test(contract);

    // ---------- size: the DOM the hotkeys work on ----------
    function qtyIn(dom) {
        for (const sel of QTY) {
            const el = dom.querySelector(sel);
            if (visible(el) && !el.disabled && !el.readOnly) return el;
        }
        return null;
    }
    // 1) the DOM with the hotkeys on (H), so size and orders always go to the same symbol,
    // 2) the one you are typing in, 3) the one you last clicked, 4) the active panel, 5) the first visible DOM.
    function findQtyInput() {
        const hs = hotkeyStack();
        const a = doc.activeElement;
        const candidates = [
            hs && shownDom(hs),
            a && a.closest && a.closest('.module-dom'),
            visible(S.lastDom) ? S.lastDom : null,
            doc.querySelector('.lm_stack.active .module-dom'),
            ...doc.querySelectorAll('.module-dom'),
        ];
        for (const d of candidates) {
            if (!d) continue;
            const el = qtyIn(d);
            if (el) return el;
        }
        return null;
    }

    // ---------- feedback ----------
    function flash(el, ms = 600) {
        const old = el.style.boxShadow;
        el.style.boxShadow = '0 0 0 2px #386af5';
        setTimeout(() => { el.style.boxShadow = old; }, ms);
    }
    function toast(text, kind = 'error', ms = 1800) {
        if (!doc.body) return;
        doc.querySelectorAll('.oc-toast').forEach((x) => x.remove());
        const t = doc.createElement('div');
        t.className = 'oc-toast';
        t.textContent = text;
        t.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483647;' +
            `background:${kind === 'ok' ? '#386af5' : '#ee354e'};color:#fff;font:600 ${kind === 'ok' ? 16 : 13}px/1.3 system-ui,sans-serif;` +
            'padding:8px 14px;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.4);pointer-events:none';
        doc.body.appendChild(t);
        setTimeout(() => t.remove(), ms);
    }

    // ---------- frame: the DOM with the hotkeys stays outlined in blue ----------
    // A separate box on top of the page (clicks go straight through), so Tradovate's own layout is never touched.
    // Is the panel really on screen, or covered by another page (Settings, a popup …)? Check a few points of it.
    function onTop(st, r) {
        const xs = [0.5, 0.2, 0.8], ys = [0.5, 0.2, 0.8];
        for (const fx of xs) for (const fy of ys) {
            const x = r.left + r.width * fx, y = r.top + r.height * fy;
            if (x < 0 || y < 0 || x >= top.innerWidth || y >= top.innerHeight) continue;
            const el = doc.elementFromPoint(x, y);
            if (el && st.contains(el)) return true;
        }
        return false;
    }
    function frameTick() {
        if (!doc.body) return;
        let f = S.frame;
        if (!f || !f.isConnected) {
            f = S.frame = doc.createElement('div');
            f.className = 'oc-frame';
            f.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;box-sizing:border-box;display:none;' +
                `border:${FRAME_WIDTH}px solid ${FRAME_COLOR};border-radius:3px;box-shadow:0 0 10px ${FRAME_COLOR}80`;
            doc.body.appendChild(f);
        }
        const hs = hotkeyStack();
        const domPanels = stacks().filter((st) => visible(st) && shownDom(st)).length;
        if (!hs || !shownDom(hs) || domPanels < 2) { f.style.display = 'none'; return; }
        const r = hs.getBoundingClientRect();
        if (!onTop(hs, r)) { f.style.display = 'none'; return; }
        const box = `${Math.round(r.left)}px,${Math.round(r.top)}px,${Math.round(r.width)}px,${Math.round(r.height)}px`;
        if (f.dataset.box === box && f.style.display !== 'none') return;
        f.dataset.box = box;
        Object.assign(f.style, { display: '', left: Math.round(r.left) + 'px', top: Math.round(r.top) + 'px', width: Math.round(r.width) + 'px', height: Math.round(r.height) + 'px' });
    }
    if (FRAME && !S.framing) S.framing = top.setInterval(frameTick, 200);

    // ---------- symbol: switch to the DOM of a symbol root and move the hotkeys there ----------
    function press(el) { // a plain left click, like a mouse (Golden Layout tabs react on mousedown)
        const o = { bubbles: true, cancelable: true, button: 0, view: top };
        el.dispatchEvent(new PointerEvent('pointerdown', o));
        el.dispatchEvent(new MouseEvent('mousedown', o));
        el.dispatchEvent(new PointerEvent('pointerup', o));
        el.dispatchEvent(new MouseEvent('mouseup', o));
        el.dispatchEvent(new MouseEvent('click', o));
    }
    function hButton(st) {
        const ctl = st.querySelector(':scope > .lm_header .lm_controls');
        if (!ctl) return null;
        const all = [...ctl.querySelectorAll('*')].filter(visible);
        return all.find((el) => /hotkey/i.test((el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + el.className)) ||
            all.find((el) => el.children.length === 0 && el.textContent.trim() === 'H') ||
            all.find((el) => /^toggle$/i.test(el.getAttribute('title') || ''));
    }
    async function waitFor(test, ms) {
        const end = Date.now() + ms;
        while (Date.now() < end) { if (test()) return true; await sleep(40); }
        return test();
    }
    // Tabs with this symbol, best first: a DOM already shown, then a tab in a panel that shows a DOM,
    // then any other tab (checked after opening it: a chart with the same symbol is put back).
    function candidates(root) {
        const out = [];
        for (const st of stacks()) {
            if (!visible(st)) continue;
            for (const li of tabsOf(st)) {
                if (!matches(symbolOf(li), root)) continue;
                const shown = li.classList.contains('lm_active') && !!shownDom(st);
                out.push({ st, li, rank: shown ? 0 : shownDom(st) ? 1 : 2 });
            }
        }
        return out.sort((a, b) => a.rank - b.rank);
    }
    // What the panel shows now: 'dom', 'other' (a chart or another module) or 'empty' (still loading).
    function showing(st) {
        if (shownDom(st)) return 'dom';
        const other = [...st.querySelectorAll('[class*="module-"]')].find((el) => visible(el) && /(^|\s)module-(?!dom\b)/.test(el.className));
        return other ? 'other' : 'empty';
    }
    // Open a tab: a mouse press on its title, then on the tab itself, then a plain click.
    async function openTab(li) {
        if (li.classList.contains('lm_active')) return true;
        for (const how of [() => press(li.querySelector('.lm_title') || li), () => press(li), () => li.click()]) {
            how();
            if (await waitFor(() => li.classList.contains('lm_active'), 300)) return true;
        }
        return false;
    }
    // Open one tab, check it is a DOM, move the hotkeys there.
    // Returns 'ok', 'stuck' (H did not move), 'skip' (not a DOM) or 'fail' (the tab or the DOM did not open; message shown).
    async function goTab(st, li, label) {
        const before = activeTab(st);
        const sym = symbolOf(li);
        if (!(await openTab(li))) {
            toast(`${label}: the ${sym} tab did not open. Click it once yourself and try again.`, 'error', 3500);
            return 'fail';
        }
        // Wait for the DOM: a DOM can take a few seconds to load the first time.
        let otherSince = 0;
        await waitFor(() => {
            const k = showing(st);
            if (k === 'dom') return true;
            if (k === 'other') { otherSince = otherSince || Date.now(); return Date.now() - otherSince > 400; }
            otherSince = 0; return false;
        }, DOM_WAIT);
        const dom = shownDom(st);
        if (!dom && showing(st) === 'other') { // a chart (or another module) with this symbol: put the panel back
            if (before && before !== li) await openTab(before);
            return 'skip';
        }
        if (dom) S.lastDom = dom;
        if (!hasHotkeys(st)) {
            const h = hButton(st);
            if (h) { h.click(); await waitFor(() => hasHotkeys(st), 800); }
        }
        if (!hasHotkeys(st) && hotkeyStack()) {
            // The hotkeys stayed on another symbol: say so loudly, and lock the order keys.
            const other = activeTab(hotkeyStack());
            S.lockRoot = LOCK ? rootOf(sym) : null;
            toast(`${label}: hotkeys are still on ${other ? symbolOf(other) : 'another DOM'}. Click H on ${sym}.`, 'error', 3500);
            if (dom) flash(dom, 1500);
            return 'stuck';
        }
        S.lockRoot = null;
        if (FRAME) frameTick();
        if (!dom) { toast(`${sym}: tab open and hotkeys on, but the DOM has not loaded yet`, 'error', 3000); return 'ok'; }
        flash(dom, 700);
        toast(sym, 'ok', 900);
        return 'ok';
    }
    async function goSymbol(raw) {
        const root = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!root) return;
        for (const c of candidates(root)) {
            if ((await goTab(c.st, c.li, root)) !== 'skip') return;
        }
        toast(`${root}: no DOM with this symbol is open`);
    }
    // Next / previous DOM: every tab in the panels that show a DOM, in screen order (charts are skipped).
    function domTabs() {
        const out = [];
        const sts = stacks().filter((st) => visible(st) && shownDom(st));
        sts.sort((a, b) => { const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); return Math.abs(A.top - B.top) > 20 ? A.top - B.top : A.left - B.left; });
        for (const st of sts) for (const li of tabsOf(st)) if (symbolOf(li)) out.push({ st, li });
        return out;
    }
    async function goStep(dir) {
        const list = domTabs();
        if (!list.length) { toast('No DOM is open'); return; }
        const hs = hotkeyStack(), cur = hs && activeTab(hs);
        let i = list.findIndex((x) => x.li === cur);
        if (i < 0 && dir < 0) i = 0; // no H anywhere: next starts at the first DOM, previous at the last
        if (list.length === 1 && i === 0) { toast(symbolOf(cur), 'ok', 900); return; }
        for (let n = 0; n < list.length; n++) {
            i = (i + dir + list.length) % list.length;
            const r = await goTab(list[i].st, list[i].li, symbolOf(list[i].li));
            if (r !== 'skip') return;
        }
        toast('No other DOM found');
    }

    // ---------- keys ----------
    // Ctrl + Shift + digit, Control on a Mac (not Cmd). The number keys sit in the same place on
    // QWERTY and AZERTY, so the key position (Digit1) is checked, with the character as backup.
    // AltGr on Windows counts as Ctrl + Alt, so it never matches.
    const combo = (e, d) => e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && (e.code === 'Digit' + d || e.key === d);
    const isSizeKey = (e) => /^(Digit|Numpad)\d$/.test(e.code) || /^\d$/.test(e.key) ||
        e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete';
    const MODS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

    function finishSymbol() {
        const s = S.sym; if (!s) return;
        S.sym = null;
        clearTimeout(s.timer);
        if (s.buf) goSymbol(s.buf); else toast('No symbol typed after Ctrl + Shift + ' + SYMBOL_DIGIT);
    }

    function onKey(e) {
        if (e.isComposing) return;

        // Typing the symbol after Ctrl + Shift + 2: keep the letters away from Tradovate.
        if (S.sym) {
            if (MODS.includes(e.key)) return;
            if (Date.now() > S.sym.until) { S.sym = null; }
            else if (e.key === 'Enter') { stop(e); S.swallow.add(e.code); finishSymbol(); return; }
            else if (e.key === 'Escape') { stop(e); S.sym = null; return; }
            else if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyV' || e.key.toLowerCase() === 'v')) {
                // The Stream Deck Text action in "Paste from Clipboard" mode pastes the symbol (Cmd / Ctrl + V):
                // let the paste happen (see onPaste) but keep the key away from Tradovate.
                e.stopImmediatePropagation(); S.swallow.add(e.code);
                return;
            }
            else if (/^[a-z0-9]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
                stop(e); S.swallow.add(e.code);
                S.sym.buf += e.key.toUpperCase();
                clearTimeout(S.sym.timer);
                S.sym.timer = setTimeout(finishSymbol, SYMBOL_IDLE);
                return;
            } else { S.sym = null; }
        }

        if (combo(e, SYMBOL_DIGIT)) {
            stop(e);
            if (e.repeat) return;
            S.sym = { buf: '', until: Date.now() + SYMBOL_WAIT, timer: setTimeout(finishSymbol, SYMBOL_WAIT) };
            return;
        }

        if (combo(e, NEXT_DIGIT) || combo(e, PREV_DIGIT)) {
            stop(e);
            if (e.repeat || S.stepping) return;
            S.stepping = true;
            goStep(combo(e, NEXT_DIGIT) ? 1 : -1).finally(() => { S.stepping = false; });
            return;
        }

        if (combo(e, SIZE_DIGIT)) {
            stop(e);
            if (e.repeat) return;
            const input = findQtyInput();
            if (input) {
                input.focus({ preventScroll: true });
                if (doc.activeElement === input) {
                    input.select();
                    flash(input);
                    S.armed = input;
                    S.guardUntil = 0;
                    return;
                }
            }
            // Not found or not focusable: block the size and Enter the Stream Deck sends next,
            // so they can't land in another field, and say so.
            S.armed = null;
            S.guardUntil = Date.now() + GUARD_MS;
            toast('Quantity field not found: size not changed');
            return;
        }

        // Safety lock after a symbol key that could not move the hotkeys.
        if (S.lockRoot && e.ctrlKey && e.shiftKey && LOCK_KEYS.includes(e.code)) {
            const hs = hotkeyStack(), cur = hs && activeTab(hs);
            if (cur && matches(symbolOf(cur), S.lockRoot)) S.lockRoot = null;
            else { stop(e); toast(`Blocked: hotkeys are not on ${S.lockRoot}. Click H on ${S.lockRoot} or press its key again.`, 'error', 3000); return; }
        }

        if (Date.now() < S.guardUntil && !e.ctrlKey && !e.metaKey && !e.altKey && isSizeKey(e)) {
            stop(e);
            if (e.key === 'Enter') S.guardUntil = 0;
            return;
        }

        // Enter in the Quantity field: let Tradovate save the value first, then leave the field.
        if (e.key === 'Enter' && S.armed && doc.activeElement === S.armed) {
            const input = S.armed;
            S.armed = null;
            setTimeout(() => { if (doc.activeElement === input) input.blur(); }, BLUR_DELAY);
        }
    }
    // A pasted symbol (Stream Deck Text action, "Paste from Clipboard") counts like a typed one.
    function onPaste(e) {
        if (!S.sym || Date.now() > S.sym.until) return;
        const cd = e.clipboardData || top.clipboardData;
        const text = cd ? cd.getData('text') || cd.getData('text/plain') || '' : '';
        stop(e);
        S.sym.buf += text.toUpperCase().replace(/[^A-Z0-9]/g, '');
        clearTimeout(S.sym.timer);
        S.sym.timer = setTimeout(finishSymbol, SYMBOL_IDLE);
    }
    // The key-up of a swallowed symbol letter is swallowed too.
    function onKeyUp(e) { if (S.swallow.has(e.code)) { S.swallow.delete(e.code); stop(e); } }

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('paste', onPaste, true);
})();
