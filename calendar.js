// --- Economic calendar ---
// The big US releases that move NQ and ES (FOMC rate decision, CPI, NFP, PCE, GDP) and the days CME closes
// NQ / ES or closes them early. Shown as labels in the week strip (hover = tooltip), as a banner for the chosen
// day on the dashboard, and on the page "Economic calendar" (sidebar, under My Stats).
// Data: api.vwsjournal.com/calendar (our Worker fetches the official sources every night: Federal Reserve, BLS,
// BEA, CME). The app asks at most once a day and sends nothing from the journal. When that fails, the last
// answer (localStorage) or the built-in list below is used, so the calendar always shows something.
// Stored per browser only: localStorage 'vws-calendar-data' (last answer) and 'vws-calendar-dashboard' ('off' hides
// the week labels and the banner). Nothing in the journal.
// Switch: FEATURES.calendar (globals.js); test per browser with ?calendar=on / ?calendar=off.

const CAL_FEATURE_KEY = 'vws-calendar-feature';
const calFeatureOn = (() => {
    let override = null;
    try {
        const params = new URLSearchParams(window.location.search);
        const asked = (params.get('calendar') || '').toLowerCase();
        if (asked === 'on' || asked === 'off') {
            localStorage.setItem(CAL_FEATURE_KEY, asked);
            params.delete('calendar');
            const rest = params.toString();
            history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
        }
        override = localStorage.getItem(CAL_FEATURE_KEY);
    } catch (e) { /* storage blocked: use the default */ }
    if (override === 'on') return true;
    if (override === 'off') return false;
    return !!(FEATURES.calendar && FEATURES.calendar.on);
})();

const CAL_API = 'https://api.vwsjournal.com/calendar';
const CAL_CACHE_KEY = 'vws-calendar-data';
const CAL_DASH_KEY = 'vws-calendar-dashboard';
const CAL_REFRESH_HOURS = 20;          // ask the Worker again after this many hours
const CAL_NY = 'America/New_York';

