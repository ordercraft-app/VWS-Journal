// ===================== Scalping mode (scalp.js) =====================
// Release switch: FEATURES.scalp.on (globals.js). Test per browser with ?scalp=on / ?scalp=off.
// With the feature on:
//  - Sidebar: Normal / Scalp. Scalp = violet line, "Quick trade" button, list view and the
//    Quick trade popup (symbol from the previous trade, direction ↑↓, setup 1–9, result W/L/B, Auto-Capture).
//  - Day bar above the trades of the day, in Normal and Scalp mode, from the first trade.
//    Click a square to open that trade (a quick trade opens as Complete trade).
//  - Max losses per day (Settings › Journal): a calm message, never blocks.
//  - Quick trades get "Complete trade" (row tile + button, card pill); saving in the full form completes them.
//  - Auto-Capture (or Connect window): C in Quick trade and in Add Trade (not while typing).
//  - Switch between trades: a row with arrows and the squares of the day under the title of Edit Trade
//    (Alt ↑ / Alt ↓); a quick trade gets Save & next = on to the next quick trade to complete.
//  - Move trades (day bar): the chosen trades of the day go to another day. A quick trade can also be
//    saved in the full form before it is complete (it stays a quick trade), so its Date can be changed.
// Data: trade.quick = true (gone once saved in the full form), settings.scalpMode,
// settings.viewModeBeforeScalp, settings.limits.maxLosses. Nothing to migrate.

const SCALP_FEATURE_ENABLED = !!(FEATURES.scalp && FEATURES.scalp.on);
const SCALP_FEATURE_KEY = 'vws-scalp-feature';
const scalpFeatureOn = (() => {
    let override = null;
    try {
        const params = new URLSearchParams(window.location.search);
        const asked = (params.get('scalp') || '').toLowerCase();
        if (asked === 'on' || asked === 'off') {
            localStorage.setItem(SCALP_FEATURE_KEY, asked);
            params.delete('scalp');
            const rest = params.toString();
            history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
        }
        override = localStorage.getItem(SCALP_FEATURE_KEY);
    } catch (e) { /* storage blocked: use the default */ }
    if (override === 'on') return true;
    if (override === 'off') return false;
    return SCALP_FEATURE_ENABLED;
})();

const SCALP_ICONS = {
    bolt: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z"/></svg>',
    bolt20: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z"/></svg>',
    pen: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    img: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    warn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
};
const SCALP_RESULT_LABEL = { WIN: 'Win', LOST: 'Loss', 'B/E': 'Break-even' };
const scalpAlt = () => (typeof keysAlt === 'function' ? keysAlt() : 'Alt');
const scalpCtrl = () => (scalpAlt() === 'Option' ? 'Cmd' : 'Ctrl');
const scalpAltKey = () => typeof keysAlt === 'function' ? keysAlt() : 'Alt';
const scalpKbd = (k, primary) => `<kbd class="keys-kbd is-inline${primary ? ' is-on-primary' : ''}">${escapeHTML(k)}</kbd>`;
const scalpTradeKey = t => String(t.date || '') + String(parseInt(t.number, 10) || 0).padStart(5, '0');

// ---------- mode ----------
function scalpModeOn() { return scalpFeatureOn && !!(appData.settings && appData.settings.scalpMode); }

function scalpSet(on, toast) {
    if (!scalpFeatureOn || on === scalpModeOn()) return;
    const s = appData.settings;
    s.scalpMode = on;
    if (on) { s.viewModeBeforeScalp = s.viewMode || 'card'; s.viewMode = 'table'; }
    else { if (s.viewModeBeforeScalp === 'card' || s.viewModeBeforeScalp === 'table') s.viewMode = s.viewModeBeforeScalp; delete s.viewModeBeforeScalp; }
    scalpApply();
    renderDashboard();
    autoSave();
    if (toast) showToast(on ? 'Scalping mode on: Quick trade opens a short form.' : 'Normal mode: the full Add Trade form is back.', 'success');
}

function scalpSidebarEl() {
    let w = document.getElementById('scalp-mode');
    if (w) return w;
    const keys = document.getElementById('btn-keys'); if (!keys) return null;
    w = document.createElement('div');
    w.id = 'scalp-mode'; w.className = 'scalp-mode';
    w.innerHTML = `<div class="scalp-mode-seg" role="group" aria-label="Logging mode"><span class="scalp-mode-ind" aria-hidden="true"></span>
        <button type="button" class="scalp-mode-opt" data-scalp-mode="off" aria-label="Normal mode: full Add Trade form">${SCALP_ICONS.pen}</button>
        <button type="button" class="scalp-mode-opt" data-scalp-mode="on" aria-label="Scalping mode: Quick trade form">${SCALP_ICONS.bolt20}</button></div>
        <span class="scalp-mode-name" aria-hidden="true"></span>`;
    keys.parentNode.insertBefore(w, keys);
    w.querySelectorAll('[data-scalp-mode]').forEach(b => b.addEventListener('click', () => scalpSet(b.dataset.scalpMode === 'on', true)));
    return w;
}

function scalpApply() {
    if (!scalpFeatureOn) return;
    const on = scalpModeOn();
    document.documentElement.classList.toggle('scalp-on', on);
    const w = scalpSidebarEl();
    if (w) {
        w.classList.toggle('is-on', on);
        w.title = on ? 'Scalping mode: on · click Normal to switch off' : 'Scalping mode: off · click the bolt to switch on';
        w.querySelectorAll('[data-scalp-mode]').forEach(b => { const a = (b.dataset.scalpMode === 'on') === on; b.setAttribute('aria-pressed', String(a)); b.classList.toggle('is-active', a); });
        w.querySelector('.scalp-mode-name').textContent = on ? 'Scalp' : 'Normal';
    }
    if (btnNewTrade) btnNewTrade.innerHTML = on ? `${SCALP_ICONS.bolt}Quick trade` : 'Add Trade';
}

// "Add Trade" button and Alt N: the Quick trade popup while scalping mode is on
function scalpNewTrade() {
    if (scalpModeOn()) { scalpQuickOpen(); return true; }
    return false;
}

// ---------- day bar ----------
function scalpLimits() {
    const l = (appData.settings && appData.settings.limits) || {};
    const n = parseInt(l.maxLosses, 10);
    return { maxLosses: n > 0 ? n : 0 };
}
function scalpDayTrades(date) { return appData.trades.filter(t => t.date === date).sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0)); }
function scalpWarning(date) {
    if (!scalpFeatureOn || !date) return '';
    const lim = scalpLimits(); if (!lim.maxLosses) return '';
    const lost = appData.trades.filter(t => t.date === date && t.result === 'LOST').length;
    if (lost < lim.maxLosses) return '';
    return `<strong>${lost} ${lost === 1 ? 'loss' : 'losses'} today.</strong> Your limit is ${lim.maxLosses} a day. A good moment to stop for today.`;
}
function scalpRulesOn() { return typeof rulesActive === 'function' && rulesActive() && typeof rulesTradeScore === 'function'; }

