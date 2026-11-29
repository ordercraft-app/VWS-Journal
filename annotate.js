// ===================== Screenshot annotations (annotate.js) =====================
// Switch: FEATURES.annotate.on (globals.js), off for now. Test per browser with ?annotate=on / ?annotate=off.
// Needs multiple screenshots (shots.js, the scalp switch) to be on.
// With the feature on:
//  - A small floating tool bar wherever a screenshot is shown large: the enlarged view (and its carousel)
//    and the large screenshot beside Add / Edit Trade. No mode to switch on, every change saves itself.
//  - Cards and list rows show a small mark on the screenshot of a trade that has drawings.
//  - Tools: Long, Short, Line, Rectangle, Arrow, Text, Note, numbered Marker. Colour + opacity per element,
//    own colours, templates for Arrow / Text / Note, undo / redo, copy / paste, copy the picture.
// Data: the drawings of a screenshot live in a small file next to it, img/<screenshot>.json
//   { v: 1, items: [ ... ] }, positions as a fraction of the image (0 to 1). The screenshot itself is never changed
//   and vwap-journal.json does not grow. The file is removed together with its screenshot (storage.js).
// Own colours and templates: settings.annotate = { swatches, templates, active } (only written once used).
// Last used style and the place of the bar: localStorage 'vws-annotate-ui' (a convenience, never journal data).

const ANNOT_FEATURE_ENABLED = !!(FEATURES.annotate && FEATURES.annotate.on);
const ANNOT_FEATURE_KEY = 'vws-annotate-feature';
const annotFeatureOn = (() => {
    let override = null;
    try {
        const params = new URLSearchParams(window.location.search);
        const asked = (params.get('annotate') || '').toLowerCase();
        if (asked === 'on' || asked === 'off') {
            localStorage.setItem(ANNOT_FEATURE_KEY, asked);
            params.delete('annotate');
            const rest = params.toString();
            history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
        }
        override = localStorage.getItem(ANNOT_FEATURE_KEY);
    } catch (e) { /* storage blocked: use the default */ }
    if (override === 'on') return true;
    if (override === 'off') return false;
    return ANNOT_FEATURE_ENABLED;
})();
function annotOn() { return annotFeatureOn && typeof shotsActive === 'function' && shotsActive(); }

const ANNOT_MAX = 50;          // elements per screenshot
const ANNOT_TEXT_MAX = 500;    // characters per text
const ANNOT_SWATCH_MAX = 20;
const ANNOT_TPL_MAX = 12;
const ANNOT_SIZES = [8, 10, 12, 14, 16];
const ANNOT_UI_KEY = 'vws-annotate-ui';
const ANNOT_TYPES = ['long', 'short', 'hline', 'rect', 'arrow', 'text', 'note', 'mark'];
const ANNOT_STYLE_KEYS = { arrow: ['c', 'w', 'd'], text: ['c', 'z', 'b'], note: ['c', 'c2', 'z', 'b'] };
const ANNOT_NAMES = { arrow: 'Arrow', text: 'Text', note: 'Note' };
const ANNOT_DEFAULTS = {
    long: { c: '#44bd1e3d', c2: '#ee354e3d' }, short: { c: '#44bd1e3d', c2: '#ee354e3d' },
    hline: { c: '#05a2c2', w: 0, d: 1 }, rect: { c: '#386af533', c2: '#386af5', x: 0 },
    arrow: { c: '#f5a623', w: 1, d: 0 }, text: { c: '#ffffff', z: 12, b: 0 },
    note: { c: '#386af5', c2: '#ffffff', z: 12, b: 0 }, mark: { c: '#7c3aed' }
};
const ANNOT_STARTER = {
    arrow: [{ id: 'd-arrow', n: 'Arrow', s: { c: '#f5a623', w: 1, d: 0 } }, { id: 'd-idea', n: 'Idea, dashed', s: { c: '#ffffff', w: 0, d: 1 } }],
    text: [{ id: 'd-label', n: 'Label', s: { c: '#ffffff', z: 12, b: 0 } }, { id: 'd-head', n: 'Headline', s: { c: '#ffd60a', z: 16, b: 1 } }],
    note: [{ id: 'd-note', n: 'Normal note', s: { c: '#386af5', c2: '#ffffff', z: 12, b: 0 } }, { id: 'd-high', n: 'Highlight note', s: { c: '#ffd60a', c2: '#141517', z: 12, b: 1 } }]
};
const ANNOT_HINTS = {
    select: 'Select and move', long: 'Long position', short: 'Short position', hline: 'Horizontal line', rect: 'Rectangle',
    arrow: 'Arrow', text: 'Text', note: 'Note with pointer', mark: 'Numbered marker'
};
const ANNOT_KEYS = { v: 'select', l: 'long', s: 'short', h: 'hline', r: 'rect', a: 'arrow', t: 'text', n: 'note', m: 'mark' };