// Built-in list (official schedules, checked 22 Dec 2026): [kind, New York date, New York time, detail, reopen].
// Used until the first answer from the Worker, and when it cannot be reached. Update once a year.
const CAL_BUILTIN_UPDATED = '2026-12-22';
const CAL_BUILTIN = [
    ["nfp", "2026-12-04", "08:30", "November"],
    ["fomc", "2026-12-09", "14:00", "With projections"],
    ["cpi", "2026-12-10", "08:30", "November"],
    ["gdp", "2026-12-23", "08:30", "Q3 2026, third estimate"],
    ["pce", "2026-12-23", "08:30", "November"],
    ["early", "2026-12-24", "13:15", "Christmas Eve", "2026-12-27 18:00"],
    ["closed", "2026-12-25", "", "Christmas Day", "2026-12-27 18:00"],
    ["closed", "2027-01-01", "", "New Year's Day", "2027-01-03 18:00"],
    ["nfp", "2027-01-08", "08:30", "December"],
    ["cpi", "2027-01-13", "08:30", "December"],
    ["early", "2027-01-18", "13:00", "Martin Luther King Jr. Day", "2027-01-18 18:00"],
    ["fomc", "2027-01-27", "14:00", ""],
    ["gdp", "2027-01-28", "08:30", "Q4 2026, first estimate"],
    ["pce", "2027-01-28", "08:30", "December"],
    ["nfp", "2027-02-05", "08:30", "January"],
    ["cpi", "2027-02-11", "08:30", "January"],
    ["early", "2027-02-15", "13:00", "Presidents", ", "],
    ["gdp", "2027-02-25", "08:30", "Q4 2026, second estimate"],
    ["pce", "2027-02-25", "08:30", "January"],
    ["nfp", "2027-03-05", "08:30", "February"],
    ["cpi", "2027-03-10", "08:30", "February"],
    ["fomc", "2027-03-17", "14:00", "With projections"],
    ["closed", "2027-03-26", "", "Good Friday", "2027-03-28 18:00"],
    ["gdp", "2027-03-31", "08:30", "Q4 2026, third estimate"],
    ["pce", "2027-03-31", "08:30", "February"],
    ["nfp", "2027-04-02", "08:30", "March"],
    ["cpi", "2027-04-13", "08:30", "March"],
    ["fomc", "2027-04-28", "14:00", ""],
    ["gdp", "2027-04-29", "08:30", "Q1 2027, first estimate"],
    ["pce", "2027-04-29", "08:30", "March"],
    ["nfp", "2027-05-07", "08:30", "April"],
    ["cpi", "2027-05-12", "08:30", "April"],
    ["gdp", "2027-05-27", "08:30", "Q1 2027, second estimate"],
    ["pce", "2027-05-27", "08:30", "April"],
    ["early", "2027-05-31", "13:00", "Memorial Day", "2027-05-31 18:00"],
    ["nfp", "2027-06-04", "08:30", "May"],
    ["fomc", "2027-06-09", "14:00", "With projections"],
    ["cpi", "2027-06-10", "08:30", "May"],
    ["early", "2027-06-18", "13:00", "Juneteenth", "2027-06-20 18:00"],
    ["gdp", "2027-06-25", "08:30", "Q1 2027, third estimate"],
    ["pce", "2027-06-25", "08:30", "May"],
    ["nfp", "2027-07-02", "08:30", "June"],
    ["early", "2027-07-05", "13:00", "Independence Day", "2027-07-05 18:00"],
    ["cpi", "2027-07-14", "08:30", "June"],
    ["fomc", "2027-07-28", "14:00", ""],
    ["gdp", "2027-07-29", "08:30", "Q2 2027, first estimate"],
    ["pce", "2027-07-29", "08:30", "June"],
    ["nfp", "2027-08-06", "08:30", "July"],
    ["cpi", "2027-08-11", "08:30", "July"],
    ["gdp", "2027-08-25", "08:30", "Q2 2027, second estimate"],
    ["pce", "2027-08-25", "08:30", "July"],
    ["nfp", "2027-09-03", "08:30", "August"],
    ["early", "2027-09-06", "13:00", "Labor Day", "2027-09-06 18:00"],
    ["cpi", "2027-09-14", "08:30", "August"],
    ["fomc", "2027-09-15", "14:00", "With projections"],
    ["gdp", "2027-09-30", "08:30", "Q2 2027, third estimate"],
    ["pce", "2027-09-30", "08:30", "August"],
    ["nfp", "2027-10-08", "08:30", "September"],
    ["cpi", "2027-10-14", "08:30", "September"],
    ["gdp", "2027-10-28", "08:30", "Q3 2027, first estimate"],
    ["pce", "2027-10-28", "08:30", "September"],
    ["nfp", "2027-11-05", "08:30", "October"],
    ["cpi", "2027-11-10", "08:30", "October"],
    ["fomc", "2027-11-17", "14:00", "With projections"],
    ["gdp", "2027-11-24", "08:30", "Q3 2027, second estimate"],
    ["pce", "2027-11-24", "08:30", "October"],
    ["early", "2027-11-25", "13:00", "Thanksgiving", "2027-11-25 18:00"],
    ["early", "2027-11-26", "13:15", "Day after Thanksgiving", "2027-11-28 18:00"],
    ["nfp", "2027-12-03", "08:30", "November"],
    ["cpi", "2027-12-10", "08:30", "November"],
    ["gdp", "2027-12-22", "08:30", "Q3 2027, third estimate"],
    ["pce", "2027-12-22", "08:30", "November"],
    ["closed", "2027-12-24", "", "Christmas Day", "2027-12-26 18:00"]
];

const CAL_ICON = {
    nav: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>',
    news: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>',
    clockBig: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
};

// ---------- data ----------
let calItems = [];          // normalised events (see calEvent)
let calInfo = { from: 'builtin', updated: CAL_BUILTIN_UPDATED, sources: null };

const calEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calYmd = d => d.toLocaleDateString('en-CA');

