/* notes.html: every note in one place, Apple Notes style (notebooks, list, editor).
   Uses the store and editor from notes.js. Address options: ?note=ID opens a note (the site
   search links here), ?nb=ID opens a notebook. */
(function () {
  var S = window.DPNotes; if (!S) return;
  var U = S.ui, esc = U.esc;
  var books = document.getElementById("ntBooks"), notesEl = document.getElementById("ntNotes"), search = document.getElementById("ntSearch"),
      count = document.getElementById("ntCount"), app = document.getElementById("ntApp"), ph = document.getElementById("ntPlaceholder"),
      edRoot = document.getElementById("ntEditor"), msg = document.getElementById("ntMsg"), bkStatus = document.getElementById("ntBkStatus");
  var nb = "all", editing = null, confirming = null;

  var ed = U.Editor(edRoot, {
    showBack: true,
    onBack: function () { closeEditor(); },
    onChange: function () { renderBooks(); renderNotes(); }
  });

  function renderBooks() {
    var all = S.all().length;
    var h = '<li><button type="button" class="nt-book' + (nb === "all" ? " on" : "") + '" data-nb="all"><span>All notes</span><small>' + all + "</small></button></li>";
    S.notebooks().forEach(function (b) {
      var n = S.countIn(b.id), on = nb === b.id ? " on" : "";
      if (editing === b.id) {
        h += '<li class="nt-edit"><input data-rename="' + esc(b.id) + '" value="' + esc(b.name) + '" maxlength="40" aria-label="Notebook name">' +
          '<button type="button" data-save="' + esc(b.id) + '">Save</button></li>';
        return;
      }
      h += '<li><button type="button" class="nt-book' + on + '" data-nb="' + esc(b.id) + '"><span>' + esc(b.name) + "</span><small>" + n + "</small></button>";
      if (b.id !== "general") {
        h += '<span class="nt-bact"><button type="button" data-ren="' + esc(b.id) + '" title="Rename" aria-label="Rename ' + esc(b.name) + '">&#9998;</button>' +
          '<button type="button" data-delb="' + esc(b.id) + '" title="Delete notebook" aria-label="Delete ' + esc(b.name) + '">&#128465;</button></span>';
      }
      if (confirming === b.id) {
        h += '<div class="dn-confirm">Delete this notebook? Its ' + (n === 1 ? "note moves" : "notes move") + ' to General.' +
          '<button type="button" data-yesb="' + esc(b.id) + '">Delete</button><button type="button" data-nob>Keep</button></div>';
      }
      h += "</li>";
    });
    books.innerHTML = h;
    var inp = books.querySelector("[data-rename]"); if (inp) { inp.focus(); inp.select(); }
  }

  function renderNotes() {
    var base = nb === "all" ? S.all() : S.all().filter(function (n) { return n.nb === nb; });
    var q = search.value, list = q ? S.search(q, base) : base, current = ed.id();
    var where = nb === "all" ? "all notebooks" : S.nbName(nb);
    count.textContent = q ? list.length + (list.length === 1 ? " note" : " notes") + " in " + where + " match “" + q + "”"
      : list.length + (list.length === 1 ? " note" : " notes") + (nb === "all" ? "" : " in " + where);
    if (!list.length) {
      notesEl.innerHTML = '<li class="dn-empty">' + (q ? "Nothing matches. Try a shorter word, or search all notebooks." :
        S.all().length ? "This notebook is empty. Press <b>+ New note</b> to add one." :
        "No notes yet. Press <b>+ New note</b>, or use the pencil button on any page of the site.") + "</li>";
    } else notesEl.innerHTML = list.map(function (n) { return U.noteItem(n, { showPage: true, on: current }); }).join("");
    var t = S.lastBackup();
    bkStatus.textContent = !S.all().length ? "" : t ? "Last backup: " + new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + "." : "You have not downloaded a backup yet.";
    document.getElementById("ntBackup").classList.toggle("nt-nudge", U.needsBackup());
  }

  function openNote(id, focus) {
    if (!S.get(id)) return;
    ph.hidden = true; edRoot.hidden = false; app.classList.add("nt-editing");
    ed.open(id, focus);
    if (window.matchMedia && window.matchMedia("(max-width: 860px)").matches) app.scrollIntoView({ block: "start" });
    renderNotes();
    try { history.replaceState(null, "", "?note=" + encodeURIComponent(id)); } catch (e) {}
  }
  function closeEditor() {
    ed.close();
    edRoot.hidden = true; ph.hidden = false; app.classList.remove("nt-editing");
    try { history.replaceState(null, "", location.pathname + (nb !== "all" ? "?nb=" + encodeURIComponent(nb) : "")); } catch (e) {}
    renderBooks(); renderNotes();
  }
  function selectBook(id) {
    nb = id; confirming = null; editing = null;
    if (ed.id()) { var cur = S.get(ed.id()); if (cur && id !== "all" && cur.nb !== id) closeEditor(); }
    renderBooks(); renderNotes();
  }
  function say(text, bad) { msg.textContent = text; msg.className = "nt-bk-msg" + (bad ? " bad" : " good"); }

  books.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.nb) selectBook(b.dataset.nb);
    else if (b.dataset.ren) { editing = b.dataset.ren; confirming = null; renderBooks(); }
    else if (b.dataset.save) { S.renameNotebook(b.dataset.save, books.querySelector("[data-rename]").value); editing = null; renderBooks(); renderNotes(); ed.refresh(); }
    else if (b.dataset.delb) { confirming = b.dataset.delb; editing = null; renderBooks(); }
    else if (b.hasAttribute("data-nob")) { confirming = null; renderBooks(); }
    else if (b.dataset.yesb) { S.removeNotebook(b.dataset.yesb); if (nb === b.dataset.yesb) nb = "all"; confirming = null; ed.refresh(); renderBooks(); renderNotes(); }
  });
  books.addEventListener("keydown", function (e) {
    if (!e.target.dataset.rename) return;
    if (e.key === "Enter") { e.preventDefault(); S.renameNotebook(e.target.dataset.rename, e.target.value); editing = null; renderBooks(); renderNotes(); ed.refresh(); }
    if (e.key === "Escape") { editing = null; renderBooks(); }
  });
  document.getElementById("ntAddBook").addEventListener("submit", function (e) {
    e.preventDefault();
    var inp = document.getElementById("ntBookName"), b = S.addNotebook(inp.value);
    if (b) { inp.value = ""; selectBook(b.id); }
  });
  notesEl.addEventListener("click", function (e) { var it = e.target.closest(".dn-item"); if (it) openNote(it.dataset.id, true); });
  document.getElementById("ntNew").onclick = function () {
    var n = S.create(nb !== "all" ? nb : S.lastNotebook(), null);
    search.value = ""; openNote(n.id, true);
  };
  var t;
  search.addEventListener("input", function () { clearTimeout(t); t = setTimeout(renderNotes, 80); });

  // Backup, restore, text
  document.getElementById("ntExport").onclick = function () {
    if (!S.all().length) { say("There are no notes to back up yet.", true); return; }
    U.download("my-psych-notes-" + U.stamp() + ".json", S.exportJSON());
    say("Backup downloaded. Keep the file somewhere safe, like your school Google Drive.");
    renderNotes();
  };
  document.getElementById("ntText").onclick = function () {
    if (!S.all().length) { say("There are no notes to download yet.", true); return; }
    U.download("my-psych-notes-" + U.stamp() + ".md", S.exportText(), "text/markdown");
    say("Text file downloaded. It is easy to read or paste into a doc, but use Download backup if you want to restore your notes later.");
  };
  document.getElementById("ntImport").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var res = S.importJSON(String(r.result));
      if (res.error) say(res.error, true);
      else say("Restored: " + res.added + " new " + (res.added === 1 ? "note" : "notes") + (res.updated ? ", " + res.updated + " updated" : "") +
        (res.notebooks ? ", " + res.notebooks + " new " + (res.notebooks === 1 ? "notebook" : "notebooks") : "") + ". Notes you already had were kept.");
      ed.refresh(); renderBooks(); renderNotes();
    };
    r.readAsText(f); e.target.value = "";
  });

  S.onChange(function (kind) {
    if (kind === "reload") { ed.refresh(); renderBooks(); renderNotes(); }
    if (kind === "failed") say("Your note couldn't be saved: this browser's storage is full or turned off. Download a backup now.", true);
  });
  window.addEventListener("pagehide", function () { ed.flush(); });

  // Start: ?note= or ?nb=
  var p = new URLSearchParams(location.search), want = p.get("note"), wantNb = p.get("nb");
  if (wantNb && S.hasNotebook(wantNb)) nb = wantNb;
  renderBooks(); renderNotes();
  if (want && S.get(want)) openNote(want, false);
})();
