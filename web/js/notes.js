// The notes: a panel of their own, over the keys as the history is, and popped out as the other panels are. A list
// of them, pinned first, then the newest; a note opens to be written in, plain text, as a note of a phone is: its
// first line its title. A line that starts with [ ] has a tick box, which a click ticks; a line that ends in = shows
// its answer after it, worked out as the calculator would, and rent = 1200 lets a line below use rent.
// Kept in localStorage, and in chrome.storage.sync where the page has it, the extension's: the notes follow the user
// to each browser signed in to the same account. The website has no sync, and keeps them in this browser only.
// Given what they take from the calculator as c, and filling part with what the calculator takes from them
(function (window) {
    'use strict';

    // a bin, with its two lines: a note's Delete, Recently deleted, and the history's Delete of a calculation (main.js)
    var BIN_PATH = 'M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5';

    function binIcon(size, stroke) {
        return '<svg viewBox="0 0 16 16" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="' + stroke + '" ' +
            'stroke-linecap="round" stroke-linejoin="round"><path d="' + BIN_PATH + '" /></svg>';
    }

    window.CalcNotes = function (c, part) {
        var tr = c.tr, trn = c.trn, notify = c.notify,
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
            KEEP_DAYS = 7, // a note deleted kept in Recently deleted this long, on this device, then gone for good
            DAY = 864e5,
            TRASH_MAX = 1e6, // characters Recently deleted takes of localStorage at most, the oldest deleted gone first past it
            // a bin, as the Delete of the note's bar: Recently deleted, and Delete permanently
            BIN = binIcon(14, 1.5),
            // and small, in the round button at a note's corner, in the x's place: Delete, and Delete permanently; as the history's
            BIN_SMALL = binIcon(10, 1.7),
            // an arrow back round to the left, as Undo's: Restore
            RESTORE = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M5.5 3L2.5 6l3 3" /><path d="M2.5 6H10a3.5 3.5 0 0 1 0 7H7" /></svg>',
            // the way in, at the end of Recently deleted's row: an arrow to the right, to the left in a language written so
            ARROW = '<svg class="calc-notes-trash-go" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3l5 5-5 5" /></svg>',
            trashOpen = false, // Recently deleted shown in the list's place
            peekId = null, // and the deleted note shown, read only: beside them, or in their place
            peekDrawn = null, // what of it is drawn: drawn again only when it changes, not scrolled back to its top
            trash = null, // Recently deleted as this page has it, read once and again when another window changes it
            sureTimer = 0, // Delete all pressed once: pressed again in a moment, every one gone
            // a line of a checklist: its indent, with the mark of its direction if it has one (withMark), a dash, and its box
            BOX = /^([\s\u200e\u200f]*)(- )?(\[([ \u2002xX])\])(?= |$)/,
            LIST = /^([\s\u200e\u200f]*)((?:- )?\[[ \u2002xX]\] |[-•◦▪*] |(\d+)([.)]) )/, // and any line of a list, which Enter goes on with
            PREFIX_ANY = /^([\s\u200e\u200f]*)(?:- )?(?:\[[ \u2002xX]\] ?|[-•◦▪*] |\d+[.)] )?/, // a list's mark of any kind, at the start of a line
            // the bullet of each step of a list in another, as other editors have them: •, then ◦, then ▪, then • again
            BULLETS = ['•', '◦', '▪'],
            // what the buttons and keys of the styles give, bold, italic and struck through; and the class each is drawn with
            STYLE = { bold: 'b', italic: 'i', strike: 's', code: 'c' },
            DRAWN = { b: 'calc-note-b', i: 'calc-note-i', s: 'calc-note-s', c: 'calc-note-c', h: 'calc-note-h', k: 'calc-note-cb' },
            LINE_KINDS = { h: true, k: true }, // the styles of a whole line: a heading, and a line of a block of code
            FENCE = /^[ \t]*```[\w+#.-]*[ \t]*$/, // a line of ``` alone, as Markdown begins a block of code, js after it as well
            CLOSE_FENCE = /^[ \t]*```[ \t]*$/, // and as it ends one
            codeMemo = new Map(), // each block of code as it is drawn, coloured, by its text (blockCode)
            // a line of each kind the list buttons give it: a checklist, bullets, numbers
            KINDS = { check: BOX, bullet: /^[\s\u200e\u200f]*[•◦▪] /, number: /^[\s\u200e\u200f]*\d+[.)] / },
            // A box not ticked is written with an en space, [\u2002], as wide as the x of a ticked one, [x]: so the text after
            // it does not move as it is ticked. Copied, saved and exported with a space, [ ], as other notes write it
            OPEN = '[\u2002]',
            MARKS = /[\u200e\u200f]/g, // the marks of direction a list's line may have after its box, dash or number
            // what text copied from a chat, a page or a PDF may have that is not seen, zero-width spaces and joiners, marks
            // of direction, and the = signs that look like =: read as a space and as =, one for one, so each is where it was
            UNSEEN = /[\u200b-\u200f\u2060\ufeff]/g,
            EQUALS = /[\uff1d\ufe66\u207c\ua78a]/g,
            RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/, // a letter of a language written right to left
            panel = c.panel,
            box = panel.querySelector('.calc-notes'), // the list of the notes, with its search
            newButton = panel.querySelector('.calc-past-new'),
            tab = panel.querySelector('.calc-notes-tab'), // Notes, in the head: with a note open, the way back to the list
            side = false, // popped out on a wide page: the list at the left, the note open beside it, as the cards of the other panels
            listTimer = 0,
            notes = [], // {id, text, pin, at: written, v: changed, made, k: parts in sync, dirty: not sent yet, gone: deleted}
            own = {}, // the ids of the notes changed in this page: only it sends them, not every page that keeps them too
            pulled = false, // sync read once: the notes left unsent when the calculator last closed sent by the first pull
            openId = null, // the note being written in
            memo = { key: null, r: null }, // the results of the note open, worked out once for its text
            mathMemo = { text: null, code: null, lines: [] }, // its lines as its maths reads them (mathLines)
            lineMemo = new Map(), // the result of each line, by its text and the values of the names above it: read once
            lineMemoKey = null, // how numbers are shown, and what reads them, for the results in lineMemo
            drawnFmt = '', // the styles of the note open as the box has them drawn (fmtText)
            saveTimer = 0,
            pushTimer = 0,
            pushFirst = 0, // when the first change not sent yet was made
            fullSaid = false, // that sync is full, said once
            lastGone = null, // the note deleted last, for its Undo
            undoTimer = 0,
            pullTimer = 0,
            pending = null, // styles turned on or off at the caret with no word there, { at, set: { b: true … } }: for what is typed next
            fenced = null, // a ``` just typed that closed a block: { text, at } as it left the note, for the Enter after it (enterKey)
            cur = '', // the text of the note open, as its box has it
            sel = { start: 0, end: 0 }, // what was selected in the box last, kept while the selection is elsewhere
            composing = false, // a keyboard composing in the box, an accent or a word of Japanese: not drawn again till it is done
            undoList = [], // the note open as it was before each change, for Undo; and as it was before each Undo, for Redo
            redoList = [],
            lastKeep = null, // the change kept last: letters typed one after the other one step of Undo
            FORMATS = { formatBold: 'bold', formatItalic: 'italic', formatStrikeThrough: 'strike' }, // what a browser's own menu asks
            LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]*[^\s<>"'.,;:!?)\]}]/gi, // a web address, without what ends the sentence it is in
            live = c.stored('noteAnswers') !== false, // the answers of the notes shown, as the button of the bar has them: on at first
            // its icon: an = over a dotted line, struck through while the answers are off
            LIVE = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">' +
                '<path d="M4 5h8M4 8.5h8" /><path d="M2.5 12.5h11" stroke-dasharray="0.1 2.6" stroke-width="1.6" /><path class="calc-note-live-x" d="M2.5 2.5l11 11" /></svg>',
            search, searchBox, list, undoBar, edit, text, view;

        // ---------------- the notes kept ---------------- //

        function loadNotes() {
            var s = c.stored('notes');
            return Array.isArray(s) ? s.filter(function (n) { return n && typeof n.id === 'string' && typeof n.text === 'string'; }) : [];
        }

        // kept as the calculator keeps the rest: its own save, heard as a change, not read again (main.js)
        // where localStorage is full, Recently deleted makes room for them, its oldest let go first
        function save() {
            clearTimeout(saveTimer);
            saveTimer = 0;
            while (c.store('notes', notes) === false && freshTrash().length) keepTrash(trashed().slice(0, -1));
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

        // a note as it is, to be put back as it was: by Undo, or from Recently deleted
        function copyOf(n) {
            return { id: n.id, text: n.text, fmt: (n.fmt || []).slice(), pin: !!n.pin, at: n.at, made: n.made };
        }

        // Recently deleted: the notes deleted, kept on this device for KEEP_DAYS, not in sync, whose room is the notes';
        // each a copyOf the note with del, when it was deleted, the last deleted first. Read from localStorage once, and
        // again when another window of the calculator changes it (part.trashChanged) or before it is changed here; those
        // past their time gone for good, and any whose note is among the notes again, brought back elsewhere
        function trashed() {
            var now = Date.now(), s, all;
            if (!trash) {
                s = c.stored('notesTrash');
                trash = Array.isArray(s) ? s.filter(function (g) { return g && typeof g.id === 'string' && typeof g.text === 'string' && +g.del > 0; }) : [];
            }
            all = trash.filter(function (g) {
                var n = find(g.id);
                return now - g.del < KEEP_DAYS * DAY && !(n && !n.gone);
            });
            if (all.length !== trash.length) keepTrash(all);
            return all.slice();
        }

        // as localStorage has it now, to be changed: what another window did to it kept
        function freshTrash() {
            trash = null;
            return trashed();
        }

        function trashedNote(id) {
            return trashed().filter(function (g) { return g.id === id; })[0] || null;
        }

        // Kept, no bigger than TRASH_MAX; where localStorage is full, the oldest deleted let go till it fits, as the room
        // is the notes'
        function keepTrash(all) {
            while (all.length > 1 && JSON.stringify(all).length > TRASH_MAX) all = all.slice(0, -1);
            while (c.store('notesTrash', all) === false && all.length) all = all.slice(0, -1);
            trash = all;
        }

        // notes deleted, here or on another browser, put in Recently deleted as they are now, their days from now: each
        // in the place of a copy of it there from before, deleted, brought back and deleted again. All at once, kept once
        function toTrash(list) {
            var now = Date.now(), add = [].concat(list).filter(function (n) { return n.text.trim(); }).map(function (n) {
                var g = copyOf(n);
                g.del = now;
                return g;
            });
            if (!add.length) return;
            keepTrash(add.concat(freshTrash().filter(function (x) {
                return !add.some(function (g) { return g.id === x.id; });
            })));
        }

        // and taken out of it, restored or deleted for good
        function fromTrash(id) {
            keepTrash(freshTrash().filter(function (g) { return g.id !== id; }));
        }

        // A note deleted back among the others, as it was: its pin, its styles, when it was written; on every browser it
        // syncs to again, and out of Recently deleted. One among the notes again already, brought back elsewhere, stays
        // as it is, its newer words not taken back to the old
        function restore(g) {
            var n = find(g.id);
            fromTrash(g.id);
            if (n && !n.gone) return n;
            if (n) {
                n.gone = false;
                n.text = g.text;
                n.fmt = g.fmt;
                n.pin = g.pin;
            } else {
                notes.push(n = { id: g.id, text: g.text, fmt: g.fmt, pin: g.pin, at: g.at, made: g.made });
            }
            changed(n);
            return n;
        }

        // how long a note of Recently deleted has left, in days of the calendar: Today where it goes before midnight
        function daysLeft(g) {
            var end = new Date(g.del + KEEP_DAYS * DAY), days = Math.round((new Date(end.toDateString()) - new Date(new Date().toDateString())) / DAY);
            return days < 1 ? tr('Today') : trn(days, '{n} day', '{n} days');
        }

        // KEEP_DAYS in words, in the sentences that say it: 7 days
        function keepDays() {
            return trn(KEEP_DAYS, '{n} day', '{n} days');
        }

        // a change of a note: kept, and sent to sync a moment after the typing stops
        function changed(n) {
            n.v = Date.now();
            n.dirty = true;
            own[n.id] = true;
            saveSoon();
            pushSoon();
            if (side && list) { // the list beside the note: its title and when, as it is written
                clearTimeout(listTimer);
                listTimer = setTimeout(renderList, 250);
            }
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
                if (n.fmt && n.fmt.length) set[PREFIX + n.id].f = fmtText(n.fmt); // its styles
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
                out[m[1]] = { id: m[1], text: t, fmt: fmtOf(v.f, t), pin: !!v.p, at: +v.at || 0, v: +v.v || +v.at || 0, made: +v.m || +v.at || 0, k: v.k | 0 };
            });
            return out;
        }

        // What sync holds, put together with what is here: of a note changed in both, the newer; a note not in sync
        // any more was deleted elsewhere, unless it is new here and not sent yet, or the note open, new and empty, which
        // is not sent till it is written in: the sync of the one before it does not close it, back to that one
        function merge(remote) {
            var kept = [], moved = false, dropped = [];
            notes.forEach(function (n) {
                var r = remote[n.id];
                delete remote[n.id];
                if (r) {
                    if (n.dirty ? n.v >= r.v : r.v === n.v && r.text === n.text && r.pin === !!n.pin && fmtText(r.fmt) === fmtText(n.fmt)) {
                        n.k = r.k;
                        kept.push(n);
                    } else {
                        kept.push(r);
                        moved = true;
                    }
                } else if (n.dirty || (!n.gone && n.id === openId && n.k === undefined)) {
                    kept.push(n);
                } else {
                    if (!n.gone) dropped.push(n); // deleted on another browser: in Recently deleted here too
                    moved = true;
                }
            });
            Object.keys(remote).forEach(function (id) {
                kept.push(remote[id]);
                moved = true;
            });
            notes = kept;
            toTrash(dropped);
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
            var s = expr.replace(CURRENCY, '').trim(), g, a, calc;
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
                // worked out as the calculator and the instant answers do: 200 + 15% is 230, 0.1 + 0.2 is 0.3; what its
                // keys have no way to write, max(3, 9) and Σ(k^2, k, 1, 10), as the graph reads it
                calc = CalcEngine.workOut(s, c.deg, c.engine.comma);
                if (calc !== null) a = calc;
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
        // alone, 1200 × 12, has a value, for Insert in the calculator, but shows none. Total = adds up the values of the
        // lines above it, back to an empty line or the total before (run), with their $ where they all have the same
        // one; and gives Total that value for the lines below it, Total × 12 =
        function results(lines) {
            var vars = Object.create(null), given = '', // given: the values named so far, as lineMemo has them in its key
                run = { sum: 0, any: false, sign: '' };
            return lines.map(function (line) {
                var key = line + '\u0000' + given, r = lineMemo.get(key), t = totalOf(line), out;
                // Total = 1,500, its answer written in, a total still; Total = 5 + 3 a name given a value, as rent = 1200
                if (t && t.rest && (!run.any || t.rest.replace(/\s/g, '') !== shownValue(run.sum, run.sign).replace(/\s/g, ''))) t = null;
                if (t) {
                    out = { v: run.any ? run.sum : null, shown: run.any && t.want ? shownValue(run.sum, run.sign) : '' };
                    if (run.any) {
                        vars[t.name] = run.sum;
                        given += '\u0001' + t.name + '=' + run.sum;
                    }
                    run = { sum: 0, any: false, sign: '' };
                    return out;
                }
                if (!r) {
                    if (lineMemo.size > 2000) lineMemo.clear();
                    lineMemo.set(key, r = lineResult(line, vars));
                }
                if (r.name) {
                    vars[r.name] = r.v;
                    given += '\u0001' + r.name + '=' + r.v;
                }
                if (!seen(line).replace(PREFIX_ANY, '').trim()) run = { sum: 0, any: false, sign: '' };
                else if (r.v !== null) run = { sum: run.sum + r.v, any: true, sign: run.any ? (run.sign === r.sign ? run.sign : '') : r.sign };
                return { v: r.v, shown: r.shown };
            });
        }

        // The word of a total, Total in English and in the language in use, the line nothing else, its box or dash
        // before it, and : or = after it, Total =. { name, want, rest }: the word as written, whether its answer shows,
        // where it ends in =, and what is after its =, its answer written in, Total = 1,500 (results); null where it is
        // no total
        function totalOf(line) {
            var s = seen(line).replace(PREFIX_ANY, '').trim(), m = /^([\p{L}\p{M}]+)\s*:?\s*(=?)\s*([^=]*)$/u.exec(s), word;
            if (!m || (!m[2] && m[3])) return null;
            word = m[1].toLowerCase();
            if (word !== 'total' && word !== tr('Total').toLowerCase()) return null;
            return { name: m[1], want: !!m[2] && !m[3], rest: m[3] };
        }

        // a line's result, of the names given values above it, vars; name: the one it gives a value, rent of rent = 1200
        function lineResult(line, vars) {
            var none = { v: null, shown: '' }, s, want, m, expr, v, sign;
            s = seen(line).replace(PREFIX_ANY, '').trim();
            if (!s) return none;
            want = /=$/.test(s);
            if (want) s = s.replace(/=$/, '');
            // किराया, with its vowel signs, as rent; rent = 1200 = 1,200, its answer written in, still gives rent its value
            m = /^\s*([\p{L}_][\p{L}\p{M}\p{N}_\u200c]*)\s*=\s*([^=]+?)\s*(?:=[^=]*)?$/u.exec(s);
            if (m) expr = m[2];
            else if (s.indexOf('=') < 0) expr = want ? s.slice(s.lastIndexOf(':') + 1) : s; // Rent: 1200 × 12 =
            else return none;
            v = valueOf(expr, vars);
            if (v === null) return want ? { v: null, shown: featureAnswer(line) } : none; // 10 kg to lb =, H2O =
            sign = (expr.match(CURRENCY) || [''])[0];
            return { v: v, shown: want ? shownValue(v, sign) : '', name: m ? m[1] : '', sign: sign };
        }

        // the results of the note open: worked out again only where its text, or how numbers are shown, changed, and then
        // only the lines that changed, or whose names above them did; none while the answers are off, the note plain text
        function noteResults() {
            var how = JSON.stringify(c.fmt) + c.deg + c.engine.comma + featuresOn() + !!window.CalcPageReader,
                lines = mathLines(), key = lines.join('\n') + '\u0000' + how + live;
            if (lineMemoKey !== how) {
                lineMemo.clear();
                lineMemoKey = how;
            }
            if (memo.key !== key) memo = { key: key, r: live ? results(lines) : lines.map(function () { return { v: null, shown: '' }; }) };
            return memo.r;
        }

        // The lines of the note open as its maths reads them: what is styled as code, and a block of code, a space for each
        // of its letters, so 2 + 3 = in it has no answer, H2O in it is not underlined, and the rest stays where it is. Made
        // again only as the text or its code changes
        function mathLines() {
            var n = openId && find(openId), code = ((n && n.fmt) || []).filter(function (r) { return r[2] === 'c' || r[2] === 'k'; }), key = JSON.stringify(code), out;
            if (mathMemo.text === cur && mathMemo.code === key) return mathMemo.lines;
            out = cur;
            if (code.length) {
                out = cur.split('');
                code.forEach(function (r) {
                    for (var k = r[0]; k < r[1] && k < out.length; k++) if (out[k] !== '\n') out[k] = ' ';
                });
                out = out.join('');
            }
            mathMemo = { text: cur, code: key, lines: out.split('\n') };
            return mathMemo.lines;
        }

        // the answers of every note turned on or off, kept for the next time
        function toggleLive() {
            live = !live;
            c.store('noteAnswers', live);
            hideCard();
            draw();
            if (live) loadReader();
        }

        // ---------------- what the instant answers read in a note ---------------- //
        // The note is read as a page is by the instant answers (page/reader.js and a file of each feature, put in the
        // page the first time a note opens): what a feature turned on finds in a line, a chemical formula, a quantity
        // to convert, a date, an equation, is underlined, and its tip, the instant answers' own, shows over it, with what
        // it can be added to the note as. A feature is on while its panel is, and while it is chosen for the instant
        // answers on the options page; the instant answers on the pages themselves turned off or not

        // the features, as background.js puts them into the pages, in their order
        var FEATURES = ['statistics', 'converter', 'numbers', 'solve', 'graph', 'formulas', 'chemistry', 'physics', 'biology'],
            // of a date 03/04/2024: the month first in the US, else the day, as on a page
            ORDER = /-US$/i.test(navigator.language || '') ? 'mdy' : 'dmy',
            LOCAL = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local ? chrome.storage.local : null,
            chosen = {}, // the features chosen for the instant answers on the options page, pageMathsFeatures: each on unless false
            reading = null, // the reader and the features put in the page: a promise, once
            readLines = new Map(), // what each line has, by its text: read once
            card = null, // the tip of what is under the pointer, made the first time it shows
            cardFor = null, // what it is of: { x, i, el }
            cardTimer = 0,
            dismissed = null; // what is underlined that a click closed the tip of: not shown again till the pointer leaves it

        if (LOCAL) {
            LOCAL.get('pageMathsFeatures').then(function (kept) {
                chosen = kept.pageMathsFeatures || {};
                if (openId) draw();
            }).catch(function () { });
            chrome.storage.onChanged.addListener(function (changes, area) {
                if (area !== 'local' || !changes.pageMathsFeatures) return;
                chosen = changes.pageMathsFeatures.newValue || {};
                if (openId) draw();
            });
        }

        // the features on, as a key of what is read: a panel turned on or off reads the note again
        function featuresOn() {
            return FEATURES.filter(function (name) { return chosen[name] !== false && c.panelOn(name); }).join();
        }

        // the reader and every feature, put in the page in their order the first time a note opens; the note read again then
        function loadReader() {
            if (!reading) {
                reading = new Promise(function (done) {
                    var files = ['reader'].concat(FEATURES), left = files.length;
                    files.forEach(function (name) {
                        var s = document.createElement('script');
                        s.src = 'js/page/' + name + '.js';
                        s.async = false; // run in the order they are put in: the reader first, which each feature adds itself to
                        s.onload = s.onerror = function () {
                            if (!--left) done();
                        };
                        document.head.appendChild(s);
                    });
                }).then(function () { // what was read while the features were still coming in, read again with all of them
                    memo.key = null;
                    lineMemo.clear();
                    readLines.clear();
                    if (openId) draw();
                });
            }
            return reading;
        }

        // the calculator's own, for the features to work out with, as on a page
        function lib() {
            return { engine: CalcEngine, maths: window.CalcMaths, units: window.CalcUnits, chem: window.CalcChem, phys: window.CalcPhysics, bio: window.CalcBiology };
        }

        // a line as it is read: what is not seen a space, an = that looks like one an =; one for one, each where it was
        function seen(line) {
            return line.replace(UNSEEN, ' ').replace(EQUALS, '=');
        }

        // What the instant answers find in a line, after its box, dash or number: [{ from, to, kind, text … }], each of the
        // line: each sum the calculator works out, with its value, as a page's icons; and what a feature on reads and works
        // out. Read once for each text, unit of angles and features on
        function finds(line) {
            var R = window.CalcPageReader, on = featuresOn(), key, at, s, list;
            if (!R || !live || !/\S/.test(line) || line.length > 500) return [];
            key = line + '\u0000' + c.deg + c.engine.comma + JSON.stringify(c.fmt) + on; // its answers as shown kept with it
            if (readLines.has(key)) return readLines.get(key);
            s = seen(line);
            at = PREFIX_ANY.exec(s)[0].length;
            s = s.slice(at);
            try {
                list = R.found(s, ORDER, s, R.find(s)).filter(function (x) {
                    var f = R.featureOf(x);
                    if (x.kind === 'sum') return (x.value = sumOf(x, s)) !== null;
                    return !!f && on.split(',').indexOf(f.name) > -1 && (!f.check || f.check(x, c.deg, lib()));
                }).map(function (x) {
                    return Object.assign({}, x, { from: x.from + at, to: x.to + at });
                });
            } catch (e) {
                list = [];
            }
            if (readLines.size > 500) readLines.clear();
            readLines.set(key, list);
            return list;
        }

        // The value of a sum x found in s, as the answers after = work it out, in the decimal mark in use. The reader reads
        // its numbers as a page in English writes them, 1,234 as 1234: with the comma as the decimal mark, a sum with a
        // comma or a point in a number is worked out from what the line has, 1,234 as 1.234, kept for Open (opening);
        // null where it cannot be
        function sumOf(x, s) {
            var raw = s.slice(x.from, x.to).replace(/=[^]*$/, '');
            if (c.engine.comma && /\d[.,]\d/.test(raw)) return CalcEngine.workOut(x.raw = raw, c.deg, true);
            return CalcEngine.workOut(x.left, c.deg, c.engine.comma);
        }

        // what the tip of x says, worked out once (reader.js); a promise where its feature works it out later
        function tipOf(x) {
            if (x.said === undefined) x.said = window.CalcPageReader.said(x, x.value, c.deg, lib());
            return x.said;
        }

        // The answer of x: of a sum its value, as the answers after = show it, 5/8 of one written in fractions; of an
        // equation its roots, x₁ = 2, x₂ = 3, up to three, not some of many, as of sin(x) = 0.5; else the first line of its
        // tip, 18.015 g/mol of H2O, 22.0462262 lb of 10 kg to lb. '' where it has none but itself, as a formula, or its tip
        // is worked out later
        function mainAnswer(x) {
            var said, lines, line;
            if (x.main === undefined) {
                said = tipOf(x);
                lines = said && typeof said.then !== 'function' && said.lines || [];
                line = lines[0] ? String(lines[0]).replace(/^[=≈]\s*/, '') : '';
                if (x.kind === 'equation' || x.kind === 'inequality') line = lines.length <= 3 ? lines.join(', ') : '';
                if (x.kind === 'sum' && !x.frac) line = shownValue(x.value, '');
                x.main = line.replace(/\s+/g, '') === String(x.text).replace(/\s+/g, '') ? '' : line;
            }
            return x.main;
        }

        // A line that ends in = with what a feature reads just before it, 10 kg to lb =: its answer, 22.0462262 lb
        function featureAnswer(line) {
            var end = seen(line).replace(/\s*=\s*$/, '').length,
                x = finds(line).filter(function (f) { return f.to === end; })[0];
            return x ? mainAnswer(x) : '';
        }

        // Where the answer of x goes in its line, and as what, { at, s }: after an = there already, never a second one, 2 + 3 =
        // and H2O = as 2 + 3 = 5 and H2O = 18.015 g/mol; else just after it with an = of its own, or → x = 2 where the
        // answer has one itself. null where it has none; where one is written after it already, after its = or →, 0.1 + 0.2 =
        // 0.3 and a² + b² = c² → c = √(a² + b²); and where it is itself the answer of what is before it, 18.015 g/mol of
        // H2O = 18.015 g/mol, read again as a quantity
        function added(x, line) {
            var a = mainAnswer(x), after, m;
            line = seen(line);
            after = line.slice(x.to);
            if (!a || /[=→]\s*$/.test(line.slice(0, x.from))) return null;
            if (x.kind === 'sum' && /=/.test(x.text)) return /=$/.test(x.text) && !/^\s*→/.test(after) ? { at: x.to, s: ' ' + a } : null; // its = read with it
            m = /^\s*([=→])/.exec(after);
            if (m) return m[1] === '=' && !after.slice(m[0].length).trim() ? { at: x.to + m[0].length, s: ' ' + a } : null;
            return { at: x.to, s: (/=/.test(a) || x.kind === 'equation' || x.kind === 'inequality' ? ' → ' : ' = ') + a };
        }

        // The text of a line from a to b, as it is drawn: what the features find in it underlined, data-i its line, data-k
        // which of them; and in it and round it, its styles
        function underlined(line, a, b, list, i, styles) {
            var html = '', at = a;
            list.forEach(function (x, k) {
                var from = Math.max(x.from, at), to = Math.min(x.to, b);
                if (from >= to) return;
                html += styled(line, at, from, styles) + '<span class="calc-note-find" data-i="' + i + '" data-k="' + (x.k !== undefined ? x.k : k) + '">' + styled(line, from, to, styles) + '</span>';
                at = to;
            });
            return html + styled(line, at, b, styles);
        }

        // The text of a line from a to b, cut where a style starts or ends, each piece in the classes of the styles over
        // it: bold, italic, struck through, a heading. The letters as wide as the box's, so its caret stays on them
        function styled(line, a, b, styles) {
            var cuts = [a, b], html = '', k, cls, from, to;
            if (!styles.length) return esc(line.slice(a, b));
            styles.forEach(function (st) {
                if (st.from > a && st.from < b) cuts.push(st.from);
                if (st.to > a && st.to < b) cuts.push(st.to);
            });
            cuts.sort(function (p, q) { return p - q; });
            for (k = 0; k < cuts.length - 1; k++) {
                from = cuts[k];
                to = cuts[k + 1];
                if (from === to) continue;
                cls = styles.filter(function (st) { return st.from <= from && st.to >= to; }).map(function (st) { return st.cls; });
                html += cls.length ? '<span class="' + cls.join(' ') + '">' + esc(line.slice(from, to)) + '</span>' : esc(line.slice(from, to));
            }
            return html;
        }

        // what is underlined under the pointer: its span, in any of the lines it wraps onto
        function findAt(x, y) {
            var found = null;
            [].some.call(text.querySelectorAll('.calc-note-find'), function (el) {
                return [].some.call(el.getClientRects(), function (r) {
                    if (x >= r.left && x <= r.right && y >= r.top - 1 && y <= r.bottom + 1) found = el;
                    return found;
                });
            });
            return found;
        }

        // ---------------- its tip ---------------- //

        // the tip, as the instant answers have it (reader.js), in a shadow root of its own, over the calculator; with its
        // buttons: Add answer, Open, in the tool its tip names, and Copy
        var CARD_CSS = `
            .tip {
                position: fixed;
                z-index: 2147483000;
                pointer-events: auto;
            }

            .acts {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                margin-top: 6px;
            }

            .acts button {
                all: initial;
                padding: 2px 6px;
                border-radius: 4px;
                background: #34505e;
                color: #e2e7ee;
                font: 11px/16px 'Scientific Calculator Play', 'Play', sans-serif;
                cursor: pointer;
            }

            .acts button:hover {
                background: #4d6b80;
                color: #fff;
            }

            .acts button[hidden] {
                display: none;
            }

            /* right to left, as Arabic (lang.js): from the right, as the calculator's own tips, each text read as its first
               letter says, its maths and English left to right; what it is at the right, its tool at the left, the buttons
               from the right. Not the drawing */
            .tip.rtl,
            .tip.rtl :not(svg, svg *) {
                text-align: right;
                unicode-bidi: plaintext;
            }

            .tip.rtl :is(.head, .rows, .acts) {
                direction: rtl;
            }
        `;

        function makeCard() {
            var host = document.body.appendChild(document.createElement('div')), root = host.attachShadow({ mode: 'open' }),
                style = root.appendChild(document.createElement('style')), acts;
            host.className = 'calc-note-card';
            style.textContent = window.CalcPageReader.TIP_CSS + CARD_CSS;
            card = root.appendChild(document.createElement('div'));
            card.className = 'tip';
            card.classList.toggle('rtl', !!(window.CalcLang && CalcLang.rtl));
            card.hidden = true;
            card.addEventListener('mouseenter', function () { clearTimeout(cardTimer); }, false);
            card.addEventListener('mouseleave', hideCardSoon, false);
            card.addEventListener('mousedown', function (e) { e.preventDefault(); }, false); // the caret stays in the note
            card.addEventListener('click', function (e) {
                var b = e.target.closest('button'), x = cardFor && cardFor.x;
                if (!b || !x) return;
                if (b.dataset.a === 'add') addAnswer(cardFor);
                else if (b.dataset.a === 'open') c.equation(opening(x));
                else if (b.dataset.a === 'copy') c.copy(mainAnswer(x) || x.text);
                hideCard();
            }, false);
            acts = document.createElement('div');
            acts.className = 'acts';
            [['add', tr('Add answer')], ['open', tr('Open')], ['copy', tr('Copy')]].forEach(function (a) {
                var b = acts.appendChild(document.createElement('button'));
                b.type = 'button';
                b.dataset.a = a[0];
                b.textContent = a[1];
            });
            card.acts = acts;
        }

        // the tip of what is underlined at el shown over it: what it says once its feature has worked it out
        function showCard(el) {
            var x = finds(mathLines()[+el.dataset.i] || '')[+el.dataset.k];
            clearTimeout(cardTimer);
            if (!x || (cardFor && cardFor.x === x && !card.hidden)) return;
            if (!card) makeCard();
            cardFor = { x: x, i: +el.dataset.i, el: el };
            Promise.resolve(tipOf(x)).then(function (said) {
                if (!cardFor || cardFor.x !== x || !said) return;
                window.CalcPageReader.fillTip(card, x, said, c.deg, null, tipWords()); // what a click does, its buttons do
                card.acts.querySelector('[data-a="add"]').hidden = !added(x, mathLines()[cardFor.i] || '');
                card.appendChild(card.acts);
                card.hidden = false;
                window.CalcPageReader.placeTip(card, el.getBoundingClientRect(), document.documentElement.clientWidth, 0, 0);
            });
        }

        // What the calculator opens x with, as the instant answers have it (reader.js); a sum with the comma as its decimal
        // mark as the line has it, 1,234 + 1 as 2.234, as its tip worked it out (sumOf), not as a page in English, 1235
        function opening(x) {
            var o = window.CalcPageReader.opening(x);
            if (x.kind === 'sum' && x.raw) {
                o.text = x.raw;
                o.fields.comma = '1';
            }
            return o;
        }

        // what the tip says round what its feature says, as reader.js has it in English (its TIP_WORDS)
        function tipWords() {
            return {
                sum: tr('Sum'),
                kinds: { formulas: tr('Formulas'), converter: tr('Converter'), graph: tr('Graph'), numbers: tr('Numbers'), solve: tr('Solve'),
                    chemistry: tr('Chemistry'), physics: tr('Physics'), biology: tr('Biology'), statistics: tr('Statistics') },
                unit: function (u) { return tr('Angles in {v}, the unit in use.', { v: [tr('radians'), tr('degrees'), tr('gradians')][u] || tr('radians') }) + ' '; },
                frac: tr('Opens with a/b on, in fractions.') + ' ',
                solved: function (v) { return tr('Solved for {v}; the solver writes it with x.', { v: v }) + ' '; }
            };
        }

        function hideCard() {
            clearTimeout(cardTimer);
            cardFor = null;
            if (card) card.hidden = true;
        }

        // gone a moment after the pointer leaves what it is of, so it can be reached, its buttons pressed
        function hideCardSoon() {
            clearTimeout(cardTimer);
            cardTimer = setTimeout(hideCard, 400);
        }

        // The pointer over what is underlined: its tip after a moment, as the tips of the calculator; away, gone. Another
        // one's after the same moment too, not at once: on the way to the tip's buttons the pointer crosses the lines
        // between, which may have their own
        function hoverFind(el) {
            if (el && el === dismissed) return;
            dismissed = null;
            if (!el) {
                if (cardFor) hideCardSoon();
                return;
            }
            if (cardFor && cardFor.el === el) {
                clearTimeout(cardTimer);
                return;
            }
            clearTimeout(cardTimer);
            cardTimer = setTimeout(function () { showCard(el); }, 300);
        }

        // The answer of what is underlined written in after it, as typing would, so Ctrl+Z takes it back: H2O = 18.015
        // g/mol, its = not twice. The caret stays where it was, after it where it was after the answer, and the note
        // scrolled where it was
        function addAnswer(at) {
            var lines = text.value.split('\n'), start = lines.slice(0, at.i).join('\n').length + (at.i ? 1 : 0), put = added(at.x, mathLines()[at.i] || ''),
                from = text.selectionStart, to = text.selectionEnd, top = text.scrollTop, k;
            if (!put) return;
            k = start + put.at;
            replace(k, k, put.s);
            text.setSelectionRange(from + (from >= k ? put.s.length : 0), to + (to >= k ? put.s.length : 0));
            text.scrollTop = top;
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
                // Undo and Redo, as Ctrl+Z and Ctrl+Shift+Z: an arrow back round to the left, as the Undo of a note deleted, and one on
                '<span class="calc-note-btn calc-note-turn" role="button" data-act="undo-typing"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3L2.5 6l3 3" /><path d="M2.5 6H10a3.5 3.5 0 0 1 0 7H7" /></svg></span>' +
                '<span class="calc-note-btn calc-note-turn" role="button" data-act="redo-typing"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 3l3 3-3 3" /><path d="M13.5 6H6a3.5 3.5 0 0 0 0 7h3" /></svg></span>' +
                '<span class="calc-note-sep"></span>' +
                // the styles, as other editors have them: Bold, Italic, Strikethrough, Code and Heading
                '<span class="calc-note-btn" role="button" data-act="bold"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2.5h4.3a2.7 2.7 0 0 1 0 5.4H4.5zM4.5 7.9h5a2.8 2.8 0 0 1 0 5.6h-5z" stroke-width="1.8" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="italic"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 2.5h5M4 13.5h5M10 2.5l-4 11" /></svg></span>' +
                '<span class="calc-note-btn calc-note-big-only" role="button" data-act="strike"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 4.2C10.8 3.2 9.6 2.5 8 2.5c-1.9 0-3.3 1-3.3 2.5 0 .9.5 1.6 1.4 2" /><path d="M2.5 8h11" /><path d="M10.9 10.2c.3.4.4.8.4 1.3 0 1.2-1.4 2-3.3 2-1.6 0-2.9-.6-3.5-1.7" /></svg></span>' +
                // code, as Markdown's `code`, Ctrl+E: in the bar over the keys in Strikethrough's place, which is there only popped
                // out and in Advanced mode, where the bar has the room for both (style.css); Ctrl+Shift+X everywhere
                '<span class="calc-note-btn" role="button" data-act="code"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="heading"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 3v10M12.5 3v10M3.5 8h9" /></svg></span>' +
                '<span class="calc-note-sep"></span>' +
                '<span class="calc-note-btn" role="button" data-act="check"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="12" height="12" rx="2.5" /><path d="M5 8.2l2.1 2.1L11 6" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="bullet"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5" /><path d="M2.8 4h.4M2.8 8h.4M2.8 12h.4" stroke-width="2.4" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="number"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h7M7 8h7M7 12h7" /><path d="M2.3 3l1.1-.6V6" stroke-width="1.2" /><path d="M2.2 9.6c.3-.5.8-.7 1.3-.6.6.1.9.7.5 1.2L2.2 12.1h2.1" stroke-width="1.2" /></svg></span>' +
                '<span class="calc-note-sep"></span>' +
                '<span class="calc-note-btn" role="button" data-act="live">' + LIVE + '</span>' +
                '<span class="calc-note-btn" role="button" data-act="answers"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6.5h5M1.5 10h5" /><path d="M8.5 13.5l3.6-3.6" stroke-width="1.6" /><path d="M13 3.6l.75 1.55 1.7.22-1.25 1.18.32 1.7L13 7.45l-1.52.8.32-1.7-1.25-1.18 1.7-.22z" fill="currentColor" stroke-width="0.8" /></svg></span>' +
                // popped out, and in Advanced mode, where the bar has the room (style.css): a Total = line, a Σ, and Print
                '<span class="calc-note-btn calc-note-big-only" role="button" data-act="total"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3H4l4.5 5L4 13h8" /></svg></span>' +
                '<span class="calc-note-sep"></span>' +
                '<span class="calc-note-btn calc-note-big-only" role="button" data-act="print"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6V2.5h7V6" /><path d="M4.5 11.5h-1A1.5 1.5 0 0 1 2 10V7.5A1.5 1.5 0 0 1 3.5 6h9A1.5 1.5 0 0 1 14 7.5V10a1.5 1.5 0 0 1-1.5 1.5h-1" /><path d="M4.5 9.5h7v4h-7z" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="save"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v8.5M4.8 7.3L8 10.5l3.2-3.2" /><path d="M2.5 11v1.5A1.5 1.5 0 0 0 4 14h8a1.5 1.5 0 0 0 1.5-1.5V11" /></svg></span>' +
                '<span class="calc-note-btn" role="button" data-act="delete"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5" /></svg></span>' +
                '</div>' +
                '<div class="calc-note-sheet"><div class="calc-note-text" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true" translate="no"></div></div>' +
                '</div>';
            search = box.querySelector('.calc-notes-all');
            searchBox = box.querySelector('.calc-notes-search');
            list = box.querySelector('.calc-notes-list');
            // a note deleted, and its Undo: for a few seconds under the search, above the list
            undoBar = search.insertBefore(document.createElement('div'), list);
            undoBar.className = 'calc-notes-undo';
            undoBar.hidden = true;
            undoBar.innerHTML = '<span></span><span class="calc-notes-undo-btn" role="button"><svg viewBox="0 0 16 16" width="12" height="12" fill="none" ' +
                'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3L2.5 6l3 3" /><path d="M2.5 6H10a3.5 3.5 0 0 1 0 7H7" /></svg><span></span></span>' +
                '<span class="calc-notes-undo-x" role="button"><svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg></span>';
            undoBar.firstChild.textContent = tr('Note deleted');
            undoBar.querySelector('.calc-notes-undo-btn > span').textContent = tr('Undo');
            undoBar.querySelector('.calc-notes-undo-x').setAttribute('aria-label', tr('Close'));
            edit = box.querySelector('.calc-note-edit');
            text = box.querySelector('.calc-note-text');
            // a note of Recently deleted, read only, as the note open is shown: Restore and Delete permanently on its bar
            view = box.appendChild(document.createElement('div'));
            view.className = 'calc-note-edit calc-note-view';
            view.hidden = true;
            view.innerHTML = '<div class="calc-note-bar"><span class="calc-note-view-left"></span>' +
                '<span class="calc-note-btn calc-note-word" role="button" data-act="restore">' + RESTORE + '<span></span></span>' +
                '<span class="calc-note-btn calc-note-word" role="button" data-act="purge">' + BIN + '<span></span></span></div>' +
                '<div class="calc-note-sheet"><div class="calc-note-text calc-note-read" translate="no"></div></div>';
            view.querySelector('[data-act="restore"] > span').textContent = tr('Restore');
            view.querySelector('[data-act="purge"] > span').textContent = tr('Delete permanently');
            asTextarea();
            searchBox.placeholder = tr('Search notes');
            searchBox.setAttribute('aria-label', tr('Search notes'));
            box.querySelector('.calc-search-clear').setAttribute('aria-label', tr('Clear the search'));
            box.querySelector('.calc-search-clear').innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13" /></svg>'; // the × of every other search (chem-panel.js)
            // the arrow of the tab, before its name, shown while a note is open and the list is not
            tab.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3L5 8l5 5" /></svg>');
            box.querySelector('[data-act="undo-typing"]').setAttribute('aria-label', tr('Undo'));
            box.querySelector('[data-act="redo-typing"]').setAttribute('aria-label', tr('Redo'));
            box.querySelector('[data-act="check"]').setAttribute('aria-label', tr('Checklist'));
            box.querySelector('[data-act="bullet"]').setAttribute('aria-label', tr('Bulleted list'));
            box.querySelector('[data-act="number"]').setAttribute('aria-label', tr('Numbered list'));
            box.querySelector('[data-act="bold"]').setAttribute('aria-label', tr('Bold'));
            box.querySelector('[data-act="italic"]').setAttribute('aria-label', tr('Italic'));
            box.querySelector('[data-act="strike"]').setAttribute('aria-label', tr('Strikethrough'));
            box.querySelector('[data-act="code"]').setAttribute('aria-label', tr('Code'));
            box.querySelector('[data-act="heading"]').setAttribute('aria-label', tr('Heading'));
            box.querySelector('[data-act="live"]').setAttribute('aria-label', tr('Answers'));
            box.querySelector('[data-act="answers"]').setAttribute('aria-label', tr('Write the answers in'));
            box.querySelector('[data-act="total"]').setAttribute('aria-label', tr('Total'));
            box.querySelector('[data-act="print"]').setAttribute('aria-label', tr('Print'));
            box.querySelector('[data-act="save"]').setAttribute('aria-label', tr('Save'));
            box.querySelector('[data-act="delete"]').setAttribute('aria-label', tr('Delete note'));
            text.setAttribute('data-placeholder', tr('Write a note. End a line with = for its answer, and point at anything underlined, like H2O or 10 kg to lb, to see more.'));
            text.setAttribute('aria-placeholder', text.getAttribute('data-placeholder'));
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

        // the notes as the list has them: pinned first, then the newest
        function ordered() {
            return shownNotes().sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at; });
        }

        // pinned first, then the newest; with a search, only the notes with it in them. Beside the note open, it is marked
        function renderList() {
            var q = searchBox.value.trim().toLowerCase(), all = ordered(), html = '', pinned, gone;
            clearTimeout(listTimer);
            if (trashOpen) return renderTrash();
            if (q) all = all.filter(function (n) { return n.text.toLowerCase().indexOf(q) > -1; });
            pinned = all.some(function (n) { return n.pin; });
            all.forEach(function (n, i) {
                var two = lines2(n);
                if (pinned && (i === 0 || (!n.pin && all[i - 1].pin))) html += '<div class="calc-notes-group">' + esc(tr(n.pin ? 'Pinned' : 'Notes')) + '</div>';
                html += '<div class="calc-past-row calc-note' + (side && n.id === openId ? ' calc-on' : '') + '" data-id="' + n.id + '" role="button">' +
                    '<div class="calc-note-title">' + esc(two[0] || tr('New note')) + '</div>' +
                    // its next line; and at the corner, faint, when it was written and whether it is in sync: a cloud, none
                    // while a change is on its way, or the cloud struck through where it did not fit
                    '<div class="calc-note-meta"><span class="calc-note-peek">' + esc(two[1] || '') + '</span><span class="calc-note-when">' +
                    '<span>' + esc(when(n.at)) + '</span>' +
                    (!SYNC ? '' : n.local ? '<span class="calc-note-local">' + LOCAL_ICON + esc(tr('On this device only')) + '</span>' :
                        !n.dirty ? '<span class="calc-note-synced">' + CLOUD_ICON + '</span>' : '') + '</span></div>' +
                    // its pin, left of its bin, as the bin shows on the pointer; lit on a pinned one. Neither on a new note
                    // still empty, which is not kept as it is left: nothing to pin or delete yet
                    (!n.text.trim() ? '' :
                        '<span class="calc-note-pinbtn' + (n.pin ? ' calc-on' : '') + '" role="button" aria-label="' + esc(n.pin ? tr('Unpin') : tr('Pin')) + '">' + PIN + '</span>' +
                        '<span class="calc-past-del" role="button" aria-label="' + esc(tr('Delete note')) + '">' + BIN_SMALL + '</span>') + '</div>';
            });
            if (!all.length) {
                html = '<div class="calc-fx-none">' + esc(q ? tr('No notes found') : tr('No notes yet')) +
                    (q ? '' : '<div><span class="calc-notes-first" role="button">' + PLUS + '<span>' + esc(tr('New note')) + '</span></span></div>') + '</div>';
            }
            // after them, while some are there: the way to Recently deleted, faint, with how many
            gone = q ? 0 : trashed().length;
            if (gone) {
                html += '<div class="calc-notes-trash-row" role="button">' + BIN + '<span class="calc-notes-trash-name">' + esc(tr('Recently deleted')) + '</span>' +
                    '<span class="calc-notes-trash-n">' + gone + '</span>' + ARROW + '</div>';
            }
            list.innerHTML = html;
            search.querySelector('.calc-search').hidden = !shownNotes().length && !q;
            c.exportShown();
            usage();
        }

        // Recently deleted in the list's place: how long they are kept, with Delete all, then each, the last deleted first,
        // with the days it has left, Restore and Delete permanently. Beside them, the one shown marked; with none left, the notes
        function renderTrash() {
            var all = trashed(), html;
            if (!all.length) return closeTrash();
            if (peekId && !all.some(function (g) { return g.id === peekId; })) peekId = null;
            if (side && !peekId) peekId = all[0].id;
            clearTimeout(sureTimer);
            // over them, so it is seen where this is: its bin; Recently deleted and how many, with how long they are kept
            // under it; and Delete all, in the middle of the two lines
            html = '<div class="calc-notes-trash-head"><span class="calc-notes-trash-badge">' + BIN + '</span><span class="calc-notes-trash-words">' +
                '<span class="calc-notes-trash-title"><span class="calc-notes-trash-name">' + esc(tr('Recently deleted')) + '</span>' +
                '<span class="calc-notes-trash-n">' + all.length + '</span></span>' +
                '<span class="calc-notes-trash-sub">' + esc(tr('Notes are deleted after {days}', { days: keepDays() })) + '</span></span>' +
                '<span class="calc-notes-trash-all" role="button">' + esc(tr('Delete all')) + '</span></div>';
            all.forEach(function (g) {
                var two = lines2(g);
                html += '<div class="calc-past-row calc-note calc-note-gone' + (side && g.id === peekId ? ' calc-on' : '') + '" data-trash="' + esc(g.id) + '" role="button">' +
                    '<div class="calc-note-title">' + esc(two[0] || tr('New note')) + '</div>' +
                    '<div class="calc-note-meta"><span class="calc-note-peek">' + esc(two[1] || '') + '</span><span class="calc-note-when"><span>' + esc(daysLeft(g)) + '</span></span></div>' +
                    '<span class="calc-note-pinbtn calc-note-restore" role="button" aria-label="' + esc(tr('Restore')) + '">' + RESTORE + '</span>' +
                    '<span class="calc-past-del" role="button" aria-label="' + esc(tr('Delete permanently')) + '">' + BIN_SMALL + '</span></div>';
            });
            list.innerHTML = html;
            search.querySelector('.calc-search').hidden = true;
            place();
            showPeek();
            c.exportShown();
            usage();
        }

        // the deleted note shown, read only: its lines as the note open has them, its headings, styles and boxes, but
        // nothing underlined, nothing to tick
        function showPeek() {
            var g = peekId && trashedNote(peekId), lines, per, key, code;
            if (!g) return;
            view.querySelector('.calc-note-view-left').textContent = daysLeft(g);
            key = g.id + '\n' + g.text + '\n' + fmtText(g.fmt || []);
            if (key === peekDrawn) return; // as it is: where it was scrolled to, kept
            peekDrawn = key;
            lines = g.text.split('\n');
            per = lineStyles(lines, g.fmt || []);
            code = blockCode(lines, per);
            view.querySelector('.calc-note-read').innerHTML = lines.map(function (line, i) {
                var head = per[i].some(function (st) { return st.cls === 'calc-note-h'; }), block = per[i].some(function (st) { return st.cls === 'calc-note-cb'; }),
                    html = block ? code[i] : lineHtml(line, i, per[i].filter(function (st) { return st.cls !== 'calc-note-h'; }), true);
                return '<div class="calc-note-line' + (block ? ' calc-note-cb' : head ? ' calc-note-h' : '') + '">' + (html || '<br>') + '</div>';
            }).join('');
            view.querySelector('.calc-note-read').scrollTop = 0;
        }

        // Recently deleted opened: the note open left as leaving it does, an empty one not kept
        function openTrash() {
            if (openId) leaveNote();
            hideUndo();
            trashOpen = true;
            peekId = null;
            searchBox.value = '';
            renderList();
        }

        // and left, back to the notes: beside them, id open, or the first
        function closeTrash(id) {
            trashOpen = false;
            peekId = null;
            clearTimeout(sureTimer);
            if (side && id) openNote(id, false);
            else if (!openId && side) openFirst(false);
            place();
            renderList();
        }

        // a deleted note shown; in the list's place, with the way back to them
        function peek(id) {
            peekId = id;
            peekDrawn = null; // opened: from its top
            renderList();
        }

        // restored: back among the notes; Recently deleted stays, with the next one shown beside it, till it is empty
        function restoreFrom(id) {
            var g = trashedNote(id), n;
            if (!g) return renderList();
            n = restore(g);
            if (!trashed().length) return closeTrash(n.id);
            if (peekId === id) peekId = null;
            renderList();
        }

        // deleted for good
        function purge(id) {
            fromTrash(id);
            if (peekId === id) peekId = null;
            renderList();
        }

        // every one deleted for good: pressed once, it asks, red; again within a few seconds, done
        function purgeAll(btn) {
            if (!btn.classList.contains('calc-notes-trash-sure')) {
                btn.classList.add('calc-notes-trash-sure');
                btn.textContent = tr('Delete all for good?');
                clearTimeout(sureTimer);
                sureTimer = setTimeout(function () {
                    btn.classList.remove('calc-notes-trash-sure');
                    btn.textContent = tr('Delete all');
                }, 4000);
                return;
            }
            keepTrash([]);
            closeTrash();
        }

        // ---------------- a note open ---------------- //

        // The note open is written in a box of rich text, each of its lines a block of its own (.calc-note-line), drawn
        // from the note's text and styles: a heading bigger, bold in the bold face, the boxes of a checklist, the answers
        // of the maths after their lines. What is typed, deleted, pasted or dropped there is not left to the browser but
        // changes the text, through replace(), and the box is drawn again from it; what a keyboard composes, an accent or
        // a word of Japanese, is read back from the box once it is done. Undo and Redo are the notes' own, of the text and
        // its styles together. The box answers as a textarea would, its value, selectionStart and selectionEnd,
        // setSelectionRange, select and setRangeText, so the rest of the notes and the menu of main.js use it as one

        // the text of the box as the browser has left it: each line block's text; what is not in one, put in a line
        function readBox() {
            var lines = [], loose = false;
            [].forEach.call(text.childNodes, function (node) {
                if (node.nodeType === 1 && /^(DIV|P)$/.test(node.nodeName)) {
                    lines.push(node.textContent);
                    loose = false;
                } else if (node.nodeName !== 'BR') {
                    if (!loose) lines.push('');
                    lines[lines.length - 1] += node.textContent;
                    loose = true;
                }
            });
            return lines.join('\n');
        }

        // where a point of the box, a node and an offset in it, is in the note's text
        function offsetOf(node, off) {
            var kids = text.childNodes, at = 0, line = node, i, r;
            if (node === text) {
                for (i = 0; i < off && i < kids.length; i++) at += kids[i].textContent.length + 1;
                return Math.min(at, cur.length);
            }
            while (line && line.parentNode !== text) line = line.parentNode;
            if (!line) return 0;
            for (i = 0; kids[i] !== line; i++) at += kids[i].textContent.length + 1;
            r = document.createRange();
            r.setStart(line, 0);
            r.setEnd(node, off);
            return Math.min(at + r.toString().length, cur.length);
        }

        // and where a place in the text is in the box: in the text node it is in, or at the start of its empty line
        function pointAt(pos) {
            var kids = text.childNodes, i = 0, walk, t;
            while (i < kids.length - 1 && pos > kids[i].textContent.length) {
                pos -= kids[i].textContent.length + 1;
                i++;
            }
            if (!kids[i]) return { node: text, off: 0 };
            walk = document.createTreeWalker(kids[i], NodeFilter.SHOW_TEXT);
            while ((t = walk.nextNode())) {
                if (pos <= t.data.length) return { node: t, off: Math.max(0, pos) };
                pos -= t.data.length;
            }
            return { node: kids[i], off: 0 };
        }

        // what is selected in the box, { start, end }, as it was last where the selection is not in it now
        function selection() {
            var s = window.getSelection(), a, b;
            if (s && s.rangeCount && text.contains(s.anchorNode) && text.contains(s.focusNode)) {
                a = offsetOf(s.anchorNode, s.anchorOffset);
                b = offsetOf(s.focusNode, s.focusOffset);
                sel = { start: Math.min(a, b), end: Math.max(a, b) };
            }
            return sel;
        }

        // from a to b selected, as setSelectionRange does: kept, and in the box where it has the focus
        function setSelection(a, b) {
            var p, q;
            a = Math.max(0, Math.min(a, cur.length));
            b = Math.max(0, Math.min(b === undefined ? a : b, cur.length));
            sel = { start: Math.min(a, b), end: Math.max(a, b) };
            if (document.activeElement !== text) return;
            p = pointAt(a);
            q = pointAt(b);
            window.getSelection().setBaseAndExtent(p.node, p.off, q.node, q.off);
        }

        // the box made to answer as a textarea would (above); its focus with the selection it had, as a textarea's
        function asTextarea() {
            var focus = text.focus;
            Object.defineProperties(text, {
                value: { get: function () { return cur; } },
                selectionStart: { get: function () { return selection().start; } },
                selectionEnd: { get: function () { return selection().end; } }
            });
            text.setSelectionRange = setSelection;
            text.select = function () {
                text.focus();
                setSelection(0, cur.length);
            };
            text.setRangeText = function (s, a, b) { replace(a, b, s, 'put'); };
            text.focus = function (o) {
                var at = sel;
                focus.call(text, o);
                setSelection(at.start, at.end);
            };
        }

        // The box drawn from the text: each line whose block is not as it was drawn last drawn again, a heading's with
        // the class of one, a line with an answer with it after it; what the browser put in it that is no line of it
        // gone. The caret, or what was selected, where it was in the text, unless keep is false: the caller places it
        function draw(keep) {
            var lines = cur.split('\n'), ans = answers(), per = lineStyles(lines), code = blockCode(lines, per), at = keep !== false && document.activeElement === text ? selection() : null,
                kids = text.children, i, el, html, head, block, styles, n = find(openId);
            if (composing) return;
            drawnFmt = fmtText(n && n.fmt);
            [].slice.call(text.childNodes).forEach(function (node) {
                if (!node.classList || !node.classList.contains('calc-note-line')) text.removeChild(node);
            });
            for (i = 0; i < lines.length; i++) {
                head = per[i].some(function (st) { return st.cls === 'calc-note-h'; });
                block = per[i].some(function (st) { return st.cls === 'calc-note-cb'; }); // a line of a block of code: its colours alone
                styles = per[i].filter(function (st) { return st.cls !== 'calc-note-h'; }).concat(linksOf(lines[i]).map(function (l) {
                    return { from: l.from, to: l.to, cls: 'calc-note-link' };
                }), hitsOf(lines[i]));
                html = block ? code[i] : lineHtml(lines[i], i, styles);
                el = kids[i] || text.appendChild(document.createElement('div'));
                if (el.drawn === html + head + block + ans[i]) continue;
                el.className = 'calc-note-line' + (block ? ' calc-note-cb' : head ? ' calc-note-h' : '');
                if (ans[i]) el.setAttribute('data-a', ans[i]);
                else el.removeAttribute('data-a');
                el.innerHTML = html || '<br>';
                el.drawn = html + head + block + ans[i];
            }
            while (kids.length > lines.length) text.removeChild(text.lastChild);
            text.classList.toggle('calc-note-empty', !cur && !per[0].some(function (st) { return st.cls === 'calc-note-cb' || st.cls === 'calc-note-h'; })); // not over a block of code or a heading begun on it
            place(); // New note and the arrow back, as the note is empty or not
            if (at) setSelection(at.start, at.end);
            buttonsShown();
            c.exportShown();
        }

        // ---------------- the colours of a block of code ---------------- //
        // Each block of code coloured as Monokai colours it, as one of the languages most written, read from the block
        // itself: Python, or one written as C is, JavaScript, C, PHP; its keywords, types, strings, numbers and comments, a
        // comment or a string of more than a line coloured on each of its lines. A rule: re, sticky, at the place reached;
        // cls, the colour of what it reads, k keyword, t type, s string, n number, f function, c comment, or a function of
        // it; open and close for what may run on to the next lines

        function words(s) {
            return new Set(s.split(' '));
        }

        var STR2 = { re: /"(?:[^"\\]|\\.)*"?/y, cls: 's' },
            STR1 = { re: /'(?:[^'\\]|\\.)*'?/y, cls: 's' },
            NUM = { re: /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]*(?![\w$])/y, cls: 'n' },
            C_WORDS = words('abstract as async await break case catch class const continue default defer delete do else enum export extends ' +
                'false final finally for fn func function go goto if impl implements import in instanceof interface internal is let loop match mod ' +
                'mut namespace new nil null override package private protected pub public readonly return sealed static struct super switch this ' +
                'throw throws trait true try type typeof undefined union unsafe use using val var virtual where while with yield fun when object ' +
                'echo require include lambda operator template typename constexpr extern register sizeof inline friend'),
            C_TYPES = words('int long short float double char bool boolean byte string String void auto unsigned signed u8 u16 u32 u64 usize ' +
                'i8 i16 i32 i64 isize f32 f64 str any number object never unknown Vec Option Result Some None Ok Err self Self Integer Boolean ' +
                'List Map Set Array Object Promise Error Exception Int Long Double Float Char Unit Any size_t'),
            PY_WORDS = words('and as assert async await break class continue def del elif else except False finally for from global if import ' +
                'in is lambda None nonlocal not or pass raise return True try while with yield match case'),
            PY_TYPES = words('self cls print len range int str float list dict set tuple bool open type isinstance enumerate zip map filter sum ' +
                'min max abs sorted reversed input super object Exception ValueError TypeError KeyError'),
            CODE_LANGS = {
                // JavaScript and TypeScript, Java, C and C++, C#, Go, Rust, Swift, Kotlin, PHP, Dart
                c: [{ re: /\/\*/y, open: '/*', close: '*/', cls: 'c' }, { re: /\/\/.*/y, cls: 'c' }, { re: /#\s*[a-z]+\b.*/y, cls: 'k', start: true },
                    STR2, STR1, { re: /`(?:[^`\\]|\\.)*`?/y, cls: 's' }, { re: /@[A-Za-z_][\w.]*/y, cls: 'f' }, { re: /\$[A-Za-z_]\w*/y, cls: 't' }, NUM,
                    { re: /[A-Za-z_$][\w$]*/y, cls: wordOf(C_WORDS, C_TYPES) }],
                py: [{ re: /[rRbBuUfF]{0,2}"""/y, open: '"""', close: '"""', cls: 's' }, { re: /[rRbBuUfF]{0,2}'''/y, open: "'''", close: "'''", cls: 's' },
                    { re: /#.*/y, cls: 'c' }, { re: /@[A-Za-z_][\w.]*/y, cls: 'f' }, { re: /[rRbBuUfF]{0,2}"(?:[^"\\]|\\.)*"?/y, cls: 's' },
                    { re: /[rRbBuUfF]{0,2}'(?:[^'\\]|\\.)*'?/y, cls: 's' }, NUM, { re: /[A-Za-z_]\w*/y, cls: wordOf(PY_WORDS, PY_TYPES) }]
            };

        // a word coloured as its language has it: a keyword, a type or what is built in, a function before (, else as it is
        function wordOf(keys, types) {
            return function (w, line, end) {
                if (keys.has(w)) return 'k';
                if (types.has(w)) return 't';
                return /^\s*\(/.test(line.slice(end)) ? 'f' : '';
            };
        }

        function span(cls, s) {
            return '<span class="calc-cb-' + cls + '">' + esc(s) + '</span>';
        }

        // The language of a block of code, from what is in it: Python, with def, import, elif and no { } or ; at the ends of
        // its lines; else one written as C is, JavaScript, C, PHP, Java and the rest
        function codeLang(lines) {
            var t = lines.join('\n');
            return !/[;{]\s*$/m.test(t) && /^\s*(?:def |class \w+.*:\s*$|import \w|from [\w.]+ import|elif |print\(|if __name__|async def |@\w)/m.test(t) ? 'py' : 'c';
        }

        // The lines of a block of code drawn, coloured: each read with the rules of its language, the first that reads
        // something where it has got to; what runs on, a comment of /* */, a """ string, carried to the next line
        function colourBlock(lines) {
            var rules = CODE_LANGS[codeLang(lines)], open = null;
            return lines.map(function (line) {
                var out = '', at = 0, k, r, m, end, cls;
                if (open) {
                    end = line.indexOf(open.close);
                    if (end < 0) return span(open.cls, line);
                    out = span(open.cls, line.slice(0, end + open.close.length));
                    at = end + open.close.length;
                    open = null;
                }
                while (at < line.length) {
                    for (k = 0, m = null; k < rules.length && !m; k++) {
                        r = rules[k];
                        if (r.start && line.slice(0, at).trim()) continue; // at the start of its line only, # of C
                        r.re.lastIndex = at;
                        m = r.re.exec(line);
                        if (m && !m[0]) m = null;
                    }
                    if (!m) {
                        out += esc(line[at]);
                        at++;
                        continue;
                    }
                    if (r.open) {
                        end = line.indexOf(r.close, at + m[0].length);
                        if (end < 0) {
                            out += span(r.cls, line.slice(at));
                            open = r;
                            break;
                        }
                        out += span(r.cls, line.slice(at, end + r.close.length));
                        at = end + r.close.length;
                        continue;
                    }
                    cls = typeof r.cls === 'function' ? r.cls(m[0], line, at + m[0].length) : r.cls;
                    out += cls ? span(cls, m[0]) : esc(m[0]);
                    at += m[0].length;
                }
                return out;
            });
        }

        // The lines of the note that are of blocks of code, drawn: by their place, each block coloured as one, as its
        // text was last time where it is the same
        function blockCode(lines, per) {
            var out = {}, i = 0, j, text, html;
            function inBlock(k) {
                return per[k].some(function (st) { return st.cls === 'calc-note-cb'; });
            }
            while (i < lines.length) {
                if (!inBlock(i)) {
                    i++;
                    continue;
                }
                for (j = i; j < lines.length && inBlock(j); j++);
                text = lines.slice(i, j).join('\n');
                html = codeMemo.get(text) || colourBlock(lines.slice(i, j));
                if (codeMemo.size > 200) codeMemo.clear();
                codeMemo.set(text, html);
                html.forEach(function (h, k) { out[i + k] = h; });
                i = j;
            }
            return out;
        }

        // a line as its block has it: its box drawn over its [ ], ticked or not, the rest struck through where it is
        // ticked; what the features read underlined, but in a web address, and its styles
        function lineHtml(line, i, styles, bare) {
            var m = BOX.exec(line), links = linksOf(line), rest, done,
                list = bare ? [] : finds(mathLines()[i] || '').map(function (x, k) { return { from: x.from, to: x.to, k: k }; }).filter(function (x) {
                    return !links.some(function (l) { return x.from < l.to && l.from < x.to; }); // a web address underlined as one
                });
            if (!m) return underlined(line, 0, line.length, list, i, styles);
            done = /[xX]/.test(m[4]);
            rest = underlined(line, m[0].length, line.length, list, i, styles);
            return esc(m[1]) + (m[2] ? '<span class="calc-note-dash">- </span>' : '') +
                '<span class="calc-note-box' + (done ? ' calc-note-ticked' : '') + '" data-i="' + i + '">' + esc(m[3]) + '</span>' +
                (done ? '<span class="calc-note-done">' + rest + '</span>' : rest);
        }

        // The text from from to to made s, as typing it would: the note's text and its styles changed, kept for Undo, the
        // line of the caret made the note's own, kept, drawn, and the caret after s. how 'type' for one letter typed or
        // deleted, which Undo takes back with those typed just before it; styles, of s, those it is pasted with
        function replace(from, to, s, how, styles) {
            var at, n = find(openId);
            if (!n) return;
            keep(how || 'put', from, to, from + s.length);
            changeAll(from, to, s);
            if (styles && styles.length) n.fmt = tidy(n.fmt.concat(styles.map(function (r) { return [from + r[0], from + r[1], r[2]]; })), cur);
            at = markLine(from + s.length);
            changedText(false);
            setSelection(at, at);
        }

        // the text changed, del letters at p made put, and its styles with it: no more
        function change(p, del, put) {
            var n = find(openId), old = cur;
            cur = old.slice(0, p) + put + old.slice(p + del);
            if (n) n.fmt = shifted(n.fmt || [], p, del, put, cur, del > 0 && (!p || old[p - 1] === '\n') && old[p + del - 1] === '\n');
        }

        // The text from from to to made s with as little changed as can be, so the styles of what stays stay: line by line
        // where both have as many lines, as a list's marks put in or taken out of each, or the answers written in
        function changeAll(from, to, s) {
            var old = cur.slice(from, to).split('\n'), now = s.split('\n'), at = to, i, d;
            if (old.length !== now.length) {
                d = diff(cur.slice(from, to), s, s.length);
                return change(from + d.p, d.del, s.slice(d.p, d.p + d.ins));
            }
            for (i = old.length - 1; i >= 0; i--) {
                at -= old[i].length;
                d = diff(old[i], now[i], now[i].length);
                if (d.del || d.ins) change(at + d.p, d.del, now[i].slice(d.p, d.p + d.ins));
                at -= 1;
            }
        }

        // the text open kept as its note, and the box drawn again
        function changedText(keepSel) {
            var n = find(openId);
            draw(keepSel);
            if (!n) return;
            n.text = cur;
            n.at = Date.now();
            changed(n);
        }

        // What the browser put in the box itself, a keyboard's composing done: read back, as replace() would have it
        function readBack() {
            var now = readBox(), at, d;
            if (composing || now === cur) return;
            at = selection().end;
            d = diff(cur, now, at);
            keep('type', d.p, d.p + d.del, d.p + d.ins);
            change(d.p, d.del, now.slice(d.p, d.p + d.ins));
            at = markLine(d.p + d.ins); // after what was put in: the browser may not have moved its caret yet, as a composing ends
            [].forEach.call(text.children, function (el) { el.drawn = null; }); // what the browser changed in them, gone
            changedText(false);
            setSelection(at, at);
        }

        // where old and now differ, as what was there, del letters at p, made ins letters: the caret, after what was put
        // in, telling where among the same letters, aa with an a typed between them
        function diff(old, now, caret) {
            var max = Math.min(old.length, now.length), p = 0, s = 0;
            while (p < max && old[p] === now[p]) p++;
            if (now.length > old.length) p = Math.min(p, Math.max(0, caret - (now.length - old.length)));
            while (s < max - p && old[old.length - 1 - s] === now[now.length - 1 - s]) s++;
            return { p: p, del: old.length - s - p, ins: now.length - s - p };
        }

        // the note open as it is now, for Undo and Redo, what was selected from to to
        function snapshot(from, to) {
            var n = find(openId);
            return { text: cur, fmt: (n && n.fmt) || [], from: from, to: to };
        }

        // Before a change, the note as it was kept for Undo, Redo of what was undone gone; but letters typed or deleted one
        // after the other, from where the last ended, a moment apart, one step, as a browser has them
        function keep(how, from, to, after) {
            var t = Date.now(), last = lastKeep;
            lastKeep = { how: how, t: t, after: after };
            if (how === 'type' && last && last.how === 'type' && t - last.t < 2000 && (from === last.after || to === last.after)) return;
            undoList.push(snapshot(from, to));
            if (undoList.length > 200) undoList.shift();
            redoList = [];
        }

        // Undo, or Redo: the note as it was, its text and styles, what was selected then selected again
        function undo(back) {
            var list = back ? undoList : redoList, was = list.pop(), n = find(openId), now;
            if (!was || !n) return;
            now = selection();
            (back ? redoList : undoList).push(snapshot(now.start, now.end));
            cur = was.text;
            n.fmt = was.fmt;
            lastKeep = null;
            pending = null;
            changedText(false);
            setSelection(was.from, was.to);
        }

        // A note opened, or its text changed elsewhere: put in the box, nothing of another text to undo
        function load(n) {
            cur = n.text;
            n.fmt = tidy(n.fmt || [], n.text);
            undoList = [];
            redoList = [];
            lastKeep = null;
            pending = null;
            [].forEach.call(text.children, function (el) { el.drawn = null; });
            draw(false);
        }

        // Markdown typed at the start of a line, as other editors take it: - or * and a space a bullet, # a heading, [] or
        // [ ] a box to tick. Undo leaves what was typed
        function typedMark(at) {
            var line = lineAt(at), m = /^([\s\u200e\u200f]*)(?:([-*])|(#)|(?:[•◦▪] )?\[ ?\]) $/.exec(line.text.slice(0, at - line.start)),
                n = find(openId), lead, to;
            if (!m || !n || isBlock(n.fmt || [], line.start)) return; // in a block of code, as typed
            lead = m[1];
            keep('put', at, at, at);
            if (m[3]) { // the # gone, the line a heading
                change(line.start + lead.length, 2, '');
                n.fmt = tidy(n.fmt.concat([[line.start, line.start, 'h']]), cur);
                to = at - 2;
            } else {
                change(line.start + lead.length, at - line.start - lead.length, m[2] ? BULLETS[depthOf(lead) % 3] + ' ' : OPEN + ' ');
                to = markLine(line.start + lead.length + 2);
            }
            changedText(false);
            setSelection(to, to);
        }

        // ``` typed as a line of its own, as Markdown has it, with its third backtick or with Enter (enter). In a block of code,
        // where it is the whole line: the block ends there, the line plain and empty. Else, with a ``` above it, or below it,
        // and lines between: those lines a block of code, both ``` gone, the closing one's line plain and empty. With Enter
        // and none to pair with: an empty line of a block to write in, but over a line with words, a ``` left as typed, for
        // the one that closes it below them. True where it did something
        function fenceTyped(line, enter) {
            var n = find(openId), f = (n && n.fmt) || [], up, down, next;
            if (!n) return false;
            if (isBlock(f, line.start)) {
                if (!CLOSE_FENCE.test(line.text)) return false;
                keep('put', line.start, line.end, line.start);
                change(line.start, line.end - line.start, '');
                n.fmt = tidy(n.fmt.filter(function (r) { return !(r[2] === 'k' && r[0] === line.start); }), cur);
                changedText(false);
                setSelection(line.start, line.start);
                return true;
            }
            if (!FENCE.test(line.text)) return false;
            up = CLOSE_FENCE.test(line.text) && fenceNear(line, -1);
            if (up && up.between) return wrapFences(up.line, line, false), true;
            down = fenceNear(line, 1);
            if (down && down.between && CLOSE_FENCE.test(down.line.text)) return wrapFences(line, down.line, true), true;
            if (!enter) return false;
            next = line.end < cur.length ? lineAt(line.end + 1) : null;
            if (next && next.text.trim() && !isBlock(f, next.start)) return false; // Enter as ever: words below to close round
            replace(line.start, line.end, '', 'put', [[0, 0, 'k']]);
            return true;
        }

        // The ``` nearest line, above it (dir -1) or below it (1), with only lines of text between, no block of code:
        // { line, between: how many lines between }; null where there is none
        function fenceNear(line, dir) {
            var f = (find(openId) || {}).fmt || [], l = line, between = 0;
            for (;;) {
                if (dir < 0 ? l.start === 0 : l.end >= cur.length) return null;
                l = dir < 0 ? lineAt(l.start - 1) : lineAt(l.end + 1);
                if (isBlock(f, l.start)) return null;
                if (FENCE.test(l.text)) return { line: l, between: between };
                between++;
            }
        }

        // The lines between the ``` line a and the ``` line b below it a block of code, their headings and styles gone; a
        // gone, b's line plain and empty after the block. The caret at the start of the block (atTop), or after it
        function wrapFences(a, b, atTop) {
            var n = find(openId), lenA = a.end - a.start + 1, starts = [], s, e, at;
            keep('put', a.start, b.end, a.start);
            change(b.start, b.end - b.start, '');
            change(a.start, lenA, '');
            s = a.start;
            e = b.start - lenA - 1; // the end of the last line between, before the closing one's empty line
            at = s;
            cur.slice(s, e).split('\n').forEach(function (l) {
                starts.push(at);
                at += l.length + 1;
            });
            n.fmt = tidy(asBlock(n.fmt, starts, s, e), cur);
            changedText(false);
            setSelection(atTop ? s : e + 1, atTop ? s : e + 1);
        }

        // `code` typed, as Notion and Slack take it: with its closing backtick, the text between it and the one before it in
        // the line code, both backticks gone, and what is typed next text again. Undo leaves them as typed. Not round
        // nothing, nor of `` or ```, which start a block of code with Enter, nor in a block of code
        function typedCode(at) {
            var line = lineAt(at), before = line.text.slice(0, at - line.start - 1), k = before.lastIndexOf('`'), n = find(openId), inner, from;
            if (at === line.end && CLOSE_FENCE.test(line.text) && fenceTyped(line, false)) { // ``` made by this backtick
                fenced = { text: cur, at: text.selectionStart }; // the Enter typed out of habit after it taken (enterKey)
                return;
            }
            if (!n || k < 0 || isBlock(n.fmt || [], line.start)) return;
            inner = before.slice(k + 1);
            if (!inner.trim() || (k > 0 && before[k - 1] === '`') || line.text[at - line.start] === '`') return;
            from = line.start + k;
            keep('put', at, at, at);
            change(at - 1, 1, ''); // the closing backtick, then the opening one, before it
            change(from, 1, '');
            n.fmt = tidy(cut(n.fmt, 'c', from, from + inner.length).concat([[from, from + inner.length, 'c']]), cur);
            changedText(false);
            setSelection(from + inner.length, from + inner.length);
            pending = { at: from + inner.length, set: { c: false } };
            buttonsShown();
        }

        // What the HTML of a paste styles: each letter of its text but spaces, in order, and its styles, b, i, s, c, h. A page,
        // Docs or Word: their bold, italic, struck through, code and headings. null where it has none
        function htmlStyles(html) {
            var doc, out = [];
            if (!html || !/<(b|strong|i|em|s|strike|del|code|kbd|samp|tt|pre|h[1-6])[\s>]|font-weight|font-style|line-through|white-space:\s*pre/i.test(html)) return null;
            try {
                doc = new DOMParser().parseFromString(html, 'text/html');
            } catch (e) {
                return null;
            }
            (function walk(node, st) {
                [].forEach.call(node.childNodes, function (el) {
                    var css, s, k;
                    if (el.nodeType === 3) {
                        for (k = 0; k < el.data.length; k++) if (!/\s/.test(el.data[k])) out.push({ c: el.data[k], s: st });
                        return;
                    }
                    if (el.nodeType !== 1 || /^(SCRIPT|STYLE|HEAD|TITLE|META|LINK|TEMPLATE)$/.test(el.nodeName)) return;
                    css = el.getAttribute('style') || '';
                    s = { b: st.b, i: st.i, s: st.s, c: st.c, h: st.h, k: st.k };
                    if (/^(B|STRONG)$/.test(el.nodeName) || /font-weight:\s*(bold|[6-9]00)/i.test(css)) s.b = true;
                    if (/font-weight:\s*(normal|[1-5]00)/i.test(css)) s.b = false; // Docs wraps all it copies in a <b> of normal weight
                    if (/^(I|EM)$/.test(el.nodeName) || /font-style:\s*italic/i.test(css)) s.i = true;
                    if (/^(S|STRIKE|DEL)$/.test(el.nodeName) || /line-through/i.test(css)) s.s = true;
                    if (/^(CODE|KBD|SAMP|TT)$/.test(el.nodeName)) s.c = true;
                    if (isCodeEl(el)) s.k = true; // a block of code: a <pre>, or an editor's
                    if (/^H[1-6]$/.test(el.nodeName)) s.h = true;
                    walk(el, s);
                });
            })(doc.body, {});
            return out;
        }

        // The styles of text pasted from what its HTML styles: letter by letter, the spaces and the marks of lists the
        // note put in passed over. [[from, to, kind]] of the text
        function pastedStyles(s, html) {
            var seq = htmlStyles(html), f = [], last = {}, k = 0, i, j, st;
            if (!seq) return [];
            for (i = 0; i < s.length && k < seq.length; i++) {
                if (/\s/.test(s[i])) {
                    if (s[i] === '\n') last = {};
                    continue;
                }
                for (j = k; j < Math.min(seq.length, k + 4) && seq[j].c !== s[i]; j++);
                if (j >= Math.min(seq.length, k + 4)) continue; // a bullet or box of the note's: not in the HTML
                st = seq[j].s;
                k = j + 1;
                ['b', 'i', 's', 'c'].forEach(function (kind) {
                    if (!st[kind] || st.k || (kind === 'b' && st.h)) return; // in a block of code, none
                    if (last[kind] && /^[ \t]*$/.test(s.slice(last[kind][1], i))) last[kind][1] = i + 1; // the spaces between its words in it too
                    else f.push(last[kind] = [i, i + 1, kind]);
                });
                if (st.k) f.push([i, i, 'k']);
                else if (st.h) f.push([i, i, 'h']);
            }
            return f;
        }

        // what is pasted or dropped put in from from to to: its lists made the note's own, its styles kept
        function pasteIn(from, to, plain, html) {
            var n = find(openId), inBlock = !!n && isBlock(n.fmt || [], lineStart(cur, from)), code = pastedCode(plain, html, inBlock), s;
            if (code) {
                // code of its own pasted in a line with words: on lines of its own, the words kept before and after it
                if (!inBlock && code.whole && cur.slice(lineStart(cur, from), from).trim()) {
                    code.text = '\n' + code.text;
                    code.styles = code.styles.map(function (r) { return [r[0] + 1, r[1] + 1, r[2]]; });
                }
                if (!inBlock && code.whole && cur.slice(to, lineAt(to).end).trim()) code.text += '\n';
                return replace(from, to, code.text, 'put', code.styles);
            }
            s = shapePaste(plain, html);
            replace(from, to, s, 'put', blockGaps(s, pastedStyles(s, html)));
        }

        // Code in a paste kept as it is, its spaces and empty lines, in a block of code: pasted into a block; all of it code,
        // a <pre> or what an editor copies, in a font of fixed width with its spaces kept (htmlIsCode); Markdown's ``` round
        // it, as a chatbot's answer is copied, the ``` lines gone and the rest as any paste; or, with no HTML, plain text
        // that reads as code, as a Copy button gives it (looksLikeCode). { text, styles, whole }, or null
        function pastedCode(plain, html, inBlock) {
            var raw = String(plain || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/\n+$/, ''), out = [], styles = [], inFence = false, at = 0,
                fences = /^[ \t]*```/m.test(raw);
            if (!raw.trim() || !(inBlock || htmlIsCode(html) || fences || (!html && looksLikeCode(raw)))) return null;
            if (inBlock || !fences) { // all of it code, as it is
                raw.split('\n').forEach(function (l) {
                    styles.push([at, at, 'k']);
                    at += l.length + 1;
                });
                return { text: raw, styles: styles, whole: true };
            }
            raw.split('\n').forEach(function (l) {
                if (/^[ \t]*```/.test(l)) return void (inFence = !inFence);
                if (inFence) styles.push([at, at, 'k']);
                else l = shapeLine(l);
                out.push(l);
                at += l.length + 1;
            });
            return { text: out.join('\n'), styles: styles, whole: false };
        }

        // whether all of a paste's HTML is code: in a <pre>, or in what has a font of fixed width with its spaces kept, as
        // VS Code and other editors copy it
        function htmlIsCode(html) {
            var doc, all, code = 0;
            if (!html || !/<pre[\s>]|white-space:\s*pre/i.test(html)) return false;
            try {
                doc = new DOMParser().parseFromString(html, 'text/html');
            } catch (e) {
                return false;
            }
            all = doc.body.textContent.replace(/\s+/g, '').length;
            [].forEach.call(doc.body.querySelectorAll('*'), function (el) {
                for (var p = el.parentElement; p && !isCodeEl(p); p = p.parentElement);
                if (isCodeEl(el) && !p) code += el.textContent.replace(/\s+/g, '').length; // counted once, at its outermost
            });
            return all > 0 && code >= all * 0.9;
        }

        function isCodeEl(el) {
            var css = el.getAttribute('style') || '';
            return el.nodeName === 'PRE' || (/white-space:\s*pre/i.test(css) && /font-family:[^;]*(mono|consolas|menlo|courier|monaco)/i.test(css));
        }

        // Plain text that reads as code: two lines or more, with a sign of code on as many as there are lines, and one of
        // them strong: a keyword of code at the start of a line, { } ; or a closing bracket, => :: -> === && ||. Indents and
        // a : at the end only weak, as notes have them too; a list or the sums of a note none
        function looksLikeCode(t) {
            var lines = t.split('\n').filter(function (l) { return l.trim(); }), score = 0, strong = 0;
            if (lines.length < 2) return false;
            lines.forEach(function (l) {
                var hard = (/[{};]\s*$|^\s*[}\])]/.test(l) ? 1 : 0) +
                    (/^\s*(def|class|function|const|let|var|import|from|return|if|elif|for|while|public|private|protected|static|package|fn|func|#include|using|namespace|SELECT|INSERT|UPDATE|CREATE|<\/?[a-z][\w-]*[\s>])\b/.test(l) ? 1 : 0) +
                    (/=>|::|->|===|!==|&&|\|\||\(\)\s*\{/.test(l) ? 1 : 0);
                strong += hard;
                score += hard + (/^(\t| {2,})\S/.test(l) && !/^\s*([-*+•]|\d+[.)])\s/.test(l) ? 1 : 0) + (/:\s*$/.test(l) ? 1 : 0);
            });
            return strong > 0 && score >= Math.max(3, lines.length);
        }

        // The empty lines between lines of a block of code in a paste, in the block as well, as they were in its <pre>
        function blockGaps(s, f) {
            var starts = [0], isK = {}, k, i, j;
            for (k = 0; k < s.length; k++) if (s[k] === '\n') starts.push(k + 1);
            function lineOf(p) {
                for (var a = 0; a + 1 < starts.length && starts[a + 1] <= p; a++);
                return a;
            }
            function empty(i) {
                return !s.slice(starts[i], i + 1 < starts.length ? starts[i + 1] - 1 : s.length);
            }
            f.forEach(function (r) { if (r[2] === 'k') isK[lineOf(r[0])] = true; });
            for (i = 0; i < starts.length; i++) {
                if (!isK[i]) continue;
                for (j = i + 1; j < starts.length && !isK[j] && empty(j); j++);
                if (j < starts.length && isK[j]) for (k = i + 1; k < j; k++) f.push([starts[k], starts[k], 'k']);
            }
            return f;
        }

        function linksOf(line) {
            var out = [], m;
            LINK.lastIndex = 0;
            while ((m = LINK.exec(line))) out.push({ from: m.index, to: m.index + m[0].length, url: m[0] });
            return out;
        }

        // the web address at a point of the box, opened: Ctrl+click on it, as other editors have it. True where there was one
        function openLink(x, y) {
            var r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null,
                p = !r && document.caretPositionFromPoint ? document.caretPositionFromPoint(x, y) : null, at, line, col, link;
            if (!r && !p) return false;
            at = r ? offsetOf(r.startContainer, r.startOffset) : offsetOf(p.offsetNode, p.offset);
            line = lineAt(at);
            col = at - line.start;
            link = linksOf(line.text).filter(function (l) { return l.from <= col && col <= l.to; })[0];
            if (!link) return false;
            window.open(/^www\./i.test(link.url) ? 'https://' + link.url : link.url, '_blank', 'noopener');
            return true;
        }

        // A note as Markdown, to save: a heading #, bold **, italic _, struck through ~~, its bullets -, its boxes - [ ] and
        // - [x]; a line that goes on after another two spaces at its end, as Markdown breaks a line
        function markdownOf(n) {
            var f = tidy(n.fmt || [], n.text), at = 0, lines = n.text.split('\n'), MARK = { b: '**', i: '_', s: '~~', c: '`' }, inBlock = false;
            return lines.map(function (line, k) {
                var start = at, cuts = [start, start + line.length], stack = [], out = '', i, want, keepTo, m, lead, block = isBlock(f, start),
                    fence = block !== inBlock ? '```\n' : ''; // a block of code between two ```, as Markdown writes it
                at += line.length + 1;
                inBlock = block;
                if (block) return fence + line;
                f.forEach(function (r) {
                    if (LINE_KINDS[r[2]] || r[1] <= start || r[0] >= start + line.length) return;
                    cuts.push(Math.max(r[0], start), Math.min(r[1], start + line.length));
                });
                cuts = cuts.filter(function (x, j, all) { return all.indexOf(x) === j; }).sort(function (p, q) { return p - q; });
                for (i = 0; i < cuts.length; i++) {
                    want = i < cuts.length - 1 ? f.filter(function (r) { return !LINE_KINDS[r[2]] && r[0] <= cuts[i] && r[1] >= cuts[i + 1]; })
                        .map(function (r) { return r[2]; }) : [];
                    // closed down to the first that does not go on, as marks inside one another close first
                    for (keepTo = 0; keepTo < stack.length && want.indexOf(stack[keepTo]) > -1; keepTo++);
                    while (stack.length > keepTo) out += MARK[stack.pop()];
                    want.forEach(function (kind) {
                        if (stack.indexOf(kind) < 0) {
                            stack.push(kind);
                            out += MARK[kind];
                        }
                    });
                    if (i < cuts.length - 1) out += n.text.slice(cuts[i], cuts[i + 1]);
                }
                m = LIST.exec(out);
                if (m) { // its list's mark as Markdown writes it
                    lead = m[1].replace(MARKS, '');
                    out = lead + (m[3] ? m[2] : /\[[ \u2002]\]/.test(m[2]) ? '- [ ] ' : /\[[xX]\]/.test(m[2]) ? '- [x] ' : '- ') + out.slice(m[0].length);
                }
                if (isHead(f, start) && line.trim()) return fence + '# ' + out;
                return fence + out + (!m && out.trim() && lines[k + 1] && lines[k + 1].trim() && !isBlock(f, at) ? '  ' : '');
            }).join('\n').replace(/\s*$/, '') + (inBlock ? '\n```' : '') + '\n';
        }

        // Save on the bar: the note open as a text file, or as Markdown with its styles, named by its title
        function saveMenu(el) {
            var n = openId && find(openId);
            if (!n || !n.text.trim()) return;
            c.menu([
                [tr('Save as text (.txt)'), saveNote],
                [tr('Save as Markdown (.md)'), function () { c.saveText(markdownOf(n), 'text/markdown', 'md', fileName(n)); }]
            ], el);
        }

        // what the search of the list finds in the note open, lit: as it was opened from it, and as more is typed there
        function hitsOf(line) {
            var q = searchBox && searchBox.value.trim().toLowerCase(), out = [], low, k;
            if (!q) return out;
            low = line.toLowerCase();
            for (k = low.indexOf(q); k > -1; k = low.indexOf(q, k + q.length)) out.push({ from: k, to: k + q.length, cls: 'calc-note-hit' });
            return out;
        }

        // where a change from the browser goes: what it says it changes, or what is selected
        function targetOf(e) {
            var r = e.getTargetRanges && e.getTargetRanges()[0], a, b, s;
            if (r) {
                a = offsetOf(r.startContainer, r.startOffset);
                b = offsetOf(r.endContainer, r.endOffset);
                return { from: Math.min(a, b), to: Math.max(a, b) };
            }
            s = selection();
            return { from: s.start, to: s.end };
        }

        // the text of the note from a to b as HTML, for what it is copied into: its lines, headings, bold, italic and
        // struck through as they are here
        function htmlOf(a, b) {
            var n = find(openId), f = (n && n.fmt) || [], v = cur, at = a, out = '', inBlock = false;
            v.slice(a, b).split('\n').forEach(function (line) {
                var start = at, end = at + line.length, cuts = [start, end], inner = '', i, x, y, tags;
                at = end + 1;
                if (isBlock(f, lineStart(v, start))) { // the lines of a block of code in one <pre>, as they are
                    out += (inBlock ? '\n' : '<pre><code>') + esc(line);
                    inBlock = true;
                    return;
                }
                if (inBlock) out += '</code></pre>';
                inBlock = false;
                f.forEach(function (r) {
                    if (LINE_KINDS[r[2]]) return;
                    if (r[0] > start && r[0] < end) cuts.push(r[0]);
                    if (r[1] > start && r[1] < end) cuts.push(r[1]);
                });
                cuts.sort(function (p, q) { return p - q; });
                for (i = 0; i < cuts.length - 1; i++) {
                    x = cuts[i];
                    y = cuts[i + 1];
                    if (x === y) continue;
                    tags = f.filter(function (r) { return !LINE_KINDS[r[2]] && r[0] <= x && r[1] >= y; }).map(function (r) { return { b: 'b', i: 'i', s: 's', c: 'code' }[r[2]]; });
                    inner += tags.map(function (t) { return '<' + t + '>'; }).join('') + esc(plainText(v.slice(x, y))) +
                        tags.reverse().map(function (t) { return '</' + t + '>'; }).join('');
                }
                out += isHead(f, lineStart(v, start)) ? '<h3>' + inner + '</h3>' : '<div>' + (inner || '<br>') + '</div>';
            });
            return out + (inBlock ? '</code></pre>' : '');
        }

        // the line of the caret: its number, and what the lines up to it give
        function caretLine() {
            var i = text.value.slice(0, text.selectionStart).split('\n').length - 1;
            return { i: i, r: noteResults()[i] }; // a line's result is of the lines above it alone
        }

        // Undo, Redo, Save, Write the answers and Delete in faint while they have nothing to do, as the graph's Undo and Redo
        // (an empty note is not kept as it is left, so Delete would do nothing); and, as other editors light theirs, the
        // styles of the caret's words and the list or heading of its line lit
        function buttonsShown() {
            var off = { 'undo-typing': !undoList.length, 'redo-typing': !redoList.length, save: !text.value.trim(), answers: !answers().some(Boolean), delete: !text.value.trim(),
                    total: !live, print: !text.value.trim() }, // a total shows nothing with the answers off
                from = text.selectionStart, to = text.selectionEnd,
                line = lineAt(from), n = find(openId), f = (n && n.fmt) || [], on = {};
            Object.keys(off).forEach(function (act) {
                var b = edit.querySelector('[data-act="' + act + '"]');
                b.classList.toggle('calc-off', off[act]);
                b.setAttribute('aria-disabled', String(off[act])); // as the export's, for a screen reader
            });
            edit.querySelector('[data-act="live"]').classList.toggle('calc-on', live);
            edit.querySelector('[data-act="live"]').setAttribute('aria-pressed', String(live));
            Object.keys(STYLE).forEach(function (name) {
                on[name] = from === to ? styledAt(f, STYLE[name], from) : covered(f, STYLE[name], from, to);
            });
            Object.keys(KINDS).forEach(function (kind) { on[kind] = KINDS[kind].test(line.text); });
            on.heading = isHead(f, line.start);
            on.code = on.code || isBlock(f, line.start);
            Object.keys(on).forEach(function (act) {
                var b = edit.querySelector('[data-act="' + act + '"]');
                b.classList.toggle('calc-pressed', on[act]);
                b.setAttribute('aria-pressed', String(on[act]));
            });
        }

        // A line Total = after the caret's, which adds up the lines above it (results); in the caret's line where it is
        // empty. The caret after its =, as typing it would leave it, and Ctrl+Z takes it back
        function addTotal() {
            var line = lineAt(text.selectionEnd), s = tr('Total') + ' =';
            text.focus({ preventScroll: true });
            if (line.text.trim()) replace(line.end, line.end, '\n' + s); // a new line: the styles of the caret's do not run on to it
            else replace(line.start, line.end, s);
        }

        // The note printed as it is shown: its headings, bold, italic and struck through, a box of a line [ ] as written,
        // and each answer after its =; the page of the print the note alone, in a frame of its own, named as its file is
        function printNote() {
            var n = openId && find(openId), ans = answers(), at = 0, frame, doc, body, done;
            if (!n || !n.text.trim()) return;
            body = cur.split('\n').map(function (line, i) {
                var html = htmlOf(at, at + line.length), a = ans[i];
                at += line.length + 1;
                return a ? html.replace(/<\/(div|h3)>$/, ' <span class="a">' + esc(a) + '</span></$1>') : html;
            }).join('').replace(/<\/code><\/pre><pre><code>/g, '\n'); // a block of code one box
            frame = document.body.appendChild(document.createElement('iframe'));
            frame.setAttribute('aria-hidden', 'true');
            frame.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0;'; // not hidden: a browser prints a hidden one blank
            doc = frame.contentDocument;
            doc.open();
            // no margins to the page, so the browser has no room for its own lines in them, the address of the page, its
            // title and the date; the room round the note the frame's instead: at the sides its own, above and below a row
            // that comes again on each page
            doc.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(fileName(n)) + '</title><style>' +
                '@page { margin: 0; } body { margin: 0; padding: 0 18mm; font: 12pt/1.5 sans-serif; color: #000; } ' +
                'table { width: 100%; border-collapse: collapse; } td { padding: 0; } .room { height: 16mm; } ' +
                'div, h3 { unicode-bidi: plaintext; text-align: start; white-space: pre-wrap; overflow-wrap: anywhere; } ' +
                'h3 { margin: 0.6em 0 0.2em; font-size: 14pt; } .a { color: #2a5d84; font-weight: bold; } ' +
                'code { padding: 0 2px; border-radius: 3px; background: #eef0f3; font: 0.92em ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; } ' +
                'pre { margin: 0.4em 0; padding: 8px 10px; border-radius: 6px; background: #eef0f3; white-space: pre-wrap; overflow-wrap: anywhere; } pre code { padding: 0; background: none; }</style></head><body>' +
                '<table><thead><tr><td class="room"></td></tr></thead><tfoot><tr><td class="room"></td></tr></tfoot><tbody><tr><td>' + body +
                '</td></tr></tbody></table></body></html>');
            doc.close();
            done = function () {
                if (frame.parentNode) frame.remove();
            };
            frame.contentWindow.addEventListener('afterprint', function () { setTimeout(done, 0); }, false);
            frame.contentWindow.focus();
            frame.contentWindow.print();
            setTimeout(done, 60000); // a browser that never says the print is done
        }

        // the answers shown, written into the note after their =, as Tab writes the one of its line; the caret
        // on its line, where it was in it
        function writeAnswers() {
            var lines = text.value.split('\n'), ans = answers(), at = caretLine().i,
                col = text.selectionStart - lineStart(text.value, text.selectionStart), s, start;
            if (!ans.some(Boolean)) return;
            s = lines.map(function (line, i) { return ans[i] ? line.replace(/\s*$/, ' ') + ans[i] : line; });
            replace(0, text.value.length, s.join('\n'));
            start = s.slice(0, at).join('\n').length + (at ? 1 : 0);
            text.setSelectionRange(start + Math.min(col, s[at].length), start + Math.min(col, s[at].length));
            buttonsShown();
        }

        // In a list, as in other editors, Tab takes its line a step in and Shift+Tab a step out, and so the lines selected;
        // but Tab at its end, with an answer to add, adds it. Tab on a line with its answer shown writes it in; at what is
        // underlined, or just after it, adds its answer after it, H2O = 18.015 g/mol; anywhere else, Tab moves on, as it does
        function tabKey(e) {
            var line, m, r, col, x, read;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            line = lineAt(text.selectionStart);
            if (isBlock((find(openId) || {}).fmt || [], line.start)) { // in a block of code, four spaces in; Shift+Tab, out
                e.preventDefault();
                m = /^ {1,4}/.exec(line.text);
                if (!e.shiftKey) replace(text.selectionStart, text.selectionEnd, '    ');
                else if (m) replace(line.start, line.start + m[0].length, '');
                return;
            }
            m = LIST.exec(line.text);
            col = text.selectionStart - line.start;
            if (e.shiftKey || text.selectionStart !== text.selectionEnd || (m && col <= m[0].length)) {
                if (indentLines(e.shiftKey)) e.preventDefault();
                return;
            }
            r = caretLine().r;
            if (r.shown) {
                e.preventDefault();
                replace(line.start, line.end, line.text.replace(/\s*$/, ' ') + r.shown);
                return;
            }
            read = mathLines()[caretLine().i] || ''; // as its maths reads it, its code left out
            x = finds(read).filter(function (f) { return f.from <= col && col <= f.to && added(f, read); })[0];
            if (x) {
                e.preventDefault();
                hideCard();
                addAnswer({ x: x, i: caretLine().i });
            } else if (m && indentLines(false)) e.preventDefault();
        }

        // how far in a line of a list is, by its indent: a step for each tab, or four spaces
        function depthOf(lead) {
            var w = 0;
            lead.replace(MARKS, '').split('').forEach(function (ch) { w += ch === '\t' ? 4 : 1; });
            return Math.ceil(w / 4);
        }

        // the number of an item of a numbered list at depth after the lines above it: the next of the one at its depth
        // above, back to where the list is less deep or ends; else 1
        function numberAt(above, depth) {
            var i, m, d;
            for (i = above.length - 1; i >= 0; i--) {
                m = LIST.exec(above[i]);
                if (!m) return 1;
                d = depthOf(m[1]);
                if (d < depth) return 1;
                if (d === depth) return m[3] ? +m[3] + 1 : 1;
            }
            return 1;
        }

        // The lines of a list selected, or the line of the caret, a step in, or out: a tab more or less before each, its
        // bullet that of its step, • ◦ ▪, and its number the next of the list at its step, or 1. False where none of them
        // is of a list
        function indentLines(out) {
            var v = text.value, from = text.selectionStart, to = text.selectionEnd, start = lineAt(from).start, end = lineAt(to).end,
                lines = v.slice(start, end).split('\n'), above = v.slice(0, start).split('\n'), s, was, now;
            if (!lines.some(function (l) { return LIST.test(l); })) return false;
            above.pop(); // what is after the last line break before: none, the line itself
            s = lines.map(function (l) {
                var m = LIST.exec(l), depth, mark;
                if (m) {
                    depth = Math.max(0, Math.min(8, depthOf(m[1]) + (out ? -1 : 1)));
                    mark = m[3] ? numberAt(above, depth) + m[4] + ' ' : /^[•◦▪] $/.test(m[2]) ? BULLETS[depth % 3] + ' ' : m[2];
                    l = m[1].replace(/[^\u200e\u200f]/g, '') + '\t'.repeat(depth) + mark + l.slice(m[0].length);
                }
                above.push(l);
                return l;
            }).join('\n');
            if (s === v.slice(start, end)) return true; // as far out as it goes: Shift+Tab does nothing else
            replace(start, end, s);
            if (lines.length > 1) return !text.setSelectionRange(start, start + s.length);
            // in the line, where it was in its text; from in its mark, as at the start of its text, at the start of the new one
            was = (LIST.exec(lines[0]) || [''])[0].length;
            now = (LIST.exec(s) || [''])[0].length;
            text.setSelectionRange(start + Math.max(now, from - start - was + now), start + Math.max(now, to - start - was + now));
            return true;
        }

        // ---------------- the styles ---------------- //

        // Bold, italic, struck through and headings are kept beside a note's text, not in it, which stays plain: n.fmt,
        // [[from, to, kind]], kind b, i or s, each in one line, or h, a heading, the whole of its line. Kept right as the
        // text changes, drawn under the box's own text, each letter as wide as it is there, and synced with the note

        // The styles made tidy: each in one line, a heading the whole of its line and once, those of a kind that meet one;
        // in the order of where they start
        function tidy(f, v) {
            var out = [], heads = {}, merged = [];
            f.forEach(function (r) {
                var a = Math.max(0, Math.min(r[0], v.length)), b = Math.min(r[1], v.length), e, s;
                if (LINE_KINDS[r[2]]) { // a heading, a line of code: the whole of its line, once
                    s = lineStart(v, a);
                    e = v.indexOf('\n', s);
                    if (!heads[r[2] + s]) out.push([s, e < 0 ? v.length : e, r[2]]);
                    heads[r[2] + s] = true;
                    return;
                }
                while (a < b) {
                    e = v.indexOf('\n', a);
                    e = e < 0 || e > b ? b : e;
                    if (e > a) out.push([a, e, r[2]]);
                    a = e + 1;
                }
            });
            out.sort(function (p, q) { return p[0] - q[0] || (p[2] < q[2] ? -1 : p[2] > q[2] ? 1 : 0); });
            out.forEach(function (r) {
                var same = !LINE_KINDS[r[2]] && merged.filter(function (m) { return m[2] === r[2] && r[0] <= m[1]; })[0];
                if (same) same[1] = Math.max(same[1], r[1]);
                else merged.push(r);
            });
            return merged;
        }

        // The styles of a note whose text changed, del letters at p made put, now its text: those after the change moved
        // with it; what is typed at the end of a style, or in place of its start, in it, as other editors do; a heading
        // whose line was joined to the one before gone; and the styles turned on or off at the caret for what is typed
        // next given to it
        function shifted(f, p, del, put, now, whole) {
            var ins = put.length, grow = ins > 0 && put.indexOf('\n') < 0, out = [], set;
            f.forEach(function (r) {
                var a = r[0], b = r[1];
                // whole lines taken away, from the start of one to the start of another (whole): their headings and blocks
                // gone with them, the line after them keeping its own, not taking theirs
                if (LINE_KINDS[r[2]] && whole) {
                    if (a < p) return out.push(r);
                    if (a < p + del) return;
                    return out.push([a - del + ins, 0, r[2]]);
                }
                if (LINE_KINDS[r[2]]) {
                    if (a > p && a <= p + del) return;
                    return out.push([a < p ? a : a === p ? p + ins : a - del + ins, 0, r[2]]);
                }
                a = a < p ? a : a === p && del && grow ? p : a < p + del ? p + ins : a - del + ins;
                b = b < p ? b : b <= p + del ? (grow && r[0] <= p ? p + ins : p) : b - del + ins;
                if (b > a) out.push([a, b, r[2]]);
            });
            set = pending && pending.at === p && !del && grow ? pending.set : null;
            if (set) Object.keys(set).forEach(function (kind) {
                out = set[kind] ? out.concat([[p, p + ins, kind]]) : cut(out, kind, p, p + ins);
            });
            pending = null;
            return tidy(out, now);
        }

        // the styles of kind taken off from a to b
        function cut(f, kind, a, b) {
            var out = [];
            f.forEach(function (r) {
                if (r[2] !== kind || r[1] <= a || r[0] >= b) return out.push(r);
                if (r[0] < a) out.push([r[0], a, kind]);
                if (r[1] > b) out.push([b, r[1], kind]);
            });
            return out;
        }

        // whether each letter from a to b has the style kind
        function covered(f, kind, a, b) {
            var v = text.value, k;
            for (k = a; k < b; k++) {
                if (v[k] !== '\n' && !f.some(function (r) { return r[2] === kind && r[0] <= k && k < r[1]; })) return false;
            }
            return true;
        }

        // whether what is typed at the caret has the style kind: as it was turned on or off there; else as the letter
        // before it, which what is typed goes on from
        function styledAt(f, kind, at) {
            var v = text.value;
            if (pending && pending.at === at && kind in pending.set) return pending.set[kind];
            return at > 0 && v[at - 1] !== '\n' && f.some(function (r) { return r[2] === kind && r[0] < at && at <= r[1]; });
        }

        function isHead(f, start) {
            return f.some(function (r) { return r[2] === 'h' && r[0] === start; });
        }

        // whether the line that starts at start is a line of a block of code
        function isBlock(f, start) {
            return f.some(function (r) { return r[2] === 'k' && r[0] === start; });
        }

        // the styles of each line of the note open, [{ from, to, cls }] of each, as they are drawn
        function lineStyles(lines, f) {
            var n = find(openId), out = lines.map(function () { return []; }), i = 0, at = 0;
            (f || (n && n.fmt) || []).forEach(function (r) { // in order, each in one line
                while (i < lines.length - 1 && r[0] > at + lines[i].length) {
                    at += lines[i].length + 1;
                    i++;
                }
                out[i].push({ from: r[0] - at, to: LINE_KINDS[r[2]] ? lines[i].length : Math.min(r[1] - at, lines[i].length), cls: DRAWN[r[2]] });
            });
            return out;
        }

        // The styles of the note open made f: kept for Undo, kept, drawn
        function setFmt(f) {
            var n = find(openId), s = selection();
            if (!n) return;
            keep('style', s.start, s.end, s.end);
            n.fmt = f;
            changedText();
        }

        // Bold, italic or struck through, as other editors do it: what is selected, or, nothing selected, the word the caret
        // is in; or taken off, where all of it has it already. At the end of a word, or out of one, what is typed next
        function toggleStyle(name) {
            var kind = STYLE[name], n = find(openId), v = text.value, from = text.selectionStart, to = text.selectionEnd,
                a = from, b = to, WORD = /[\p{L}\p{N}\p{M}'’_]/u, f;
            if (!n) return;
            f = n.fmt || [];
            if (a === b) {
                while (a > 0 && WORD.test(v[a - 1])) a--;
                while (b < v.length && WORD.test(v[b])) b++;
                if (a === from || b === from) {
                    if (!pending || pending.at !== from) pending = { at: from, set: {} };
                    pending.set[kind] = !styledAt(f, kind, from);
                    text.focus({ preventScroll: true });
                    return buttonsShown();
                }
            }
            setFmt(covered(f, kind, a, b) ? cut(f, kind, a, b) : tidy(f.concat([[a, b, kind]]), v));
        }

        // Code, its button and Ctrl+E, as GitHub's editor has it: in a line, the words selected or the caret's, as code; lines
        // selected, an empty line, or the caret in a block of code, a block of code (toggleBlock)
        function toggleCode() {
            var v = text.value, from = text.selectionStart, to = text.selectionEnd, a = lineAt(from),
                b = lineAt(to > from && v[to - 1] === '\n' ? to - 1 : to), n = find(openId), f = (n && n.fmt) || [];
            if (isBlock(f, a.start) || a.start !== b.start || !a.text.trim()) return toggleBlock();
            toggleStyle('code');
        }

        // A block of code, as Markdown's ``` and a chatbot's answers have it: the line of the caret, or each line selected,
        // in a font of fixed width on a dark box, coloured as code, its headings, styles and maths gone; or text again, where
        // all of them are. The caret in a block, nothing selected: all of that block text again
        function toggleBlock() {
            var n = find(openId), v = text.value, from = text.selectionStart, to = text.selectionEnd, starts = [], f, s, e, at, out;
            if (!n) return;
            f = n.fmt || [];
            s = lineAt(from).start;
            e = lineAt(to > from && v[to - 1] === '\n' ? to - 1 : to).end; // selected to the start of a line: not that line
            if (from === to && isBlock(f, s)) {
                while (s > 0 && isBlock(f, lineStart(v, s - 1))) s = lineStart(v, s - 1);
                while (e < v.length && isBlock(f, e + 1)) e = lineAt(e + 1).end;
            }
            at = s;
            v.slice(s, e).split('\n').forEach(function (l) {
                starts.push(at);
                at += l.length + 1;
            });
            if (starts.every(function (st) { return isBlock(f, st); })) out = f.filter(function (r) { return !(r[2] === 'k' && starts.indexOf(r[0]) > -1); });
            else out = asBlock(f, starts, s, e);
            setFmt(tidy(out, v));
        }

        // f with the lines that start at starts, from s to e, a block of code: their headings and styles gone
        function asBlock(f, starts, s, e) {
            var out = f.filter(function (r) { return !(r[2] === 'h' && starts.indexOf(r[0]) > -1); });
            ['b', 'i', 's', 'c'].forEach(function (kind) { out = cut(out, kind, s, e); });
            return out.concat(starts.map(function (st) { return [st, st, 'k']; }));
        }

        // Heading: the line of the caret, or each line selected with something on it, a heading; or plain text again,
        // where all of them are
        function toggleHeading() {
            var n = find(openId), v = text.value, start = lineAt(text.selectionStart).start, end = lineAt(text.selectionEnd).end,
                starts = [], at = start, f, on;
            if (!n) return;
            f = n.fmt || [];
            v.slice(start, end).split('\n').forEach(function (l, k, all) {
                if (l.trim() || all.length === 1) starts.push(at);
                at += l.length + 1;
            });
            if (!starts.length) return;
            on = starts.every(function (s) { return isHead(f, s); });
            setFmt(tidy(on ? f.filter(function (r) { return !(r[2] === 'h' && starts.indexOf(r[0]) > -1); }) :
                f.concat(starts.map(function (s) { return [s, s, 'h']; })), v));
        }

        // The styles of a note as sync keeps them, b0.5 i7.2 h1a.0: each its kind, where it starts and how long, in base
        // 36; as many as fit in what the item of its text leaves
        // A run of lines of a block of code one of them, k0.2s from its first line to the end of its last, so a long block
        // takes no more room than a word in bold
        function fmtText(f) {
            var runs = [], s;
            (f || []).forEach(function (r) {
                var last = runs[runs.length - 1];
                if (r[2] === 'k' && last && last[2] === 'k' && r[0] === last[1] + 1) last[1] = r[1];
                else runs.push(r[2] === 'k' ? [r[0], r[1], 'k'] : r);
            });
            s = runs.map(function (r) { return r[2] + r[0].toString(36) + '.' + (r[1] - r[0]).toString(36); }).join(' ');
            return s.length <= 1800 ? s : s.slice(0, Math.max(0, s.lastIndexOf(' ', 1800)));
        }

        function fmtOf(s, t) {
            var out = [];
            String(s || '').split(' ').forEach(function (x) {
                var m = /^([bischk])([0-9a-z]+)\.([0-9a-z]+)$/.exec(x), a, end;
                if (!m) return;
                a = parseInt(m[2], 36);
                if (m[1] === 'k') { // a block of code: each of its lines
                    for (end = a + parseInt(m[3], 36); a <= end && a <= t.length; a = t.indexOf('\n', a) < 0 ? t.length + 1 : t.indexOf('\n', a) + 1) out.push([a, a, 'k']);
                    return;
                }
                out.push([a, a + parseInt(m[3], 36), m[1]]);
            });
            return tidy(out, t);
        }

        // Ctrl+Enter: the boxes of the lines selected, or of the line of the caret, ticked, or not ticked any more
        function tickLines() {
            var first = caretLine().i, last = text.value.slice(0, text.selectionEnd).split('\n').length - 1, i;
            for (i = first; i <= last; i++) tickLine(i);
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

        // The line at at made the note's own as it is typed: its box written with the en space, [ ] typed, and given its
        // mark of direction. Where the caret, at at before, is then
        function markLine(at) {
            var line = lineAt(at), now = withMark(line.text.replace(/^([\s\u200e\u200f]*(?:- )?)\[ \](?= |$)/, '$1' + OPEN)), d;
            if (now === line.text) return at;
            d = diff(line.text, now, now.length);
            change(line.start + d.p, d.del, now.slice(d.p, d.p + d.ins));
            return at + (line.start + d.p < at ? now.length - line.text.length : 0);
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

        // Backspace at the start of an item's text, as other editors have it: the item a step out, or at the first step its
        // bullet, number or box gone, the line plain text
        function listKey(e) {
            var at = text.selectionStart, line, m;
            if (e.which !== 8 || at !== text.selectionEnd || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
            line = lineAt(at);
            m = LIST.exec(line.text);
            if (!m || at !== line.start + m[0].length) return false;
            e.preventDefault();
            if (depthOf(m[1])) indentLines(true);
            else replace(line.start, at, m[1].replace(MARKS, ''), 'put');
            return true;
        }

        // Backspace on an empty line, as other editors have it: its formatting goes first, the line itself with the next one.
        // A style turned on at the caret with nothing typed in it yet, Bold or Code, off; then a heading, or a block of code,
        // its first line, plain text again. An empty line inside a block taken away as any line is, the block kept whole
        function formatKey(e) {
            var at = text.selectionStart, n = find(openId), f, line, on;
            if (e.which !== 8 || at !== text.selectionEnd || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !n) return false;
            f = n.fmt || [];
            line = lineAt(at);
            if (line.text.length) return false;
            on = pending && pending.at === at && Object.keys(pending.set).filter(function (k) { return pending.set[k]; });
            if (on && on.length) {
                e.preventDefault();
                pending = null;
                buttonsShown();
                return true;
            }
            if (!isHead(f, line.start) && !(isBlock(f, line.start) && !(line.start > 0 && isBlock(f, lineStart(text.value, line.start - 1))))) return false;
            e.preventDefault();
            setFmt(f.filter(function (r) { return !(LINE_KINDS[r[2]] && r[0] === line.start); }));
            return true;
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

        // which are shown: the list, or the note open in its place; or beside the list, the note open, if there is one.
        // The tab has its arrow back while the note is in the list's place, but for a new one, empty, with no other note
        // and none in Recently deleted: its list would have nothing. With some deleted, the list has the way to them.
        // New note hidden while the note open is empty, as it is a new note already
        function place() {
            var blank = !!openId && !cur.trim(),
                back = !box.hidden && (trashOpen || (!!openId && !side && !(blank && shownNotes().length < 2 && !trashed().length)));
            newButton.hidden = box.hidden;
            newButton.classList.toggle('calc-past-new-blank', blank); // its room kept: the export beside it does not move
            box.classList.toggle('calc-notes-side', side);
            search.classList.toggle('calc-side', side); // its width dragged by the line beside it, as the cards' lists (main.js)
            search.hidden = !side && (!!openId || !!peekId);
            edit.hidden = !openId;
            view.hidden = !peekId;
            tab.classList.toggle('calc-notes-back', back);
            if (back) {
                tab.setAttribute('role', 'button');
                tab.setAttribute('aria-label', peekId && !side ? tr('Recently deleted') : tr('All notes'));
            } else {
                tab.removeAttribute('role');
                tab.removeAttribute('aria-label');
            }
        }

        // beside the list, the first of it open, as nothing else is; with none, beside it or in its place, a new one,
        // empty, to write in at once, as Apple's Notes has, not a room left bare. Left empty, it is not kept
        function openFirst(focus) {
            var first = ordered()[0];
            if (!first) openNote(blankNote().id, focus);
            else if (side) openNote(first.id, focus);
        }

        function openNote(id, focus) {
            var n = find(id);
            if (!n || n.gone) return;
            if (openId && openId !== id) leaveNote(); // another, beside the list: the one left, if empty, is not kept
            hideUndo();
            trashOpen = false;
            peekId = null;
            openId = id;
            c.store('noteOpen', id);
            place();
            if (side) renderList();
            load(n);
            if (live) loadReader(); // what the instant answers read in it underlined, once they are in the page
            text.scrollTop = 0;
            if (text.querySelector('.calc-note-hit')) text.querySelector('.calc-note-hit').scrollIntoView({ block: 'nearest' }); // opened from the search
            if (focus) {
                text.focus();
                text.setSelectionRange(text.value.length, text.value.length);
            }
        }


        // the note open left: if empty, not kept; else kept at once, not after the wait for more typing
        function leaveNote() {
            var n = openId && find(openId);
            if (n && !n.text.trim()) dropNote(n);
            flush();
            hideCard();
            openId = null;
            c.store('noteOpen', null);
        }

        // back to the list
        function closeNote() {
            leaveNote();
            if (document.activeElement === text) text.blur();
            place();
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

        function blankNote() {
            var now = Date.now(), n = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), text: '', pin: false, at: now, v: now, made: now };
            notes.push(n);
            return n;
        }

        function newNote() {
            if (openId) leaveNote();
            trashOpen = false;
            peekId = null;
            searchBox.value = '';
            openNote(blankNote().id, true);
        }

        // a note deleted, and for a moment its Undo under the list
        function deleteNote(id) {
            var n = find(id);
            if (!n) return;
            if (openId === id) {
                hideCard();
                openId = null;
                c.store('noteOpen', null);
            }
            var gone = n.text.trim() ? copyOf(n) : null;
            toTrash(n); // in Recently deleted, on this device, for KEEP_DAYS
            dropNote(n);
            if (side && !openId) openFirst(false); // beside the list, the next one open in its place: its opening hides the Undo, so it is kept after
            place();
            renderList();
            if (!gone) return;
            lastGone = gone;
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
            var g = lastGone, n, open;
            hideUndo();
            if (!g) return;
            n = restore(g);
            open = openId && find(openId);
            if (side && (!open || !open.text.trim())) openNote(n.id, false); // beside the list, with none open, or the empty one: it is
            renderList();
        }

        function togglePin(id) {
            var n = find(id);
            if (!n) return;
            n.pin = !n.pin;
            changed(n);
            renderList();
        }

        // where the line of i starts in v: at 0 for the first, never past i, as lastIndexOf(…, -1) would put it where v
        // starts with an empty line
        function lineStart(v, i) {
            return i > 0 ? v.lastIndexOf('\n', i - 1) + 1 : 0;
        }

        function lineAt(i) {
            var v = text.value, start = lineStart(v, i), end = v.indexOf('\n', i);
            return { start: start, end: end < 0 ? v.length : end, text: v.slice(start, end < 0 ? v.length : end) };
        }

        // The box under the pointer, drawn under the box of the note: a little bigger than it is, to be easy to hit
        function boxAt(x, y) {
            var found = null;
            [].some.call(text.querySelectorAll('.calc-note-box'), function (b) {
                var r = b.getBoundingClientRect(), mid = r.left + r.width / 2, top = r.top + r.height / 2;
                if (Math.abs(x - mid) <= 8 && Math.abs(y - top) <= 8) found = b;
                return found;
            });
            return found;
        }

        // the pointer over a box: a hand, and the box lit; over the text again, its caret
        function hoverBox(b) {
            var lit = text.querySelector('.calc-note-box-hover');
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

        // The checklist, bullet and numbered list buttons: the lines selected, or the line of the caret, get a box, a bullet
        // of their step, or the next number, in place of any other mark of a list; or lose theirs, where all of them have one
        function toggleLines(kind) {
            var v = text.value, start = lineAt(text.selectionStart).start, end = lineAt(text.selectionEnd).end,
                lines = v.slice(start, end).split('\n'), has = KINDS[kind], above = v.slice(0, start).split('\n'), s,
                all = lines.some(function (l) { return l.trim(); }) && lines.every(function (l) { return has.test(l) || !l.trim(); });
            above.pop();
            s = lines.map(function (l) {
                var bare, lead, mark;
                if (!l.trim() && lines.length > 1) return l;
                bare = l.replace(PREFIX_ANY, '$1');
                lead = /^[\s\u200e\u200f]*/.exec(bare)[0];
                if (all) l = lead.replace(MARKS, '') + bare.slice(lead.length); // no list: no mark
                else {
                    mark = kind === 'check' ? OPEN : kind === 'bullet' ? BULLETS[depthOf(lead) % 3] : numberAt(above, depthOf(lead)) + '.';
                    l = withMark(lead + mark + ' ' + bare.slice(lead.length));
                }
                above.push(l);
                return l;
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
        // and the like a bullet, that of its step; with the mark of its direction where it reads against the calculator's language
        function shapeLine(line) {
            var m = /^([ \t]*)(?:[-*+•]\s+)?\[([ \u2002xX])\]\s*/.exec(line) || /^([ \t]*)([☐□◻⬜❏❒☑☒✅✓✔])\s*/u.exec(line),
                b = !m && /^([ \t]*)[•◦▪▫‣⁃●○■□∙·*+–-]\s+(?=\S)/.exec(line);
            if (m) return withMark(m[1] + (/^[ \u2002☐□◻⬜❏❒]$/u.test(m[2]) ? OPEN + ' ' : '[x] ') + line.slice(m[0].length));
            if (b) return withMark(b[1] + BULLETS[depthOf(b[1]) % 3] + ' ' + line.slice(b[0].length));
            return line;
        }

        // A list in the clipboard's HTML as the note's lines: a box for each item with a checkbox, ticked as it was; a
        // number for each of a numbered list, a bullet for the rest; a tab of indent for each list inside another. Read
        // in a document of its own, which runs nothing in it and loads nothing; null where it has no list
        function fromHtml(html) {
            var doc, lines = [''], pre = {}, BLOCK = /^(P|DIV|UL|OL|H[1-6]|TR|BLOCKQUOTE|PRE|SECTION|ARTICLE|TABLE|HEADER|FOOTER)$/;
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
                    if (tag === 'PRE') { // code as it is: its spaces and its empty lines
                        end();
                        n.textContent.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').forEach(function (l, k) {
                            if (k) lines.push('');
                            lines[lines.length - 1] = l;
                            pre[lines.length - 1] = true;
                        });
                        return lines.push('');
                    }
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
            return lines.map(function (l, i) { return pre[i] ? l.replace(/\s+$/, '') || '\u0001' : l.replace(/^(\t*) +/, '$1').replace(/\s+$/, ''); })
                .join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n').replace(/\u0001/g, '') || null; // a <pre>'s empty lines kept
        }

        // the text of a paste, its lists made the note's own
        function shapePaste(plain, html) {
            var text = fromHtml(html) || plain || '';
            return text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n').map(shapeLine).join('\n');
        }

        // Enter in a list goes on with it: a new box, dash or next number; on an item left empty, a step out, or at the
        // first step ends the list
        function enterKey(e) {
            var at = text.selectionStart, line = lineAt(at), m = LIST.exec(line.text), next, n = find(openId), f = (n && n.fmt) || [], prev;
            // Shift+Enter in a block of code: a plain line after it, out of the block, the line it was on kept in it, empty
            // or not
            if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing && isBlock(f, line.start)) {
                e.preventDefault();
                keep('put', at, text.selectionEnd, at + 1);
                change(at, text.selectionEnd - at, '\n');
                n.fmt = tidy(n.fmt.filter(function (r) { return !(r[2] === 'k' && r[0] === at + 1); }).concat([[line.start, line.start, 'k']]), cur);
                changedText(false);
                return setSelection(at + 1, at + 1);
            }
            if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
                // ``` and Enter, as Markdown has it, js after it as well: a block begun, closed, or the lines round made one;
                // the Enter of habit just after a ``` that closed one with its third backtick taken, nothing more
                if (fenced && fenced.text === cur && fenced.at === at && at === text.selectionEnd) {
                    fenced = null;
                    return e.preventDefault();
                }
                fenced = null;
                if (at === line.end && text.selectionEnd === at && fenceTyped(line, true)) return e.preventDefault();
                // in a block of code, the next line of it, empty as well, as code has them; on its last two lines, both empty, out
                // of it, the one before gone, as other editors have it
                if (isBlock(f, line.start)) {
                    e.preventDefault();
                    prev = line.start > 0 ? lineAt(line.start - 1) : null;
                    if (!line.text.trim() && text.selectionEnd === at && !(line.end < cur.length && isBlock(f, line.end + 1)) &&
                        prev && isBlock(f, prev.start) && !prev.text.trim()) {
                        keep('put', prev.start, line.end, prev.start);
                        change(prev.start, line.start - prev.start, '');
                        n.fmt = tidy(n.fmt.filter(function (r) { return !(r[2] === 'k' && r[0] === prev.start); }), cur);
                        changedText(false);
                        return setSelection(prev.start, prev.start);
                    }
                    return replace(at, text.selectionEnd, '\n', 'put', [[0, 0, 'k'], [1, 1, 'k']]);
                }
            }
            if (!m || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || at < line.start + m[0].length) return;
            e.preventDefault();
            if (!line.text.slice(m[0].length).replace(MARKS, '').trim()) { // empty: a step out, as in other editors; at the first step, the list ends
                if (depthOf(m[1])) return indentLines(true);
                return replace(line.start, line.end, m[1].replace(MARKS, '')); // its mark of direction gone with it
            }
            next = m[3] ? (+m[3] + 1) + m[4] + ' ' : m[2].replace(/\[[ \u2002xX]\]/, OPEN);
            replace(at, text.selectionEnd, '\n' + m[1] + next);
        }

        // The keys of the styles and lists, as other editors have them: Ctrl+B, Ctrl+I and Ctrl+Shift+X; Ctrl+Alt+1 a
        // heading; Ctrl+Shift+7, 8 and 9 numbers, bullets and a checklist; Ctrl+Enter ticks the box of the line. ⌘ on a Mac.
        // By where the key is, e.code, so Shift+7 is 7 on every keyboard
        function shortcut(e) {
            var act;
            if (!(c.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) || e.isComposing) return false;
            // Undo and Redo, the notes' own
            if (!e.altKey && (e.code === 'KeyZ' || (!c.mac && !e.shiftKey && e.code === 'KeyY'))) {
                e.preventDefault();
                undo(e.code === 'KeyZ' && !e.shiftKey);
                return true;
            }
            if (e.altKey) act = !e.shiftKey && e.code === 'Digit1' ? 'heading' : null;
            else if (e.shiftKey) act = { KeyX: 'strike', Digit7: 'number', Digit8: 'bullet', Digit9: 'check' }[e.code];
            else act = e.which === 13 ? 'tick' : { KeyB: 'bold', KeyI: 'italic', KeyE: 'code' }[e.code];
            if (!act) return false;
            e.preventDefault();
            if (act === 'tick') tickLines();
            else if (act === 'code') toggleCode();
            else if (STYLE[act]) toggleStyle(act);
            else if (act === 'heading') toggleHeading();
            else toggleLines(act);
            return true;
        }

        // ---------------- what the calculator asks ---------------- //

        function shown() {
            var n, at;
            if (!box.hidden && openId && edit && !edit.hidden) {
                n = find(openId);
                if (!n || n.gone) {
                    hideCard();
                    openId = null;
                    openFirst(false);
                    place();
                } else if (n.text !== text.value || fmtText(n.fmt) !== drawnFmt) { // written in, or styled, elsewhere: as it is now, the caret where it was
                    at = text.selectionStart;
                    load(n);
                    text.setSelectionRange(Math.min(at, n.text.length), Math.min(at, n.text.length));
                }
            }
            if (!box.hidden && list && (side || !openId)) renderList();
            if (!box.hidden && list) place(); // notes come from elsewhere: the arrow back to them
        }

        // the panel opened, or popped out or in: the note last written in, if it is still open and still there, or the
        // list; beside the list, its first note if none is
        part.show = function () {
            var id = openId || c.stored('noteOpen'), n = typeof id === 'string' && find(id);
            if (!list) build();
            box.hidden = false;
            side = c.side();
            if (trashOpen) { // popped out or in in Recently deleted: still there; in, itself, not the one shown beside it
                if (!side) peekId = null;
                renderList();
                return;
            }
            if (n && !n.gone && id === openId && cur === n.text) { // open already, as it is: drawn again, its Undo kept
                place();
                if (side) renderList();
                draw();
            } else if (n && !n.gone) openNote(id, false);
            else {
                if (id) c.store('noteOpen', null); // deleted meanwhile, here or elsewhere
                openId = null;
                openFirst(false);
                place();
                renderList();
            }
        };

        // the window resized, popped out: the list beside the note, or the note in its place, as the room has changed
        part.layout = function () {
            var was = side;
            if (box.hidden || !list || (side = c.side()) === was) return;
            if (trashOpen && !side) peekId = null; // in the list's place, Recently deleted itself, not the one shown beside it
            if (!openId && !trashOpen) openFirst(false);
            place();
            renderList();
        };

        // the panel closed: what is typed kept, an empty note dropped
        part.hide = function () {
            var n = openId && find(openId);
            box.hidden = true;
            newButton.hidden = true;
            hideUndo();
            hideCard();
            trashOpen = false; // opened again, on the notes
            peekId = null;
            if (n && !n.text.trim()) {
                dropNote(n);
                openId = null;
                c.store('noteOpen', null);
            }
            if (list) place(); // the tab without its arrow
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

        // Recently deleted changed in another window of the calculator: shown as it is now
        part.trashChanged = function () {
            trash = null;
            if (!box.hidden) place(); // the arrow back of a new note alone, as there are deleted ones to go back to or not
            if (!box.hidden && list && (side || !openId)) renderList();
        };

        // a note's file name, without its .txt: its title, as a file can be named
        function fileName(n) {
            return (lines2(n)[0] || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'note';
        }

        // the note open saved as a text file, its Download on the bar: named by its title
        function saveNote() {
            var n = openId && find(openId);
            if (!n || !n.text.trim()) return;
            c.saveText(plainText(n.text).replace(/\s*$/, '\n'), 'text/plain', 'txt', fileName(n));
        }

        // whether there is a note to export, without putting the export together
        part.hasNotes = function () {
            return notes.some(function (x) { return !x.gone && x.text.trim(); });
        };

        // What the export of the head takes, on the list: every note, pinned first, apart by a line, as one text; and
        // each a file of its own, named by its title, two of one title Shopping.txt and Shopping (2).txt, as a folder
        // that does not tell a capital from a small letter keeps them both. null with none
        part.exported = function () {
            var all = shownNotes().filter(function (x) { return x.text.trim(); }), taken = {};
            all.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at; });
            return all.length ? {
                text: all.map(function (x) { return plainText(x.text).replace(/\s+$/, ''); }).join('\n\n---\n\n') + '\n',
                name: 'calculator-notes',
                files: all.map(function (x) {
                    var base = fileName(x), name = base + '.txt', k = 1;
                    while (taken[name.toLowerCase()]) name = base + ' (' + ++k + ').txt';
                    taken[name.toLowerCase()] = true;
                    return { name: name, text: plainText(x.text).replace(/\s*$/, '\n') };
                }),
                // and as Markdown, each its .md
                md: all.map(function (x) {
                    var base = fileName(x), name = base + '.md', k = 1;
                    while (taken[name.toLowerCase()]) name = base + ' (' + ++k + ').md';
                    taken[name.toLowerCase()] = true;
                    return { name: name, text: markdownOf(x) };
                })
            } : null;
        };

        // what a paste into the box makes of its text first: the note's, its lists made its own (main.js's menu)
        part.pasteShape = function (el) {
            return el === text ? shapePaste : null;
        };

        // the search, while the list is shown: alone, or beside the note open
        part.search = function () {
            return !box.hidden && search && !search.hidden ? searchBox : null;
        };

        part.open = function () {
            return !box.hidden;
        };

        // a note open in the list's place, whose own bar has its Download: the head's, of every note, hidden meanwhile
        part.editing = function () {
            return !box.hidden && !!openId && !side;
        };

        // the lines of the right click's menu on a note of the list
        part.menuItems = function (el) {
            var row = el.closest('.calc-note'), n = row && find(row.dataset.id), id = row && row.dataset.trash;
            if (!box.contains(el) || el.closest('textarea, input')) return null;
            if (id) { // of Recently deleted
                return [
                    [tr('Open'), function () { peek(id); }],
                    [tr('Restore'), function () { restoreFrom(id); }],
                    null,
                    [tr('Delete permanently'), function () { purge(id); }]
                ];
            }
            if (!n) return [[tr('New note'), newNote]];
            if (!n.text.trim()) return [[tr('Open'), function () { openNote(n.id, true); }]]; // new, empty: nothing to pin, copy or delete
            return [
                [tr('Open'), function () { openNote(n.id, true); }],
                [tr(n.pin ? 'Unpin' : 'Pin'), function () { togglePin(n.id); }],
                [tr('Copy'), function () { c.copy(plainText(n.text)); }],
                null,
                [tr('Delete'), function () { deleteNote(n.id); }]
            ];
        };

        // Insert in the calculator, in the menu of the note's box (main.js): what is selected, where the calculator reads it
        // alone, put into the display as its equation, as a paste; with nothing selected, the value of the caret's line,
        // its answer or the one it gives a name. null where there is none, and it is not in the menu
        part.insertItem = function (el) {
            var from, to, s, v;
            if (el !== text) return null;
            from = text.selectionStart;
            to = text.selectionEnd;
            if (from === to) {
                v = caretLine().r.v;
                return v === null ? null : [tr('Insert in the calculator'), function () { c.put(v); }];
            }
            s = seen(text.value.slice(from, to)).replace(PREFIX_ANY, '').trim().replace(/\s*=\s*$/, ''); // 2 + 3 = as 2 + 3
            if (!s || /\n/.test(s) || CalcEngine.workOut(s, c.deg, c.engine.comma) === null) return null;
            return [tr('Insert in the calculator'), function () { c.putText(s); }];
        };

        // a tip that says how long Recently deleted keeps a note: KEEP_DAYS put in its words, in the language in use
        function withDays(info) {
            return info && /\{days\}/.test(info.d) ? { t: info.t, d: tr(info.d, { days: keepDays() }), k: info.k } : info;
        }

        // the tip of a button of the notes, or of the new note's in the head
        part.tip = function (el) {
            var act = el.closest('[data-act]'), info;
            if (el === newButton) return CalcTips['notes new'];
            if (el === tab || tab.contains(el)) return !tab.classList.contains('calc-notes-back') ? null : peekId && !side ? CalcTips['notes back trash'] : CalcTips['notes back'];
            if (!box.contains(el)) return undefined;
            if (el.closest('textarea, input, .calc-note-text')) return null;
            if (el.closest('.calc-notes-undo-btn')) return CalcTips['notes undo'];
            if (el.closest('.calc-notes-trash-row')) return withDays(CalcTips['notes trash']);
            if (el.closest('.calc-notes-trash-all')) return CalcTips['notes purge all'];
            if (el.closest('.calc-note-restore')) return CalcTips['notes restore'];
            if (el.closest('[data-trash] .calc-past-del')) return withDays(CalcTips['notes purge']);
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
            if (el.closest('.calc-past-del')) return withDays(CalcTips['notes delete']);
            if (el.closest('.calc-note-pinbtn')) return CalcTips[el.closest('.calc-note-pinbtn').classList.contains('calc-on') ? 'notes unpin' : 'notes pin'];
            if (act && act.dataset.act === 'live') return CalcTips[live ? 'notes live on' : 'notes live off'];
            if (act) { // its keys as a Mac has them: ⌘Z, ⇧⌘Z, ⌥⌘1
                info = withDays(CalcTips['notes ' + act.dataset.act]);
                return info && info.k && c.mac ? { t: info.t, d: info.d, k: info.k.replace('Ctrl+Shift+', '⇧⌘').replace('Ctrl+Alt+', '⌥⌘').replace('Ctrl+', '⌘') } : info;
            }
            return null;
        };

        // ---------------- the clicks and keys ---------------- //

        newButton.addEventListener('click', newNote, false);

        // the tab, with a note open in the list's place: back to the list
        // the tab, with a note open in the list's place: back to the list; in Recently deleted, from a note of it back to
        // them, and from them back to the notes
        tab.addEventListener('click', function () {
            if (!tab.classList.contains('calc-notes-back')) return;
            if (peekId && !side) peek(null);
            else if (trashOpen) closeTrash();
            else closeNote();
        }, false);

        box.addEventListener('click', function (e) {
            var del = e.target.closest('.calc-past-del'), row = e.target.closest('.calc-note'), act = e.target.closest('.calc-note-btn'),
                gone = row && row.dataset.trash;
            if (e.target.closest('.calc-notes-trash-row')) return openTrash();
            if (e.target.closest('.calc-notes-trash-all')) return purgeAll(e.target.closest('.calc-notes-trash-all'));
            if (gone && e.target.closest('.calc-note-restore')) return restoreFrom(gone);
            if (gone && del) return purge(gone);
            if (gone) return peek(gone);
            if (act && act.dataset.act === 'restore') return restoreFrom(peekId);
            if (act && act.dataset.act === 'purge') return purge(peekId);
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
            if (act.classList.contains('calc-off')) return;
            else if (KINDS[act.dataset.act]) toggleLines(act.dataset.act);
            else if (act.dataset.act === 'code') toggleCode();
            else if (STYLE[act.dataset.act]) toggleStyle(act.dataset.act);
            else if (act.dataset.act === 'heading') toggleHeading();
            else if (act.dataset.act === 'live') toggleLive();
            else if (act.dataset.act === 'answers') writeAnswers();
            else if (act.dataset.act === 'total') addTotal();
            else if (act.dataset.act === 'print') printNote();
            else if (act.dataset.act === 'save') saveMenu(act);
            else if (act.dataset.act === 'undo-typing' || act.dataset.act === 'redo-typing') {
                // as Ctrl+Z and Ctrl+Shift+Z
                text.focus({ preventScroll: true });
                undo(act.dataset.act === 'undo-typing');
            }
            else if (act.dataset.act === 'delete') deleteNote(openId);
        }, false);

        // the buttons of the bar keep the focus in the note, its caret where it was
        box.addEventListener('mousedown', function (e) {
            if (e.target.closest('.calc-note-btn')) e.preventDefault();
        }, false);

        box.addEventListener('keydown', function (e) {
            var row;
            if (inText(e.target) && (listKey(e) || boxKey(e) || formatKey(e) || shortcut(e))) return;
            if (inText(e.target) && e.which === 13) return enterKey(e);
            if (inText(e.target) && e.which === 9) return tabKey(e);
            if (e.target === searchBox && e.which === 13) { // the first note found
                row = list.querySelector('.calc-note');
                if (row) openNote(row.dataset.id, true);
            }
        }, false);

        // whether el is in the note's box
        function inText(el) {
            return !!(text && el && el.nodeType && text.contains(el));
        }

        // What the browser would change in the box, changed in the text instead (replace): what is typed, deleted and put
        // in; Undo and Redo of its own menu the notes'; and the styles of its menu theirs. A keyboard composing, left to
        // it, read back once done; and a deletion it does not say the place of
        box.addEventListener('beforeinput', function (e) {
            var t = e.inputType, r, data;
            if (!inText(e.target) || e.isComposing || /Composition/.test(t)) return;
            if (t === 'historyUndo' || t === 'historyRedo') {
                e.preventDefault();
                return undo(t === 'historyUndo');
            }
            if (/^format/.test(t)) {
                e.preventDefault();
                if (FORMATS[t]) toggleStyle(FORMATS[t]);
                return;
            }
            r = targetOf(e);
            if (t === 'insertParagraph' || t === 'insertLineBreak') data = '\n';
            else if (/^insert/.test(t)) {
                data = e.data !== null && e.data !== undefined ? e.data :
                    e.dataTransfer ? shapePaste(e.dataTransfer.getData('text/plain'), e.dataTransfer.getData('text/html')) : null;
            } else if (/^delete/.test(t) && r.from !== r.to) data = '';
            if (data === null || data === undefined) return;
            e.preventDefault();
            if (e.dataTransfer && /^insertFrom/.test(t)) return pasteIn(r.from, r.to, e.dataTransfer.getData('text/plain'), e.dataTransfer.getData('text/html'));
            replace(r.from, r.to, data, data.length <= 1 && /^(insertText|deleteContent(Backward|Forward))$/.test(t) ? 'type' : 'put');
            if (data === ' ' && t === 'insertText') typedMark(r.from + 1); // - and a space a bullet, as other editors have it
            if (data === '`' && t === 'insertText') typedCode(r.from + 1); // `code`, as Markdown writes it
        }, false);

        box.addEventListener('compositionstart', function (e) {
            if (!inText(e.target)) return;
            composing = true;
            hideCard();
        }, false);

        box.addEventListener('compositionend', function (e) {
            if (!inText(e.target)) return;
            composing = false;
            readBack();
        }, false);

        // a paste: its lists made the note's own, its headings, bold, italic and struck through kept
        box.addEventListener('paste', function (e) {
            var data = e.clipboardData, s;
            if (!inText(e.target) || !data) return;
            e.preventDefault();
            s = selection();
            pasteIn(s.start, s.end, data.getData('text/plain'), data.getData('text/html'));
        }, false);

        // what is dropped in, the same, where it is dropped; nothing dragged inside the note, what is selected staying
        box.addEventListener('dragstart', function (e) {
            if (inText(e.target)) e.preventDefault();
        }, false);

        box.addEventListener('drop', function (e) {
            var data = e.dataTransfer, r, p, at;
            if (!inText(e.target)) return;
            e.preventDefault();
            if (!data) return;
            r = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
            p = !r && document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null;
            at = r ? offsetOf(r.startContainer, r.startOffset) : p ? offsetOf(p.offsetNode, p.offset) : selection().start;
            text.focus();
            pasteIn(at, at, data.getData('text/plain'), data.getData('text/html'));
        }, false);

        box.addEventListener('input', function (e) {
            if (e.target === searchBox) {
                renderList();
                if (openId) draw(); // what it finds lit in the note open beside it
            } else if (inText(e.target) && !e.isComposing) readBack(); // what the browser did itself
        }, false);

        // a web address opened by Ctrl+click on it; a box ticked by a press on it, not a caret put there nor a selection started
        box.addEventListener('mousedown', function (e) {
            var b;
            if (inText(e.target) && !e.button && (c.mac ? e.metaKey : e.ctrlKey) && openLink(e.clientX, e.clientY)) return e.preventDefault();
            b = inText(e.target) && !e.button && boxAt(e.clientX, e.clientY);
            if (!b) return;
            e.preventDefault();
            tickLine(+b.dataset.i);
        }, false);

        box.addEventListener('mousemove', function (e) {
            var on = inText(e.target) && !e.buttons, b = on ? boxAt(e.clientX, e.clientY) : null;
            text.classList.toggle('calc-note-ctrl', on && (c.mac ? e.metaKey : e.ctrlKey)); // a hand over a web address, to open it
            hoverBox(b);
            hoverFind(on && !b ? findAt(e.clientX, e.clientY) : null);
        }, false);

        box.addEventListener('mouseout', function (e) {
            if (!inText(e.target) || inText(e.relatedTarget)) return;
            hoverBox(null);
            hoverFind(null);
        }, false);

        // a click anywhere but on the tip closes it at once, and one about to show with it; a tap in the note is the
        // pointerup's below
        document.addEventListener('pointerdown', function (e) {
            if (!cardFor && !cardTimer) return;
            if (card && e.target === card.getRootNode().host) return;
            if (e.pointerType !== 'mouse' && inText(e.target)) return;
            dismissed = e.pointerType === 'mouse' && inText(e.target) ? findAt(e.clientX, e.clientY) : null;
            hideCard();
        }, true);

        // a tap on what is underlined shows its tip at once, as a touch has no pointer over it; a tap elsewhere hides it
        box.addEventListener('pointerup', function (e) {
            var el;
            if (e.pointerType === 'mouse' || !inText(e.target)) return;
            el = findAt(e.clientX, e.clientY);
            if (el) showCard(el);
            else hideCard();
        }, false);

        // typed in, scrolled or left: what it was over is not where it was
        box.addEventListener('keydown', function (e) {
            if (inText(e.target) && e.key !== 'Tab') hideCard();
        }, false);
        box.addEventListener('scroll', hideCard, true);

        // the caret moved: the buttons lit as its words and line are; and kept out of a box
        document.addEventListener('selectionchange', function () {
            if (!text || document.activeElement !== text || composing) return;
            keepCaretOut();
            buttonsShown();
        }, false);

        // what is selected copied as other notes write it, its boxes with a space, [ ]; and with its styles, for where
        // it is pasted
        ['copy', 'cut'].forEach(function (type) {
            box.addEventListener(type, function (e) {
                var s = selection(), part = cur.slice(s.start, s.end);
                if (!inText(e.target) || !e.clipboardData || !part) return;
                e.preventDefault();
                e.clipboardData.setData('text/plain', plainText(part));
                e.clipboardData.setData('text/html', htmlOf(s.start, s.end));
                if (type === 'cut') replace(s.start, s.end, '', 'put');
            }, false);
        });

        notes = loadNotes();
        pull();
        part.sync = !!SYNC;
        return part;
    };
    window.CalcNotes.binIcon = binIcon;
})(window);