// New York wall time → the real moment (handles the daylight saving switches of both places)
function calNyToDate(date, hhmm) {
    const [y, m, d] = date.split('-').map(Number), [h, mi] = (hhmm || '12:00').split(':').map(Number);
    const want = Date.UTC(y, m - 1, d, h, mi);
    let t = want;
    for (let k = 0; k < 2; k++) {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: CAL_NY, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
        t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    }
    return new Date(t);
}
const calLocalTime = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function calDayLabel(ymd, opt) { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', opt || { weekday: 'short', day: 'numeric', month: 'short' }); }

// "2026-12-27 18:00" (New York) → "Sunday 27 Dec, 00:00 (18:00 NY)" in the user's own time
function calReopenText(reopen) {
    const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(reopen || '');
    if (!m) return '';
    const at = calNyToDate(m[1], m[2]);
    return `${at.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}, ${calLocalTime(at)} (${m[2]} NY)`;
}

// One item from the Worker or the built-in list → what the screens show
function calEvent(it) {
    const kind = it.kind, ref = it.ref || '', ny = it.ny || '';
    const e = { id: it.id || `${kind}-${it.date}`, kind, date: it.date, et: ny, hours: kind === 'early' || kind === 'closed', reopen: it.reopen || '', unsure: !!it.unsure };
    if (kind === 'fomc') Object.assign(e, { short: 'FOMC', name: 'FOMC rate decision', detail: `${/projection/i.test(ref) ? 'With projections · press conference' : 'Press conference'} 14:30 NY${e.unsure ? ' · date not confirmed yet' : ''}` });
    else if (kind === 'cpi') Object.assign(e, { short: 'CPI', name: 'Consumer price index (CPI)', detail: ref });
    else if (kind === 'nfp') Object.assign(e, { short: 'NFP', name: 'Employment situation (NFP)', detail: ref });
    else if (kind === 'pce') Object.assign(e, { short: 'PCE', name: 'PCE price index', detail: `${ref ? ref + ' · ' : ''}with personal income and spending` });
    else if (kind === 'gdp') { const m = /^(Q\d \d{4}), (\w+) estimate$/.exec(ref); Object.assign(e, { short: 'GDP', name: m ? `GDP, ${m[2]} estimate` : 'GDP', detail: m ? m[1] : ref }); }
    else if (kind === 'early') Object.assign(e, { short: 'Early', name: 'Early close', detail: `${ref ? ref + ' · ' : ''}NQ and ES stop trading${e.reopen ? ', reopen ' + calReopenText(e.reopen) : ''}` });
    else if (kind === 'closed') Object.assign(e, { short: 'Closed', name: 'Market closed', detail: `${ref ? ref + ' · ' : ''}${e.reopen ? 'reopens ' + calReopenText(e.reopen) : 'closed all day'}` });
    else return null;
    e.at = ny ? calNyToDate(it.date, ny) : null;
    e.localDate = e.at ? calYmd(e.at) : it.date;
    return e;
}

function calBuiltinItems() {
    return CAL_BUILTIN.map(([kind, date, ny, ref, reopen]) => ({ kind, date, ny, ref, reopen }));
}

// Worker answer (if any) first; the built-in list fills the days before it (the Worker only keeps two weeks back)
function calUse(answer) {
    let items = calBuiltinItems();
    calInfo = { from: 'builtin', updated: CAL_BUILTIN_UPDATED, sources: null };
    if (answer && answer.version === 1 && Array.isArray(answer.items) && answer.items.length >= 5) {
        const first = answer.items.reduce((m, i) => (i.date < m ? i.date : m), '9999');
        items = [...items.filter(i => i.date < first), ...answer.items];
        calInfo = { from: 'online', updated: answer.updated, sources: answer.sources || null };
    }
    calItems = items.map(calEvent).filter(Boolean).sort((a, b) => (a.localDate + (a.et ? calLocalTime(a.at) : '00:00')).localeCompare(b.localDate + (b.et ? calLocalTime(b.at) : '00:00')) || (a.hours === b.hours ? 0 : a.hours ? -1 : 1));
}

function calReadCache() {
    try { return JSON.parse(localStorage.getItem(CAL_CACHE_KEY) || 'null'); } catch (e) { return null; }
}

let calFetching = false;
async function calFetch(force) {
    if (!calFeatureOn || calFetching) return;
    const cache = calReadCache();
    if (!force && cache && Date.now() - cache.fetched < CAL_REFRESH_HOURS * 3600000) return;
    calFetching = true;
    try {
        const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 10000);
        const res = await fetch(CAL_API, { cache: 'no-cache', signal: ctrl.signal, credentials: 'omit' });
        clearTimeout(timer);
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        if (!data || data.version !== 1 || !Array.isArray(data.items)) throw new Error('format');
        try { localStorage.setItem(CAL_CACHE_KEY, JSON.stringify({ fetched: Date.now(), data })); } catch (e) { /* full: keep in memory */ }
        calUse(data);
        calRefreshScreens();
    } catch (e) {
        // Offline or the service is down: keep what we have; try again on the next load or tomorrow
        if (cache) { try { localStorage.setItem(CAL_CACHE_KEY, JSON.stringify({ ...cache, fetched: Date.now() - (CAL_REFRESH_HOURS - 2) * 3600000 })); } catch (e2) { /* ignore */ } }
    } finally { calFetching = false; }
}

