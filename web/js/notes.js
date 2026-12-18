// The notes: the Notes tab of the history, beside its Variables. A list of them, pinned first, then the newest; a
// note opens to be written in, plain text, as a note of a phone is: its first line its title. A line that starts
// with [ ] has a tick box, which a click ticks; a line that ends in = shows its answer after it, worked out
// as the calculator would, and rent = 1200 lets a line below use rent.
// Kept in localStorage, and in chrome.storage.sync where the page has it, the extension's: the notes follow the user
// to each browser signed in to the same account. The website has no sync, and keeps them in this browser only.
// Given what they take from the calculator as c, and filling part with what the calculator takes from them
(function (window) {
    'use strict';

    window.CalcNotes = function (c, part) {
        var tr = c.tr, notify = c.notify,
            SYNC = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync ? chrome.storage.sync : null,
            PREFIX = 'note_', // the key of a note in sync: note_<id>; of the rest of a long one, note_<id>_1, note_<id>_2…
            PART = 6000, // bytes of the text of a note in each item of sync, under its 8192 for the key, the text and the rest
            SAVE_AFTER = 400, // ms of no typing, then kept in localStorage
            PUSH_AFTER = 2000, // and sent to sync: it takes 1800 writes an hour, 120 a minute
            PUSH_AT_MOST = 10000, // while typing on and on, sent anyway
            CURRENCY = /[$€£¥₹]/g,
            // a cloud struck through: a note that did not fit in sync
            LOCAL_ICON = '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M4.5 12.5h7a3 3 0 0 0 .6-5.9A4.5 4.5 0 0 0 4 6.2a3.2 3.2 0 0 0 .5 6.3z" /><path d="M2 2l12 12" /></svg>',
            // the pin of a note of the list: a pushpin leaning right, its head at the top right; filled while it is pinned.
            // Moved 1 down, and 1.3 left, so its outline, turned, is in the middle of its circle, its heavy head not to the right
            PIN = '<svg class="calc-pin-on" viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
                '<g transform="translate(-1.3 1) rotate(45 8 8)"><path d="M5.2 1.5h5.6v1.3H9.4v2.9l2.4 2.7v1H4.2v-1l2.4-2.7V2.8H5.2z" /><path d="M8 9.4v5.1" /></g></svg>',
            // a cloud: a note in sync
            CLOUD_ICON = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M4.5 12.5h7a3 3 0 0 0 .6-5.9A4.5 4.5 0 0 0 4 6.2a3.2 3.2 0 0 0 .5 6.3z" /></svg>',
            usedBytes = 0, // of sync, as the line under the list said last, for the tip of a note's cloud
            // the + of New note, in the head and under No notes yet, as the graph's for another curve
            PLUS = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v10M3 8h10" /></svg>',
            // a line of a checklist: its indent, with the mark of its direction if it has one (withMark), a dash, and its box
            BOX = /^([\s\u200e\u200f]*)(- )?(\[([ \u2002xX])\])(?= |$)/,
            LIST = /^([\s\u200e\u200f]*)((?:- )?\[[ \u2002xX]\] |[-•*] |(\d+)([.)]) )/, // and any line of a list, which Enter goes on with
            PREFIX_ANY = /^([\s\u200e\u200f]*)(?:- )?(?:\[[ \u2002xX]\] ?|[-•*] |\d+[.)] )?/, // a list's mark of any kind, at the start of a line
            // A box not ticked is written with an en space, [\u2002], as wide as the x of a ticked one, [x]: so the text after
            // it does not move as it is ticked. Copied, saved and exported with a space, [ ], as other notes write it
            OPEN = '[\u2002]',
            MARKS = /[\u200e\u200f]/g, // the marks of direction a list's line may have after its box, dash or number
            RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/, // a letter of a language written right to left
            panel = c.past,
            box = panel.querySelector('.calc-notes'), // the list of the notes, with its search
            newButton = panel.querySelector('.calc-past-new'),
            notes = [], // {id, text, pin, at: written, v: changed, made, k: parts in sync, dirty: not sent yet, gone: deleted}
            own = {}, // the ids of the notes changed in this page: only it sends them, not every page that keeps them too
            pulled = false, // sync read once: the notes left unsent when the calculator last closed sent by the first pull
            openId = null, // the note being written in
            memo = { key: null, r: null }, // the results of the note open, worked out once for its text
            saveTimer = 0,
            pushTimer = 0,
            pushFirst = 0, // when the first change not sent yet was made
            fullSaid = false, // that sync is full, said once
            lastGone = null, // the note deleted last, for its Undo
            undoTimer = 0,
            pullTimer = 0,
            replacing = false, // text being put in by the code: its input waits till the caret is placed
            search, searchBox, list, undoBar, edit, mirror, text;

        // ---------------- the notes kept ---------------- //

        function loadNotes() {
            var s = c.stored('notes');
            return Array.isArray(s) ? s.filter(function (n) { return n && typeof n.id === 'string' && typeof n.text === 'string'; }) : [];
        }

        // kept as the calculator keeps the rest: its own save, heard as a change, not read again (main.js)
        function save() {
            clearTimeout(saveTimer);
            saveTimer = 0;
            c.store('notes', notes);
        }

        function saveSoon() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(save, SAVE_AFTER);
        }

        function find(id) {
            for (var i = 0; i < notes.length; i++) if (notes[i].id === id) return notes[i];
            return null;
        }

        function shownNotes() {
            return notes.filter(function (n) { return !n.gone; });
        }

        // a change of a note: kept, and sent to sync a moment after the typing stops
        function changed(n) {
            n.v = Date.now();
            n.dirty = true;
            own[n.id] = true;
            saveSoon();
            pushSoon();
        }

        function pushSoon() {
            if (!SYNC) return;
            if (!pushFirst) pushFirst = Date.now();
            clearTimeout(pushTimer);
            pushTimer = setTimeout(push, Math.max(0, Math.min(PUSH_AFTER, pushFirst + PUSH_AT_MOST - Date.now())));
        }

        // The text in pieces of at most PART bytes as sync counts them, in UTF-8 and as JSON writes it
        function pieces(s) {
            var out = [], from = 0, size = 0, i, code, n;
            for (i = 0; i < s.length; i += n) {
                code = s.codePointAt(i);
                n = code > 0xffff ? 2 : 1;
                size += code < 0x20 ? 6 : code === 34 || code === 92 ? 2 : code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
                if (size > PART) {
                    out.push(s.slice(from, i));
                    from = i;
                    size = 0;
                    n = 0; // this character the first of the next piece
                }
            }
            out.push(s.slice(from));
            return out;
        }

        // What a note changed here sends: its items written, the pieces it no longer has taken out; or, deleted, all of it
        function jobOf(n) {
            var parts = n.gone ? [] : pieces(n.text), set = {}, remove = [], i;
            if (!n.gone) {
                set[PREFIX + n.id] = { t: parts[0], p: n.pin ? 1 : 0, at: n.at, v: n.v, m: n.made, k: parts.length - 1 };
                for (i = 1; i < parts.length; i++) set[PREFIX + n.id + '_' + i] = parts[i];
            } else {
                remove.push(PREFIX + n.id);
            }
            for (i = Math.max(parts.length, 1); i <= (n.k || 0); i++) remove.push(PREFIX + n.id + '_' + i);
            return { id: n.id, v: n.v, k: Math.max(parts.length - 1, 0), gone: !!n.gone, set: set, remove: remove };
        }

        // written first, then its old pieces taken out: a note that does not fit keeps the one sync has
        function send(job) {
            return (Object.keys(job.set).length ? SYNC.set(job.set) : Promise.resolve()).then(function () {
                return job.remove.length ? SYNC.remove(job.remove) : null;
            });
        }

        // sent: it is in sync as it is here, unless it changed again since, and it is not on this device only any more
        function sentJob(job) {
            var n = find(job.id);
            if (!n) return;
            n.k = job.k;
            n.local = false;
            if (n.v === job.v) n.dirty = false;
        }

        // what does not fit, and will not on trying again: too many bytes in all or in an item, or too many items. Too many
        // writes for now is not
        function full(err) {
            return /QUOTA_BYTES|MAX_ITEMS/.test(String(err && err.message));
        }

        // Every note changed here, sent to sync in one write. Where they do not all fit, each one on its own, the
        // deleted first, which makes room: what fits is synced, and what does not stays on this device, marked so,
        // and is sent again with the next change, as deleting or shortening a note may make room. Sent again later
        // where sync was busy
        function push() {
            var jobs, all = { set: {}, remove: [] };
            clearTimeout(pushTimer);
            pushTimer = 0;
            pushFirst = 0;
            if (!SYNC) return;
            jobs = notes.filter(function (n) {
                return n.dirty && !(!n.gone && n.id === openId && !n.text.trim()); // a new note, empty, is not sent
            }).map(jobOf);
            if (!jobs.length) return;
            jobs.forEach(function (job) {
                Object.assign(all.set, job.set);
                all.remove = all.remove.concat(job.remove);
            });
            send(all).then(function () {
                jobs.forEach(sentJob);
                pushed();
            }, function (err) {
                if (!full(err)) return setTimeout(pushSoon, 60000); // too many writes for now
                jobs.sort(function (a, b) { return (b.gone ? 1 : 0) - (a.gone ? 1 : 0); });
                jobs.reduce(function (chain, job) {
                    return chain.then(function () {
                        return send(job).then(function () { sentJob(job); }, function (e) {
                            var n = find(job.id);
                            if (!full(e)) throw e;
                            if (n) n.local = true;
                        });
                    });
                }, Promise.resolve()).then(function () {
                    if (!fullSaid && notes.some(function (n) { return n.local; })) notify('Notes too big to sync: kept on this device');
                    fullSaid = true;
                    pushed();
                }, function () {
                    pushed();
                    setTimeout(pushSoon, 60000);
                });
            });
        }

        // after a push: the deleted ones sent gone for good, kept, and the list and how much of sync is used shown
        function pushed() {
            notes = notes.filter(function (n) { return !(n.gone && !n.dirty); });
            save();
            if (list && !box.hidden && edit.hidden) renderList();
            else usage();
        }

        // A warning under the list when sync is near its end, or full with a note that did not fit; nothing till then.
        // Not on the website, which has no sync, nor where the browser cannot tell
        function usage() {
            var line = box.querySelector('.calc-notes-usage');
            if (!line) return;
            if (!SYNC || typeof SYNC.getBytesInUse !== 'function') {
                line.hidden = true;
                return;
            }
            Promise.resolve(SYNC.getBytesInUse(null)).then(function (bytes) {
                usedBytes = bytes;
                var quota = SYNC.QUOTA_BYTES || 102400, values = { used: Math.ceil(bytes / 1024), all: Math.round(quota / 1024) },
                    local = notes.some(function (n) { return n.local && !n.gone; });
                line.hidden = !local && bytes < quota * 0.9;
                line.textContent = local ? tr('Sync is full: {used} KB of {all} KB', values) : tr('Sync is almost full: {used} KB of {all} KB', values);
            }, function () {
                line.hidden = true;
            });
        }

        // the notes in sync, from what it holds: a note whose pieces have not all come yet is left out till they have
        function readSync(all) {
            var out = {};
            Object.keys(all || {}).forEach(function (key) {
                var m = /^note_([a-z0-9]+)$/.exec(key), v = all[key], t, i;
                if (!m || !v || typeof v.t !== 'string') return;
                t = v.t;
                for (i = 1; i <= (v.k | 0); i++) {
                    if (typeof all[key + '_' + i] !== 'string') return;
                    t += all[key + '_' + i];
                }
                out[m[1]] = { id: m[1], text: t, pin: !!v.p, at: +v.at || 0, v: +v.v || +v.at || 0, made: +v.m || +v.at || 0, k: v.k | 0 };
            });
            return out;
        }

        // What sync holds, put together with what is here: of a note changed in both, the newer; a note not in sync
        // any more was deleted elsewhere, unless it is new here and not sent yet
        function merge(remote) {
            var kept = [], moved = false;
            notes.forEach(function (n) {
                var r = remote[n.id];
                delete remote[n.id];
                if (r) {
                    if (n.dirty ? n.v >= r.v : r.v === n.v && r.text === n.text && r.pin === !!n.pin) {
                        n.k = r.k;
                        kept.push(n);
                    } else {
                        kept.push(r);
                        moved = true;
                    }
                } else if (n.dirty) {
                    kept.push(n);
                } else {
                    moved = true;
                }
            });
            Object.keys(remote).forEach(function (id) {
                kept.push(remote[id]);
                moved = true;
            });
            notes = kept;
            if (moved) {
                save();
                shown();
            }
            // sent by the page they were changed in, as another page keeps them not sent yet too; all of them by the first
            // pull, which left unsent where the calculator closed first
            if (notes.some(function (n) { return n.dirty && (own[n.id] || !pulled); })) pushSoon();
            pulled = true;
        }

        function pull() {
            if (!SYNC) return;
            SYNC.get(null).then(function (all) { merge(readSync(all)); }, function () { pulled = true; });
        }

        if (SYNC) {
            chrome.storage.onChanged.addListener(function (changes, area) {
                if (area !== 'sync' || !Object.keys(changes).some(function (k) { return k.indexOf(PREFIX) === 0; })) return;
                clearTimeout(pullTimer);
                pullTimer = setTimeout(pull, 300); // a note in pieces comes in one change, or several close together
            });
        }

        // Kept before the page goes: the popup closes as soon as it loses the focus
        function flush() {
            if (saveTimer) save();
            if (pushTimer) push();
        }
        window.addEventListener('pagehide', flush, false);
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'hidden') flush();
        }, false);

        // ---------------- the maths of a note ---------------- //

        function escapeRe(s) {
            return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }

        // a value as the engine reads it back, in the decimal mark in use: 1e-7 as it is
        function typed(x) {
            var s = String(+x.toPrecision(15));
            return c.engine.comma ? s.replace('.', ',') : s;
        }

        // The value of what is typed, with the names given values above it, as the calculator would work it out;
        // null where it is no number: a word, a name not given a value, or x of a graph
        function valueOf(expr, vars) {
            var s = expr.replace(CURRENCY, '').trim(), g, a;
            try {
                Object.keys(vars).sort(function (p, q) { return q.length - p.length; }).forEach(function (name) {
                    s = s.replace(new RegExp('(?<![\\p{L}\\p{M}_])' + escapeRe(name) + '(?![\\p{L}\\p{M}\\p{N}_\\u200c])', 'gu'), '(' + typed(vars[name]) + ')');
                });
                if (!/[\dπ√]|\b(pi|e)\b/.test(s)) return null; // words only
                s = s.replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1×'); // 3 x 4 is a product
                g = CalcEngine.graph(s, c.engine.comma, {}, {});
                if (!g || g.family || (g.letters && g.letters.length)) return null;
                a = g.at(0, c.deg, false);
                if (typeof a !== 'number' || !isFinite(a) || a !== g.at(1.2345, c.deg, false)) return null; // of x: a curve, no value
            } catch (e) {
                return null;
            }
            return a;
        }

        // a value as the history shows it, in the number format of the options, $ before it if the line had one
        function shownValue(x, sign) {
            return sign + c.shownNumber(x);
        }

        // Each line's value, and its answer as shown, '' where it shows none: a line that ends in = has its answer;
        // name = 12 gives name a value for the lines below it, and shows it too where it ends in =. A line of maths
        // alone, 1200 × 12, has a value, for Insert in the calculator, but shows none
        function results(lines) {
            var vars = Object.create(null);
            return lines.map(function (line) {
                var none = { v: null, shown: '' }, s, want, m, expr, v;
                s = line.replace(MARKS, '').replace(PREFIX_ANY, '').trim();
                if (!s) return none;
                want = /=$/.test(s);
                if (want) s = s.replace(/=$/, '');
                // किराया, with its vowel signs, as rent; rent = 1200 = 1,200, its answer written in, still gives rent its value
                m = /^\s*([\p{L}_][\p{L}\p{M}\p{N}_\u200c]*)\s*=\s*([^=]+?)\s*(?:=[^=]*)?$/u.exec(s);
                if (m) expr = m[2];
                else if (s.indexOf('=') < 0) expr = want ? s.slice(s.lastIndexOf(':') + 1) : s; // Rent: 1200 × 12 =
                else return none;
                v = valueOf(expr, vars);
                if (v === null) return none;
                if (m) vars[m[1]] = v;
                return { v: v, shown: want ? shownValue(v, (expr.match(CURRENCY) || [''])[0]) : '' };
            });
        }

        // the results of the note open: worked out again only where its text, or how numbers are shown, changed
        function noteResults() {
            var key = text.value + '\u0000' + JSON.stringify(c.fmt) + c.deg + c.engine.comma;
            if (memo.key !== key) memo = { key: key, r: results(text.value.split('\n')) };
            return memo.r;
        }

        function answers() {
            return noteResults().map(function (r) { return r.shown; });
        }

        // ---------------- the list ---------------- //

        function build() {
            box.innerHTML =
                '<div class="calc-notes-all">' +
                '<span class="calc-search"><input class="calc-fx-search calc-notes-search" type="text" spellcheck="false" autocomplete="off" maxlength="60">' +
                '<span class="calc-search-clear" role="button"></span></span>' +
                '<div class="calc-notes-list"></div>' +
                '<div class="calc-notes-usage" hidden></div>' +
                '</div>' +
                '<div class="calc-note-edit" hidden>' +
                '<div class="calc-note-bar">' +
                '<span class="calc-note-btn calc-note-back" role="button" data-act="back"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3L5 8l5 5" /></svg><span></span></span>' +
                '<span class="calc-note-btn" role="button" data-act="check"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="2.5" /><path d="M5 8.2l2.1 2.1L11 6" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="bullet"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5" /><path d="M2.8 4h.4M2.8 8h.4M2.8 12h.4" stroke-width="2.4" /></svg></span>' +
                '<span class="calc-note-sep"></span>' +
                '<span class="calc-note-btn" role="button" data-act="copy"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5" /><path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.5" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="paste"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2.5H4A1.5 1.5 0 0 0 2.5 4v9A1.5 1.5 0 0 0 4 14.5h8a1.5 1.5 0 0 0 1.5-1.5V4A1.5 1.5 0 0 0 12 2.5h-1.5" /><rect x="5.5" y="1.5" width="5" height="2.5" rx="1" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="select"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5V3.5a1.5 1.5 0 0 1 1.5-1.5h1M7 2h2M11.5 2h1A1.5 1.5 0 0 1 14 3.5v1M14 7v2M14 11.5v1a1.5 1.5 0 0 1-1.5 1.5h-1M9 14H7M4.5 14h-1A1.5 1.5 0 0 1 2 12.5v-1M2 9V7" /><path d="M5 6.5h6M5 9.5h4" /></svg></span>' +
                '<span class="calc-note-sep"></span>' +
                '<span class="calc-note-btn" role="button" data-act="answers"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6.5h5M1.5 10h5" /><path d="M8.5 13.5l3.6-3.6" stroke-width="1.6" /><path d="M13 3.6l.75 1.55 1.7.22-1.25 1.18.32 1.7L13 7.45l-1.52.8.32-1.7-1.25-1.18 1.7-.22z" fill="currentColor" stroke-width="0.8" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="insert">' + c.insertIcon(true) + '</span>' +
                '<span class="calc-note-sep"></span>' +
                '<span class="calc-note-btn" role="button" data-act="save"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v8.5M4.8 7.3L8 10.5l3.2-3.2" /><path d="M2.5 11v1.5A1.5 1.5 0 0 0 4 14h8a1.5 1.5 0 0 0 1.5-1.5V11" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="delete"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5" /></svg></span>' +
                '</div>' +
                '<div class="calc-note-sheet"><div class="calc-note-mirror" aria-hidden="true"></div>' +
                '<textarea class="calc-note-text" spellcheck="true" autocomplete="off"></textarea></div>' +
                '</div>';
            search = box.querySelector('.calc-notes-all');
            searchBox = box.querySelector('.calc-notes-search');
            list = box.querySelector('.calc-notes-list');
            // a note deleted, and its Undo: for a few seconds over the top of the notes, just under the tabs
            undoBar = box.appendChild(document.createElement('div'));
            undoBar.className = 'calc-notes-undo';
            undoBar.hidden = true;
            undoBar.innerHTML = '<span></span><span class="calc-notes-undo-btn" role="button"><svg viewBox="0 0 16 16" width="12" height="12" fill="none" ' +
                'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3L2.5 6l3 3" /><path d="M2.5 6H10a3.5 3.5 0 0 1 0 7H7" /></svg><span></span></span>' +
                '<span class="calc-notes-undo-x" role="button"><svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg></span>';
            undoBar.firstChild.textContent = tr('Note deleted');
            undoBar.querySelector('.calc-notes-undo-btn > span').textContent = tr('Undo');
            undoBar.querySelector('.calc-notes-undo-x').setAttribute('aria-label', tr('Close'));
            edit = box.querySelector('.calc-note-edit');
            mirror = box.querySelector('.calc-note-mirror');
            text = box.querySelector('.calc-note-text');
            searchBox.placeholder = tr('Search notes');
            searchBox.setAttribute('aria-label', tr('Search notes'));
            box.querySelector('.calc-search-clear').setAttribute('aria-label', tr('Clear the search'));
            box.querySelector('.calc-search-clear').innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>';
            box.querySelector('.calc-note-back > span').textContent = tr('Notes');
            box.querySelector('[data-act="back"]').setAttribute('aria-label', tr('All notes'));
            box.querySelector('[data-act="check"]').setAttribute('aria-label', tr('Checklist'));
            box.querySelector('[data-act="bullet"]').setAttribute('aria-label', tr('Bulleted list'));
            box.querySelector('[data-act="copy"]').setAttribute('aria-label', tr('Copy'));
            box.querySelector('[data-act="paste"]').setAttribute('aria-label', tr('Paste'));
            box.querySelector('[data-act="select"]').setAttribute('aria-label', tr('Select all'));
            box.querySelector('[data-act="answers"]').setAttribute('aria-label', tr('Write the answers in'));
            box.querySelector('[data-act="save"]').setAttribute('aria-label', tr('Save as text'));
            box.querySelector('[data-act="insert"]').setAttribute('aria-label', tr('Insert in the calculator'));
            box.querySelector('[data-act="delete"]').setAttribute('aria-label', tr('Delete note'));
            text.placeholder = tr('Write a note. A line that ends in = shows its answer: 1200 × 12 =. A line that starts with [ ] has a box to tick.');
            text.setAttribute('aria-label', tr('Note'));
        }

        // the first line with something on it, without its box or dash: the title; the next one: under it
        function lines2(n) {
            var out = [];
            n.text.split('\n').some(function (line) {
                line = line.replace(MARKS, '').replace(PREFIX_ANY, '').trim();
                if (line) out.push(line);
                return out.length === 2;
            });
            return out;
        }

        // when a note was written: the time today, the day this week, else the date
        function when(t) {
            var d = new Date(t), now = new Date(), lang = c.DATE_LANG, days = (new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5;
            try {
                if (days === 0) return d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
                if (days > 0 && days < 7) return d.toLocaleDateString(lang, { weekday: 'long' });
                return d.toLocaleDateString(lang, d.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
            } catch (e) {
                return d.toLocaleDateString();
            }
        }

        var esc = c.escaped;

        // pinned first, then the newest; with a search, only the notes with it in them
        function renderList() {
            var q = searchBox.value.trim().toLowerCase(), all = shownNotes(), html = '', pinned;
            all.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at; });
            if (q) all = all.filter(function (n) { return n.text.toLowerCase().indexOf(q) > -1; });
            pinned = all.some(function (n) { return n.pin; });
            all.forEach(function (n, i) {
                var two = lines2(n);
                if (pinned && (i === 0 || (!n.pin && all[i - 1].pin))) html += '<div class="calc-notes-group">' + esc(tr(n.pin ? 'Pinned' : 'Notes')) + '</div>';
                html += '<div class="calc-past-row calc-note" data-id="' + n.id + '" role="button">' +
                    '<div class="calc-note-title">' + esc(two[0] || tr('New note')) + '</div>' +
                    // its next line; and at the corner, faint, when it was written and whether it is in sync: a cloud, none
                    // while a change is on its way, or the cloud struck through where it did not fit
                    '<div class="calc-note-meta"><span class="calc-note-peek">' + esc(two[1] || '') + '</span><span class="calc-note-when">' +
                    '<span>' + esc(when(n.at)) + '</span>' +
                    (!SYNC ? '' : n.local ? '<span class="calc-note-local">' + LOCAL_ICON + esc(tr('On this device only')) + '</span>' :
                        !n.dirty ? '<span class="calc-note-synced">' + CLOUD_ICON + '</span>' : '') + '</span></div>' +
                    // its pin, left of its x, as the x shows on the pointer; lit on a pinned one
                    '<span class="calc-note-pinbtn' + (n.pin ? ' calc-on' : '') + '" role="button" aria-label="' + esc(n.pin ? tr('Unpin') : tr('Pin')) + '">' + PIN + '</span>' +
                    '<span class="calc-past-del" role="button" aria-label="' + esc(tr('Delete note')) + '"><svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" ' +
                    'stroke-width="2" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13" /></svg></span></div>';
            });
            if (!all.length) {
                html = '<div class="calc-fx-none">' + esc(q ? tr('No notes found') : tr('No notes yet')) +
                    (q ? '' : '<div><span class="calc-notes-first" role="button">' + PLUS + '<span>' + esc(tr('New note')) + '</span></span></div>') + '</div>';
            }
            list.innerHTML = html;
            search.querySelector('.calc-search').hidden = !shownNotes().length && !q;
            c.exportShown();
            usage();
        }

        // ---------------- a note open ---------------- //

        // the text as the box has it, drawn under it: its boxes ticked or not, and the answers after the lines
        function renderMirror() {
            var lines = text.value.split('\n'), ans = answers(), dir = getComputedStyle(mirror).direction;
            mirror.innerHTML = lines.map(function (line, i) {
                var m = BOX.exec(line), html, rest, done;
                if (m) {
                    done = /[xX]/.test(m[4]);
                    rest = line.slice(m[0].length);
                    html = esc(m[1]) + (m[2] ? '<span class="calc-note-dash">- </span>' : '') +
                        '<span class="calc-note-box' + (done ? ' calc-note-ticked' : '') + '" data-i="' + i + '">' + esc(m[3]) + '</span>' +
                        (done ? '<span class="calc-note-done">' + esc(rest) + '</span>' : esc(rest));
                } else {
                    html = esc(line);
                }
                return html + (ans[i] ? '<span class="calc-note-ans" dir="' + lineDir(line, dir) + '" data-a="' + esc(ans[i]) + '"></span>' : '');
            }).join('\n') + '\n\u00a0'; // a last line that is empty is as tall as the box's
            mirror.scrollTop = text.scrollTop;
            buttonsShown();
            c.exportShown();
        }

        // the line of the caret: its number, and what the lines up to it give
        function caretLine() {
            var i = text.value.slice(0, text.selectionStart).split('\n').length - 1;
            return { i: i, r: noteResults()[i] }; // a line's result is of the lines above it alone
        }

        // Copy, Write the answers in and Insert, faint while they have nothing to do
        function buttonsShown() {
            var off = { copy: !text.value, save: !text.value.trim(), answers: !answers().some(Boolean), insert: caretLine().r.v === null };
            Object.keys(off).forEach(function (act) {
                edit.querySelector('[data-act="' + act + '"]').classList.toggle('calc-off', off[act]);
            });
        }

        // the answers shown, written into the note after their =, as Tab writes the one of its line; the caret
        // on its line, where it was in it
        function writeAnswers() {
            var lines = text.value.split('\n'), ans = answers(), at = caretLine().i,
                col = text.selectionStart - (text.value.lastIndexOf('\n', text.selectionStart - 1) + 1), s, start;
            if (!ans.some(Boolean)) return;
            s = lines.map(function (line, i) { return ans[i] ? line.replace(/\s*$/, ' ') + ans[i] : line; });
            replace(0, text.value.length, s.join('\n'));
            start = s.slice(0, at).join('\n').length + (at ? 1 : 0);
            text.setSelectionRange(start + Math.min(col, s[at].length), start + Math.min(col, s[at].length));
            buttonsShown();
        }

        // Tab on a line with its answer shown writes it in; on any other, Tab moves on, as it does
        function tabKey(e) {
            var line, r;
            if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || text.selectionStart !== text.selectionEnd) return;
            line = lineAt(text.selectionStart);
            r = caretLine().r;
            if (!r.shown) return;
            e.preventDefault();
            replace(line.start, line.end, line.text.replace(/\s*$/, ' ') + r.shown);
        }

        // the selection copied, or the whole note where nothing is selected
        function copyNote() {
            var from = text.selectionStart, to = text.selectionEnd;
            if (!text.value) return;
            if (from !== to) {
                text.focus();
                document.execCommand('copy');
                notify('Copy');
                return;
            }
            c.copy(plainText(text.value));
            text.focus();
            text.setSelectionRange(from, to);
        }

        // the direction of a line, by its first letter, as the box reads it: its answer goes on from its end that way
        function lineDir(line, usual) {
            var first = /[\p{L}\u200e\u200f]/u.exec(line);
            return !first ? usual : first[0] === '\u200f' || RTL.test(first[0]) ? 'rtl' : 'ltr'; // a mark of its own, or a letter
        }

        // A line of a list as it reads, from the side of the calculator's language: a box or bullet of a note in Arabic
        // at the right even where its item is English, ticked, [x], or not typed yet; in English at the left even where its
        // item is Arabic. The box of the note reads each line by its first letter, and one with none, 10 + 5 =, from the
        // left, so maths stays as it is typed: a list's line has a mark of its direction first, not seen, where it would
        // read the other way, which every device the note syncs to reads the same
        function withMark(line) {
            var m = LIST.exec(line), first, ui;
            if (!m || /[\u200e\u200f]/.test(m[1])) return line;
            ui = getComputedStyle(box).direction;
            if (ui !== 'rtl') { // from the left already, but where its item starts with a letter of Arabic
                first = /\p{L}/u.exec(line.slice(m[0].length).replace(MARKS, ''));
                if (!first || !RTL.test(first[0])) return line;
            }
            return (ui === 'rtl' ? '\u200f' : '\u200e') + line;
        }

        // The line of the caret made the note's own as it is typed: its box written with the en space, [ ] typed, and given
        // its mark of direction; true where it was, the box told by its own input
        function markLine() {
            var at = text.selectionStart, line = lineAt(at), now, put, ok;
            if (at !== text.selectionEnd) return false;
            now = withMark(line.text.replace(/^([\s\u200e\u200f]*(?:- )?)\[ \](?= |$)/, '$1' + OPEN));
            if (now === line.text) return false;
            put = at + now.length - line.text.length;
            text.setSelectionRange(line.start, line.end);
            ok = document.execCommand('insertText', false, now);
            if (!ok) text.setRangeText(now, line.start, line.end, 'end');
            text.setSelectionRange(put, put);
            return ok;
        }

        // The box of the line at pos: where its line starts, and where its text does, after the box and its space
        function boxOf(pos) {
            var line = lineAt(pos), m = BOX.exec(line.text);
            if (!m) return null;
            return { start: line.start, end: line.start + m[0].length + (line.text.charAt(m[0].length) === ' ' ? 1 : 0), indent: m[1], text: line.text };
        }

        // the caret kept out of a box, where it would show through it: after it, where the line's text starts
        function keepCaretOut() {
            var b;
            if (document.activeElement !== text || text.selectionStart !== text.selectionEnd) return;
            b = boxOf(text.selectionStart);
            if (b && text.selectionStart < b.end) text.setSelectionRange(b.end, b.end);
        }

        // At the start of a box's text: back, as Left or Right reads in its line, goes to the end of the line before, not
        // into the box; Backspace takes the box away, the line plain text
        function boxKey(e) {
            var at = text.selectionStart, b = at === text.selectionEnd && boxOf(at), back;
            if (!b || at !== b.end || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
            back = lineDir(b.text, getComputedStyle(text).direction) === 'rtl' ? 39 : 37;
            if (e.which === back) {
                e.preventDefault();
                if (b.start) text.setSelectionRange(b.start - 1, b.start - 1);
                return true;
            }
            if (e.which === 8) {
                e.preventDefault();
                replace(b.start, b.end, b.indent.replace(MARKS, ''));
                return true;
            }
            return false;
        }

        function openNote(id, focus) {
            var n = find(id);
            if (!n || n.gone) return;
            hideUndo();
            openId = id;
            c.store('noteOpen', id);
            search.hidden = true;
            edit.hidden = false;
            newButton.hidden = true;
            text.value = n.text;
            renderMirror();
            text.scrollTop = 0;
            mirror.scrollTop = 0;
            if (focus) {
                text.focus();
                text.setSelectionRange(text.value.length, text.value.length);
            }
        }


        // back to the list: a note left empty is not kept
        function closeNote() {
            var n = openId && find(openId);
            if (n && !n.text.trim()) dropNote(n);
            flush(); // kept at once, not after the wait for more typing
            openId = null;
            c.store('noteOpen', null);
            if (document.activeElement === text) text.blur();
            edit.hidden = true;
            search.hidden = false;
            newButton.hidden = false;
            renderList();
        }

        function dropNote(n) {
            if (!SYNC || (n.k === undefined && !n.dirty)) notes.splice(notes.indexOf(n), 1); // never sent: nothing to take out of sync
            else {
                n.gone = true;
                changed(n);
            }
            save();
        }

        function newNote() {
            var now = Date.now(), n = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), text: '', pin: false, at: now, v: now, made: now };
            if (openId) closeNote();
            searchBox.value = '';
            notes.push(n);
            openNote(n.id, true);
        }

        // a note deleted, and for a moment its Undo under the list
        function deleteNote(id) {
            var n = find(id);
            if (!n) return;
            if (openId === id) {
                openId = null;
                c.store('noteOpen', null);
                edit.hidden = true;
                search.hidden = false;
                newButton.hidden = false;
            }
            if (n.text.trim()) lastGone = { id: n.id, text: n.text, pin: n.pin, at: n.at, made: n.made };
            dropNote(n);
            renderList();
            if (!lastGone || lastGone.id !== id) return;
            undoBar.hidden = false;
            clearTimeout(undoTimer);
            undoTimer = setTimeout(hideUndo, 8000);
        }

        function hideUndo() {
            clearTimeout(undoTimer);
            if (undoBar) undoBar.hidden = true;
            lastGone = null;
        }

        function undoDelete() {
            var g = lastGone, n;
            hideUndo();
            if (!g) return;
            n = find(g.id);
            if (n) {
                n.gone = false;
                n.text = g.text;
                n.pin = g.pin;
            } else {
                notes.push(n = { id: g.id, text: g.text, pin: g.pin, at: g.at, made: g.made });
            }
            changed(n);
            renderList();
        }

        function togglePin(id) {
            var n = find(id);
            if (!n) return;
            n.pin = !n.pin;
            changed(n);
            renderList();
        }

        // what is typed, kept as the note
        function typedNow() {
            var n = find(openId);
            if (markLine()) return; // its own input has kept it
            renderMirror();
            if (!n) return;
            n.text = text.value;
            n.at = Date.now();
            changed(n);
        }

        // text put in place of from to to, as typing would: so Ctrl+Z takes it back
        function replace(from, to, s) {
            text.focus();
            text.setSelectionRange(from, to);
            replacing = true;
            try {
                if (!document.execCommand('insertText', false, s)) text.setRangeText(s, from, to, 'end');
            } finally {
                replacing = false;
            }
            text.setSelectionRange(from + s.length, from + s.length); // Chrome may leave it before a new line it ends at
            typedNow();
        }

        function lineAt(i) {
            var v = text.value, start = v.lastIndexOf('\n', i - 1) + 1, end = v.indexOf('\n', i);
            return { start: start, end: end < 0 ? v.length : end, text: v.slice(start, end < 0 ? v.length : end) };
        }

        // The box under the pointer, drawn under the box of the note: a little bigger than it is, to be easy to hit
        function boxAt(x, y) {
            var found = null;
            [].some.call(mirror.querySelectorAll('.calc-note-box'), function (b) {
                var r = b.getBoundingClientRect(), mid = r.left + r.width / 2, top = r.top + r.height / 2;
                if (Math.abs(x - mid) <= 8 && Math.abs(y - top) <= 8) found = b;
                return found;
            });
            return found;
        }

        // the pointer over a box: a hand, and the box lit; over the text again, its caret
        function hoverBox(b) {
            var lit = mirror.querySelector('.calc-note-box-hover');
            if (lit === b) return;
            if (lit) lit.classList.remove('calc-note-box-hover');
            if (b) b.classList.add('calc-note-box-hover');
            text.classList.toggle('calc-note-on-box', !!b);
        }

        // The box of a line ticked, or not ticked any more, by a press on it: the caret and what is selected stay
        function tickLine(i) {
            var lines = text.value.split('\n'), start = lines.slice(0, i).join('\n').length + (i ? 1 : 0), m = BOX.exec(lines[i] || ''),
                from, to, at;
            if (!m) return;
            from = text.selectionStart;
            to = text.selectionEnd;
            at = start + m[1].length + (m[2] ? 2 : 0) + 1;
            replace(at, at + 1, /[xX]/.test(m[4]) ? '\u2002' : 'x');
            text.setSelectionRange(from, to);
        }

        // The checklist button: the lines selected, or the line of the caret, get a box, or lose theirs if all have one
        // The checklist and bullet buttons: the lines selected, or the line of the caret, get a box or a bullet, in place
        // of any other mark of a list; or lose theirs, where all of them have one
        function toggleLines(kind) {
            var v = text.value, start = lineAt(text.selectionStart).start, end = lineAt(text.selectionEnd).end,
                lines = v.slice(start, end).split('\n'), has = kind === 'check' ? BOX : /^[\s\u200e\u200f]*• /, s,
                all = lines.some(function (l) { return l.trim(); }) && lines.every(function (l) { return has.test(l) || !l.trim(); });
            s = lines.map(function (l) {
                var bare;
                if (!l.trim() && lines.length > 1) return l;
                bare = l.replace(PREFIX_ANY, '$1');
                if (all) return bare.replace(/^[\s\u200e\u200f]*/, function (w) { return w.replace(MARKS, ''); }); // no list: no mark
                return withMark(bare.replace(/^([\s\u200e\u200f]*)/, '$1' + (kind === 'check' ? OPEN + ' ' : '• ')));
            }).join('\n');
            replace(start, end, s);
            if (lines.length > 1) text.setSelectionRange(start, start + s.length);
        }

        // a note's text as it is copied, saved and exported: its boxes not ticked as other notes write them, [ ]
        function plainText(s) {
            return s.replace(/\[\u2002\]/g, '[ ]');
        }

        // ---------------- pasted lists ---------------- //

        // A line pasted, its list's mark made the note's own: - [ ] , ☐ and ☑ a box to tick, ticked or not; •, ●, -, *
        // and the like a bullet; with the mark of its direction where it reads against the calculator's language
        function shapeLine(line) {
            var m = /^([ \t]*)(?:[-*+•]\s+)?\[([ \u2002xX])\]\s*/.exec(line) || /^([ \t]*)([☐□◻⬜❏❒☑☒✅✓✔])\s*/u.exec(line),
                b = !m && /^([ \t]*)[•◦▪▫‣⁃●○■□∙·*+–-]\s+(?=\S)/.exec(line);
            if (m) return withMark(m[1] + (/^[ \u2002☐□◻⬜❏❒]$/u.test(m[2]) ? OPEN + ' ' : '[x] ') + line.slice(m[0].length));
            if (b) return withMark(b[1] + '• ' + line.slice(b[0].length));
            return line;
        }

        // A list in the clipboard's HTML as the note's lines: a box for each item with a checkbox, ticked as it was; a
        // number for each of a numbered list, a bullet for the rest; a tab of indent for each list inside another. Read
        // in a document of its own, which runs nothing in it and loads nothing; null where it has no list
        function fromHtml(html) {
            var doc, lines = [''], BLOCK = /^(P|DIV|UL|OL|H[1-6]|TR|BLOCKQUOTE|PRE|SECTION|ARTICLE|TABLE|HEADER|FOOTER)$/;
            if (!html || !/<li[\s>]/i.test(html)) return null;
            try {
                doc = new DOMParser().parseFromString(html, 'text/html');
            } catch (e) {
                return null;
            }
            // a new line, unless this one is empty; or has only the mark of its item yet, as a paragraph inside an item
            // goes on its line
            function end() {
                var line = lines[lines.length - 1], mark = /^\t*(?:\[[ x]\] |• |\d+\. )/.exec(line);
                if (line.slice(mark ? mark[0].length : 0).trim()) lines.push('');
                else if (!mark) lines[lines.length - 1] = '';
            }
            function ticked(li) {
                var box = li.querySelector('input[type="checkbox"], [role="checkbox"], [aria-checked]'), list = li.parentNode;
                if (box && box.closest('li') === li) {
                    return box.checked || box.hasAttribute('checked') || box.getAttribute('aria-checked') === 'true' ? 'x' : ' ';
                }
                if (li.hasAttribute('aria-checked')) return li.getAttribute('aria-checked') === 'true' ? 'x' : ' ';
                if (/check|todo|task/i.test((list && list.className) || '') || /check|todo|task/i.test(li.className || '')) {
                    return /\b(checked|done|complete)/i.test(li.className || '') ? 'x' : ' ';
                }
                return null;
            }
            function walk(node, depth) {
                [].forEach.call(node.childNodes, function (n) {
                    var tag = n.nodeName, tick, at;
                    if (n.nodeType === 3) {
                        at = lines.length - 1;
                        if (/\S/.test(n.data) || /\S$/.test(lines[at])) lines[at] += n.data.replace(/\s+/g, ' ');
                        return;
                    }
                    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|HEAD|TITLE|META|LINK|TEMPLATE|INPUT)$/.test(tag)) return;
                    if (tag === 'BR') return lines.push('');
                    if (tag === 'LI') {
                        end();
                        tick = ticked(n);
                        lines[lines.length - 1] = '\t'.repeat(depth) + (tick ? '[' + tick + '] ' :
                            n.parentNode.nodeName === 'OL' ? ([].indexOf.call(n.parentNode.children, n) + (+n.parentNode.getAttribute('start') || 1)) + '. ' : '• ');
                        walk(n, depth + 1);
                        return end();
                    }
                    if (BLOCK.test(tag)) {
                        end();
                        walk(n, depth);
                        return end();
                    }
                    walk(n, depth);
                });
            }
            walk(doc.body, 0);
            return lines.map(function (l) { return l.replace(/^(\t*) +/, '$1').replace(/\s+$/, ''); })
                .join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n') || null;
        }

        // the text of a paste, its lists made the note's own
        function shapePaste(plain, html) {
            var text = fromHtml(html) || plain || '';
            return text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n').map(shapeLine).join('\n');
        }

        // Enter in a list goes on with it: a new box, dash or next number; on an item left empty, ends the list
        function enterKey(e) {
            var at = text.selectionStart, line = lineAt(at), m = LIST.exec(line.text), next;
            if (!m || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || at < line.start + m[0].length) return;
            e.preventDefault();
            if (!line.text.slice(m[0].length).replace(MARKS, '').trim()) return replace(line.start, line.end, m[1].replace(MARKS, '')); // its mark of direction gone with it
            next = m[3] ? (+m[3] + 1) + m[4] + ' ' : m[2].replace(/\[[ \u2002xX]\]/, OPEN);
            replace(at, text.selectionEnd, '\n' + m[1] + next);
        }

        // ---------------- what the calculator asks ---------------- //

        function shown() {
            var n, at;
            if (!box.hidden && openId && edit && !edit.hidden) {
                n = find(openId);
                if (!n || n.gone) {
                    openId = null;
                    edit.hidden = true;
                    search.hidden = false;
                    newButton.hidden = false;
                } else if (n.text !== text.value) { // written in elsewhere: as it is now, the caret where it was
                    at = text.selectionStart;
                    text.value = n.text;
                    text.setSelectionRange(Math.min(at, n.text.length), Math.min(at, n.text.length));
                    renderMirror();
                }
            }
            if (!box.hidden && list && (!edit || edit.hidden)) renderList();
        }

        // the tab shown: the note last written in, if it is still open and still there, or the list
        part.show = function () {
            var id = openId || c.stored('noteOpen'), n = typeof id === 'string' && find(id);
            if (!list) build();
            box.hidden = false;
            newButton.hidden = false;
            if (n && !n.gone) openNote(id, false);
            else {
                if (id) c.store('noteOpen', null); // deleted meanwhile, here or elsewhere
                openId = null;
                edit.hidden = true;
                search.hidden = false;
                renderList();
            }
        };

        // another tab, or the history closed: what is typed kept, an empty note dropped
        part.hide = function () {
            var n = openId && find(openId);
            box.hidden = true;
            newButton.hidden = true;
            hideUndo();
            if (n && !n.text.trim()) {
                dropNote(n);
                openId = null;
                c.store('noteOpen', null);
            }
            flush();
        };

        // What another page of the calculator kept: a note changed here since, newer than its copy there, stays as it is
        // here, as what is typed and not kept yet would be lost; and so does the note open, or one changed here and not
        // sent yet, that is not there. Kept again, for the other pages to have it too
        part.reload = function () {
            var here = {}, kept = false;
            notes.forEach(function (n) { here[n.id] = n; });
            notes = loadNotes().map(function (s) {
                var n = here[s.id];
                delete here[s.id];
                if (!n || !(n.v > s.v)) return s;
                kept = true;
                return n;
            });
            Object.keys(here).forEach(function (id) {
                var n = here[id];
                if (n.gone || (id !== openId && !(n.dirty && own[id]))) return;
                notes.push(n);
                kept = true;
            });
            if (kept) saveSoon();
            shown();
        };

        // the note open saved as a text file, its Download on the bar: named by its title, as a file can be named
        function saveNote() {
            var n = openId && find(openId);
            if (!n || !n.text.trim()) return;
            c.saveText(plainText(n.text).replace(/\s*$/, '\n'), 'text/plain', 'txt', (lines2(n)[0] || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'note');
        }

        // What the export of the head takes, on the list: every note, pinned first, apart by a line; null with none
        // whether there is a note to export, without putting the export together
        part.hasNotes = function () {
            return notes.some(function (x) { return !x.gone && x.text.trim(); });
        };

        part.exported = function () {
            var all = shownNotes().filter(function (x) { return x.text.trim(); });
            all.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at; });
            return all.length ? { text: all.map(function (x) { return plainText(x.text).replace(/\s+$/, ''); }).join('\n\n---\n\n') + '\n', name: 'calculator-notes' } : null;
        };

        // what a paste into the box makes of its text first: the note's, its lists made its own (main.js's menu)
        part.pasteShape = function (el) {
            return el === text ? shapePaste : null;
        };

        part.open = function () {
            return !box.hidden;
        };

        // a note open, whose own bar has its Download: the head's, of every note, hidden meanwhile
        part.editing = function () {
            return !box.hidden && !!openId;
        };

        // the lines of the right click's menu on a note of the list
        part.menuItems = function (el) {
            var row = el.closest('.calc-note'), n = row && find(row.dataset.id);
            if (!box.contains(el) || el.closest('textarea, input')) return null;
            if (!n) return [[tr('New note'), newNote]];
            return [
                [tr('Open'), function () { openNote(n.id, true); }],
                [tr(n.pin ? 'Unpin' : 'Pin'), function () { togglePin(n.id); }],
                [tr('Copy'), function () { c.copy(plainText(n.text)); }],
                null,
                [tr('Delete'), function () { deleteNote(n.id); }]
            ];
        };

        // the tip of a button of the notes, or of the new note's in the head
        part.tip = function (el) {
            var act = el.closest('[data-act]');
            if (el === newButton) return CalcTips['notes new'];
            if (!box.contains(el)) return undefined;
            if (el.closest('textarea, input')) return null;
            if (el.closest('.calc-notes-undo-btn')) return CalcTips['notes undo'];
            if (el.closest('.calc-note-local')) return CalcTips['notes local'];
            if (el.closest('.calc-note-synced')) { // with how much of sync the notes take now
                return {
                    t: CalcTips['notes synced'].t,
                    d: tr(CalcTips['notes synced'].d, { used: Math.ceil(usedBytes / 1024), all: Math.round((SYNC.QUOTA_BYTES || 102400) / 1024) })
                        .replace(/(\d) (?=\S)/g, '$1\u00a0'), // 100 KB on one line
                    k: ''
                };
            }
            if (el.closest('.calc-notes-undo-x')) return CalcTips['notes undo close'];
            if (el.closest('.calc-past-del')) return CalcTips['notes delete'];
            if (el.closest('.calc-note-pinbtn')) return CalcTips[el.closest('.calc-note-pinbtn').classList.contains('calc-on') ? 'notes unpin' : 'notes pin'];
            if (act) return CalcTips['notes ' + act.dataset.act];
            return null;
        };

        // ---------------- the clicks and keys ---------------- //

        newButton.addEventListener('click', newNote, false);

        box.addEventListener('click', function (e) {
            var del = e.target.closest('.calc-past-del'), row = e.target.closest('.calc-note'), act = e.target.closest('.calc-note-btn');
            if (e.target.closest('.calc-search-clear')) {
                searchBox.value = '';
                searchBox.focus();
                return renderList();
            }
            if (e.target.closest('.calc-notes-first')) return newNote();
            if (e.target.closest('.calc-notes-undo-btn')) return undoDelete();
            if (e.target.closest('.calc-notes-undo-x')) return hideUndo(); // the note stays deleted
            if (del && row) return deleteNote(row.dataset.id);
            if (row && e.target.closest('.calc-note-pinbtn')) return togglePin(row.dataset.id);
            if (row) return openNote(row.dataset.id, true);
            if (!act) return;
            if (act.dataset.act === 'back') closeNote();
            else if (act.classList.contains('calc-off')) return;
            else if (act.dataset.act === 'check' || act.dataset.act === 'bullet') toggleLines(act.dataset.act);
            else if (act.dataset.act === 'copy') copyNote();
            else if (act.dataset.act === 'paste') c.paste(text, shapePaste);
            else if (act.dataset.act === 'select') {
                text.focus();
                text.select();
            } else if (act.dataset.act === 'answers') writeAnswers();
            else if (act.dataset.act === 'save') saveNote();
            else if (act.dataset.act === 'insert') c.put(caretLine().r.v);
            else if (act.dataset.act === 'delete') deleteNote(openId);
        }, false);

        // the buttons of the bar keep the focus in the note, its caret where it was
        box.addEventListener('mousedown', function (e) {
            if (e.target.closest('.calc-note-btn:not(.calc-note-back)')) e.preventDefault();
        }, false);

        box.addEventListener('keydown', function (e) {
            var row;
            if (e.target === text && boxKey(e)) return;
            if (e.target === text && e.which === 13) return enterKey(e);
            if (e.target === text && e.which === 9) return tabKey(e);
            if (e.target === searchBox && e.which === 13) { // the first note found
                row = list.querySelector('.calc-note');
                if (row) openNote(row.dataset.id, true);
            }
        }, false);

        // a paste: its lists made the note's own, put in as typing would, so Ctrl+Z takes it back; as it came where
        // there is nothing to change
        box.addEventListener('paste', function (e) {
            var data = e.clipboardData, plain, html, shaped;
            if (e.target !== text || !data) return;
            plain = data.getData('text/plain');
            html = data.getData('text/html');
            shaped = shapePaste(plain, html);
            if (shaped === plain.replace(/\r\n?/g, '\n')) return;
            e.preventDefault();
            replace(text.selectionStart, text.selectionEnd, shaped);
        }, false);

        box.addEventListener('input', function (e) {
            if (e.target === searchBox) renderList();
            else if (e.target === text && !replacing) typedNow();
        }, false);

        box.addEventListener('scroll', function (e) {
            if (e.target === text) mirror.scrollTop = text.scrollTop;
        }, true);

        // a box ticked by a press on it, not a caret put there nor a selection started
        box.addEventListener('mousedown', function (e) {
            var b = e.target === text && !e.button && boxAt(e.clientX, e.clientY);
            if (!b) return;
            e.preventDefault();
            tickLine(+b.dataset.i);
        }, false);

        box.addEventListener('mousemove', function (e) {
            hoverBox(e.target === text && !e.buttons ? boxAt(e.clientX, e.clientY) : null);
        }, false);

        box.addEventListener('mouseout', function (e) {
            if (e.target === text) hoverBox(null);
        }, false);

        // the caret moved: Insert is of its line; and kept out of a box
        ['keyup', 'mouseup', 'select'].forEach(function (type) {
            box.addEventListener(type, function (e) {
                if (e.target !== text) return;
                keepCaretOut();
                buttonsShown();
            }, false);
        });
        document.addEventListener('selectionchange', keepCaretOut, false);

        // what is selected copied as other notes write it, its boxes with a space: [ ]
        ['copy', 'cut'].forEach(function (type) {
            box.addEventListener(type, function (e) {
                var from = text.selectionStart, to = text.selectionEnd, sel = text.value.slice(from, to);
                if (e.target !== text || !e.clipboardData || !sel || plainText(sel) === sel) return;
                e.clipboardData.setData('text/plain', plainText(sel));
                e.preventDefault();
                if (type === 'cut') replace(from, to, '');
            }, false);
        });

        notes = loadNotes();
        pull();
        part.sync = !!SYNC;
        return part;
    };
})(window);