const annotIcon = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${d}</svg>`;
const ANNOT_I = {
    select: annotIcon('<path d="M5 3l14 8-6 2-2 6z"/>'),
    long: annotIcon('<rect x="4" y="4" width="16" height="9" rx="1.5"/><path d="M4 13v5.5A1.5 1.5 0 005.5 20h13a1.5 1.5 0 001.5-1.5V13" stroke-dasharray="2.5 2.5"/><path d="M12 11V6.5M10 8.3l2-2 2 2"/>'),
    short: annotIcon('<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M4 11V5.5A1.5 1.5 0 015.5 4h13A1.5 1.5 0 0120 5.5V11" stroke-dasharray="2.5 2.5"/><path d="M12 13v4.5M10 15.7l2 2 2-2"/>'),
    hline: annotIcon('<path d="M3 12h18"/><circle cx="12" cy="12" r="2.2"/>'),
    rect: annotIcon('<rect x="4" y="6" width="16" height="12" rx="1.5"/>'),
    arrow: annotIcon('<path d="M5 19L19 5M9 5h10v10"/>'),
    text: annotIcon('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
    note: annotIcon('<path d="M4 5.5A1.5 1.5 0 015.5 4h13A1.5 1.5 0 0120 5.5v8a1.5 1.5 0 01-1.5 1.5H12l-5 5v-5H5.5A1.5 1.5 0 014 13.5z"/><path d="M8 8h8M8 11h5"/>'),
    mark: annotIcon('<circle cx="12" cy="12" r="8"/><path d="M11 9.5l1.5-1v7"/>'),
    eye: annotIcon('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    undo: annotIcon('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
    redo: annotIcon('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
    copy: annotIcon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/><path d="M11 17l3-3 3 3"/>'),
    trash: annotIcon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    dup: annotIcon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>'),
    edit: annotIcon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    upd: annotIcon('<path d="M20 12a8 8 0 11-2.3-5.6"/><path d="M20 4v5h-5"/>'),
    grip: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="6" cy="4" r="1.2"/><circle cx="10" cy="4" r="1.2"/><circle cx="6" cy="8" r="1.2"/><circle cx="10" cy="8" r="1.2"/><circle cx="6" cy="12" r="1.2"/><circle cx="10" cy="12" r="1.2"/></svg>'
};

// ---------- colour helpers ----------
const ANNOT_HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
function annotHx(n) { return ('0' + Math.round(Math.max(0, Math.min(255, n))).toString(16)).slice(-2); }
function annotRgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
function annotMix(a, b, t) { a = annotRgb(a); b = annotRgb(b); return '#' + annotHx(a[0] + (b[0] - a[0]) * t) + annotHx(a[1] + (b[1] - a[1]) * t) + annotHx(a[2] + (b[2] - a[2]) * t); }
function annotInk(h) { const c = annotRgb(h); return (c[0] * .299 + c[1] * .587 + c[2] * .114) > 150 ? '#141517' : '#ffffff'; }
function annotBase(c) { return c.slice(0, 7); }
function annotAlpha(c) { return c.length > 7 ? +(parseInt(c.substr(7, 2), 16) / 255).toFixed(2) : 1; }
function annotWithAlpha(c, a) { return annotBase(c) + (a >= 1 ? '' : annotHx(a * 255)); }
function annotHsvHex(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return '#' + annotHx(f(5) * 255) + annotHx(f(3) * 255) + annotHx(f(1) * 255); }
function annotHexHsv(x) {
    const c = annotRgb(x), r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return { h, s: mx ? d / mx : 0, v: mx };
}
const ANNOT_BASE = ['#ee354e', '#f5a623', '#f5d90a', '#44bd1e', '#12a594', '#05a2c2', '#386af5', '#7c3aed', '#ab4aba', '#e93d82'];
const ANNOT_PALETTE = ['#ffffff', '#e6e6e6', '#cccccc', '#b3b3b3', '#999999', '#808080', '#666666', '#4d4d4d', '#262626', '#000000']
    .concat(ANNOT_BASE, ANNOT_BASE.map(c => annotMix(c, '#ffffff', .35)), ANNOT_BASE.map(c => annotMix(c, '#ffffff', .65)),
        ANNOT_BASE.map(c => annotMix(c, '#000000', .3)), ANNOT_BASE.map(c => annotMix(c, '#000000', .55)));
function annotClamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function annotColour(c, fallback) { return typeof c === 'string' && ANNOT_HEX.test(c) ? c.toLowerCase() : fallback; }

// ---------- which file belongs to an image on screen ----------
// The viewer and the form work with object URLs; the file name is remembered when the URL is made (storage.js, shots.js)
const annotUrlKey = new Map();
function annotRegister(url, file) {
    if (!annotFeatureOn || !url || !file) return;
    annotUrlKey.set(url, file);
    if (annotUrlKey.size > 3000) { let i = 0; for (const k of annotUrlKey.keys()) { if (i++ > 1000) break; annotUrlKey.delete(k); } }
}
// A file name, 'mem:<url>' for a screenshot of the open form that is not saved yet, or null (no drawing there)
function annotKeyOf(url) {
    if (!url) return null;
    const f = annotUrlKey.get(url);
    if (f) return f;
    if (typeof shotsSt !== 'undefined' && shotsSt.open && shotsSt.items.some(x => x.url === url && x.blob && !x.file)) return 'mem:' + url;
    return null;
}

// ---------- the drawings of a screenshot (in memory: image pixels; on disk: fractions) ----------
const annotStore = new Map();   // key -> { W, H, items, ready, timer, writing }
let annotDir = null;
let annotWriteFailed = false;
function annotCanWrite() { return !!dirHandle && !journalReadOnly && !journalDamaged; }

function annotUnpack(list, W, H) {
    const out = [];
    if (!Array.isArray(list)) return out;
    const fx = v => annotClamp(Number(v), 0, 1) * W, fy = v => annotClamp(Number(v), 0, 1) * H;
    const ok = (...v) => v.every(n => Number.isFinite(Number(n)));
    for (const r of list) {
        if (out.length >= ANNOT_MAX || !r || typeof r !== 'object' || !ANNOT_TYPES.includes(r.t)) continue;
        const D = ANNOT_DEFAULTS[r.t], c = annotColour(r.c, D.c), c2 = annotColour(r.c2, D.c2 || '#ffffff');
        const w = [0, 1, 2].includes(r.w) ? r.w : 1, z = ANNOT_SIZES.includes(r.z) ? r.z : 12, s = String(r.s == null ? '' : r.s).slice(0, ANNOT_TEXT_MAX);
        if (r.t === 'long' || r.t === 'short') { if (ok(r.x1, r.x2, r.e, r.tp, r.sl)) out.push({ t: r.t, x1: fx(r.x1), x2: fx(r.x2), e: fy(r.e), tp: fy(r.tp), sl: fy(r.sl), c, c2 }); }
        else if (r.t === 'hline') { if (ok(r.y)) out.push({ t: 'hline', y: fy(r.y), c, w, d: r.d ? 1 : 0 }); }
        else if (r.t === 'rect') { if (ok(r.x1, r.y1, r.x2, r.y2)) out.push({ t: 'rect', x1: fx(r.x1), y1: fy(r.y1), x2: fx(r.x2), y2: fy(r.y2), c, c2, x: r.x ? 1 : 0 }); }
        else if (r.t === 'arrow') { if (ok(r.x1, r.y1, r.x2, r.y2)) out.push({ t: 'arrow', x1: fx(r.x1), y1: fy(r.y1), x2: fx(r.x2), y2: fy(r.y2), c, w, d: r.d ? 1 : 0 }); }
        else if (r.t === 'text') { if (ok(r.x, r.y) && s) out.push({ t: 'text', x: fx(r.x), y: fy(r.y), s, c, z, b: r.b ? 1 : 0 }); }
        else if (r.t === 'note') { if (ok(r.ax, r.ay, r.x, r.y) && s) out.push({ t: 'note', ax: fx(r.ax), ay: fy(r.ay), x: fx(r.x), y: fy(r.y), s, c, c2, z, b: r.b ? 1 : 0 }); }
        else if (r.t === 'mark') { if (ok(r.x, r.y)) out.push({ t: 'mark', x: fx(r.x), y: fy(r.y), n: annotClamp(Math.round(Number(r.n)) || 1, 1, 99), c }); }
    }
    return out;
}
function annotPack(e) {
    const nx = v => +(annotClamp(v / e.W, 0, 1)).toFixed(4), ny = v => +(annotClamp(v / e.H, 0, 1)).toFixed(4);
    return e.items.filter(a => !((a.t === 'text' || a.t === 'note') && !a.s)).map(a => {
        let o;
        if (a.t === 'long' || a.t === 'short') o = { t: a.t, x1: nx(a.x1), x2: nx(a.x2), e: ny(a.e), tp: ny(a.tp), sl: ny(a.sl), c: a.c, c2: a.c2 };
        else if (a.t === 'hline') o = { t: 'hline', y: ny(a.y), c: a.c, w: a.w };
        else if (a.t === 'rect') o = { t: 'rect', x1: nx(a.x1), y1: ny(a.y1), x2: nx(a.x2), y2: ny(a.y2), c: a.c, c2: a.c2 };
        else if (a.t === 'arrow') o = { t: 'arrow', x1: nx(a.x1), y1: ny(a.y1), x2: nx(a.x2), y2: ny(a.y2), c: a.c, w: a.w };
        else if (a.t === 'text') o = { t: 'text', x: nx(a.x), y: ny(a.y), s: a.s, c: a.c, z: a.z };
        else if (a.t === 'note') o = { t: 'note', ax: nx(a.ax), ay: ny(a.ay), x: nx(a.x), y: ny(a.y), s: a.s, c: a.c, c2: a.c2, z: a.z };
        else o = { t: 'mark', x: nx(a.x), y: ny(a.y), n: a.n, c: a.c };
        if (a.d) o.d = 1;
        if (a.b) o.b = 1;
        if (a.x === 1 && a.t === 'rect') o.x = 1;
        return o;
    });
}
async function annotReadFile(file) {
    try {
        const imgDir = await dirHandle.getDirectoryHandle('img');
        const text = await (await (await imgDir.getFileHandle(file + '.json')).getFile()).text();
        const data = JSON.parse(text);
        return Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
    } catch (e) { return []; } // no file = no drawings; an unreadable file is treated the same and left alone until the next change
}
async function annotLoad(key, W, H) {
    if (annotDir !== dirHandle) { annotStore.clear(); annotHas.clear(); annotDir = dirHandle; }
    let e = annotStore.get(key);
    if (!e) {
        e = { W, H, items: [], ready: null, timer: null, writing: null };
        annotStore.set(key, e);
        if (!key.startsWith('mem:')) e.ready = annotReadFile(key).then(raw => { e.items = annotUnpack(raw, W, H); });
    }
    if (e.ready) await e.ready;
    return e;
}
function annotSaveSoon(key) {
    const e = annotStore.get(key);
    if (!e || key.startsWith('mem:')) return;
    clearTimeout(e.timer);
    e.timer = setTimeout(() => annotWrite(key), 500);
}
function annotWrite(key) {
    const e = annotStore.get(key);
    if (!e || key.startsWith('mem:')) return Promise.resolve();
    clearTimeout(e.timer); e.timer = null;
    if (!annotCanWrite()) return Promise.resolve();
    const items = annotPack(e), text = JSON.stringify({ v: 1, items });
    e.writing = (e.writing || Promise.resolve()).then(async () => {
        try {
            const imgDir = await dirHandle.getDirectoryHandle('img', { create: true });
            if (!items.length) { try { await imgDir.removeEntry(key + '.json'); } catch (x) { /* was not there */ } annotMark(key, false); return; }
            const w = await (await imgDir.getFileHandle(key + '.json', { create: true })).createWritable();
            await w.write(text);
            await w.close();
            annotWriteFailed = false;
            annotMark(key, true);
        } catch (err) {
            console.error('Annotations not saved', err);
            if (!annotWriteFailed && typeof showToast === 'function') showToast('Your drawings could not be saved. Check that the journal folder is still available.', 'error');
            annotWriteFailed = true;
        }
    });
    return e.writing;
}
function annotFlush() {
    const jobs = [];
    annotStore.forEach((e, key) => { if (e.timer) jobs.push(annotWrite(key)); });
    return Promise.all(jobs);
}
// shots.js: a new screenshot of the form got its file name; its drawings go with it
async function annotBlobSaved(url, file) {
    if (!annotFeatureOn || !url || !file) return;
    const mem = annotStore.get('mem:' + url);
    annotRegister(url, file);
    if (!mem) return;
    annotStore.delete('mem:' + url);
    if (!mem.items.length) return;
    annotStore.set(file, mem);
    await annotWrite(file);
}
// storage.js: a screenshot is deleted, its drawings go too
async function annotImageDeleted(file) {
    if (!file) return;
    const e = annotStore.get(file);
    if (e) { clearTimeout(e.timer); annotStore.delete(file); }
    try { const imgDir = await dirHandle.getDirectoryHandle('img'); await imgDir.removeEntry(file + '.json'); } catch (x) { /* none */ }
    annotHas.set(file, false);
}

// ---------- backups (backup.js): the small drawing files are kept, the screenshots are not ----------
async function annotBackupCopy(dir) {
    if (!annotFeatureOn || !dirHandle) return;
    await annotFlush();
    let imgDir;
    try { imgDir = await dirHandle.getDirectoryHandle('img'); } catch (e) { return; }
    const all = {};
    let n = 0;
    for await (const h of imgDir.values()) {
        if (h.kind !== 'file' || !h.name.endsWith('.json')) continue;
        try { all[h.name.slice(0, -5)] = JSON.parse(await (await h.getFile()).text()); n++; } catch (e) { /* skip an unreadable one */ }
    }
    if (!n) return;
    const w = await (await dir.getFileHandle('annotations.json', { create: true })).createWritable();
    await w.write(JSON.stringify(all));
    await w.close();
}
async function annotBackupRestore(dir) {
    if (!annotFeatureOn || !dirHandle) return;
    let all;
    try { all = JSON.parse(await (await (await dir.getFileHandle('annotations.json')).getFile()).text()); } catch (e) { return; }
    if (!all || typeof all !== 'object') return;
    const imgDir = await dirHandle.getDirectoryHandle('img', { create: true });
    for (const file of Object.keys(all)) {
        if (!/^[\w.\- ]+$/.test(file)) continue;
        try {
            const w = await (await imgDir.getFileHandle(file + '.json', { create: true })).createWritable();
            await w.write(JSON.stringify(all[file]));
            await w.close();
        } catch (e) { console.warn('Drawing not restored:', file); }
    }
    annotStore.clear(); annotHas.clear();
}

// ---------- own colours and templates (settings.json), last used style (localStorage) ----------
function annotCfg() { const a = appData.settings && appData.settings.annotate; return a && typeof a === 'object' && !Array.isArray(a) ? a : null; }
function annotCfgW() {
    let a = annotCfg();
    if (!a) { a = appData.settings.annotate = {}; }
    if (!Array.isArray(a.swatches)) a.swatches = [];
    if (!a.templates || typeof a.templates !== 'object') a.templates = {};
    Object.keys(ANNOT_STARTER).forEach(t => { if (!Array.isArray(a.templates[t])) a.templates[t] = JSON.parse(JSON.stringify(ANNOT_STARTER[t])); });
    if (!a.active || typeof a.active !== 'object') a.active = {};
    return a;
}
let annotCfgTimer = null;
function annotCfgChanged() {
    clearTimeout(annotCfgTimer);
    annotCfgTimer = setTimeout(() => { if (annotCanWrite() && typeof autoSave === 'function') autoSave(); }, 800);
}
function annotSwatches() { const a = annotCfg(); return a && Array.isArray(a.swatches) ? a.swatches.filter(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, ANNOT_SWATCH_MAX) : []; }
function annotStyleOk(t, s) {
    const D = ANNOT_DEFAULTS[t], o = {};
    ANNOT_STYLE_KEYS[t].forEach(k => {
        const v = s && s[k];
        if (k === 'c' || k === 'c2') o[k] = annotColour(v, D[k]);
        else if (k === 'z') o[k] = ANNOT_SIZES.includes(v) ? v : D.z;
        else if (k === 'w') o[k] = [0, 1, 2].includes(v) ? v : D.w;
        else o[k] = v ? 1 : 0;
    });
    return o;
}
function annotTpls(t) {
    const a = annotCfg(), list = a && a.templates && Array.isArray(a.templates[t]) ? a.templates[t] : ANNOT_STARTER[t];
    return (list || []).filter(p => p && typeof p.id === 'string' && typeof p.n === 'string').slice(0, ANNOT_TPL_MAX);
}
function annotActiveTpl(t) {
    const a = annotCfg(), id = a && a.active && a.active[t];
    return id ? annotTpls(t).find(p => p.id === id) || null : null;
}
let annotUi = null;
function annotUiGet() {
    if (annotUi) return annotUi;
    try { annotUi = JSON.parse(localStorage.getItem(ANNOT_UI_KEY) || '{}') || {}; } catch (e) { annotUi = {}; }
    if (!annotUi.last || typeof annotUi.last !== 'object') annotUi.last = {};
    if (!annotUi.bar || typeof annotUi.bar !== 'object') annotUi.bar = {};
    return annotUi;
}
function annotUiSave() { try { localStorage.setItem(ANNOT_UI_KEY, JSON.stringify(annotUiGet())); } catch (e) { /* storage blocked */ } }
function annotLast(t) {
    const D = ANNOT_DEFAULTS[t], L = annotUiGet().last[t] || {}, o = {};
    Object.keys(D).forEach(k => {
        const v = L[k];
        if (k === 'c' || k === 'c2') o[k] = annotColour(v, D[k]);
        else if (k === 'z') o[k] = ANNOT_SIZES.includes(v) ? v : D.z;
        else if (k === 'w') o[k] = [0, 1, 2].includes(v) ? v : D.w;
        else o[k] = v === undefined ? D[k] : (v ? 1 : 0);
    });
    return o;
}
function annotSetLast(t, k, v) { const u = annotUiGet(); (u.last[t] = u.last[t] || {})[k] = v; annotUiSave(); }

let annotClip = null;   // a copied element: { W, H, a }
const annotSurfaces = {};

// ---------- one drawing surface (the enlarged view, or the large screenshot beside the form) ----------
function annotSurface(kind, host) {
    const S = {
        kind, host, img: null, key: null, e: null, items: [], W: 1, H: 1, kk: 1, u: 1,
        sel: -1, tool: 'select', drag: null, editing: -1, editNew: false, editOrig: '',
        popMode: null, popField: null, pickOn: false, mineEdit: false, tplEdit: null, railTool: null, railEl: null,
        hsv: { h: 265, s: .6, v: .95 }, undo: [], redo: [], lastHit: { i: -1, t: 0 }, shift: false, opaSnap: false,
        hidden: false, hot: false, shown: false, ro: false, token: 0
    };
    const root = document.createElement('div'); root.className = 'annot-root'; root.dataset.kind = kind;
    root.innerHTML = '<svg class="annot-layer" preserveAspectRatio="none"></svg><textarea class="annot-ed" spellcheck="false" aria-label="Annotation text"></textarea><div class="annot-bar"></div><div class="annot-pop"></div>';
    const tools = document.createElement('div'); tools.className = 'annot-tools'; tools.setAttribute('role', 'toolbar'); tools.setAttribute('aria-label', 'Drawing tools');
    const layer = root.querySelector('.annot-layer'), ed = root.querySelector('.annot-ed'), bar = root.querySelector('.annot-bar'), pop = root.querySelector('.annot-pop');
    host.appendChild(root); host.appendChild(tools);
    const esc = escapeHTML;
    const ro = new ResizeObserver(() => { if (S.shown) place(); });

    // ----- tool bar -----
    const toolBtn = (t, key) => `<button type="button" class="annot-tool" data-tool="${t}" title="${ANNOT_HINTS[t]}${kind === 'viewer' ? ` (${key})` : ''}" aria-label="${ANNOT_HINTS[t]}">${ANNOT_I[t]}</button>`;
    const withTpl = (t, key) => `<span class="annot-tw">${toolBtn(t, key)}<button type="button" class="annot-caret" data-rail="${t}" title="${ANNOT_NAMES[t]} templates" aria-label="${ANNOT_NAMES[t]} templates">▾</button></span>`;
    tools.innerHTML = `<span class="annot-grip" title="Drag to move the bar">${ANNOT_I.grip}</span>`
        + toolBtn('select', 'V') + toolBtn('long', 'L') + toolBtn('short', 'S') + toolBtn('hline', 'H') + toolBtn('rect', 'R')
        + withTpl('arrow', 'A') + withTpl('text', 'T') + withTpl('note', 'N') + toolBtn('mark', 'M')
        + '<span class="annot-div"></span>'
        + `<button type="button" class="annot-tool" data-do="eye" title="Hide the drawings" aria-label="Hide the drawings" aria-pressed="false">${ANNOT_I.eye}</button>`
        + `<button type="button" class="annot-tool" data-do="undo" title="Undo (Ctrl Z)" aria-label="Undo">${ANNOT_I.undo}</button>`
        + `<button type="button" class="annot-tool" data-do="redo" title="Redo (Ctrl Shift Z)" aria-label="Redo">${ANNOT_I.redo}</button>`
        + `<button type="button" class="annot-tool" data-do="copy" title="Copy the picture with the drawings" aria-label="Copy the picture with the drawings">${ANNOT_I.copy}</button>`
        + `<button type="button" class="annot-tool" data-do="clear" title="Remove all drawings" aria-label="Remove all drawings">${ANNOT_I.trash}</button>`;

    function closePop() { S.popField = null; S.popMode = null; S.tplEdit = null; }
    function snap() { S.undo.push(JSON.stringify(S.items)); if (S.undo.length > 60) S.undo.shift(); S.redo = []; }
    function changed() { if (S.key) { if (S.key.startsWith('mem:')) { if (typeof isFormDirty !== 'undefined') isFormDirty = true; } else annotSaveSoon(S.key); } }
    function setItems(list) { S.items = list; if (S.e) S.e.items = list; }
    function full() {
        if (S.items.length < ANNOT_MAX) return false;
        showToast(`A screenshot holds up to ${ANNOT_MAX} drawings. Remove one to add another.`, 'error');
        return true;
    }

    // ----- drawing -----
    function pill(cx, y, txt, fill) {
        const fs = 12 / S.kk, w = txt.length * fs * .6 + fs * 1.2, h = fs * 1.65;
        return `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="${h}" rx="${fs * .35}" fill="${fill}"/><text x="${cx}" y="${y + h * .71}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${annotInk(fill)}">${esc(txt)}</text>`;
    }
    function lines(a, x, y, size, fill, extra, wt) {
        let out = `<text x="${x}" y="${y}" font-size="${size}" font-weight="${wt}" fill="${fill}" ${extra || ''} xml:space="preserve">`;
        String(a.s || '').split('\n').forEach((l, i) => { out += `<tspan x="${x}" dy="${i ? 1.25 : 0}em">${esc(l) || ' '}</tspan>`; });
        return out + '</text>';
    }
    function shape(a, i) {
        const kk = S.kk, u = S.u, B = annotBase, A = annotAlpha, W = S.W;
        if (a.t === 'long' || a.t === 'short') {
            const ph = 12 / kk * 1.65, pg = 4 / kk, x = a.x1, w = a.x2 - a.x1, cx = x + w / 2, up = a.tp < a.e, rr = Math.abs(a.e - a.tp) / Math.max(1, Math.abs(a.e - a.sl)), lw = 1.5 / kk;
            return `<rect x="${x}" y="${Math.min(a.e, a.tp)}" width="${w}" height="${Math.abs(a.e - a.tp)}" fill="${B(a.c)}" fill-opacity="${A(a.c)}"/>`
                + `<rect x="${x}" y="${Math.min(a.e, a.sl)}" width="${w}" height="${Math.abs(a.e - a.sl)}" fill="${B(a.c2)}" fill-opacity="${A(a.c2)}"/>`
                + `<line x1="${x}" x2="${a.x2}" y1="${a.tp}" y2="${a.tp}" stroke="${B(a.c)}" stroke-width="${lw}"/>`
                + `<line x1="${x}" x2="${a.x2}" y1="${a.sl}" y2="${a.sl}" stroke="${B(a.c2)}" stroke-width="${lw}"/>`
                + `<line x1="${x}" x2="${a.x2}" y1="${a.e}" y2="${a.e}" stroke="#d6d9e0" stroke-width="${lw}"/>`
                + pill(cx, up ? a.tp - ph - pg : a.tp + pg, `Target ${rr.toFixed(1)}R`, B(a.c)) + pill(cx, up ? a.sl + pg : a.sl - ph - pg, 'Stop 1R', B(a.c2))
                + pill(cx, a.e - ph / 2, a.t === 'long' ? 'Long' : 'Short', '#2b2e36');
        }
        if (a.t === 'hline') {
            const lw = [1.5, 2.5, 4][a.w] / kk;
            return `<line x1="0" x2="${W}" y1="${a.y}" y2="${a.y}" stroke="transparent" stroke-width="${18 / kk}"/><line x1="0" x2="${W}" y1="${a.y}" y2="${a.y}" stroke="${B(a.c)}" stroke-opacity="${A(a.c)}" stroke-width="${lw}"${a.d ? ` stroke-dasharray="${lw * 4} ${lw * 3}"` : ''}/>`;
        }
        if (a.t === 'rect') {
            const x0 = a.x ? 0 : Math.min(a.x1, a.x2), x1 = a.x ? W : Math.max(a.x1, a.x2);
            return `<rect x="${x0}" y="${Math.min(a.y1, a.y2)}" width="${x1 - x0}" height="${Math.abs(a.y2 - a.y1)}" rx="${2 / kk}" fill="${B(a.c)}" fill-opacity="${A(a.c)}" stroke="${B(a.c2)}" stroke-opacity="${A(a.c2)}" stroke-width="${1.5 / kk}"/>`;
        }
        if (a.t === 'mark') {
            return `<g opacity="${A(a.c)}"><circle cx="${a.x}" cy="${a.y}" r="${10 / kk}" fill="${B(a.c)}" stroke="rgba(255,255,255,.9)" stroke-width="${1.5 / kk}"/><text x="${a.x}" y="${a.y + 4.2 / kk}" text-anchor="middle" font-size="${12 / kk}" font-weight="600" fill="${annotInk(a.c)}">${a.n}</text></g>`;
        }
        if (a.t === 'arrow') {
            const sw = [3, 5, 9][a.w] * u, dx = a.x2 - a.x1, dy = a.y2 - a.y1, len = Math.max(1, Math.sqrt(dx * dx + dy * dy)), ux = dx / len, uy = dy / len;
            const hl = Math.min(len * .6, sw * 4.5 + 8 * u), hw = hl * .55, bx = a.x2 - ux * hl, by = a.y2 - uy * hl;
            return `<line x1="${a.x1}" y1="${a.y1}" x2="${a.x2}" y2="${a.y2}" stroke="transparent" stroke-width="${20 / kk}"/>`
                + `<g opacity="${A(a.c)}"><line x1="${a.x1}" y1="${a.y1}" x2="${bx + ux * 2 * u}" y2="${by + uy * 2 * u}" stroke="${B(a.c)}" stroke-width="${sw}" stroke-linecap="round"${a.d ? ` stroke-dasharray="${sw * 2.6} ${sw * 2.4}"` : ''}/>`
                + `<path d="M${a.x2} ${a.y2}L${bx - uy * hw} ${by + ux * hw}L${bx + uy * hw} ${by - ux * hw}Z" fill="${B(a.c)}"/></g>`;
        }
        if (a.t === 'text') {
            return lines(a, a.x, a.y, a.z / kk, B(a.c), `stroke="rgba(10,11,13,.75)" stroke-width="${3 / kk}" paint-order="stroke" stroke-linejoin="round" data-fit="text" opacity="${i === S.editing ? 0 : A(a.c)}"`, a.b ? 600 : 400);
        }
        if (a.t === 'note') {
            const s = a.z / kk, pad = 8 / kk;
            return `<g opacity="${A(a.c)}"><line data-ptr x1="${a.ax}" y1="${a.ay}" x2="${a.x}" y2="${a.y}" stroke="${B(a.c)}" stroke-width="${2 / kk}"/><circle cx="${a.ax}" cy="${a.ay}" r="${4 / kk}" fill="${B(a.c)}"/>`
                + `<rect data-box x="${a.x}" y="${a.y}" width="${40 / kk}" height="${s * 1.25 + pad * 2}" rx="${6 / kk}" fill="${B(a.c)}"/></g>`
                + lines(a, a.x + pad, a.y + pad + s * .92, s, B(a.c2), `data-fit="note" opacity="${i === S.editing ? 0 : A(a.c2)}"`, a.b ? 600 : 400);
        }
        return '';
    }
    function handles(a) {
        let hs = [];
        if (a.t === 'long' || a.t === 'short') { const m = (a.x1 + a.x2) / 2; hs = [['e', a.x1, a.e], ['w', a.x2, a.e], ['tp', m, a.tp], ['sl', m, a.sl]]; }
        else if (a.t === 'arrow' || a.t === 'rect') hs = [['p1', a.x1, a.y1], ['p2', a.x2, a.y2]];
        else if (a.t === 'note') hs = [['a', a.ax, a.ay]];
        else if (a.t === 'hline') hs = [['hy', S.W / 2, a.y]];
        return hs.map(h => `<circle class="annot-h" data-h="${h[0]}" cx="${h[1]}" cy="${h[2]}" r="${6 / S.kk}" stroke-width="${2 / S.kk}"/>`).join('');
    }
    function draw() {
        if (!S.shown) return;
        if (S.e) S.items = S.e.items; // the other surface may have replaced the list (undo)
        const r = layer.getBoundingClientRect();
        S.kk = (r.width / S.W) || 1;
        const kk = S.kk;
        let h = '';
        S.items.forEach((a, i) => { h += `<g class="annot-it" data-i="${i}" font-family="Aspekta, system-ui, sans-serif">${shape(a, i)}</g>`; });
        layer.innerHTML = h;
        layer.querySelectorAll('[data-fit="note"]').forEach(t => {
            const g = t.parentNode, a = S.items[+g.getAttribute('data-i')], bb = t.getBBox(), box = g.querySelector('[data-box]'), ptr = g.querySelector('[data-ptr]');
            const pd = 8 / kk, w = Math.max(40 / kk, bb.width + pd * 2), hh = Math.max(a.z / kk * 1.25, bb.height) + pd * 2;
            box.setAttribute('width', w); box.setAttribute('height', hh);
            ptr.setAttribute('x2', annotClamp(a.ax, a.x + pd, a.x + w - pd)); ptr.setAttribute('y2', annotClamp(a.ay, a.y + pd, a.y + hh - pd));
        });
        if (S.sel >= 0 && !S.ro && !S.hidden) {
            const g = layer.querySelector(`[data-i="${S.sel}"]`), a = S.items[S.sel];
            if (g && a) {
                if (a.t === 'text' || a.t === 'note' || a.t === 'mark') {
                    const b = (a.t === 'note' ? g.querySelector('[data-box]') : g).getBBox(), m = 4 / kk;
                    layer.insertAdjacentHTML('beforeend', `<rect class="annot-outline" x="${b.x - m}" y="${b.y - m}" width="${b.width + m * 2}" height="${b.height + m * 2}" rx="${4 / kk}" stroke-width="${1.5 / kk}" stroke-dasharray="${5 / kk} ${4 / kk}"/>`);
                }
                layer.insertAdjacentHTML('beforeend', handles(a));
            }
        }
        posEd(); placeBar(); toolsState();
    }
    function toolsState() {
        tools.querySelectorAll('[data-tool]').forEach(b => { const on = b.dataset.tool === S.tool; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
        tools.querySelector('[data-do="undo"]').disabled = !S.undo.length;
        tools.querySelector('[data-do="redo"]').disabled = !S.redo.length;
        tools.querySelector('[data-do="clear"]').disabled = !S.items.length;
        const eye = tools.querySelector('[data-do="eye"]');
        eye.classList.toggle('is-off', S.hidden); eye.setAttribute('aria-pressed', S.hidden);
        eye.title = S.hidden ? 'Show the drawings' : 'Hide the drawings'; eye.setAttribute('aria-label', eye.title);
        root.classList.toggle('is-hidden', S.hidden);
        root.dataset.tool = S.tool;
    }

    // ----- where everything sits -----
    function place() {
        if (!S.shown || !S.img || !S.img.isConnected) { hide(); return; }
        const r = S.img.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) { root.style.display = 'none'; tools.style.display = 'none'; return; }
        root.style.display = 'block';
        root.style.left = r.left + 'px'; root.style.top = r.top + 'px'; root.style.width = r.width + 'px'; root.style.height = r.height + 'px';
        tools.style.display = S.ro ? 'none' : 'flex';
        if (!S.ro) {
            const tw = tools.offsetWidth, th = tools.offsetHeight, off = annotUiGet().bar[kind] || [0, 0];
            let x = r.left + r.width / 2 - tw / 2 + (Number(off[0]) || 0), y = r.top - th - 10 + (Number(off[1]) || 0);
            x = annotClamp(x, 8, Math.max(8, window.innerWidth - tw - 8)); y = annotClamp(y, 8, Math.max(8, window.innerHeight - th - 8));
            tools.style.left = x + 'px'; tools.style.top = y + 'px';
        }
        draw();
    }
    function toRoot(x, y, w, h) { // keep a floating panel inside the window; returns [left, top] relative to the root
        const r = root.getBoundingClientRect();
        const vx = annotClamp(r.left + x, 8, Math.max(8, window.innerWidth - w - 8)), vy = annotClamp(r.top + y, 8, Math.max(8, window.innerHeight - h - 8));
        return [vx - r.left, vy - r.top];
    }

    // ----- property bar (above the selected element) -----
    function sw(f, c, label) { return `<button type="button" class="annot-sw${S.popMode === 'c' && S.popField === f ? ' is-open' : ''}" data-f="${f}" style="--c:${c}" title="${label} colour" aria-label="${label} colour"><i></i></button>`; }
    function seg(key, val, opts, labs) {
        return `<div class="annot-seg" role="group" aria-label="${labs ? 'Thickness' : 'Text size in pixels'}">` + opts.map((o, n) => `<button type="button" data-k="${key}" data-v="${o}" title="${labs ? 'Thickness ' + labs[n] : o + ' px'}" class="${val === o ? 'is-on' : ''}">${labs ? labs[n] : o}</button>`).join('') + '</div>';
    }
    function same(t, x, y) { return ANNOT_STYLE_KEYS[t].every(k => String(x[k] || 0).toLowerCase() === String(y[k] || 0).toLowerCase()); }
    function styleOf(a) { const o = {}; ANNOT_STYLE_KEYS[a.t].forEach(k => { o[k] = a[k] || 0; }); return o; }
    function placeBar() {
        if (S.sel < 0 || S.drag || S.editing >= 0 || S.ro || S.hidden || !S.items[S.sel]) {
            bar.classList.remove('is-on');
            if (S.popMode === 'rail' && !S.drag && S.editing < 0 && !S.ro) placePop(); else pop.classList.remove('is-on');
            return;
        }
        const a = S.items[S.sel], sep = '<span class="annot-sep"></span>';
        const tb = () => { const m = annotTpls(a.t).find(p => same(a.t, p.s || {}, a)); return `<button type="button" class="annot-tbtn${S.popMode === 'tpl' ? ' is-open' : ''}" data-act="tpl" title="Templates"><span>${esc(m ? m.n : 'Template')}</span>▾</button>${sep}`; };
        const tog = (k, l, t) => `<button type="button" class="annot-tog${a[k] ? ' is-on' : ''}" data-tg="${k}" title="${t}" aria-label="${t}" aria-pressed="${!!a[k]}">${l}</button>`;
        const lbl = t => `<span class="annot-lbl">${t}</span>`;
        let h = '';
        if (a.t === 'long' || a.t === 'short') h = sw('c', a.c, 'Profit') + lbl('Profit') + sw('c2', a.c2, 'Stop') + lbl('Stop');
        else if (a.t === 'hline') h = sw('c', a.c, 'Line') + sep + seg('w', a.w, [0, 1, 2], ['S', 'M', 'L']) + tog('d', '┄', 'Dashed');
        else if (a.t === 'rect') h = sw('c', a.c, 'Fill') + lbl('Fill') + sw('c2', a.c2, 'Border') + lbl('Border') + sep + tog('x', '↔', 'Extend across the whole chart');
        else if (a.t === 'mark') h = sw('c', a.c, 'Marker');
        else if (a.t === 'arrow') h = tb() + sw('c', a.c, 'Arrow') + sep + seg('w', a.w, [0, 1, 2], ['S', 'M', 'L']) + tog('d', '┄', 'Dashed');
        else h = tb() + (a.t === 'note' ? sw('c', a.c, 'Fill') + lbl('Fill') + sw('c2', a.c2, 'Text') + lbl('Text') : sw('c', a.c, 'Text')) + sep + seg('z', a.z, ANNOT_SIZES) + tog('b', 'B', 'Bold');
        h += `${sep}<button type="button" class="annot-ic" data-act="dup" title="Duplicate" aria-label="Duplicate">${ANNOT_I.dup}</button><button type="button" class="annot-ic" data-act="del" title="Remove (Delete)" aria-label="Remove">${ANNOT_I.trash}</button>`;
        bar.innerHTML = h; bar.classList.add('is-on');
        const g = layer.querySelector(`[data-i="${S.sel}"]`); if (!g) return;
        const gb = g.getBoundingClientRect(), sb = root.getBoundingClientRect(), bw = bar.offsetWidth, bh = bar.offsetHeight;
        let x = gb.left - sb.left + gb.width / 2 - bw / 2, y = gb.top - sb.top - bh - 10;
        if (sb.top + y < 8) y = gb.bottom - sb.top + 12;
        const p = toRoot(x, y, bw, bh);
        bar.style.left = p[0] + 'px'; bar.style.top = p[1] + 'px';
        if (S.popMode) placePop();
    }
    function placePop() {
        pop.classList.add('is-on');
        const sb = root.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
        let x, y;
        if (S.popMode === 'rail') {
            const tr = tools.getBoundingClientRect(), cr = S.railEl && S.railEl.isConnected ? S.railEl.getBoundingClientRect() : tr;
            x = cr.left - sb.left - 24; y = tr.bottom - sb.top + 8;
            if (sb.top + y + ph > window.innerHeight - 8) y = tr.top - sb.top - ph - 8;
        } else {
            const bx = parseFloat(bar.style.left) || 0, by = parseFloat(bar.style.top) || 0, bh = bar.offsetHeight;
            x = bx; y = by + bh + 6;
            if (sb.top + y + ph > window.innerHeight - 8) y = by - ph - 6;
        }
        const p = toRoot(x, y, pw, ph);
        pop.style.left = p[0] + 'px'; pop.style.top = p[1] + 'px';
    }
    function buildPop() {
        if (S.popMode === 'tpl' || S.popMode === 'rail') { buildTpl(); return; }
        if (S.sel < 0 || S.popMode !== 'c' || !S.items[S.sel]) { pop.classList.remove('is-on'); return; }
        pop.style.width = '264px';
        const fullC = S.items[S.sel][S.popField] || '#ffffff', cur = annotBase(fullC).toLowerCase(), op = Math.round(annotAlpha(fullC) * 100), mine = annotSwatches();
        const cell = (c, x) => `<button type="button" class="annot-c${c.toLowerCase() === cur ? ' is-cur' : ''}" data-c="${c}" style="--c:${c}" title="${c}" aria-label="Colour ${c}">${x ? '<span class="x" aria-hidden="true">×</span>' : ''}</button>`;
        let h = `<div class="annot-grid">${ANNOT_PALETTE.map(c => cell(c)).join('')}</div>`;
        h += `<div class="annot-opa" style="--c:${annotBase(fullC)}"><span>Opacity</span><input class="annot-opr" data-in="opa" type="range" min="10" max="100" step="5" value="${op}" aria-label="Opacity"><output>${op}%</output></div>`;
        h += `<div class="annot-poph"><span>My colours · ${mine.length} of ${ANNOT_SWATCH_MAX}</span>${mine.length ? `<button type="button" class="annot-link" data-act="mine">${S.mineEdit ? 'Done' : 'Edit'}</button>` : ''}</div>`;
        h += `<div class="annot-mine${S.mineEdit ? ' is-edit' : ''}">${mine.map(c => cell(c, 1)).join('')}${mine.length < ANNOT_SWATCH_MAX ? '<button type="button" class="annot-add" data-act="plus" title="Add a colour" aria-label="Add a colour">+</button>' : ''}</div>`;
        const hex = annotHsvHex(S.hsv.h, S.hsv.s, S.hsv.v);
        h += `<div class="annot-pick${S.pickOn ? ' is-on' : ''}"><div class="annot-sv" style="background:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent),hsl(${S.hsv.h} 100% 50%)"><b style="left:${S.hsv.s * 100}%;top:${(1 - S.hsv.v) * 100}%"></b></div>`
            + `<input class="annot-hue" data-in="hue" type="range" min="0" max="359" value="${Math.round(S.hsv.h)}" aria-label="Hue">`
            + `<div class="annot-row"><span class="annot-prev" style="background:${hex}"></span><input class="annot-field" data-in="hex" value="${hex}" maxlength="7" aria-label="Hex code"><button type="button" class="btn-primary annot-btn" data-act="addc">Add colour</button></div></div>`;
        pop.innerHTML = h; placePop();
    }
    function setColour(c) {
        const a = S.items[S.sel]; if (!a) return;
        snap();
        c = annotWithAlpha(c, annotAlpha(a[S.popField] || '#ffffff'));
        if (a.t === 'note' && S.popField === 'c' && a.c2 === annotInk(a.c)) { a.c2 = annotInk(c); annotSetLast('note', 'c2', a.c2); }
        a[S.popField] = c; annotSetLast(a.t, S.popField, c);
        changed(); draw(); buildPop();
    }
    function syncPick() {
        const sv = pop.querySelector('.annot-sv'); if (!sv) return;
        const hex = annotHsvHex(S.hsv.h, S.hsv.s, S.hsv.v), f = pop.querySelector('[data-in="hex"]');
        sv.style.background = `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent),hsl(${S.hsv.h} 100% 50%)`;
        sv.firstChild.style.left = S.hsv.s * 100 + '%'; sv.firstChild.style.top = (1 - S.hsv.v) * 100 + '%';
        pop.querySelector('.annot-prev').style.background = hex;
        if (document.activeElement !== f) f.value = hex;
    }

    // ----- templates (Arrow, Text, Note) -----
    function prev(t, s) {
        if (t === 'arrow') return `<span class="annot-tprev"><svg viewBox="0 0 30 16"><line x1="3" y1="13" x2="21" y2="5.5" stroke="${annotBase(s.c)}" stroke-width="${1.5 + s.w}"${s.d ? ' stroke-dasharray="4 3"' : ''}/><path d="M28 2.5l-8 .5 3.5 6z" fill="${annotBase(s.c)}"/></svg></span>`;
        return `<span class="annot-tprev" style="${t === 'note' ? `background:${s.c};color:${s.c2}` : `color:${s.c}`};font-weight:${s.b ? 600 : 400};font-size:${Math.min(s.z, 15)}px">Aa</span>`;
    }
    function buildTpl() {
        const rail = S.popMode === 'rail', a = rail ? null : S.items[S.sel], t = rail ? S.railTool : a && a.t;
        if (!t || !ANNOT_STYLE_KEYS[t]) { closePop(); pop.classList.remove('is-on'); return; }
        const L = annotTpls(t), act = annotActiveTpl(t), match = a && L.find(p => same(t, p.s || {}, a));
        let h = `<div class="annot-th">${ANNOT_NAMES[t]} templates · ${L.length} of ${ANNOT_TPL_MAX}</div>`;
        if (rail) h += `<div class="annot-trow"><button type="button" class="annot-tmain" data-act="tpick" data-id="">${prev(t, annotLast(t))}<span class="annot-tname">Last used style</span>${act ? '' : '<span class="annot-tchk">✓</span>'}</button></div>`;
        L.forEach(p => {
            const s = annotStyleOk(t, p.s), edm = S.tplEdit && S.tplEdit.id === p.id ? S.tplEdit.m : '';
            if (edm === 'ren') { h += `<div class="annot-trow">${prev(t, s)}<input class="annot-field" data-in="tpren" value="${esc(p.n)}" maxlength="24" aria-label="Template name"><button type="button" class="btn-primary annot-btn" data-act="trenok">Save</button></div>`; return; }
            if (edm === 'del') { h += `<div class="annot-trow"><span class="annot-tq">Remove “${esc(p.n)}”?</span><button type="button" class="btn-secondary annot-btn" data-act="tdelok" data-id="${esc(p.id)}">Remove</button><button type="button" class="btn-secondary annot-btn" data-act="tcancel">Keep</button></div>`; return; }
            const on = rail ? !!act && act.id === p.id : match === p;
            h += `<div class="annot-trow"><button type="button" class="annot-tmain" data-act="${rail ? 'tpick' : 'tapply'}" data-id="${esc(p.id)}" title="${rail ? 'Draw with this template' : 'Apply to the selected element'}">${prev(t, s)}<span class="annot-tname">${esc(p.n)}</span>${on ? '<span class="annot-tchk">✓</span>' : ''}</button>`
                + (a && !on ? `<button type="button" class="annot-ic" data-act="tupd" data-id="${esc(p.id)}" title="Update with the look of the selected element" aria-label="Update ${esc(p.n)}">${ANNOT_I.upd}</button>` : '')
                + `<button type="button" class="annot-ic" data-act="tren" data-id="${esc(p.id)}" title="Rename" aria-label="Rename ${esc(p.n)}">${ANNOT_I.edit}</button><button type="button" class="annot-ic" data-act="tdel" data-id="${esc(p.id)}" title="Remove" aria-label="Remove ${esc(p.n)}">${ANNOT_I.trash}</button></div>`;
        });
        if (!L.length) h += '<div class="annot-tq">No templates yet.</div>';
        if (rail) h += `<div class="annot-tnote">Pick the look for new ${ANNOT_NAMES[t].toLowerCase()}s. To make a template: style an element, then open Template in the bar above it.</div>`;
        else if (match) h += `<div class="annot-tnote">This element uses “${esc(match.n)}”. Change its colour, size or weight to save a new template or update one.</div>`;
        else if (L.length < ANNOT_TPL_MAX) h += '<div class="annot-tfoot"><input class="annot-field" data-in="tpname" placeholder="Name, e.g. Highlight note" maxlength="24" aria-label="New template name"><button type="button" class="btn-primary annot-btn" data-act="tsave">Save as template</button></div>';
        pop.style.width = '318px'; pop.innerHTML = h; placePop();
        const f = pop.querySelector('[data-in="tpren"]'); if (f) { f.focus(); f.select(); }
    }
    function tplAct(act, id) {
        const rail = S.popMode === 'rail', a = rail ? null : S.items[S.sel], t = rail ? S.railTool : a && a.t;
        if (!t) return;
        if (act === 'tren' || act === 'tdel') { S.tplEdit = { id, m: act === 'tren' ? 'ren' : 'del' }; buildPop(); return; }
        if (act === 'tcancel') { S.tplEdit = null; buildPop(); return; }
        const cfg = annotCfgW(), L = cfg.templates[t], p = L.find(x => x.id === (id || (S.tplEdit && S.tplEdit.id)));
        if (act === 'tpick') {
            cfg.active[t] = id || null; annotCfgChanged();
            closePop(); S.sel = -1; setTool(t); draw(); buildPop(); return;
        }
        if (act === 'tapply' && p && a) { snap(); const s = annotStyleOk(t, p.s); ANNOT_STYLE_KEYS[t].forEach(k => { a[k] = s[k]; annotSetLast(t, k, s[k]); }); changed(); }
        else if (act === 'tupd' && p && a) p.s = styleOf(a);
        else if (act === 'trenok' && p) { const v = (pop.querySelector('[data-in="tpren"]').value || '').trim().slice(0, 24); if (v) p.n = v; }
        else if (act === 'tdelok' && p) { L.splice(L.indexOf(p), 1); if (cfg.active[t] === p.id) cfg.active[t] = null; }
        else if (act === 'tsave' && a && L.length < ANNOT_TPL_MAX) {
            const f = pop.querySelector('[data-in="tpname"]');
            L.push({ id: 't' + Date.now().toString(36), n: ((f && f.value) || '').trim().slice(0, 24) || `${ANNOT_NAMES[t]} ${L.length + 1}`, s: styleOf(a) });
        }
        if (act !== 'tapply') annotCfgChanged();
        S.tplEdit = null;
        if (!rail) draw();
        buildPop();
    }

    // ----- pointer: create, move, resize -----
    function pt(e) { const r = layer.getBoundingClientRect(); return { x: annotClamp((e.clientX - r.left) / r.width * S.W, 0, S.W), y: annotClamp((e.clientY - r.top) / r.height * S.H, 0, S.H) }; }
    function move(a, o, dx, dy) {
        ['x', 'x1', 'x2', 'ax'].forEach(k => { if (k in o && !(k === 'x' && a.t === 'rect')) a[k] = o[k] + dx; });
        ['y', 'y1', 'y2', 'ay', 'e', 'tp', 'sl'].forEach(k => { if (k in o) a[k] = o[k] + dy; });
    }
    function snap45(ox, oy, p) {
        if (!S.shift) return p;
        const dx = p.x - ox, dy = p.y - oy, len = Math.sqrt(dx * dx + dy * dy), an = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        return { x: ox + Math.cos(an) * len, y: oy + Math.sin(an) * len };
    }
    function nextMark() { let m = 0; S.items.forEach(x => { if (x.t === 'mark') m = Math.max(m, x.n); }); return Math.min(99, m + 1); }
    function resize(a, k, p) {
        const up = a.tp < a.e, g = 8 * S.u, mw = 40 * S.u;
        if (k === 'e') { a.x1 = Math.min(p.x, a.x2 - mw); a.e = up ? annotClamp(p.y, a.tp + g, a.sl - g) : annotClamp(p.y, a.sl + g, a.tp - g); }
        else if (k === 'w') a.x2 = Math.max(p.x, a.x1 + mw);
        else if (k === 'tp') a.tp = up ? Math.min(p.y, a.e - g) : Math.max(p.y, a.e + g);
        else if (k === 'sl') a.sl = up ? Math.max(p.y, a.e + g) : Math.min(p.y, a.e - g);
        else if (k === 'p1') { if (a.t === 'arrow') p = snap45(a.x2, a.y2, p); a.x1 = p.x; a.y1 = p.y; }
        else if (k === 'p2') { if (a.t === 'arrow') p = snap45(a.x1, a.y1, p); a.x2 = p.x; a.y2 = p.y; }
        else if (k === 'hy') a.y = p.y;
        else if (k === 'a') { a.ax = p.x; a.ay = p.y; }
    }
    function shapePos(a, p0, p) { // while a Long / Short is drawn
        const long = a.t === 'long', d = long ? Math.max(10 * S.u, p0.y - p.y) : Math.max(10 * S.u, p.y - p0.y);
        a.x1 = Math.min(p0.x, p.x); a.x2 = Math.max(p0.x, p.x); if (a.x2 - a.x1 < 40 * S.u) a.x2 = a.x1 + 40 * S.u;
        a.e = p0.y; a.tp = long ? p0.y - d : p0.y + d; a.sl = long ? p0.y + d / 2 : p0.y - d / 2;
    }
    layer.addEventListener('pointerdown', e => {
        if (e.button || S.ro || S.hidden) return;
        if (S.editing >= 0) endEdit();
        const p = pt(e), hEl = e.target.closest('[data-h]'), g = e.target.closest('.annot-it');
        closePop(); pop.classList.remove('is-on');
        if (S.tool === 'select') {
            if (hEl && S.sel >= 0) { snap(); S.drag = { m: 'h', k: hEl.dataset.h, moved: true }; }
            else if (g) {
                const gi = +g.dataset.i, now = Date.now(), it = S.items[gi];
                if (S.lastHit.i === gi && now - S.lastHit.t < 450 && (it.t === 'text' || it.t === 'note')) { S.lastHit.t = 0; e.preventDefault(); startEdit(gi); return; }
                S.lastHit = { i: gi, t: now }; S.sel = gi;
                S.drag = { m: 'move', p0: p, o: JSON.parse(JSON.stringify(it)), moved: false };
            } else { S.sel = -1; draw(); return; }
        } else {
            if (full()) { setTool('select'); draw(); return; }
            snap();
            const tool = S.tool, tp = annotActiveTpl(tool), L = tp ? Object.assign(annotLast(tool), annotStyleOk(tool, tp.s)) : annotLast(tool);
            let a;
            if (tool === 'long' || tool === 'short') { a = { t: tool, c: L.c, c2: L.c2 }; shapePos(a, p, p); }
            else if (tool === 'hline') a = { t: 'hline', y: p.y, c: L.c, w: L.w, d: L.d };
            else if (tool === 'rect') a = { t: 'rect', x1: p.x, y1: p.y, x2: p.x, y2: p.y, c: L.c, c2: L.c2, x: L.x || 0 };
            else if (tool === 'mark') a = { t: 'mark', x: p.x, y: p.y, n: nextMark(), c: L.c };
            else if (tool === 'arrow') a = { t: 'arrow', x1: p.x, y1: p.y, x2: p.x, y2: p.y, c: L.c, w: L.w, d: L.d };
            else if (tool === 'text') a = { t: 'text', x: p.x, y: p.y, s: '', c: L.c, z: L.z, b: L.b };
            else a = { t: 'note', ax: p.x, ay: p.y, x: p.x, y: p.y, s: '', c: L.c, c2: L.c2, z: L.z, b: L.b };
            S.items.push(a); S.sel = S.items.length - 1; S.drag = { m: 'new', p0: p, moved: false };
        }
        try { layer.setPointerCapture(e.pointerId); } catch (x) {}
        draw();
    });
    layer.addEventListener('pointermove', e => {
        if (!S.drag) return;
        S.shift = e.shiftKey;
        let p = pt(e);
        const a = S.items[S.sel]; if (!a) return;
        if (S.drag.m === 'h') resize(a, S.drag.k, p);
        else if (S.drag.m === 'move') {
            if (!S.drag.moved && (Math.abs(p.x - S.drag.p0.x) + Math.abs(p.y - S.drag.p0.y)) * S.kk < 3) return;
            if (!S.drag.moved) { S.undo.push(JSON.stringify(S.items.map((x, i) => i === S.sel ? S.drag.o : x))); S.redo = []; S.drag.moved = true; }
            move(a, S.drag.o, p.x - S.drag.p0.x, p.y - S.drag.p0.y);
        } else {
            S.drag.moved = S.drag.moved || (Math.abs(p.x - S.drag.p0.x) + Math.abs(p.y - S.drag.p0.y)) * S.kk > 6;
            if (a.t === 'long' || a.t === 'short') shapePos(a, S.drag.p0, p);
            else if (a.t === 'arrow') { p = snap45(a.x1, a.y1, p); a.x2 = p.x; a.y2 = p.y; }
            else if (a.t === 'rect') { a.x2 = p.x; a.y2 = p.y; }
            else if (a.t === 'hline') a.y = p.y;
            else if (a.t === 'mark' || a.t === 'note') { a.x = p.x; a.y = p.y; }
        }
        draw();
    });
    function endDrag() {
        if (!S.drag) return;
        const d = S.drag, a = S.items[S.sel];
        S.drag = null;
        if (d.m === 'new' && a) {
            if (!d.moved) { // a click: a sensible standard size
                const u = S.u;
                if (a.t === 'long' || a.t === 'short') { const p0 = d.p0; p0.x = Math.min(p0.x, S.W - 300 * u); shapePos(a, p0, { x: p0.x + 280 * u, y: a.t === 'long' ? p0.y - 130 * u : p0.y + 130 * u }); }
                else if (a.t === 'arrow') { a.x2 = annotClamp(a.x1 + 130 * u, 0, S.W); a.y2 = annotClamp(a.y1 - 110 * u, 0, S.H); }
                else if (a.t === 'note') { a.x = annotClamp(a.ax + 70 * u, 0, S.W - 240 * u); a.y = annotClamp(a.ay - 120 * u, 10 * u, S.H - 80 * u); }
                else if (a.t === 'rect') { a.x2 = annotClamp(a.x1 + 240 * u, 0, S.W); a.y2 = annotClamp(a.y1 + 120 * u, 0, S.H); }
            }
            setTool('select');
            if (a.t === 'text' || a.t === 'note') { startEdit(S.sel, true); return; }
        }
        if (d.m !== 'move' || d.moved) changed();
        draw();
    }
    layer.addEventListener('pointerup', endDrag);
    layer.addEventListener('pointercancel', endDrag);

    // ----- text, typed in place -----
    function startEdit(i, isNew) {
        const a = S.items[i]; if (!a) return;
        if (!isNew) snap();
        S.editNew = !!isNew; S.editOrig = a.s; S.editing = i; S.sel = i; closePop();
        ed.value = a.s; ed.style.display = 'block'; ed.style.fontSize = a.z + 'px';
        ed.style.color = annotBase(a.t === 'note' ? a.c2 : a.c); ed.style.fontWeight = a.b ? 600 : 400;
        ed.style.textShadow = a.t === 'text' ? '0 0 3px rgba(10,11,13,.9)' : 'none';
        draw();
        ed.focus(); ed.select();
        setTimeout(() => { if (S.editing >= 0) ed.focus(); }, 0);
    }
    function posEd() {
        if (S.editing < 0) return;
        const a = S.items[S.editing], g = layer.querySelector(`[data-i="${S.editing}"]`);
        if (!a || !g) return;
        const note = a.t === 'note', f = a.z, pad = note ? 8 : 0, bb = g.querySelector('text').getBBox(), kk = S.kk;
        const base = note ? a.y * kk + pad + f * .92 : a.y * kk;
        ed.style.left = (a.x * kk + pad) + 'px'; ed.style.top = (base - f * 1.045) + 'px';
        ed.style.width = (Math.max(bb.width * kk, f) + f * 2) + 'px'; ed.style.height = (ed.value.split('\n').length * f * 1.25 + 2) + 'px';
    }
    function endEdit() {
        if (S.editing < 0) return;
        const i = S.editing, a = S.items[i];
        S.editing = -1; ed.style.display = 'none';
        if (a) {
            a.s = ed.value.replace(/\s+$/, '').slice(0, ANNOT_TEXT_MAX);
            if (!a.s) { S.items.splice(i, 1); S.sel = -1; if (S.editNew) S.undo.pop(); }
            else if (!S.editNew && a.s === S.editOrig) S.undo.pop();
        }
        changed(); draw();
    }
    ed.addEventListener('input', () => { if (S.editing >= 0 && S.items[S.editing]) { S.items[S.editing].s = ed.value.slice(0, ANNOT_TEXT_MAX); draw(); } });
    ed.addEventListener('blur', endEdit);
    ed.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ed.blur(); }
        else if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); // typing never reaches the app shortcuts
    });

    // ----- actions -----
    function setTool(t) { S.tool = t; toolsState(); }
    function removeSel() { if (S.sel < 0) return; snap(); S.items.splice(S.sel, 1); S.sel = -1; closePop(); changed(); draw(); }
    function doUndo() { if (!S.undo.length) return; S.redo.push(JSON.stringify(S.items)); setItems(JSON.parse(S.undo.pop())); S.sel = -1; closePop(); changed(); draw(); buildPop(); }
    function doRedo() { if (!S.redo.length) return; S.undo.push(JSON.stringify(S.items)); setItems(JSON.parse(S.redo.pop())); S.sel = -1; closePop(); changed(); draw(); buildPop(); }
    function doCopy() { if (S.sel < 0) return false; annotClip = { W: S.W, H: S.H, key: S.key, a: JSON.parse(JSON.stringify(S.items[S.sel])) };
        // The clipboard gets a line of text, so an older copied picture is not pasted as a screenshot instead
        try { navigator.clipboard.writeText('VWS Journal drawing').catch(() => {}); } catch (x) {} showToast('Copied. Ctrl V pastes it here or on another screenshot.', 'info', { duration: 2200 }); return true; }
    function doPaste() {
        if (!annotClip || full()) return false;
        snap();
        const a = JSON.parse(JSON.stringify(annotClip.a)), fx = S.W / annotClip.W, fy = S.H / annotClip.H;
        ['x', 'x1', 'x2', 'ax'].forEach(k => { if (k in a && !(k === 'x' && a.t === 'rect')) a[k] *= fx; });
        ['y', 'y1', 'y2', 'ay', 'e', 'tp', 'sl'].forEach(k => { if (k in a) a[k] *= fy; });
        if (annotClip.key === S.key) move(a, a, 16 / S.kk, 16 / S.kk);
        if (a.t === 'mark') a.n = nextMark();
        S.items.push(a); S.sel = S.items.length - 1; closePop(); setTool('select'); changed(); draw();
        return true;
    }
    function nudge(dx, dy) { const a = S.items[S.sel]; if (!a) return; snap(); move(a, a, dx / S.kk, dy / S.kk); changed(); draw(); }
    async function copyPicture() {
        if (!S.img || !S.shown) return;
        if (S.editing >= 0) endEdit();
        const keep = S.sel; S.sel = -1; closePop(); draw();
        const inner = layer.innerHTML;
        S.sel = keep; draw();
        try {
            const css = await annotFontCss();
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S.W}" height="${S.H}" viewBox="0 0 ${S.W} ${S.H}"><style>${css}</style>${inner}</svg>`;
            const over = new Image();
            await new Promise((ok, no) => { over.onload = ok; over.onerror = no; over.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
            const cv = document.createElement('canvas'); cv.width = S.W; cv.height = S.H;
            const ctx = cv.getContext('2d');
            ctx.drawImage(S.img, 0, 0, S.W, S.H); ctx.drawImage(over, 0, 0, S.W, S.H);
            const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
            const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vws-journal-screenshot.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                showToast('Picture copied, with your drawings.', 'success', { duration: 5000, action: { label: 'Download', onClick: download } });
            } catch (err) {
                showToast('The picture could not be copied.', 'error', { duration: 6000, action: { label: 'Download', onClick: download } });
            }
        } catch (err) { console.error(err); showToast('The picture could not be made.', 'error'); }
    }

    tools.addEventListener('click', e => {
        const c = e.target.closest('.annot-caret');
        if (S.editing >= 0) endEdit();
        if (c) {
            const sm = S.popMode === 'rail' && S.railTool === c.dataset.rail;
            closePop(); S.sel = -1;
            if (!sm) { S.popMode = 'rail'; S.railTool = c.dataset.rail; S.railEl = c; }
            draw(); buildPop(); return;
        }
        const b = e.target.closest('.annot-tool'); if (!b) return;
        if (b.dataset.tool) { setTool(b.dataset.tool); closePop(); if (b.dataset.tool !== 'select') S.sel = -1; draw(); buildPop(); return; }
        const d = b.dataset.do;
        if (d === 'undo') doUndo();
        else if (d === 'redo') doRedo();
        else if (d === 'copy') copyPicture();
        else if (d === 'eye') { S.hidden = !S.hidden; S.sel = -1; closePop(); draw(); buildPop(); }
        else if (d === 'clear' && S.items.length) { snap(); setItems([]); S.sel = -1; closePop(); changed(); draw(); buildPop(); showToast('All drawings removed.', 'info', { duration: 6000, action: { label: 'Undo', onClick: doUndo } }); }
    });
    tools.querySelector('.annot-grip').addEventListener('pointerdown', e => {
        e.preventDefault();
        const r = tools.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        const mv = ev => {
            tools.style.left = annotClamp(ev.clientX - ox, 8, window.innerWidth - r.width - 8) + 'px';
            tools.style.top = annotClamp(ev.clientY - oy, 8, window.innerHeight - r.height - 8) + 'px';
            if (S.popMode === 'rail') placePop();
        };
        const up = () => {
            window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
            if (!S.img) return;
            const ir = S.img.getBoundingClientRect(), tr = tools.getBoundingClientRect();
            annotUiGet().bar[kind] = [Math.round(tr.left - (ir.left + ir.width / 2 - tr.width / 2)), Math.round(tr.top - (ir.top - tr.height - 10))];
            annotUiSave();
        };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    bar.addEventListener('click', e => {
        const b = e.target.closest('button'), a = S.items[S.sel]; if (!b || !a) return;
        if (b.dataset.f) { const f = b.dataset.f, sm = S.popMode === 'c' && S.popField === f; closePop(); if (!sm) { S.popMode = 'c'; S.popField = f; } S.pickOn = false; S.mineEdit = false; placeBar(); buildPop(); return; }
        if (b.dataset.act === 'tpl') { const st = S.popMode === 'tpl'; closePop(); if (!st) S.popMode = 'tpl'; placeBar(); buildPop(); return; }
        if (b.dataset.k) { snap(); a[b.dataset.k] = +b.dataset.v; annotSetLast(a.t, b.dataset.k, +b.dataset.v); changed(); draw(); if (S.popMode) buildPop(); return; }
        if (b.dataset.tg) { snap(); a[b.dataset.tg] = a[b.dataset.tg] ? 0 : 1; annotSetLast(a.t, b.dataset.tg, a[b.dataset.tg]); changed(); draw(); if (S.popMode) buildPop(); return; }
        if (b.dataset.act === 'del') { removeSel(); return; }
        if (b.dataset.act === 'dup') {
            if (full()) return;
            snap(); const d = JSON.parse(JSON.stringify(a)); move(d, d, 16 / S.kk, 16 / S.kk); if (d.t === 'mark') d.n = nextMark();
            S.items.push(d); S.sel = S.items.length - 1; closePop(); changed(); draw();
        }
    });
    pop.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        const act = b.dataset.act;
        if (act && act.charAt(0) === 't') { tplAct(act, b.dataset.id); return; }
        if (b.dataset.c) {
            if (S.mineEdit && b.parentNode.classList.contains('annot-mine')) {
                const cfg = annotCfgW(), i = cfg.swatches.indexOf(b.dataset.c);
                if (i >= 0) cfg.swatches.splice(i, 1);
                if (!cfg.swatches.length) S.mineEdit = false;
                annotCfgChanged(); buildPop(); return;
            }
            setColour(b.dataset.c); return;
        }
        if (act === 'mine') { S.mineEdit = !S.mineEdit; buildPop(); return; }
        if (act === 'plus') { S.pickOn = !S.pickOn; S.mineEdit = false; if (S.pickOn && S.items[S.sel]) S.hsv = annotHexHsv(annotBase(S.items[S.sel][S.popField] || '#ffffff')); buildPop(); return; }
        if (act === 'addc') {
            const c = annotHsvHex(S.hsv.h, S.hsv.s, S.hsv.v), cfg = annotCfgW();
            if (!cfg.swatches.includes(c) && cfg.swatches.length < ANNOT_SWATCH_MAX) { cfg.swatches.push(c); annotCfgChanged(); }
            S.pickOn = false; setColour(c);
        }
    });
    pop.addEventListener('change', e => { if (e.target.dataset.in === 'opa') S.opaSnap = false; });
    pop.addEventListener('input', e => {
        const k = e.target.dataset.in, a = S.items[S.sel];
        if (k === 'opa' && a) {
            if (!S.opaSnap) { snap(); S.opaSnap = true; }
            a[S.popField] = annotWithAlpha(a[S.popField], +e.target.value / 100); annotSetLast(a.t, S.popField, a[S.popField]);
            e.target.nextElementSibling.textContent = e.target.value + '%';
            changed(); draw(); return;
        }
        if (k === 'hue') { S.hsv.h = +e.target.value; syncPick(); }
        if (k === 'hex') { const v = e.target.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { S.hsv = annotHexHsv(v[0] === '#' ? v : '#' + v); syncPick(); } }
    });
    pop.addEventListener('pointerdown', e => {
        const sv = e.target.closest('.annot-sv'); if (!sv) return;
        e.preventDefault();
        const mv = ev => { const r = sv.getBoundingClientRect(); S.hsv.s = annotClamp((ev.clientX - r.left) / r.width, 0, 1); S.hsv.v = 1 - annotClamp((ev.clientY - r.top) / r.height, 0, 1); syncPick(); };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); mv(e);
    });
    pop.addEventListener('keydown', e => {
        const k = e.target.dataset && e.target.dataset.in;
        if (!k) return;
        if (e.key === 'Enter' && (k === 'tpname' || k === 'tpren')) { e.preventDefault(); e.stopPropagation(); tplAct(k === 'tpname' ? 'tsave' : 'trenok'); }
        else if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
    });
    [root, tools].forEach(el => { el.addEventListener('pointerenter', () => { S.hot = true; }); el.addEventListener('pointerleave', () => { S.hot = false; }); });
    // A click next to the panels closes them
    root.addEventListener('pointerdown', e => { if (S.popMode && !e.target.closest('.annot-pop, .annot-bar, .annot-layer')) { closePop(); draw(); buildPop(); } });
    // Beside the form: an image dropped on the screenshot is added, as before
    if (kind === 'stage') {
        root.addEventListener('dragover', e => { e.preventDefault(); });
        root.addEventListener('drop', async e => {
            e.preventDefault();
            const files = [...((e.dataTransfer && e.dataTransfer.files) || [])].filter(f => f.type && f.type.startsWith('image/'));
            for (const f of files) if (typeof handleImageFile === 'function') await handleImageFile(f);
        });
    }

    // ----- shown on an image, or hidden -----
    function hide() {
        if (S.editing >= 0) endEdit();
        S.shown = false; S.key = null; S.e = null; S.items = []; S.sel = -1; S.drag = null; closePop(); S.token++;
        root.style.display = 'none'; tools.style.display = 'none'; bar.classList.remove('is-on'); pop.classList.remove('is-on');
        ro.disconnect();
        if (S.img) S.img.removeEventListener('load', onLoad);
        S.img = null; S.hot = false;
    }
    function onLoad() { if (S.img) show(S.img, S.url, true); }
    async function show(img, url, again) {
        const key = annotOn() ? annotKeyOf(url) : null;
        if (!key || !img) { hide(); return false; }
        if (S.shown && S.key === key && S.img === img && !again) { S.ro = !annotCanWrite(); place(); return true; }
        if (S.editing >= 0) endEdit();
        const token = ++S.token;
        if (S.img && S.img !== img) { S.img.removeEventListener('load', onLoad); ro.disconnect(); }
        S.img = img; S.url = url;
        img.removeEventListener('load', onLoad); img.addEventListener('load', onLoad);
        if (!img.complete || !img.naturalWidth) { root.style.display = 'none'; tools.style.display = 'none'; S.shown = false; return true; }
        const W = img.naturalWidth, H = img.naturalHeight;
        const entry = await annotLoad(key, W, H);
        if (token !== S.token) return true;
        if (S.key !== key) { S.undo = []; S.redo = []; S.sel = -1; S.tool = 'select'; closePop(); }
        S.key = key; S.e = entry; S.items = entry.items; S.W = entry.W; S.H = entry.H; S.u = entry.W / 1600; S.ro = !annotCanWrite(); S.shown = true;
        layer.setAttribute('viewBox', `0 0 ${S.W} ${S.H}`);
        ro.disconnect(); ro.observe(img);
        place();
        return true;
    }

    // ----- keys (annotKey decides which surface gets them) -----
    function key(e) {
        if (!S.shown || S.ro) return false;
        const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
        if (mod && !e.altKey) {
            if (k === 'y' || (k === 'z' && e.shiftKey)) { doRedo(); return true; }
            if (k === 'z') { doUndo(); return true; }
            if (k === 'c') return doCopy();
            return false;
        }
        if (e.altKey || S.hidden) return false;
        // Tool letters only in the enlarged view: in Add / Edit Trade plain letters belong to the form (W, L, B, C, 1 to 9)
        if (S.kind === 'viewer' && ANNOT_KEYS[k]) { setTool(ANNOT_KEYS[k]); closePop(); if (ANNOT_KEYS[k] !== 'select') S.sel = -1; draw(); buildPop(); return true; }
        if ((k === 'delete' || k === 'backspace') && S.sel >= 0) { removeSel(); return true; }
        if (S.sel >= 0 && k.indexOf('arrow') === 0) { const st = e.shiftKey ? 10 : 1; nudge(k === 'arrowleft' ? -st : k === 'arrowright' ? st : 0, k === 'arrowup' ? -st : k === 'arrowdown' ? st : 0); return true; }
        return false;
    }
    // Esc: first the text, the panel, the tool, the selection; only then the screenshot or the form closes
    function escape() {
        if (!S.shown) return false;
        if (S.editing >= 0) { ed.blur(); return true; }
        if (S.popMode) { closePop(); draw(); buildPop(); return true; }
        if (S.tool !== 'select') { setTool('select'); return true; }
        if (S.sel >= 0) { S.sel = -1; draw(); return true; }
        return false;
    }
    function busy() { return S.shown && (S.sel >= 0 || S.editing >= 0 || (document.activeElement && (pop.contains(document.activeElement) || ed === document.activeElement))); }

    hide();
    return { S, show, hide, place, draw, key, escape, busy, paste: doPaste, root, tools };
}