const calOnDashboard = () => { try { return localStorage.getItem(CAL_DASH_KEY) !== 'off'; } catch (e) { return true; } };
const calOn = ymd => calItems.filter(e => e.localDate === ymd);

function calUntil(e) {
    const ms = e.at - Date.now();
    if (!e.at || ms <= 0) return '';
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    if (h >= 24) { const d = Math.round(h / 24); return `in ${d} ${d === 1 ? 'day' : 'days'}`; }
    return h ? `in ${h} h ${m} min` : m ? `in ${m} min` : 'in less than a minute';
}
const calTimeCell = e => `<span class="ev-time">${e.et ? calLocalTime(e.at) : 'All day'}${e.et ? `<small>${calEsc(e.et)} NY</small>` : ''}</span>`;

// ---------- week strip: labels and tooltip ----------
function calMarkWeek() {
    calTipHide();
    if (!calFeatureOn) return;
    const cells = [...document.querySelectorAll('#cal-days-container > .cal-day')];
    cells.forEach((cell, i) => {
        cell.querySelectorAll('.ev-mark').forEach(x => x.remove());
        cell.onmouseenter = cell.onmouseleave = null;
        if (!calOnDashboard()) return;
        const d = new Date(currentWeekStartDate); d.setDate(d.getDate() + i);
        const ymd = calYmd(d), evs = calOn(ymd);
        if (!evs.length) return;
        const mark = document.createElement('span');
        mark.className = 'ev-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.innerHTML = evs.slice(0, 2).map(e => `<span class="ev-chip${e.hours ? ' is-hours' : ''}">${calEsc(e.short)}</span>`).join('') + (evs.length > 2 ? `<span class="ev-chip">+${evs.length - 2}</span>` : '');
        cell.appendChild(mark);
        cell.setAttribute('aria-label', `${calDayLabel(ymd, { weekday: 'long', day: 'numeric', month: 'long' })}. ${evs.map(e => `${e.name} ${e.et ? calLocalTime(e.at) : 'all day'}`).join(', ')}`);
        cell.onmouseenter = () => calTipShow(cell, ymd);
        cell.onmouseleave = calTipHide;
    });
}