function scalpDayBar() {
    const toolbar = document.getElementById('dashboard-toolbar');
    let bar = document.getElementById('scalp-day-bar');
    const date = datePicker.value, ts = scalpDayTrades(date);
    if (!scalpFeatureOn || !toolbar || !ts.length || toolbar.style.display === 'none') { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'scalp-day-bar'; bar.className = 'scalp-day-bar'; }
    if (bar.previousElementSibling !== toolbar) toolbar.after(bar);
    const w = ts.filter(t => t.result === 'WIN').length, l = ts.filter(t => t.result === 'LOST').length, be = ts.length - w - l;
    const rulesOn = scalpRulesOn();
    let ok = 0, rated = 0;
    if (rulesOn) ts.forEach(t => { const s = rulesTradeScore(t); ok += s.ok; rated += s.rated; });
    const tag = r => r === 'WIN' ? 'win' : r === 'LOST' ? 'lost' : 'be';
    const open = ts.filter(t => t.quick);
    const warn = scalpWarning(date);
    bar.innerHTML = `
        <div class="scalp-day-nums"><strong>${ts.length} ${ts.length === 1 ? 'trade' : 'trades'}</strong><span class="scalp-n win">${w} won</span><span class="scalp-n lost">${l} lost</span>${be ? `<span class="scalp-n">${be} break-even</span>` : ''}<span class="scalp-sep" aria-hidden="true"></span><span>${w + l ? Math.round(100 * w / (w + l)) : 0}% won</span>${rulesOn && rated ? `<span>${Math.round(100 * ok / rated)}% rules followed</span>` : ''}
            ${open.length ? `<span class="scalp-todo"><span>${open.length} quick ${open.length === 1 ? 'trade' : 'trades'} to complete</span><button type="button" class="btn-secondary btn-sm" data-scalp-next>Complete next</button></span>` : ''}
            <button type="button" class="btn-secondary btn-sm scalp-move-btn" data-scalp-move title="Logged on the wrong day? Move trades of this day to another day">Move trades</button></div>
        <div class="scalp-seq" role="group" aria-label="Trades of the day in order">${ts.map(t => {
            const s = rulesOn ? rulesTradeScore(t) : { no: 0 };
            const label = [`Trade ${t.number}`, t.setup, SCALP_RESULT_LABEL[t.result] || t.result, s.no ? `${s.no} ${s.no === 1 ? 'rule' : 'rules'} broken` : '', t.quick ? 'to complete' : ''].filter(Boolean).join(' · ');
            return `<button type="button" class="scalp-sq ${tag(t.result)}${s.no ? ' is-broken' : ''}${t.quick ? ' is-quick' : ''}" data-scalp-trade="${escapeHTML(t.id)}" title="${escapeHTML(label)}" aria-label="${escapeHTML('Open ' + label.charAt(0).toLowerCase() + label.slice(1))}">${escapeHTML(String(t.number || ''))}</button>`;
        }).join('')}</div>
        ${warn ? `<div class="scalp-warn" role="status">${SCALP_ICONS.warn}<span>${warn}</span></div>` : ''}`;
    // Click a square: open the trade (a quick trade opens as Complete trade, like its button)
    bar.querySelectorAll('[data-scalp-trade]').forEach(b => b.addEventListener('click', () => {
        const t = appData.trades.find(x => x.id === b.dataset.scalpTrade); if (!t) return;
        if (t.quick) scalpComplete(t.id); else openTradeModal(t.id);
    }));
    const next = bar.querySelector('[data-scalp-next]');
    if (next) next.addEventListener('click', () => scalpComplete(open[0].id));
    const move = bar.querySelector('[data-scalp-move]');
    if (move) move.addEventListener('click', () => scalpMoveOpen(date));
}