// Aspekta inside the copied picture (an SVG drawn to a canvas cannot load the page's fonts)
let annotFontCssText = null;
async function annotFontCss() {
    if (annotFontCssText !== null) return annotFontCssText;
    let css = '';
    for (const w of [400, 600]) {
        try {
            const buf = await (await fetch(`fonts/Aspekta-${w}.woff2`)).arrayBuffer(), bytes = new Uint8Array(buf);
            let bin = '';
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
            css += `@font-face{font-family:'Aspekta';src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');font-weight:${w};font-style:normal}`;
        } catch (e) { /* the picture is made with the system font */ }
    }
    annotFontCssText = css;
    return css;
}

// ---------- hooks for storage.js, shots.js and ui.js ----------
function annotViewer() { return annotSurfaces.viewer || (annotSurfaces.viewer = annotSurface('viewer', imageViewerModal)); }
function annotStage() { return annotSurfaces.stage || (annotSurfaces.stage = annotSurface('stage', tradeModal)); }
// The enlarged view opened or shows another screenshot
function annotViewerSync() {
    if (!annotOn()) return;
    const open = imageViewerModal.classList.contains('active');
    if (!open) { if (annotSurfaces.viewer) annotSurfaces.viewer.hide(); imageViewerModal.classList.remove('annot-on'); return; }
    const url = enlargedImage.getAttribute('src') || '';
    const has = !!annotKeyOf(url);
    imageViewerModal.classList.toggle('annot-on', has);
    annotViewer().show(enlargedImage, url);
}
function annotViewerClosed() {
    if (!annotOn()) return;
    if (annotSurfaces.viewer) annotSurfaces.viewer.hide();
    imageViewerModal.classList.remove('annot-on');
    annotFlush();
    if (annotSurfaces.stage && annotSurfaces.stage.S.shown) annotSurfaces.stage.draw(); // the form shows what was drawn in the enlarged view
}
// The large screenshot beside Add / Edit Trade was drawn again (shots.js)
function annotStageSync() {
    if (!annotOn()) return;
    const open = typeof shotsSt !== 'undefined' && shotsSt.open;
    const img = open ? document.querySelector('#shots-stage .shots-frame img') : null;
    if (!img) {
        if (annotSurfaces.stage) annotSurfaces.stage.hide();
        if (!open) { annotFlush(); annotStore.forEach((e, k) => { if (k.startsWith('mem:')) annotStore.delete(k); }); }
        return;
    }
    annotStage().show(img, img.getAttribute('src') || '');
}
function annotActive() {
    const v = annotSurfaces.viewer, s = annotSurfaces.stage;
    if (v && v.S.shown && imageViewerModal.classList.contains('active')) return v;
    if (s && s.S.shown && !imageViewerModal.classList.contains('active')) return s;
    return null;
}
// Esc in the enlarged view (storage.js) and in the form (ui.js): true = handled here
function annotEscape(where) {
    if (!annotOn()) return false;
    const s = where === 'viewer' ? annotSurfaces.viewer : annotSurfaces.stage;
    if (!s || !s.S.shown) return false;
    if (where === 'stage' && !(s.S.editing >= 0 || s.S.popMode || s.S.hot)) return false;
    return s.escape();
}
// ← → in the enlarged view move the selected element, not the carousel (shots.js asks)
function annotKeysBusy() { const v = annotSurfaces.viewer; return !!(annotOn() && v && v.busy()); }