let calTip = null;
function calTipShow(cell, ymd) {
    calTipHide();
    const evs = calOn(ymd);
    if (!evs.length) return;
    calTip = document.createElement('div');
    calTip.className = 'ev-tip';
    calTip.setAttribute('role', 'tooltip');
    calTip.innerHTML = `<h4>${calDayLabel(ymd, { weekday: 'long', day: 'numeric', month: 'long' })}</h4>${evs.map(e => `<div class="ev-tip-row">${calTimeCell(e)}<span class="ev-name">${calEsc(e.name)}<small>${calEsc(e.detail)}</small></span></div>`).join('')}<div class="ev-tip-foot">Your time · NY = New York time. Click the day for details.</div>`;
    document.body.appendChild(calTip);
    const r = cell.getBoundingClientRect(), w = calTip.offsetWidth;
    calTip.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    calTip.style.top = (r.bottom + 8) + 'px';
}
function calTipHide() { if (calTip) { calTip.remove(); calTip = null; } }

// ---------- banner for the chosen day ----------
// The banner keeps it short: the month or quarter, not the press conference or "with personal income …"
const calShortDetail = e => (e.kind === 'fomc' ? '' : String(e.detail || '').replace(/ ?·? ?with personal income and spending$/, '').trim());
function calNotice() {
    const old = document.getElementById('ev-notice');
    if (old) old.remove();
    if (!calFeatureOn || !calOnDashboard() || typeof datePicker === 'undefined') return;
    const ymd = datePicker.value, evs = calOn(ymd);
    if (!evs.length) return;
    const today = calYmd(new Date()), past = ymd < today, isToday = ymd === today;
    const news = evs.filter(e => !e.hours), hours = evs.filter(e => e.hours);
    const when = isToday ? 'today' : past ? 'on this day' : `on ${calDayLabel(ymd, { weekday: 'long', day: 'numeric', month: 'short' })}`;
    const closed = hours.find(e => e.kind === 'closed');
    const head = news.length ? `Big news ${when}`
        : closed ? (isToday ? 'Market closed today' : past ? 'Market closed on this day' : `Market closed ${when}`)
        : (isToday ? 'Market closes early today' : past ? 'Early close on this day' : `Early close ${when}`);
    // Releases at the same time share one line
    const groups = [];
    news.forEach(e => { const g = groups.find(x => x[0].et === e.et); if (g) g.push(e); else groups.push([e]); });
    const hoursRows = hours.map(e => `<span class="ev-notice-item">${calTimeCell(e)}<span><b>${calEsc(e.name)}</b> · ${calEsc(e.detail)}</span>${isToday && e.et && calUntil(e) ? `<span class="ev-count">${calUntil(e)}</span>` : ''}</span>`).join('');
    const newsRows = groups.map(g => {
        const left = isToday && g[0].et ? calUntil(g[0]) : '';
        const names = g.map(e => `<b>${calEsc(e.short)}</b> · ${calEsc(e.name.replace(/ \(.*\)$/, '').replace(new RegExp('^' + e.short + '[ ,]+'), '').replace(/^./, c => c.toUpperCase()))}${calShortDetail(e) ? ` <i>${calEsc(calShortDetail(e))}</i>` : ''}`).join('<span class="ev-and">and</span>');
        return `<span class="ev-notice-item${isToday && g[0].et && !left ? ' is-done' : ''}">${calTimeCell(g[0])}<span>${names}</span>${isToday && g[0].et ? (left ? `<span class="ev-count">${left}</span>` : '<span class="ev-done">✓ Released</span>') : ''}</span>`;
    }).join('');
    const n = document.createElement('div');
    n.id = 'ev-notice';
    n.className = 'ev-notice' + (past ? ' is-past-day' : '');
    n.setAttribute('role', 'status');
    n.innerHTML = `<span class="ev-notice-icon">${news.length ? CAL_ICON.news : CAL_ICON.clockBig}</span>
        <div class="ev-notice-body"><div class="ev-notice-title">${head}${news.length ? `<span>${news.length} ${news.length === 1 ? 'release' : 'releases'}</span>` : ''}</div>
        <div class="ev-notice-list">${hoursRows}${newsRows}</div></div>
        <button type="button" class="ev-link" data-ev-open>Economic calendar ›</button>`;
    n.querySelector('[data-ev-open]').addEventListener('click', () => calOpen());
    const anchor = document.getElementById('weekly-calendar-widget');
    if (anchor) anchor.after(n);
}

