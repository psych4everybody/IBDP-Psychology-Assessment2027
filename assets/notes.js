/* My notes: a small notebook students can keep while they revise.
   A pencil button (bottom right, above the Aa button) opens a side drawer where students write
   notes, sort them into notebooks and search them. Each note remembers the page it was written
   on, so it links back there. The first line of a note is its title, as in Apple Notes.
   notes.html shows every note in a bigger three-column view, with backup and restore.

   Notes are saved in this browser only (localStorage, key dpNotes:v1). Nothing is sent anywhere.
   Because of that they do not move between devices and are lost if the browser data is cleared,
   so the drawer and the notes page both offer a backup file (Download backup / Restore).

   This file also gives the rest of the site window.DPNotes (the store), which notes.html and the
   site search (search.js) use. Load it on every page after search.js, with defer. */
(function () {
  var KEY = "dpNotes:v1", K_BACKUP = "dpNotes:lastBackup", K_NB = "dpNotes:lastNotebook";
  var SITE_TAIL = /\s*IB Psychology 2027 Revision\s*$/i;

  // ---------- store ----------
  var data = null, listeners = [], lastOk = true;

  function readRaw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function writeRaw(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function fresh() { return { v: 1, notebooks: [{ id: "general", name: "General" }], notes: [] }; }

  function load() {
    var d = null;
    try { d = JSON.parse(readRaw(KEY) || "null"); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.notes) || !Array.isArray(d.notebooks)) d = fresh();
    if (!d.notebooks.some(function (n) { return n.id === "general"; })) d.notebooks.unshift({ id: "general", name: "General" });
    data = d;
    return d;
  }
  function save() {
    var ok = writeRaw(KEY, JSON.stringify(data));
    lastOk = ok;
    emit(ok ? "saved" : "failed");
    return ok;
  }
  function emit(kind) { listeners.forEach(function (fn) { try { fn(kind); } catch (e) {} }); }

  function norm(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[‘’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function titleOf(n) {
    var line = (n.body || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean)[0] || "";
    line = line.replace(/^([-*•>]|\[[ x]\])\s*/, "");
    return line ? (line.length > 70 ? line.slice(0, 68) + "..." : line) : "New note";
  }
  function previewOf(n) {
    var lines = (n.body || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    return lines.slice(1).join("  ").replace(/^([-*•>])\s*/gm, "").slice(0, 120);
  }
  function nbName(id) {
    var nb = data.notebooks.filter(function (n) { return n.id === id; })[0];
    return nb ? nb.name : "General";
  }
  function sorted(list) { return list.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }); }

  // Where the student is now: the file, the section, and a readable label
  function pageRef() {
    var f = location.pathname.split("/").pop() || "index.html";
    var paper = document.body && document.body.dataset.paper;
    if (paper) {
      var id = decodeURIComponent(location.hash.slice(1)), el = id ? document.getElementById(id) : null;
      var t = (el && (el.classList.contains("topic") ? el : el.closest(".topic"))) || document.querySelector(".topic.shown");
      if (t) return { f: f, h: "#" + t.id, t: paper + " › " + (t.dataset.short || t.dataset.title || "") };
      return { f: f, h: "", t: paper };
    }
    var parts = document.title.split(" | ").map(function (s) { return s.trim(); }).filter(function (s) { return s && !SITE_TAIL.test(s); });
    return { f: f, h: "", t: parts.reverse().join(" › ") || f };
  }

  var Store = {
    all: function () { return sorted(data.notes); },
    get: function (id) { return data.notes.filter(function (n) { return n.id === id; })[0] || null; },
    notebooks: function () { return data.notebooks.slice(); },
    nbName: nbName,
    titleOf: titleOf,
    previewOf: previewOf,
    pageRef: pageRef,
    create: function (nb, page) {
      var now = Date.now();
      var n = { id: uid("n"), nb: nb && Store.hasNotebook(nb) ? nb : "general", body: "", page: page || null, created: now, updated: now };
      data.notes.push(n); writeRaw(K_NB, n.nb);
      return n;
    },
    update: function (id, fields) {
      var n = Store.get(id); if (!n) return null;
      for (var k in fields) n[k] = fields[k];
      n.updated = Date.now();
      if (fields.nb) writeRaw(K_NB, fields.nb);
      save(); return n;
    },
    remove: function (id) { data.notes = data.notes.filter(function (n) { return n.id !== id; }); save(); },
    discardIfEmpty: function (id) {
      var n = Store.get(id);
      if (n && !(n.body || "").trim()) { data.notes = data.notes.filter(function (x) { return x.id !== id; }); save(); return true; }
      return false;
    },
    hasNotebook: function (id) { return data.notebooks.some(function (n) { return n.id === id; }); },
    lastNotebook: function () { var id = readRaw(K_NB); return id && Store.hasNotebook(id) ? id : "general"; },
    addNotebook: function (name) {
      name = (name || "").trim().slice(0, 40); if (!name) return null;
      var same = data.notebooks.filter(function (n) { return n.name.toLowerCase() === name.toLowerCase(); })[0];
      if (same) return same;
      var nb = { id: uid("b"), name: name }; data.notebooks.push(nb); save(); return nb;
    },
    renameNotebook: function (id, name) {
      name = (name || "").trim().slice(0, 40);
      var nb = data.notebooks.filter(function (n) { return n.id === id; })[0];
      if (nb && name) { nb.name = name; save(); }
    },
    removeNotebook: function (id) {            // its notes move to General, nothing is lost
      if (id === "general") return;
      data.notebooks = data.notebooks.filter(function (n) { return n.id !== id; });
      data.notes.forEach(function (n) { if (n.nb === id) n.nb = "general"; });
      if (readRaw(K_NB) === id) writeRaw(K_NB, "general");
      save();
    },
    countIn: function (id) { return data.notes.filter(function (n) { return n.nb === id; }).length; },
    onPage: function (f) { return sorted(data.notes.filter(function (n) { return n.page && n.page.f === f; })); },
    search: function (q, list) {
      var toks = norm(q).split(" ").filter(Boolean); if (!toks.length) return sorted(list || data.notes);
      var out = [];
      (list || data.notes).forEach(function (n) {
        var title = norm(titleOf(n)), hay = norm((n.body || "") + " " + nbName(n.nb) + " " + (n.page ? n.page.t : ""));
        var score = 0;
        for (var i = 0; i < toks.length; i++) {
          if ((" " + title).indexOf(" " + toks[i]) >= 0) score += 5;
          else if ((" " + hay).indexOf(" " + toks[i]) >= 0) score += 2;
          else if (hay.indexOf(toks[i]) >= 0) score += 1;
          else return;
        }
        out.push({ n: n, s: score });
      });
      out.sort(function (a, b) { return b.s - a.s || (b.n.updated || 0) - (a.n.updated || 0); });
      return out.map(function (r) { return r.n; });
    },
    // Search hook for the site search box: a few matching notes, shaped like search results
    siteResults: function (q, max) {
      if (!norm(q) || !data.notes.length) return [];
      return Store.search(q).slice(0, max || 3).map(function (n) {
        return { note: true, id: n.id, t: titleOf(n), x: (n.body || "").replace(/\s+/g, " "), u: "Your note · " + nbName(n.nb), h: "notes.html?note=" + encodeURIComponent(n.id) };
      });
    },
    // Backup and restore
    exportJSON: function () {
      writeRaw(K_BACKUP, String(Date.now())); emit("backup");
      return JSON.stringify({ app: "dp-psych-notes", v: 1, exported: new Date().toISOString(), notebooks: data.notebooks, notes: data.notes }, null, 1);
    },
    exportText: function () {
      var out = "# My notes (IB Psychology 2027 Revision)\nExported " + new Date().toLocaleString("en-GB") + "\n";
      data.notebooks.forEach(function (nb) {
        var ns = sorted(data.notes.filter(function (n) { return n.nb === nb.id; }));
        if (!ns.length) return;
        out += "\n\n## " + nb.name + "\n";
        ns.forEach(function (n) {
          out += "\n### " + titleOf(n) + "\n";
          if (n.page) out += "(Written on: " + n.page.t + ")\n";
          out += "\n" + (n.body || "").split("\n").slice(1).join("\n").trim() + "\n";
        });
      });
      return out;
    },
    importJSON: function (text) {              // merge: new notes are added, a newer copy of a note replaces the older one
      var d; try { d = JSON.parse(text); } catch (e) { return { error: "That file isn't a notes backup." }; }
      if (!d || !Array.isArray(d.notes) || !Array.isArray(d.notebooks)) return { error: "That file isn't a notes backup." };
      var added = 0, updated = 0, books = 0;
      d.notebooks.forEach(function (nb) {
        if (!nb || typeof nb.id !== "string" || typeof nb.name !== "string") return;
        if (!Store.hasNotebook(nb.id)) { data.notebooks.push({ id: nb.id, name: nb.name.slice(0, 40) }); books++; }
      });
      d.notes.forEach(function (n) {
        if (!n || typeof n.id !== "string" || typeof n.body !== "string") return;
        var clean = { id: n.id, nb: Store.hasNotebook(n.nb) ? n.nb : "general", body: n.body, created: +n.created || Date.now(), updated: +n.updated || Date.now(),
          page: n.page && typeof n.page.f === "string" ? { f: String(n.page.f), h: String(n.page.h || ""), t: String(n.page.t || n.page.f) } : null };
        var have = Store.get(n.id);
        if (!have) { data.notes.push(clean); added++; }
        else if (clean.updated > (have.updated || 0)) { data.notes[data.notes.indexOf(have)] = clean; updated++; }
      });
      if (!save()) return { error: "Your browser storage is full, so the backup couldn't be restored." };
      return { added: added, updated: updated, notebooks: books };
    },
    saveOK: function () { return lastOk; },
    lastBackup: function () { var t = +readRaw(K_BACKUP); return t || 0; },
    onChange: function (fn) { listeners.push(fn); },
    reload: function () { load(); emit("reload"); }
  };

  load();
  window.DPNotes = Store;
  window.addEventListener("storage", function (e) { if (e.key === KEY || e.key === K_BACKUP) Store.reload(); });

  // ---------- shared helpers for the drawer and notes.html ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function when(t) {
    var d = new Date(t), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + (d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : "");
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function stamp() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function backupText() {
    var t = Store.lastBackup(), n = data.notes.length;
    if (!n) return "Saved in this browser only.";
    if (!t) return "Saved in this browser only. No backup yet.";
    var days = Math.floor((Date.now() - t) / 86400000);
    return "Saved in this browser only. Last backup " + (days < 1 ? "today" : days === 1 ? "yesterday" : days + " days ago") + ".";
  }
  function needsBackup() { var t = Store.lastBackup(); return data.notes.length >= 3 && (!t || Date.now() - t > 14 * 86400000); }

  // Bullets: Enter on a "- " line starts the next bullet; Enter on an empty bullet ends the list
  function textareaKeys(ta, onInput) {
    ta.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      var v = ta.value, s = ta.selectionStart; if (s !== ta.selectionEnd) return;
      var ls = v.lastIndexOf("\n", s - 1) + 1, line = v.slice(ls, s), m = line.match(/^(\s*)([-*•]|\[[ x]\]) /);
      if (!m) return;
      e.preventDefault();
      if (line.trim() === m[2]) { ta.value = v.slice(0, ls) + v.slice(s); ta.selectionStart = ta.selectionEnd = ls; }
      else { var ins = "\n" + m[1] + (m[2].charAt(0) === "[" ? "[ ]" : m[2]) + " "; ta.value = v.slice(0, s) + ins + v.slice(s); ta.selectionStart = ta.selectionEnd = s + ins.length; }
      onInput();
    });
  }
  function insertAt(ta, text, onInput) {
    var s = ta.selectionStart, v = ta.value;
    if (s === undefined || s === null) s = v.length;
    var before = v.slice(0, s), pre = before && !/\n$/.test(before) ? "\n" : "";
    ta.value = before + pre + text + v.slice(s);
    ta.selectionStart = ta.selectionEnd = (before + pre + text).length;
    ta.focus(); onInput();
  }
  function bulletLine(ta, onInput) {
    var v = ta.value, s = ta.selectionStart, ls = v.lastIndexOf("\n", s - 1) + 1;
    if (/^- /.test(v.slice(ls))) { ta.value = v.slice(0, ls) + v.slice(ls + 2); ta.selectionStart = ta.selectionEnd = Math.max(ls, s - 2); }
    else { ta.value = v.slice(0, ls) + "- " + v.slice(ls); ta.selectionStart = ta.selectionEnd = s + 2; }
    ta.focus(); onInput();
  }

  // One editor, used by both the drawer and notes.html.
  // opts: { onBack(), onChange(), getSelection() returns page text to quote, showBack }
  function Editor(root, opts) {
    var current = null, timer = null, confirmTimer = null;
    root.classList.add("dn-editor");
    root.innerHTML =
      '<div class="dn-ebar">' +
        (opts.showBack ? '<button type="button" class="dn-back" data-act="back">&larr; Notes</button>' : '') +
        '<label class="dn-nbsel"><span class="dn-sr">Notebook</span><select data-act="nb"></select></label>' +
        '<button type="button" class="dn-icon dn-del" data-act="del" title="Delete this note" aria-label="Delete this note">&#128465;</button>' +
      '</div>' +
      '<div class="dn-confirm" hidden>Delete this note? <button type="button" data-act="yes">Delete</button><button type="button" data-act="no">Keep</button></div>' +
      '<a class="dn-from" hidden></a>' +
      '<div class="dn-tools">' +
        '<button type="button" data-act="bullet" title="Bullet point">&bull; List</button>' +
        '<button type="button" data-act="quote" hidden title="Copy the text you selected on the page into this note">&#10077; Add selected text</button>' +
        '<span class="dn-saved" aria-live="polite"></span>' +
      '</div>' +
      '<textarea class="dn-ta" spellcheck="true" aria-label="Note" placeholder="Start typing. The first line is the title."></textarea>';
    var ta = root.querySelector("textarea"), sel = root.querySelector("select"), from = root.querySelector(".dn-from"),
        saved = root.querySelector(".dn-saved"), confirmBox = root.querySelector(".dn-confirm"), quoteBtn = root.querySelector('[data-act="quote"]');

    function fillNotebooks() {
      sel.innerHTML = Store.notebooks().map(function (nb) { return '<option value="' + esc(nb.id) + '">' + esc(nb.name) + "</option>"; }).join("");
      if (current) sel.value = current.nb;
    }
    function flush() {
      clearTimeout(timer); timer = null;
      if (!current || !Store.get(current.id)) return;
      if (ta.value !== (current.body || "")) {
        Store.update(current.id, { body: ta.value });
        saved.textContent = Store.saveOK() ? "Saved" : "Not saved!";
        if (opts.onChange) opts.onChange();
      }
    }
    function onInput() { saved.textContent = ""; clearTimeout(timer); timer = setTimeout(flush, 400); }
    function refreshQuote() { var t = opts.getSelection ? opts.getSelection() : ""; quoteBtn.hidden = !t; }

    ta.addEventListener("input", onInput);
    ta.addEventListener("blur", flush);
    textareaKeys(ta, onInput);
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT") return;
      var act = b.dataset.act;
      if (act === "back") { api.close(); if (opts.onBack) opts.onBack(); }
      else if (act === "bullet") bulletLine(ta, onInput);
      else if (act === "quote") {
        var t = opts.getSelection ? opts.getSelection(true) : "";
        if (t) insertAt(ta, "> " + t.replace(/\s*\n\s*/g, " ") + "\n", onInput);
        refreshQuote();
      }
      else if (act === "del") { confirmBox.hidden = false; clearTimeout(confirmTimer); confirmTimer = setTimeout(function () { confirmBox.hidden = true; }, 6000); }
      else if (act === "no") confirmBox.hidden = true;
      else if (act === "yes") {
        confirmBox.hidden = true; clearTimeout(timer);
        var id = current && current.id; current = null;
        if (id) Store.remove(id);
        if (opts.onChange) opts.onChange();
        if (opts.onBack) opts.onBack();
      }
    });
    sel.addEventListener("change", function () { if (current) { flush(); Store.update(current.id, { nb: sel.value }); if (opts.onChange) opts.onChange(); } });

    var api = {
      open: function (id, focus) {
        if (current && current.id !== id) api.close();
        current = Store.get(id); if (!current) return false;
        fillNotebooks(); ta.value = current.body || ""; saved.textContent = ""; confirmBox.hidden = true;
        var here = location.pathname.split("/").pop() || "index.html";
        if (current.page && !(current.page.f === here && root.closest("#dnDrawer"))) {
          from.hidden = false; from.href = current.page.f + (current.page.h || "");
          from.innerHTML = '<span aria-hidden="true">&#128196;</span> Written on: <b>' + esc(current.page.t) + "</b>";
        } else if (current.page) {
          from.hidden = false; from.removeAttribute("href");
          from.innerHTML = '<span aria-hidden="true">&#128196;</span> Written on this page: <b>' + esc(current.page.t) + "</b>";
        } else from.hidden = true;
        refreshQuote();
        if (focus) {
          var put = function () { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; };
          put(); if (document.activeElement !== ta) setTimeout(put, 30);
        }
        return true;
      },
      close: function () {                      // save, and drop the note if it was left empty
        if (!current) return;
        flush(); var id = current.id; current = null;
        if (Store.discardIfEmpty(id) && opts.onChange) opts.onChange();
      },
      id: function () { return current && current.id; },
      flush: flush,
      refresh: function () {                     // another tab changed the notes
        fillNotebooks();
        if (!current) return;
        var fresh = Store.get(current.id);
        if (!fresh) { current = null; if (opts.onBack) opts.onBack(); return; }
        current = fresh;
        if (document.activeElement !== ta && !timer) ta.value = fresh.body || "";
      },
      refreshQuote: refreshQuote
    };
    return api;
  }

  function noteItem(n, opts) {
    var page = n.page && opts.showPage ? '<span class="dn-pg">' + esc(n.page.t) + "</span>" : "";
    return '<li><button type="button" class="dn-item' + (opts.on === n.id ? " on" : "") + '" data-id="' + esc(n.id) + '">' +
      '<span class="dn-t">' + esc(titleOf(n)) + "</span>" +
      '<span class="dn-m"><span class="dn-d">' + esc(when(n.updated)) + "</span>" + esc(previewOf(n) || "No more text") + "</span>" +
      '<span class="dn-tags"><span class="dn-nb">' + esc(nbName(n.nb)) + "</span>" + page + "</span>" +
      "</button></li>";
  }

  Store.ui = { Editor: Editor, noteItem: noteItem, esc: esc, when: when, download: download, stamp: stamp, backupText: backupText, needsBackup: needsBackup };

  // ---------- shared look (drawer and notes page) ----------
  var CSS =
    ".dn-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}" +
    ".dn-editor{display:flex;flex-direction:column;min-height:0;flex:1}" +
    ".dn-ebar{display:flex;align-items:center;gap:8px;margin-bottom:8px}" +
    ".dn-back{border:0;background:none;color:var(--sky-ink,#1f5a80);font:700 14px Jost,Arial,sans-serif;cursor:pointer;padding:4px 2px}" +
    ".dn-nbsel{flex:1;min-width:0}.dn-nbsel select{width:100%;max-width:220px;font:600 13px 'DM Sans',Arial,sans-serif;color:var(--ink,#1d3a50);background:var(--cloud,#f5f8fa);border:1px solid var(--line,#d6e3ec);border-radius:8px;padding:5px 8px}" +
    ".dn-icon{border:1px solid var(--line,#d6e3ec);background:var(--page,#fff);border-radius:8px;width:34px;height:32px;cursor:pointer;font-size:15px;color:var(--muted,#44596a)}" +
    ".dn-icon:hover{border-color:var(--sky-deep,#2a6a92)}" +
    ".dn-confirm{background:var(--rust-light,#fbe6dc);border-radius:8px;padding:8px 10px;margin-bottom:8px;font-size:13.5px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".dn-confirm[hidden]{display:none}.dn-confirm button{border:1px solid var(--line,#d6e3ec);background:var(--page,#fff);color:var(--ink,#1d3a50);border-radius:6px;padding:3px 10px;font:600 13px 'DM Sans',Arial,sans-serif;cursor:pointer}" +
    ".dn-confirm button[data-act=yes]{background:#a14a22;border-color:#a14a22;color:#fff}" +
    ".dn-from{display:block;font-size:12.5px;color:var(--muted,#44596a);text-decoration:none;margin-bottom:6px;line-height:1.4}.dn-from[hidden]{display:none}" +
    "a.dn-from[href]:hover b{text-decoration:underline}.dn-from b{color:var(--sky-ink,#1f5a80);font-weight:600}" +
    ".dn-tools{display:flex;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap}" +
    ".dn-tools button{border:1px solid var(--line,#d6e3ec);background:var(--page,#fff);color:var(--ink,#1d3a50);border-radius:7px;padding:3px 9px;font:600 12.5px 'DM Sans',Arial,sans-serif;cursor:pointer}" +
    ".dn-tools button[hidden]{display:none}.dn-tools button:hover{border-color:var(--sky-deep,#2a6a92)}" +
    ".dn-tools button[data-act=quote]{background:var(--butter,#fbf1cd)}" +
    ".dn-saved{margin-left:auto;font-size:12px;color:var(--muted,#44596a)}" +
    ".dn-ta{flex:1;min-height:200px;width:100%;box-sizing:border-box;resize:none;border:1px solid var(--line,#d6e3ec);border-radius:10px;padding:12px 14px;" +
      "font:16px/1.6 'DM Sans',Arial,sans-serif;color:var(--ink,#1d3a50);background-color:var(--page,#fff);" +
      "background-image:repeating-linear-gradient(to bottom,transparent 0 calc(1.6em - 1px),var(--rule,rgba(90,150,195,.22)) calc(1.6em - 1px) 1.6em);background-attachment:local;background-position:0 12px}" +
    ".dn-ta:focus{outline:2px solid var(--sky-deep,#2a6a92);outline-offset:1px}" +
    ".dn-list{list-style:none;margin:0;padding:0}" +
    ".dn-item{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line,#d6e3ec);background:none;padding:10px 10px 9px;cursor:pointer;color:var(--ink,#1d3a50);font:inherit;border-radius:0}" +
    ".dn-item:hover{background:var(--soft,#f3f8fb)}.dn-item.on{background:var(--butter,#fbf1cd);border-radius:8px;border-bottom-color:transparent}" +
    ".dn-t{display:block;font-weight:700;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".dn-m{display:block;font-size:13px;color:var(--muted,#44596a);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}" +
    ".dn-d{font-weight:600;margin-right:7px;color:var(--ink,#1d3a50)}" +
    ".dn-tags{display:flex;gap:5px;margin-top:5px;flex-wrap:wrap}.dn-tags span{font-size:11px;border-radius:4px;padding:1px 6px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".dn-nb{background:var(--sky-pale,#e1f0f9);color:var(--sky-ink,#1f5a80);font-weight:700}.dn-pg{background:var(--cloud,#f5f8fa);color:var(--muted,#44596a);border:1px solid var(--line,#d6e3ec)}" +
    ".dn-empty{color:var(--muted,#44596a);font-size:14px;padding:14px 4px;line-height:1.5}" +
    ".dn-search{width:100%;box-sizing:border-box;border:1px solid var(--line,#d6e3ec);border-radius:9px;padding:8px 11px;font:15px 'DM Sans',Arial,sans-serif;color:var(--ink,#1d3a50);background:var(--page,#fff)}" +
    ".dn-search:focus{outline:2px solid var(--sky-deep,#2a6a92);outline-offset:0}" +
    ".dn-new{border:0;background:var(--sky-deep,#2a6a92);color:#fff;border-radius:8px;padding:8px 13px;font:600 14px Jost,Arial,sans-serif;cursor:pointer;white-space:nowrap}.dn-new:hover{background:#1f5577}" +
    ".dn-warn{background:var(--butter,#fbf1cd);border-radius:8px;padding:7px 10px;font-size:13px;line-height:1.45}";

  // ---------- the floating button and drawer ----------
  var DRAWER_CSS =
    "#dnBtn{position:fixed;right:16px;bottom:16px;z-index:51;width:44px;height:44px;border-radius:50%;border:2px solid #2a6a92;background:#fff;color:#2a6a92;font-size:20px;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(26,39,68,.22);padding:0}" +
    "#dnBtn:hover{background:#e1f0f9}body:has(#sxBtn) #dnBtn{bottom:112px}body:has(#p4eBtn):not(:has(#sxBtn)) #dnBtn{bottom:68px}" +
    "#dnBtn .dn-dot{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;border-radius:9px;background:#a14a22;color:#fff;font:700 11px/18px Arial,sans-serif;padding:0 4px;box-sizing:border-box}" +
    "#dnBtn .dn-dot:empty{display:none}" +
    "#dnDrawer{position:fixed;top:0;right:0;bottom:0;z-index:880;width:min(400px,100vw);box-sizing:border-box;background:var(--page,#fff);color:var(--ink,#1d3a50);" +
      "box-shadow:-12px 0 40px rgba(14,30,48,.22);transform:translateX(105%);transition:transform .22s ease;display:flex;flex-direction:column;padding:14px 16px 10px;font-family:'DM Sans',Arial,sans-serif;visibility:hidden}" +
    "#dnDrawer.open{transform:none;visibility:visible}" +
    "#dnDrawer .dn-head{display:flex;align-items:center;gap:8px;margin-bottom:10px}" +
    "#dnDrawer h2{font:700 21px Fraunces,Georgia,serif;margin:0;flex:1;color:var(--ink,#1d3a50)}" +
    "#dnDrawer .dn-all{font:600 13px Jost,Arial,sans-serif;color:var(--sky-ink,#1f5a80);text-decoration:none;border:1px solid var(--line,#d6e3ec);border-radius:7px;padding:5px 9px}" +
    "#dnDrawer .dn-all:hover{border-color:var(--sky-deep,#2a6a92)}" +
    "#dnDrawer .dn-x{border:0;background:none;font-size:24px;line-height:1;color:var(--muted,#44596a);cursor:pointer;padding:2px 6px;border-radius:6px}#dnDrawer .dn-x:hover{background:var(--soft,#f3f8fb)}" +
    "#dnDrawer .dn-listview{display:flex;flex-direction:column;min-height:0;flex:1}#dnDrawer .dn-listview[hidden],#dnDrawer .dn-editor[hidden]{display:none}" +
    "#dnDrawer .dn-row{display:flex;gap:8px;align-items:center;margin:10px 0 6px}" +
    "#dnDrawer .dn-seg{display:flex;flex:1;background:var(--cloud,#f5f8fa);border:1px solid var(--line,#d6e3ec);border-radius:9px;padding:2px}" +
    "#dnDrawer .dn-seg button{flex:1;border:0;background:none;border-radius:7px;padding:5px 4px;font:600 13px 'DM Sans',Arial,sans-serif;color:var(--muted,#44596a);cursor:pointer}" +
    "#dnDrawer .dn-seg button.on{background:var(--page,#fff);color:var(--ink,#1d3a50);box-shadow:0 1px 4px rgba(14,30,48,.12)}" +
    "#dnDrawer .dn-scroll{overflow:auto;flex:1;min-height:0;margin:0 -6px;padding:0 6px}" +
    "#dnDrawer .dn-foot{border-top:1px solid var(--line,#d6e3ec);margin-top:8px;padding-top:8px;font-size:12px;color:var(--muted,#44596a);display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
    "#dnDrawer .dn-foot span{flex:1;min-width:150px}" +
    "#dnDrawer .dn-foot button{border:0;background:none;color:var(--sky-ink,#1f5a80);font:700 12px 'DM Sans',Arial,sans-serif;cursor:pointer;padding:2px;text-decoration:underline}" +
    "#dnDrawer .dn-warn{margin-bottom:6px}" +
    "html[data-theme=dark] #dnBtn{background:#20272e;color:#cfe0ea;border-color:#6f8fa3}" +
    "html[data-theme=dark] #dnDrawer{box-shadow:-12px 0 40px rgba(0,0,0,.55)}" +
    "html[data-theme=dark] .dn-confirm button[data-act=yes]{background:#b8603a;border-color:#b8603a}" +
    "body.test-running #dnBtn,body.notespage #dnBtn,body:has(.t-overlay.show) #dnBtn{display:none}" +
    // the Aa text size zooms the page body, so keep the zoomed drawer inside the screen
    "html[data-ts='1'] #dnDrawer{width:min(400px,calc(100vw / 1.12))}html[data-ts='2'] #dnDrawer{width:min(400px,calc(100vw / 1.25))}html[data-ts='3'] #dnDrawer{width:min(400px,calc(100vw / 1.4))}" +
    "@media (max-width:600px){#dnBtn{right:10px}body:has(#sxBtn) #dnBtn{bottom:108px}#dnDrawer{padding:12px 12px 8px}}" +
    "@media print{#dnBtn,#dnDrawer{display:none}}";

  function addStyle(css) { var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); }
  addStyle(CSS);

  function buildDrawer() {
    if (document.body.classList.contains("notespage")) return;
    addStyle(DRAWER_CSS);
    var here = location.pathname.split("/").pop() || "index.html";
    var btn = document.createElement("button");
    btn.id = "dnBtn"; btn.type = "button"; btn.title = "My notes"; btn.setAttribute("aria-label", "My notes"); btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<span aria-hidden="true">&#9998;</span><span class="dn-dot" aria-hidden="true"></span>';
    var dr = document.createElement("aside");
    dr.id = "dnDrawer"; dr.setAttribute("aria-label", "My notes");
    dr.innerHTML =
      '<div class="dn-head"><h2>My notes</h2><a class="dn-all" href="notes.html">All notes &rarr;</a>' +
      '<button type="button" class="dn-x" aria-label="Close notes">&times;</button></div>' +
      '<div class="dn-listview">' +
        '<div class="dn-warn" hidden></div>' +
        '<input class="dn-search" type="search" placeholder="Search your notes" aria-label="Search your notes" autocomplete="off">' +
        '<div class="dn-row"><div class="dn-seg" role="group" aria-label="Show"><button type="button" data-scope="page">This page</button><button type="button" data-scope="all">All notes</button></div>' +
        '<button type="button" class="dn-new">+ New note</button></div>' +
        '<div class="dn-scroll"><ul class="dn-list"></ul></div>' +
      '</div>' +
      '<div class="dn-ed" hidden></div>' +
      '<div class="dn-foot"><span class="dn-bk"></span><button type="button" data-backup>Download backup</button></div>';
    document.body.append(btn, dr);

    var listView = dr.querySelector(".dn-listview"), edRoot = dr.querySelector(".dn-ed"), list = dr.querySelector(".dn-list"),
        search = dr.querySelector(".dn-search"), dot = btn.querySelector(".dn-dot"), warn = dr.querySelector(".dn-warn"),
        bk = dr.querySelector(".dn-bk"), scope = null, lastSel = "";

    var ed = Editor(edRoot, {
      showBack: true,
      onBack: function () { showList(); },
      onChange: function () { badge(); },
      getSelection: function (take) { var t = lastSel; if (take) lastSel = ""; return t; }
    });

    // Remember text the student selects on the page, so the editor can quote it
    function grabSelection() {
      var s = window.getSelection && window.getSelection(); if (!s || s.isCollapsed) return;
      var node = s.anchorNode; if (node && dr.contains(node.nodeType === 1 ? node : node.parentNode)) return;
      var t = s.toString().trim(); if (t) lastSel = t.slice(0, 600);
    }
    document.addEventListener("selectionchange", function () { grabSelection(); if (dr.classList.contains("open")) ed.refreshQuote(); });

    function badge() { var n = Store.onPage(here).length; dot.textContent = n ? (n > 9 ? "9+" : String(n)) : ""; btn.title = n ? "My notes (" + n + " on this page)" : "My notes"; }
    function setScope(s) {
      scope = s;
      [].forEach.call(dr.querySelectorAll("[data-scope]"), function (b) { b.classList.toggle("on", b.dataset.scope === s); b.setAttribute("aria-pressed", b.dataset.scope === s); });
      renderList();
    }
    function renderList() {
      var here_ = Store.onPage(here), q = search.value;
      dr.querySelector('[data-scope="page"]').textContent = "This page" + (here_.length ? " (" + here_.length + ")" : "");
      dr.querySelector('[data-scope="all"]').textContent = "All notes" + (Store.all().length ? " (" + Store.all().length + ")" : "");
      var base = scope === "page" && !q ? here_ : Store.all();
      var ns = q ? Store.search(q, base) : base;
      if (!ns.length) {
        list.innerHTML = '<li class="dn-empty">' + (q ? "No notes match “" + esc(q) + "”." :
          scope === "page" ? "No notes on this page yet. Press <b>+ New note</b> to write one. It will link back to this page." :
          "No notes yet. Write one on any page and it will show up here.") + "</li>";
      } else list.innerHTML = ns.map(function (n) { return noteItem(n, { showPage: scope === "all" || !!q }); }).join("");
      bk.textContent = backupText();
      warn.hidden = !needsBackup();
      warn.innerHTML = "You have " + Store.all().length + " notes and no recent backup. Notes live in this browser only, so <b>Download backup</b> now and then.";
    }
    function showList() {
      edRoot.hidden = true; listView.hidden = false;
      renderList(); badge();
    }
    function openNote(id, focus) {
      if (!Store.get(id)) return;
      listView.hidden = true; edRoot.hidden = false;
      if (!ed.open(id, focus)) showList();
    }
    function open(v) {
      dr.classList.toggle("open", v); btn.setAttribute("aria-expanded", v);
      if (v) {
        if (scope === null) setScope(Store.onPage(here).length ? "page" : (Store.all().length ? "all" : "page"));
        if (!ed.id()) {
          showList();
          // On phones, leave the keyboard down until the student taps the search box
          if (!window.matchMedia || window.matchMedia("(min-width: 601px)").matches) setTimeout(function () { search.focus(); }, 60);
          else dr.querySelector(".dn-x").focus();
        }
        else ed.refreshQuote();
      } else { ed.close(); showList(); }
    }

    btn.addEventListener("pointerdown", grabSelection);
    btn.onclick = function () { open(!dr.classList.contains("open")); };
    dr.querySelector(".dn-x").onclick = function () { open(false); btn.focus(); };
    dr.querySelector(".dn-new").onclick = function () {
      var n = Store.create(Store.lastNotebook(), Store.pageRef());
      search.value = ""; openNote(n.id, true);
    };
    dr.querySelector("[data-backup]").onclick = function () { download("my-psych-notes-" + stamp() + ".json", Store.exportJSON()); renderList(); };
    dr.addEventListener("click", function (e) {
      var s = e.target.closest("[data-scope]"); if (s) { setScope(s.dataset.scope); return; }
      var it = e.target.closest(".dn-item"); if (it) openNote(it.dataset.id, true);
    });
    var t;
    search.addEventListener("input", function () { clearTimeout(t); t = setTimeout(renderList, 80); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && dr.classList.contains("open") && !document.querySelector("#sx.open")) { open(false); btn.focus(); }
    });
    window.addEventListener("pagehide", function () { ed.flush(); });
    window.addEventListener("hashchange", badge);
    Store.onChange(function (kind) {
      if (kind === "reload") { ed.refresh(); if (!listView.hidden) renderList(); badge(); }
      if (kind === "failed") alertFull();
    });
    function alertFull() {
      warn.hidden = false;
      warn.innerHTML = "<b>Your note couldn't be saved:</b> this browser's storage is full or turned off (private browsing can do this). Download a backup so nothing is lost.";
      if (listView.hidden) { var s = edRoot.querySelector(".dn-saved"); if (s) s.textContent = "Not saved!"; }
    }
    badge();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildDrawer); else buildDrawer();
})();