// ---------- cards and rows: a small mark when a screenshot of the trade has drawings ----------
// Nothing is kept in the journal for this: the app looks for the drawing files of the trades on screen (one day).
const annotHas = new Map(); // file -> true / false, for this session
const ANNOT_MARK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18l4-11 3.5 9 3.5-11 3.5 9L21 8"/></svg>';
async function annotFileHas(file) {
    if (annotHas.has(file)) return annotHas.get(file);
    let has = false;
    const e = annotStore.get(file);
    if (e) { if (e.ready) await e.ready; has = e.items.length > 0; }
    else { try { const imgDir = await dirHandle.getDirectoryHandle('img'); await imgDir.getFileHandle(file + '.json'); has = true; } catch (x) { has = false; } }
    annotHas.set(file, has);
    return has;
}
// A drawing file was written or removed: the mark follows at once
function annotMark(file, has) {
    if (annotHas.get(file) === has) return;
    annotHas.set(file, has);
    annotDecorate();
}
let annotDecorateRun = 0;
async function annotDecorate() {
    if (!annotOn() || !dirHandle) return;
    const run = ++annotDecorateRun;
    for (const el of document.querySelectorAll('#trades-list [data-trade-id]')) {
        const t = appData.trades.find(x => x.id === el.dataset.tradeId);
        let has = false;
        for (const f of tradeShotFiles(t)) { if (await annotFileHas(f)) { has = true; break; } }
        if (run !== annotDecorateRun) return; // a newer run took over
        if (!el.isConnected) continue;
        const old = el.querySelector('.annot-card-badge, .annot-row-badge');
        if (!has) { if (old) old.remove(); continue; }
        if (old) continue;
        const mark = cls => `<span class="${cls}" role="img" title="Has drawings" aria-label="Has drawings">${ANNOT_MARK_ICON}</span>`;
        if (el.classList.contains('trade-row')) {
            let w = el.querySelector('.shots-row-wrap');
            const th = el.querySelector('.row-main > .row-thumb');
            if (!w && th) { w = document.createElement('span'); w.className = 'shots-row-wrap'; th.replaceWith(w); w.appendChild(th); }
            if (w) w.insertAdjacentHTML('beforeend', mark('annot-row-badge'));
        } else {
            const a = el.querySelector('.card-image-area'); if (!a) continue;
            a.insertAdjacentHTML('beforeend', mark('annot-card-badge'));
            const cnt = a.querySelector('.shots-card-badge'), pen = a.querySelector('.annot-card-badge');
            if (cnt) pen.style.right = (10 + cnt.offsetWidth + 6) + 'px'; // left of the screenshot count
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    if (!annotOn()) return;
    document.documentElement.classList.add('annot-feature');
    document.addEventListener('keydown', e => {
        const s = annotActive();
        if (!s || e.isComposing) return;
        const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
        if (typing) return;
        // Beside the form: only with an element selected and the pointer on the screenshot or the bar, so the form keeps its keys
        if (s.S.kind === 'stage' && !(s.S.hot && (s.S.sel >= 0 || e.ctrlKey || e.metaKey))) return;
        if (document.querySelector('.app-dialog-overlay')) return;
        if (e.key === 'Escape' || e.key === 'Tab' || e.key === 'Enter') return;
        if (s.key(e)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    // Ctrl V: a copied picture is a new screenshot (ui.js); otherwise a copied element is pasted
    document.addEventListener('paste', e => {
        const s = annotActive();
        if (!s || !annotClip || s.S.ro) return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        if (s.S.kind === 'stage' && !s.S.hot) return;
        const items = (e.clipboardData && e.clipboardData.items) || [];
        if ([...items].some(i => i.type && i.type.startsWith('image/'))) return;
        e.preventDefault(); e.stopPropagation();
        s.paste();
    }, true);
    window.addEventListener('resize', () => { Object.values(annotSurfaces).forEach(s => { if (s.S.shown) s.place(); }); });
    window.addEventListener('pagehide', () => { annotFlush(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) annotFlush(); });
});