// ---------- Move trades to another day ----------
// The popup lists the trades of the day (all chosen at the start; click to leave one out, Shift-click
// for a range) and asks for the new day. Moved trades keep everything but their date and number:
// they get the next free numbers of the new day, in their own order. Undo for 10 seconds.
const SCALP_MOVE_UNDO_MS = 10000;
function scalpDayLabel(date) {
    const d = parseLocalDate(date);
    return d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '') : String(date || '');
}
// Returns what to put back for an undo: { trades: [{ id, date, number }], order: [ids as they were] }
function scalpMoveTrades(ids, to) {
    const pick = new Set(ids);
    const list = appData.trades.filter(t => pick.has(t.id) && t.date !== to).sort((a, b) => scalpTradeKey(a).localeCompare(scalpTradeKey(b)));
    const taken = appData.trades.filter(t => t.date === to && !pick.has(t.id)).map(t => parseInt(t.number, 10) || 0);
    let n = taken.length ? Math.max(...taken) : 0;
    const order = appData.trades.map(t => t.id);
    const before = list.map(t => {
        const was = { id: t.id, date: t.date, number: t.number };
        n += 1;
        t.date = to;
        t.number = typeof was.number === 'number' ? n : String(n);
        return was;
    });
    // The list shows the trades in file order: the moved ones come after the trades already on that day
    if (list.length) { const moved = new Set(list); appData.trades = appData.trades.filter(t => !moved.has(t)).concat(list); }
    return { trades: before, order };
}
function scalpMoveUndo(before) {
    let back = 0;
    before.trades.forEach(b => { const t = appData.trades.find(x => x.id === b.id); if (t) { t.date = b.date; t.number = b.number; back++; } });
    const at = id => { const i = before.order.indexOf(id); return i < 0 ? before.order.length : i; };
    appData.trades = appData.trades.map((t, i) => ({ t, i })).sort((a, b) => (at(a.t.id) - at(b.t.id)) || (a.i - b.i)).map(x => x.t);
    return back;
}
async function scalpShowDay(date) {
    if (window.fpDatePicker) window.fpDatePicker.setDate(date);
    alignWeekToDate(parseLocalDate(date) || new Date());
    await renderDashboard();
}
function scalpMoveOpen(from) {
    if (document.getElementById('scalp-move') || document.getElementById('app-dialog')) return;
    const ts = scalpDayTrades(from); if (!ts.length) return;
    const chosen = new Set(ts.map(t => t.id));
    let to = '', last = -1, picker = null, release = null;
    const tag = r => r === 'WIN' ? 'win' : r === 'LOST' ? 'lost' : 'be';
    const overlay = document.createElement('div');
    overlay.id = 'scalp-move'; overlay.className = 'app-dialog-overlay';
    overlay.innerHTML = `
        <div class="app-dialog scalp-move-dialog" role="dialog" aria-modal="true" aria-labelledby="scalp-move-title" aria-describedby="scalp-move-text">
            <div class="app-dialog-copy">
                <h2 id="scalp-move-title">Move trades to another day</h2>
                <p id="scalp-move-text">Logged on the wrong day? Choose the trades of ${escapeHTML(scalpDayLabel(from))} and their new day. Only the date and the trade number change.</p>
            </div>
            <div class="scalp-move-block">
                <div class="scalp-move-head"><span class="scalp-move-label" id="scalp-move-pick">Trades to move</span><span class="scalp-move-count" data-move-count></span>
                    ${ts.length > 1 ? '<span class="scalp-move-links"><button type="button" class="scalp-q-link" data-move-all>All</button><button type="button" class="scalp-q-link" data-move-none>None</button></span>' : ''}</div>
                <div class="scalp-seq scalp-move-seq" role="group" aria-labelledby="scalp-move-pick">${ts.map((t, i) => {
                    const label = [`Trade ${t.number}`, t.symbol, t.setup, SCALP_RESULT_LABEL[t.result] || t.result, t.quick ? 'quick trade' : ''].filter(Boolean).join(' · ');
                    return `<button type="button" class="scalp-sq ${tag(t.result)}${t.quick ? ' is-quick' : ''}" data-move-trade="${escapeHTML(t.id)}" data-move-index="${i}" aria-pressed="true" title="${escapeHTML(label)}" aria-label="${escapeHTML(label)}">${escapeHTML(String(t.number || ''))}</button>`;
                }).join('')}</div>
                ${ts.length > 2 ? '<p class="scalp-move-hint">Click a trade to leave it where it is. Shift-click takes a whole range.</p>' : ''}
            </div>
            <div class="scalp-move-block">
                <label class="scalp-move-label" for="scalp-move-date">New day</label>
                <input type="text" id="scalp-move-date" class="linear-input" placeholder="Choose a day" autocomplete="off">
            </div>
            <p class="scalp-move-info" data-move-info role="status"></p>
            <div class="app-dialog-actions">
                <button type="button" class="btn-secondary" data-move-cancel>Cancel</button>
                <button type="button" class="btn-primary" data-move-go disabled>Move trades</button>
            </div>
        </div>`;
    const box = overlay.querySelector('.scalp-move-dialog'), go = overlay.querySelector('[data-move-go]');
    const sync = () => {
        const n = chosen.size;
        overlay.querySelectorAll('[data-move-trade]').forEach(b => b.setAttribute('aria-pressed', String(chosen.has(b.dataset.moveTrade))));
        overlay.querySelector('[data-move-count]').textContent = `${n} of ${ts.length}`;
        const info = overlay.querySelector('[data-move-info]');
        const ready = n > 0 && !!to && to !== from;
        go.disabled = !ready;
        go.textContent = n ? `Move ${n} ${n === 1 ? 'trade' : 'trades'}` : 'Move trades';
        if (!n) info.textContent = 'Choose at least one trade.';
        else if (!to) info.textContent = '';
        else if (to === from) info.textContent = 'That is the day they are on now. Choose another day.';
        else {
            const there = appData.trades.filter(t => t.date === to).map(t => parseInt(t.number, 10) || 0);
            const first = (there.length ? Math.max(...there) : 0) + 1;
            const nums = n === 1 ? `trade ${first}` : `trades ${first} to ${first + n - 1}`;
            info.textContent = there.length
                ? `${scalpDayLabel(to)} already has ${there.length} ${there.length === 1 ? 'trade' : 'trades'}. The moved ${n === 1 ? 'one comes' : 'ones come'} after ${there.length === 1 ? 'it' : 'them'} as ${nums}.`
                : `${scalpDayLabel(to)} has no trades yet. ${n === 1 ? 'The moved one becomes' : 'The moved ones become'} ${nums}.`;
        }
    };
    const close = () => {
        if (picker) { try { picker.destroy(); } catch (e) {} picker = null; }
        overlay.remove();
        if (release) { const r = release; release = null; r(); }
    };
    const run = async () => {
        if (go.disabled) return;
        const ids = [...chosen];
        close();
        const before = scalpMoveTrades(ids, to), count = before.trades.length;
        if (!count) return;
        await scalpShowDay(to);
        await autoSave();
        showToast(`${count} ${count === 1 ? 'trade' : 'trades'} moved to ${scalpDayLabel(to)}.`, 'success', {
            duration: SCALP_MOVE_UNDO_MS,
            action: { label: 'Undo', onClick: async () => {
                const back = scalpMoveUndo(before);
                if (!back) return;
                await scalpShowDay(from);
                await autoSave();
                showToast(back === 1 ? 'Trade moved back.' : `${back} trades moved back.`, 'success');
            } }
        });
    };
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
    overlay.querySelector('[data-move-cancel]').addEventListener('click', close);
    go.addEventListener('click', run);
    overlay.querySelectorAll('[data-move-trade]').forEach(b => b.addEventListener('click', e => {
        const i = Number(b.dataset.moveIndex), on = !chosen.has(b.dataset.moveTrade);
        const range = e.shiftKey && last >= 0 ? [Math.min(last, i), Math.max(last, i)] : [i, i];
        for (let k = range[0]; k <= range[1]; k++) { if (on) chosen.add(ts[k].id); else chosen.delete(ts[k].id); }
        last = i;
        sync();
    }));
    const all = overlay.querySelector('[data-move-all]'), none = overlay.querySelector('[data-move-none]');
    if (all) all.addEventListener('click', () => { ts.forEach(t => chosen.add(t.id)); last = -1; sync(); });
    if (none) none.addEventListener('click', () => { chosen.clear(); last = -1; sync(); });
    document.body.appendChild(overlay);
    if (typeof flatpickr === 'function') {
        picker = flatpickr(overlay.querySelector('#scalp-move-date'), {
            dateFormat: 'Y-m-d', disableMobile: true, locale: { firstDayOfWeek: 1 },
            onChange: (dates, str) => { to = str; sync(); }
        });
    }
    sync();
    release = appDialogTrap(box, {
        onEscape: close,
        onEnter: e => { if (e.target && e.target.closest && e.target.closest('button')) return false; run(); },
        initialFocus: box
    });
}