// Called by renderDashboard (ui.js) right after the week strip is drawn
function calAfterWeek() {
    if (!calFeatureOn) return;
    calMarkWeek();
    calNotice();
}

// ---------- the page ----------
let calWeeks = 2;   // this week + next week; "Show more weeks" adds four

function calWeekStart(ymd) { const [y, m, d] = ymd.split('-').map(Number), x = new Date(y, m - 1, d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return calYmd(x); }
function calAddDays(ymd, n) { const [y, m, d] = ymd.split('-').map(Number); return calYmd(new Date(y, m - 1, d + n)); }
// Hours between your time and New York on a day (positive = New York is behind)
function calGap(ymd) { const at = calNyToDate(ymd, '12:00'); const [y, m, d] = ymd.split('-').map(Number); return Math.round((new Date(y, m - 1, d, 12).getTime() - at.getTime()) / -3600000); }
// Days of a week where the gap differs from the usual (winter and summer the same, only the switch weeks differ)
function calGapNote(weekStart) {
    const y = +weekStart.slice(0, 4), jan = calGap(`${y}-01-15`), jul = calGap(`${y}-07-15`);
    if (jan !== jul) return '';
    const odd = [...Array(7).keys()].map(i => calAddDays(weekStart, i)).filter(d => calGap(d) !== jan);
    if (!odd.length) return '';
    const g = calGap(odd[0]), abs = n => Math.abs(n), dir = g >= 0 ? 'behind' : 'ahead of you';
    const range = odd.length === 1 ? calDayLabel(odd[0], { day: 'numeric', month: 'long' }) : `${calDayLabel(odd[0], { day: 'numeric', month: 'long' })} – ${calDayLabel(odd[odd.length - 1], { day: 'numeric', month: 'long' })}`;
    return `<div class="ev-dst">${CAL_ICON.clock}<span><b>${range}:</b> New York is ${abs(g)} ${abs(g) === 1 ? 'hour' : 'hours'} ${dir} instead of ${abs(jan)} (summer time starts or ends on a different date there). The times below already take this into account.</span></div>`;
}

function calStatusLine() {
    const src = 'Federal Reserve, BLS, BEA, CME';
    if (calInfo.from === 'online') {
        const at = new Date(calInfo.updated);
        const day = calYmd(at) === calYmd(new Date()) ? 'today' : calDayLabel(calYmd(at), { weekday: 'long', day: 'numeric', month: 'short' });
        const bad = calInfo.sources ? Object.values(calInfo.sources).filter(s => s.role === 'main' && (!s.ok || s.stale)).length : 0;
        return `<span class="dot ${bad ? 'warn' : 'ok'}" aria-hidden="true"></span>Checked ${day} at ${calLocalTime(at)} · ${src}${bad ? ' · some dates from an earlier check' : ''}`;
    }
    return `<span class="dot warn" aria-hidden="true"></span>Built-in list of ${calDayLabel(CAL_BUILTIN_UPDATED, { day: 'numeric', month: 'short', year: 'numeric' })} · ${src} · the update service could not be reached yet`;
}

function calRenderPage() {
    const v = document.getElementById('view-calendar');
    if (!v) return;
    const today = calYmd(new Date()), thisWeek = calWeekStart(today);
    const weekList = Array.from({ length: calWeeks }, (_, k) => calAddDays(thisWeek, 7 * k));
    const byWeek = Object.fromEntries(weekList.map(w => [w, []]));
    calItems.forEach(e => { const w = calWeekStart(e.localDate); if (byWeek[w]) byWeek[w].push(e); });
    const next = calItems.find(e => !e.hours && e.at && e.at > Date.now());
    // Releases at the same moment as the next one show together (e.g. GDP and PCE at 08:30 NY)
    const group = next ? calItems.filter(e => !e.hours && e.at && e.at.getTime() === next.at.getTime()) : [];
    const wkLabel = s => { const [y, m, d] = s.split('-').map(Number), a = new Date(y, m - 1, d), b = new Date(y, m - 1, d + 6); return `${a.getDate()}${a.getMonth() !== b.getMonth() ? ' ' + a.toLocaleDateString('en-GB', { month: 'short' }) : ''} – ${b.getDate()} ${b.toLocaleDateString('en-GB', { month: 'short' })}`; };
    const zone = (Intl.DateTimeFormat().resolvedOptions().timeZone || 'your time zone').replace(/_/g, ' ');
    const on = calOnDashboard();
    v.innerHTML = `
        <div class="ev-head"><div><h1>Economic calendar</h1><p>Scheduled US releases that move NQ and ES. Times are in your time zone (${calEsc(zone)}), with New York (NY) time in grey.</p></div></div>
        ${next ? `<div class="ev-next${group.length > 1 ? ' is-group' : ''}"><span class="ev-kicker">${group.length > 1 ? `Next releases · ${group.length} at the same time` : 'Next release'}</span>
            ${group.length > 1
                ? `<div class="ev-next-list">${group.map(e => `<div class="ev-next-item"><b class="ev-short">${calEsc(e.short)}</b><strong>${calEsc(e.name)}</strong>${calShortDetail(e) ? `<span>${calEsc(calShortDetail(e))}</span>` : ''}</div>`).join('')}</div>`
                : `<div class="ev-next-main"><strong>${calEsc(next.name)}</strong></div>`}
            <div class="ev-next-when"><b>${calDayLabel(next.localDate, { weekday: 'long', day: 'numeric', month: 'long' })} · ${calLocalTime(next.at)}</b> · ${calEsc(next.et)} New York${group.length === 1 && next.detail ? ' · ' + calEsc(next.detail) : ''}</div>
            <span class="ev-countdown">${CAL_ICON.clock}<span data-ev-count data-ev-id="${calEsc(next.id)}">${calUntil(next)}</span></span></div>` : ''}
        <div class="ev-filters"><span class="ev-included">Included: <b>FOMC</b> rate decision · <b>CPI</b> · <b>NFP</b> · <b>PCE</b> · <b>GDP</b>, and the days NQ and ES are <b>closed</b> or <b>close early</b>.</span>
            <span class="ev-spacer"></span>
            <button type="button" class="ev-switch" role="switch" aria-checked="${on}" data-ev-dash><i aria-hidden="true"></i>Show on the dashboard</button>
        </div>
        <div class="ev-weeks">${weekList.map((w, k) => {
            const evs = byWeek[w];
            return `<div class="ev-week"><div class="ev-week-head${k === 0 ? ' is-now' : ''}">${k === 0 ? 'This week' : k === 1 ? 'Next week' : 'Week of'} <span>${wkLabel(w)}</span></div>
                ${calGapNote(w)}
                ${evs.length ? '' : '<div class="ev-row ev-empty">No big releases this week.</div>'}
                ${evs.map(e => `<div class="ev-row${e.localDate === today ? ' is-today' : ''}${e.localDate < today || (e.at && e.at < Date.now()) ? ' is-past' : ''}">
                    <span class="ev-day"><b>${calDayLabel(e.localDate, { weekday: 'short' })} ${calDayLabel(e.localDate, { day: 'numeric', month: 'short' })}</b>${e.localDate === today ? '<span>Today</span>' : ''}</span>
                    ${calTimeCell(e)}
                    <span class="ev-name ev-name-grid"><b class="ev-short${e.hours ? ' is-hours' : ''}">${calEsc(e.short)}</b><span>${calEsc(e.name)}<small>${calEsc(e.detail)}</small></span></span>
                </div>`).join('')}
            </div>`;
        }).join('')}</div>
        <div class="ev-more"><button type="button" class="btn-secondary" data-ev-more>Show more weeks</button></div>
        <details class="ev-status"><summary>${calStatusLine()} · <span class="ev-link-inline">Sources and how it works</span></summary>
            <p>Every night our server reads the official schedules: the Federal Reserve (FOMC meetings), the Bureau of Labor Statistics (CPI, NFP), the Bureau of Economic Analysis (GDP, PCE) and CME Group (the trading hours of NQ and ES). It checks them and keeps the last good version when a source cannot be read. The app picks up the list once a day; nothing from your journal is sent. Dates can still move (for example during a US government shutdown), so check the source for a release that matters to you.</p>
        </details>`;
}

function calOpen() {
    if (!calFeatureOn) return;
    const view = document.getElementById('view-calendar');
    const btn = document.getElementById('btn-nav-calendar');
    if (!view || !btn) return;
    const wasActive = view.classList.contains('active');
    calTipHide();
    document.querySelectorAll('.main-content .view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.sidebar-nav .btn-icon').forEach(b => { if (b.id !== 'btn-keys' && b.id !== 'btn-theme-toggle') b.classList.remove('active'); });
    if (typeof closeShareViewState === 'function') closeShareViewState();
    view.classList.add('active');
    btn.classList.add('active');
    calRenderPage();
    if (typeof moveNavIndicator === 'function') moveNavIndicator(btn, true);
    if (!wasActive && typeof playViewEnter === 'function') playViewEnter(view);
    if (typeof startViewAtTop === 'function') startViewAtTop(view); else view.scrollTop = 0;
    calFetch(false);
}

// Another page opens: the calendar page and its button step aside
function calLeave() {
    const view = document.getElementById('view-calendar');
    const btn = document.getElementById('btn-nav-calendar');
    if (view) view.classList.remove('active');
    if (btn) btn.classList.remove('active');
}

function calRefreshScreens() {
    const page = document.getElementById('view-calendar');
    if (page && page.classList.contains('active')) calRenderPage();
    if (typeof viewDashboard !== 'undefined' && viewDashboard.classList.contains('active')) calAfterWeek();
}

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-nav-calendar');
    const view = document.getElementById('view-calendar');
    if (!calFeatureOn || !btn || !view) { if (btn) btn.remove(); if (view) view.remove(); return; }
    const cache = calReadCache();
    calUse(cache && cache.data);
    btn.addEventListener('click', () => calOpen());
    ['btn-nav-dashboard', 'btn-nav-stats', 'btn-nav-settings', 'btn-nav-help', 'btn-nav-streamdeck', 'btn-your-shares'].forEach(id => {
        const b = document.getElementById(id);
        if (b) b.addEventListener('click', calLeave);
    });
    view.addEventListener('click', e => {
        if (e.target.closest('[data-ev-more]')) { calWeeks += 4; calRenderPage(); return; }
        const sw = e.target.closest('[data-ev-dash]');
        if (sw) {
            const on = !calOnDashboard();
            try { localStorage.setItem(CAL_DASH_KEY, on ? 'on' : 'off'); } catch (err) { /* ignore */ }
            sw.setAttribute('aria-checked', String(on));
            if (typeof showToast === 'function') showToast(on ? 'The calendar shows on the dashboard again.' : 'The calendar is hidden on the dashboard.', 'success');
        }
    });
    window.addEventListener('scroll', calTipHide, true);
    // Countdowns: refresh once a minute while the dashboard or the page is open
    setInterval(() => {
        if (document.hidden) return;
        const page = document.getElementById('view-calendar');
        if (page && page.classList.contains('active')) {
            // Only the countdown changes; the page is drawn again once that release has passed
            const next = calItems.find(e => !e.hours && e.at && e.at > Date.now()), el = page.querySelector('[data-ev-count]');
            if (el && next && el.dataset.evId === next.id) el.textContent = calUntil(next); else calRenderPage();
        } else if (typeof viewDashboard !== 'undefined' && viewDashboard.classList.contains('active') && document.getElementById('ev-notice')) calNotice();
    }, 60000);
    // A new day (or a tab left open): ask the Worker again when due
    document.addEventListener('visibilitychange', () => { if (!document.hidden) calFetch(false); });
    calFetch(false);
});