// ---------- quick trades in the list: Complete trade ----------
function scalpDecorateTrades() {
    const rows = [...document.querySelectorAll('#trades-list .trade-row[data-trade-id]')];
    const find = id => appData.trades.find(t => t.id === id);
    const anyQuick = rows.some(r => { const t = find(r.dataset.tradeId); return t && t.quick; });
    const title = 'Complete trade: add market condition, location, evidence, psychology, notes or a screenshot';
    const gradeOn = typeof rulesGradeOn === 'function' && rulesGradeOn(), rulesOn = scalpRulesOn();
    rows.forEach(row => {
        const t = find(row.dataset.tradeId); if (!t) return;
        const res = row.querySelector('.row-col-res'), result = res && res.querySelector('.badge');
        // Fixed places for grade and rules badge, so the badges line up when one is missing
        // (a quick trade has no locations yet, so no grade: its Complete trade button takes that space)
        if (result) {
            if (gradeOn && !t.quick && !res.querySelector('.rules-grade')) result.insertAdjacentHTML('beforebegin', '<span class="rules-grade is-small scalp-slot" aria-hidden="true"></span>');
            if (rulesOn && !res.querySelector('.rules-badge')) result.insertAdjacentHTML('beforebegin', '<span class="rules-badge scalp-slot" aria-hidden="true">Rules 0/0</span>');
        }
        if (t.quick) {
            const empty = row.querySelector('.row-no-thumb');
            if (empty) empty.outerHTML = `<button type="button" class="scalp-thumb" data-scalp-complete="${escapeHTML(t.id)}" title="${title}" aria-label="Complete trade ${escapeHTML(String(t.number))}">${SCALP_ICONS.pen}</button>`;
        }
        if (anyQuick && res) res.insertAdjacentHTML('beforebegin', `<div class="scalp-col">${t.quick ? `<button type="button" class="scalp-complete" data-scalp-complete="${escapeHTML(t.id)}" title="${title}">Complete trade</button>` : ''}</div>`);
    });
    document.querySelectorAll('#trades-list .trade-card[data-trade-id]').forEach(card => {
        const t = find(card.dataset.tradeId); if (!t || !t.quick) return;
        const id = card.querySelector('.card-trade-id'); if (!id) return;
        const html = `<button type="button" class="scalp-complete is-card" data-scalp-complete="${escapeHTML(t.id)}" title="${title}">Complete trade</button>`;
        const sym = id.querySelector('.symbol-tag');
        if (sym) sym.insertAdjacentHTML('afterend', html); else id.insertAdjacentHTML('beforeend', html);
    });
    document.querySelectorAll('#trades-list [data-scalp-complete]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); scalpComplete(b.dataset.scalpComplete); }));
}

async function scalpComplete(id) {
    const t = appData.trades.find(x => x.id === id); if (!t) return;
    await openTradeModal(id);
    const body = document.querySelector('#trade-modal .modal-body'); if (!body) return;
    const left = appData.trades.filter(x => x.date === t.date && x.quick).length;
    let n = document.getElementById('scalp-complete-note');
    if (!n) { n = document.createElement('div'); n.id = 'scalp-complete-note'; n.className = 'scalp-note is-complete'; body.prepend(n); }
    n.innerHTML = `${SCALP_ICONS.bolt}<span><strong>Complete this quick trade.</strong> Add the market condition and location, and anything else you want: evidence, psychology, notes or a screenshot. Saving with both marks it complete; without them it stays a quick trade.${left > 1 ? ` <span class="scalp-left">${left - 1} more to complete on this day.</span>` : ''}</span>`;
}

// Called at the end of every renderDashboard()
function scalpAfterDashboard() {
    if (!scalpFeatureOn) return;
    scalpApply();
    scalpDayBar();
    scalpDecorateTrades();
    if (typeof shotsDecorate === 'function') shotsDecorate(); // multiple screenshots (shots.js)
    const first = document.getElementById('btn-add-first-trade');
    if (first && scalpModeOn()) {
        const b = first.cloneNode(false); b.innerHTML = `${SCALP_ICONS.bolt}Quick trade`; b.classList.add('scalp-first');
        b.addEventListener('click', () => scalpQuickOpen());
        first.replaceWith(b);
    }
}

// ---------- Switch between trades inside Edit Trade ----------
// Under the title: ‹ the squares of the day ›. An arrow, a square or Alt ↑ / Alt ↓ opens that trade in the
// same form. Changes go along: a trade that can be saved is saved first (toast), otherwise the app asks.
// A quick trade also gets Save & next: save and on to the next quick trade that is still to complete.
const SCALP_NAV_ICONS = {
    prev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
    next: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>'
};
let scalpNavBusy = false;
function scalpNavState() {
    if (!scalpFeatureOn || !tradeModal.classList.contains('active')) return null;
    const id = document.getElementById('trade-id').value; if (!id) return null;
    const cur = appData.trades.find(t => t.id === id); if (!cur) return null;
    const day = scalpDayTrades(cur.date), i = day.findIndex(t => t.id === id);
    return i < 0 ? null : { id, cur, day, i };
}
// The next quick trade of the day that is still to complete: after this one, else the first one before it
function scalpNavNextQuick(st) {
    if (!st) return null;
    return st.day.slice(st.i + 1).find(t => t.quick) || st.day.slice(0, st.i).find(t => t.quick) || null;
}
function scalpNavRender() {
    const old = document.getElementById('scalp-nav'); if (old) old.remove();
    const st = scalpNavState();
    const header = document.querySelector('#trade-modal .modal-header');
    if (st && header && st.day.length > 1) {
        const A = scalpAltKey(), tag = r => r === 'WIN' ? 'win' : r === 'LOST' ? 'lost' : 'be';
        const arrow = (d, off) => `<button type="button" class="scalp-nav-arrow" data-scalp-nav-step="${d}" ${off ? 'disabled' : ''} title="${d < 0 ? 'Previous' : 'Next'} trade (${A} ${d < 0 ? '↑' : '↓'})" aria-label="${d < 0 ? 'Previous' : 'Next'} trade">${d < 0 ? SCALP_NAV_ICONS.prev : SCALP_NAV_ICONS.next}</button>`;
        const nav = document.createElement('nav'); nav.id = 'scalp-nav'; nav.className = 'scalp-nav'; nav.setAttribute('aria-label', 'Trades of this day');
        nav.innerHTML = `${arrow(-1, st.i === 0)}<div class="scalp-seq scalp-nav-seq">${st.day.map(t => {
            const here = t.id === st.id;
            const label = [`Trade ${t.number}`, t.setup, SCALP_RESULT_LABEL[t.result] || t.result, t.quick ? 'to complete' : '', here ? 'open now' : ''].filter(Boolean).join(' · ');
            return `<button type="button" class="scalp-sq ${tag(t.result)}${t.quick ? ' is-quick' : ''}${here ? ' is-current' : ''}" data-scalp-nav-id="${escapeHTML(t.id)}" ${here ? 'aria-current="true"' : ''} title="${escapeHTML(label)}" aria-label="${escapeHTML(label)}">${escapeHTML(String(t.number || ''))}</button>`;
        }).join('')}</div>${arrow(1, st.i === st.day.length - 1)}`;
        header.after(nav);
        nav.querySelectorAll('[data-scalp-nav-step]').forEach(b => b.addEventListener('click', () => scalpNavStep(Number(b.dataset.scalpNavStep), `[data-scalp-nav-step="${b.dataset.scalpNavStep}"]`)));
        nav.querySelectorAll('[data-scalp-nav-id]').forEach(b => b.addEventListener('click', () => scalpNavGo(b.dataset.scalpNavId, '#scalp-nav .scalp-sq.is-current')));
    }
    // Save & next on a quick trade
    let btn = document.getElementById('btn-save-next-quick');
    const nextQuick = st && st.cur.quick ? scalpNavNextQuick(st) : null;
    if (!nextQuick) { if (btn) btn.hidden = true; return; }
    if (!btn) {
        btn = document.createElement('button'); btn.type = 'button'; btn.id = 'btn-save-next-quick'; btn.className = 'btn-secondary'; btn.textContent = 'Save & next';
        btn.addEventListener('click', () => {
            const s = scalpNavState(), q = s && scalpNavNextQuick(s);
            if (!q || btnSaveTrade.disabled || scalpNavBusy) return;
            tradeGoAfterSave = q.id; btnSaveTrade.click();
        });
        btnCancelModal.after(btn);
    }
    btn.hidden = false;
    btn.disabled = btnSaveTrade.disabled;
    btn.title = `Save and open the next quick trade to complete (trade ${nextQuick.number})`;
}
// Opens another trade in the open form (a quick trade as Complete trade, like everywhere else)
async function scalpNavOpen(id, focus) {
    const t = appData.trades.find(x => x.id === id); if (!t) return;
    scalpNavBusy = true;
    try {
        isFormDirty = false;
        if (t.quick) await scalpComplete(id); else await openTradeModal(id);
        const to = (focus && document.querySelector(focus + ':not([disabled])')) || (focus && document.querySelector('#scalp-nav .scalp-sq.is-current')) || document.querySelector('#trade-modal .modal-content');
        if (to) { if (to.classList.contains('modal-content') && !to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1'); try { to.focus({ preventScroll: true }); } catch (e) {} }
    } finally { scalpNavBusy = false; }
}
async function scalpNavGo(id, focus) {
    const st = scalpNavState();
    if (!st || scalpNavBusy || id === st.id || !appData.trades.some(t => t.id === id)) return;
    if (document.getElementById('app-dialog')) return; // a question is open
    if (!isFormDirty) return scalpNavOpen(id, focus);
    // Changed: save it and move on when it can be saved; otherwise ask
    if (!btnSaveTrade.disabled && document.getElementById('t-date').value) { tradeGoAfterSave = id; btnSaveTrade.click(); return; }
    const missing = typeof tfMissing === 'function' ? tfMissing().map(f => TF_REQUIRED_LABELS[f]) : [];
    const discard = await appConfirm({
        title: 'Discard your changes?',
        message: `This trade can’t be saved yet${missing.length ? ` (still needed: ${missing.join(', ')})` : ''}. If you go to another trade now, your changes are lost.`,
        cancelText: 'Keep editing', confirmText: 'Discard', icon: 'warn'
    });
    if (discard) scalpNavOpen(id, focus);
}
function scalpNavStep(dir, focus) {
    const st = scalpNavState(); if (!st) return;
    const t = st.day[st.i + dir];
    if (t) scalpNavGo(t.id, focus);
}

// ---------- Add Trade: max losses message, quick trade note, Save & next ----------
let scalpSaveNextPending = false;
let scalpNextFrom = null;
function scalpFormOpened(tradeId) {
    if (!scalpFeatureOn) return;
    scalpSaveNextPending = false;
    const body = document.querySelector('#trade-modal .modal-body'); if (!body) return;
    ['scalp-form-warn', 'scalp-complete-note', 'scalp-copy-note'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
    const isNew = !tradeId;
    const warn = isNew ? scalpWarning(document.getElementById('t-date').value || datePicker.value) : '';
    if (warn) { const w = document.createElement('div'); w.id = 'scalp-form-warn'; w.className = 'scalp-warn is-form'; w.setAttribute('role', 'status'); w.innerHTML = `${SCALP_ICONS.warn}<span>${warn}</span>`; body.prepend(w); }
    if (isNew && scalpNextFrom) {
        const c = document.createElement('div'); c.id = 'scalp-copy-note'; c.className = 'scalp-note';
        c.innerHTML = `${SCALP_ICONS.copy}<span><strong>Symbol ${escapeHTML(scalpNextFrom.symbol || '')}</strong> from trade ${escapeHTML(String(scalpNextFrom.number))}. The rest is empty for the new trade.</span>`;
        body.prepend(c);
    }
    let next = document.getElementById('btn-save-next');
    if (isNew && scalpModeOn()) {
        if (!next) {
            next = document.createElement('button'); next.type = 'button'; next.id = 'btn-save-next'; next.className = 'btn-secondary'; next.textContent = 'Save & next';
            next.title = 'Save and start the next trade with the same symbol';
            next.addEventListener('click', () => { if (btnSaveTrade.disabled) return; scalpSaveNextPending = true; btnSaveTrade.click(); });
            btnCancelModal.after(next);
        }
        next.hidden = false;
        scalpSyncSaveNext();
    } else if (next) next.hidden = true;
    scalpNavRender();
}
function scalpSyncSaveNext() {
    const next = document.getElementById('btn-save-next');
    if (next) next.disabled = btnSaveTrade.disabled;
    const quick = document.getElementById('btn-save-next-quick');
    if (quick) quick.disabled = btnSaveTrade.disabled;
}
function scalpFormClosed() { scalpNextFrom = null; }
// Called by the Save handler after a trade was saved (and the form closed)
async function scalpAfterSave(trade) {
    if (!scalpSaveNextPending) return;
    scalpSaveNextPending = false;
    if (!scalpModeOn() || !trade) return;
    await openTradeModal(null);
    if (tfState) { tfState.symbol = trade.symbol || ''; tfRenderAll(); tfUpdateSaveState(); }
    scalpNextFrom = trade;
    scalpFormOpened(null);
}

// ---------- Quick trade popup ----------
let scalpQ = null; // { id, date, number, symbol, direction, setup, setupCategory, result, rules, broken:Set, from, shots: [{ blob, url }] }
function scalpPrevious(date) {
    const day = appData.trades.filter(t => t.date === date).sort((a, b) => (parseInt(b.number, 10) || 0) - (parseInt(a.number, 10) || 0));
    if (day[0]) return day[0];
    return appData.trades.slice().sort((a, b) => scalpTradeKey(b).localeCompare(scalpTradeKey(a)))[0] || null;
}
// All setups in the order of Settings, so the keys 1 to 9 always mean the same setup
function scalpSetups() {
    const all = typeof tfAllSetups === 'function' ? tfAllSetups().map(s => s.item) : [];
    return all.filter((s, i) => s && all.indexOf(s) === i);
}
function scalpNumber(date) { const n = appData.trades.filter(t => t.date === date).map(t => parseInt(t.number, 10) || 0); return (n.length ? Math.max(...n) : 0) + 1; }
function scalpQuickInit(symbol, from) {
    const date = datePicker.value, p = scalpPrevious(date), syms = appData.settings.symbol || [];
    let sym = symbol !== undefined ? symbol : (p && p.symbol) || '';
    if (sym && !syms.includes(sym)) sym = '';
    if (!sym && syms.length === 1) sym = syms[0];
    scalpQ = { id: crypto.randomUUID(), date, number: scalpNumber(date), symbol: sym, direction: '', setup: '', setupCategory: '', result: '',
        rules: null, broken: new Set(), from: from !== undefined ? from : (p && sym && p.symbol === sym ? p.number : null), shots: [] };
}
function scalpQuickMissing() {
    const q = scalpQ, s = appData.settings, miss = [];
    if ((s.symbol || []).length && !q.symbol) miss.push('Symbol');
    if ((s.direction || []).length && !q.direction) miss.push('Direction');
    if (scalpSetups().length && !q.setup) miss.push('Setup');
    if (!q.result) miss.push('Result');
    return miss;
}
function scalpCaptureState() {
    const supported = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
    const connected = !!(activeMediaStream && activeMediaStream.active);
    return { supported, connected };
}
function scalpQuickShotHtml() {
    const q = scalpQ, c = scalpCaptureState();
    // Several screenshots per trade (shots.js): C adds one more. Every thumbnail: click = enlarge, × = remove that one.
    const n = q.shots.length;
    if (n) {
        const zoom = typeof SHOTS_I !== 'undefined' ? SHOTS_I.expand : '';
        const thumbs = q.shots.map((s, i) => `<span class="scalp-q-thumb"><button type="button" class="scalp-q-thumb-img" data-scalp-shot-view="${i}" aria-label="Enlarge screenshot ${n - i}${i === 0 ? ' (latest)' : ''}" title="Enlarge"><img class="scalp-q-shot-img" src="${s.url}" alt=""><span class="scalp-q-thumb-zoom" aria-hidden="true">${zoom}</span></button><button type="button" class="scalp-q-thumb-x" data-scalp-shot-remove="${i}" aria-label="Remove screenshot ${n - i}" title="Remove">&times;</button></span>`).join('');
        const full = n >= (typeof SHOTS_MAX !== 'undefined' ? SHOTS_MAX : 10);
        return `<div class="scalp-q-shot has-shot"><span class="scalp-q-thumbs${n > 3 ? ' is-many' : ''}" role="group" aria-label="Screenshots">${thumbs}</span><span><strong>${n === 1 ? 'Screenshot added' : `${n} screenshots`}</strong></span>${c.supported && !full ? `<button type="button" class="btn-secondary btn-sm" data-scalp-capture>Add another ${scalpKbd('C')}</button>` : ''}</div>`;
    }
    const btn = c.connected ? `<button type="button" class="btn-primary btn-sm scalp-q-capture" data-scalp-capture>Auto-Capture ${scalpKbd('C', true)}</button>`
        : c.supported ? `<button type="button" class="btn-secondary btn-sm scalp-q-capture" data-scalp-capture>Connect window ${scalpKbd('C')}</button>` : '';
    return `<div class="scalp-q-shot">${SCALP_ICONS.img}<span>Screenshot <span class="scalp-q-note">optional</span></span>${btn}<span class="scalp-q-or">${btn ? 'or paste' : 'Paste'} ${scalpKbd(scalpCtrl())} ${scalpKbd('V')}</span></div>`;
}
function scalpQuickRender() {
    const box = document.getElementById('scalp-q-dialog'); if (!box || !scalpQ) return;
    const q = scalpQ, S = appData.settings;
    const chip = (field, v, label, extra = '') => `<button type="button" class="scalp-q-chip${q[field] === v ? ' is-on' : ''}" data-scalp-q="${field}" data-v="${escapeHTML(v)}" aria-pressed="${q[field] === v}">${label !== undefined ? label : escapeHTML(v)}${extra}</button>`;
    const setups = scalpSetups();
    const dirs = S.direction || [];
    const dirKey = v => v === 'Long' ? scalpKbd('↑') : v === 'Short' ? scalpKbd('↓') : '';
    const rulesOn = scalpRulesOn() && q.setup && typeof rulesForSetup === 'function';
    const rlist = rulesOn ? rulesForSetup(q.setup) : [];
    const warn = scalpWarning(q.date);
    box.querySelector('.scalp-q-sub').textContent = `Trade ${q.number} · ${parseLocalDate(q.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
    box.querySelector('.scalp-q-body').innerHTML = `
        ${warn ? `<div class="scalp-warn" role="status">${SCALP_ICONS.warn}<span>${warn}</span></div>` : ''}
        ${(S.symbol || []).length ? `<div class="scalp-q-row"><span class="scalp-q-label">Symbol</span><div class="scalp-q-chips" role="group" aria-label="Symbol">${S.symbol.map(v => chip('symbol', v)).join('')}</div>${q.from && q.symbol ? `<span class="scalp-q-note">From trade ${escapeHTML(String(q.from))}</span>` : ''}</div>` : ''}
        ${dirs.length ? `<div class="scalp-q-row"><span class="scalp-q-label">Direction</span><div class="scalp-q-chips is-big" role="group" aria-label="Direction">${dirs.map(v => chip('direction', v, undefined, dirKey(v))).join('')}</div></div>` : ''}
        ${setups.length ? `<div class="scalp-q-row"><span class="scalp-q-label">Setup</span><div class="scalp-q-chips" role="group" aria-label="Setup">${setups.map((v, i) => chip('setup', v, undefined, i < 9 ? scalpKbd(String(i + 1)) : '')).join('')}</div></div>` : ''}
        <div class="scalp-q-row"><span class="scalp-q-label">Result</span><div class="scalp-q-chips is-big" role="group" aria-label="Result">
            ${chip('result', 'WIN', 'Win', scalpKbd('W'))}${chip('result', 'LOST', 'Loss', scalpKbd('L'))}${chip('result', 'B/E', 'Break-even', scalpKbd('B'))}</div></div>
        ${rulesOn && rlist.length ? `<div class="scalp-q-row"><span class="scalp-q-label">Rules</span><div class="scalp-q-chips" role="group" aria-label="Rules">
            <button type="button" class="scalp-q-chip${q.rules === 'ok' ? ' is-on is-ok' : ''}" data-scalp-rules="ok" aria-pressed="${q.rules === 'ok'}">All followed${scalpKbd('A')}</button>
            <button type="button" class="scalp-q-chip${q.rules === 'broken' ? ' is-on is-broken' : ''}" data-scalp-rules="broken" aria-pressed="${q.rules === 'broken'}">Broke a rule</button></div><span class="scalp-q-note">optional</span></div>
            ${q.rules === 'broken' ? `<div class="scalp-q-broken" role="group" aria-label="Which rule">${rlist.map(r => `<button type="button" class="scalp-q-chip is-small${q.broken.has(r.id) ? ' is-on is-broken' : ''}" data-scalp-broke="${escapeHTML(r.id)}" aria-pressed="${q.broken.has(r.id)}">${escapeHTML(r.key)}</button>`).join('')}</div>` : ''}` : ''}
        ${scalpQuickShotHtml()}`;
    const miss = scalpQuickMissing();
    box.querySelectorAll('[data-scalp-save]').forEach(b => { b.disabled = miss.length > 0; });
    box.querySelector('.scalp-q-hint').textContent = miss.length ? `Still needed: ${miss.join(', ')}` : 'Ready · Enter saves, then the next trade';
    // A re-render must not drop the keys. Also when the focused button just got disabled: after Save & next
    // clicked with the mouse, the browser would move the focus to the page and C, 1–9, W / L / B, Enter
    // (and the Stream Deck keys that send them) would no longer reach the Quick trade (2026-11-20).
    const fx = document.activeElement;
    if (!box.contains(fx) || fx.disabled) box.focus({ preventScroll: true });
}
// 1-9 by key position (Digit / Numpad), so AZERTY keyboards work too (they give & é " … without Shift)
function scalpDigitKey(e) {
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
    if (m) return Number(m[1]);
    return /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
}

function scalpQuickOpen() {
    if (!scalpModeOn() || document.getElementById('app-dialog') || tradeModal.classList.contains('active')) return;
    if (!dirHandle || !fileConnected) return;
    scalpQuickInit();
    const ov = document.createElement('div'); ov.id = 'app-dialog'; ov.className = 'app-dialog-overlay';
    ov.innerHTML = `<div class="app-dialog scalp-q-dialog" id="scalp-q-dialog" role="dialog" aria-modal="true" aria-labelledby="scalp-q-title" tabindex="-1">
        <button type="button" class="rules-code-close" data-scalp-close aria-label="Close">&times;</button>
        <div class="scalp-q-head"><span class="scalp-q-icon">${SCALP_ICONS.bolt}</span><div><h2 id="scalp-q-title">Quick trade</h2><span class="scalp-q-sub"></span></div></div>
        <div class="scalp-q-body"></div>
        <div class="scalp-q-foot">
            <button type="button" class="btn-primary" data-scalp-save="next" title="Save &amp; next (Enter or ${scalpAltKey()} S)">Save &amp; next ${scalpKbd('Enter', true)}</button>
            <button type="button" class="btn-secondary" data-scalp-save="close" title="Save &amp; close (Shift Enter or ${scalpAltKey()} Shift S)">Save &amp; close</button>
            <span class="scalp-q-hint help-text" aria-live="polite"></span>
            <button type="button" class="scalp-q-link" data-scalp-full>Full form</button>
        </div></div>`;
    document.body.appendChild(ov);
    const box = ov.querySelector('.scalp-q-dialog');
    let release = null;
    const close = () => { if (scalpQ) scalpQ.shots.forEach(s => URL.revokeObjectURL(s.url)); scalpQ = null; ov.remove(); if (release) release(); };
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    ov.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b || !scalpQ) return;
        const q = scalpQ;
        if (b.dataset.scalpClose !== undefined) return close();
        if (b.dataset.scalpQ) {
            const f = b.dataset.scalpQ, v = b.dataset.v;
            q[f] = q[f] === v && f !== 'symbol' ? '' : v;
            if (f === 'symbol') q.from = null;
            if (f === 'setup') { q.setupCategory = typeof tfFindSetupCategory === 'function' ? tfFindSetupCategory(q.setup) : ''; q.rules = null; q.broken.clear(); }
            return scalpQuickRender();
        }
        if (b.dataset.scalpRules) { q.rules = q.rules === b.dataset.scalpRules ? null : b.dataset.scalpRules; if (q.rules !== 'broken') q.broken.clear(); return scalpQuickRender(); }
        if (b.dataset.scalpBroke) { q.broken.has(b.dataset.scalpBroke) ? q.broken.delete(b.dataset.scalpBroke) : q.broken.add(b.dataset.scalpBroke); return scalpQuickRender(); }
        if (b.dataset.scalpCapture !== undefined) return scalpQuickCapture();
        if (b.dataset.scalpShotRemove !== undefined) return scalpQuickRemoveShot(Number(b.dataset.scalpShotRemove));
        if (b.dataset.scalpShotView !== undefined) return scalpQuickViewShot(Number(b.dataset.scalpShotView));
        if (b.dataset.scalpSave) return scalpQuickSave(b.dataset.scalpSave === 'close', close);
        if (b.dataset.scalpFull !== undefined) return scalpQuickFull(close);
    });
    box.addEventListener('keydown', e => {
        if (!scalpQ) return;
        const k = e.key, q = scalpQ;
        // Alt S = save & next, Alt Shift S = save & close (same as Enter / Shift Enter)
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyS') {
            e.preventDefault();
            if (e.repeat) return;
            if (!scalpQuickMissing().length) scalpQuickSave(e.shiftKey, close);
            else showToast(`Still needed: ${scalpQuickMissing().join(', ')}`, 'error');
            return;
        }
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (k === 'c' || k === 'C') { e.preventDefault(); scalpQuickCapture(); return; } // C = Auto-Capture (or only connect the window, the first time)
        const set = (f, v) => { e.preventDefault(); q[f] = v; scalpQuickRender(); };
        const dirs = appData.settings.direction || [];
        if (k === 'ArrowUp' && dirs.includes('Long')) return set('direction', 'Long');
        if (k === 'ArrowDown' && dirs.includes('Short')) return set('direction', 'Short');
        const digit = scalpDigitKey(e);
        if (digit) {
            const v = scalpSetups()[digit - 1];
            if (v) { e.preventDefault(); q.setup = v; q.setupCategory = typeof tfFindSetupCategory === 'function' ? tfFindSetupCategory(v) : ''; q.rules = null; q.broken.clear(); scalpQuickRender(); }
            return;
        }
        if (k === 'w' || k === 'W') return set('result', 'WIN');
        if (k === 'l' || k === 'L') return set('result', 'LOST');
        if (k === 'b' || k === 'B') return set('result', 'B/E');
        if ((k === 'a' || k === 'A') && scalpRulesOn() && q.setup) { e.preventDefault(); q.rules = 'ok'; q.broken.clear(); return scalpQuickRender(); }
        if (k === 'Enter' && !e.isComposing) {
            const onButton = e.target.closest && e.target.closest('button');
            if (!scalpQuickMissing().length) { e.preventDefault(); scalpQuickSave(e.shiftKey, close); }
            else if (!onButton) { e.preventDefault(); showToast(`Still needed: ${scalpQuickMissing().join(', ')}`, 'error'); }
        }
    });
    box.addEventListener('paste', e => {
        const items = [...((e.clipboardData && e.clipboardData.items) || [])];
        const it = items.find(i => i.kind === 'file' && i.type && i.type.startsWith('image/'));
        if (it) { e.preventDefault(); scalpQuickSetShot(it.getAsFile()); }
    });
    release = appDialogTrap(box, { onEscape: close, initialFocus: box });
    scalpQuickRender();
}
// Quick trade screenshots: enlarge one (the viewer opens over the popup, ← → for the others), remove one
function scalpQuickViewShot(i) {
    if (!scalpQ || !scalpQ.shots[i]) return;
    const urls = scalpQ.shots.map(s => s.url);
    const label = [scalpQ.number ? `Trade ${scalpQ.number}` : '', scalpQ.symbol].filter(Boolean).join(' · ');
    if (typeof shotsViewer === 'function') shotsViewer(urls, i, label, false);
    else openImageViewer(urls[i]);
    imageViewerModal.classList.add('is-over-dialog'); // shots.js removes it when the viewer closes
}
function scalpQuickRemoveShot(i) {
    if (!scalpQ || !scalpQ.shots[i]) return;
    const [s] = scalpQ.shots.splice(i, 1);
    if (s) URL.revokeObjectURL(s.url);
    scalpQuickRender();
    // Focus stays in the row: the × of the next one (or the one before), else Add another, else the popup
    const box = document.getElementById('scalp-q-dialog'); if (!box) return;
    const xs = box.querySelectorAll('[data-scalp-shot-remove]');
    const next = xs[Math.min(i, xs.length - 1)] || box.querySelector('.scalp-q-shot [data-scalp-capture]') || box;
    try { next.focus({ preventScroll: true }); } catch (e) {}
}
async function scalpQuickSetShot(fileOrBlob) {
    if (!scalpQ || !fileOrBlob) return;
    try {
        const blob = await compressImage(fileOrBlob);
        if (!scalpQ || !blob) return;
        const max = typeof SHOTS_MAX !== 'undefined' ? SHOTS_MAX : 10;
        if (scalpQ.shots.length >= max) { showToast(`A trade holds up to ${max} screenshots. Remove one to add another.`, 'error'); return false; }
        scalpQ.shots.unshift({ blob, url: URL.createObjectURL(blob) }); // newest first (shots.js)
        scalpQuickRender();
        return true;
    } catch (e) { console.error(e); showToast('Could not read that image', 'error'); }
}
let scalpCapturing = false;
async function scalpQuickCapture() {
    if (!scalpQ || scalpCapturing) return;
    const c = scalpCaptureState(); if (!c.supported) return;
    scalpCapturing = true;
    try {
        // Not connected yet: only connect. The first screenshot is taken when the trader asks for it (C or Auto-Capture),
        // so there is no unwanted picture of the moment of connecting to remove afterwards.
        if (!c.connected) {
            await connectScreenshotWindow();
            if (!scalpQ) return;
            scalpQuickRender();
            const box = document.getElementById('scalp-q-dialog'), cap = box && box.querySelector('[data-scalp-capture]');
            if (cap) try { cap.focus({ preventScroll: true }); } catch (e) { /* the keys still work on the popup */ }
            return;
        }
        const canvas = await captureConnectedWindow();
        const blob = await new Promise(r => canvas.toBlob(r, 'image/webp', 0.9));
        if (!blob) throw new Error('Could not create the image');
        const added = await scalpQuickSetShot(blob);
        if (scalpQ && added) showToast(scalpQ.shots.length > 1 ? `Screenshot ${scalpQ.shots.length} captured!` : 'Screenshot captured!', 'success');
    } catch (e) {
        console.error('Auto-Capture failed:', e);
        showToast(`Capture failed: ${e.message}`, 'error');
    } finally { scalpCapturing = false; }
}
async function scalpQuickSave(andClose, close) {
    const q = scalpQ;
    if (!q || q.saving || scalpQuickMissing().length) return;
    q.saving = true;
    const names = [];
    let failed = 0;
    const shots = q.shots.slice().reverse(); // on disk oldest first, the latest last
    for (let k = 0; k < shots.length; k++) {
        const name = `trade_${q.id}_${Date.now()}${k ? `_${k}` : ''}.webp`;
        try { await saveImageToDir(shots[k].blob, name); names.push(name); } catch (e) { console.error(e); failed++; }
    }
    if (failed) showToast(failed === q.shots.length && failed === 1 ? 'The screenshot could not be saved; the trade is saved without it.' : `${failed} screenshot${failed === 1 ? '' : 's'} could not be saved; the trade is saved without ${failed === 1 ? 'it' : 'them'}.`, 'error');
    const screenshot = names.length ? names[names.length - 1] : null;
    const t = { id: q.id, date: q.date, number: String(q.number), result: q.result, symbol: q.symbol, locations: [], marketCondition: '', setup: q.setup, setupCategory: q.setup ? (q.setupCategory || (typeof tfFindSetupCategory === 'function' ? tfFindSetupCategory(q.setup) : '')) : '',
        direction: q.direction, evidences: [], invalidations: [], target: '', targetSub1: '', targetSub2: '', psychology: [], notes: '', screenshot, quick: true };
    if (names.length > 1) t.screenshots = names;
    if (q.rules && scalpRulesOn() && typeof rulesForSetup === 'function') {
        t.ruleChecks = rulesForSetup(q.setup).map(r => ({ id: r.id, phase: r.phase, key: r.key, detail: r.detail, ok: q.rules === 'ok' ? true : !q.broken.has(r.id) }));
    }
    appData.trades.push(t);
    await renderDashboard();
    autoSave();
    showToast(`Trade ${t.number} saved · ${SCALP_RESULT_LABEL[t.result]}`, 'success');
    if (andClose || !scalpQ) return close();
    // Next trade: only the symbol stays
    q.shots.forEach(s => URL.revokeObjectURL(s.url));
    scalpQuickInit(t.symbol, t.number);
    scalpQuickRender();
}
async function scalpQuickFull(close) {
    const q = scalpQ; if (!q) return;
    const keep = { symbol: q.symbol, direction: q.direction, setup: q.setup, setupCategory: q.setupCategory, result: q.result }, blobs = q.shots.map(s => s.blob).reverse(); // oldest first: the form puts each new one in front
    close();
    await openTradeModal(null);
    if (tfState) {
        Object.keys(keep).forEach(k => { if (keep[k]) tfState[k] = keep[k]; });
        tfRenderAll(); tfUpdateSaveState();
    }
    for (const blob of blobs) await handleImageFile(new File([blob], `quick_${Date.now()}.webp`, { type: 'image/webp' }));
}

// ---------- Settings › Journal (top): Show max losses per day message ----------
function scalpSettingsEl() {
    const el = document.createElement('div');
    el.className = 'setting-category-card scalp-limits';
    const cur = scalpLimits().maxLosses;
    const opts = [[0, 'Off'], [2, '2'], [3, '3'], [4, '4'], [5, '5']];
    el.innerHTML = `<h2 class="setting-cat-title">Show max losses per day message</h2>
        <div class="scalp-limit-row"><div><strong>Losses per day</strong><span class="help-text">When you reach it, the day bar, Add Trade and Quick trade show a calm message. It never stops you from logging. Works in Normal and Scalp mode.</span></div>
        <div class="cc-seg" role="group" aria-label="Max losses per day">${opts.map(([v, t]) => `<button type="button" class="cc-seg-btn${cur === v ? ' is-selected' : ''}" data-scalp-limit="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div></div>`;
    el.querySelectorAll('[data-scalp-limit]').forEach(b => b.addEventListener('click', () => {
        const v = Number(b.dataset.scalpLimit);
        if (v) appData.settings.limits = { ...(appData.settings.limits || {}), maxLosses: v };
        else if (appData.settings.limits) { delete appData.settings.limits.maxLosses; if (!Object.keys(appData.settings.limits).length) delete appData.settings.limits; }
        autoSave(); renderSettingsUI();
    }));
    return el;
}

// ---------- C: Auto-Capture in Add Trade (app.js) ----------
function scalpCaptureShortcut() {
    if (!scalpFeatureOn) return false;
    const cap = document.getElementById('btn-auto-screenshot'), con = document.getElementById('btn-connect-window');
    if (cap && cap.style.display !== 'none') { cap.click(); return true; }
    if (con && con.style.display !== 'none') { con.click(); return true; }
    return false;
}

// ---------- start ----------
document.addEventListener('DOMContentLoaded', () => {
    if (!scalpFeatureOn) return;
    document.documentElement.classList.add('scalp-feature');
    scalpSidebarEl();
    scalpApply();
});
