/* Paper 1 Section C: fillable plan grid that sends a plan to the teacher's Google Form.
   The page has no server, so "Send" opens the Form in a new tab with every answer filled in
   (a pre-filled link). The student checks it and presses Submit there.
   The plan is saved in this browser only (localStorage, guarded).

   To point the button at a different Form: open the Form, choose "Get pre-filled link",
   type a placeholder in each field, copy the link, and replace FORM and ENTRY below.
   The Section A and B answer boxes (answer-send.js) reuse FORM and ENTRY from here. */
(function () {
  'use strict';

  var FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSet61XihQS-a_Okdb_rclNlCXXfEjRwUasMHYA6H7hkOJNfwQ/viewform';
  var ENTRY = {
    question: 'entry.713526370',
    thesis: 'entry.34078544',
    p1: 'entry.659923257',
    p2: 'entry.1711279565',
    p3: 'entry.316847103',
    verdict: 'entry.1365704054',
    minutes: 'entry.432173396'
  };
  // Shared with answer-send.js (Section A and B answers go to this same Form).
  window.P1_SEND_FORM = { url: FORM, entry: ENTRY };
  var KEY = 'ibdp-p1c-plan-v1';
  var PLAN_SECONDS = 7 * 60;
  var MAX_URL = 7800; // stay well under the length browsers and Google accept

  var box = document.getElementById('planBox');
  if (!box) return;

  var store = {
    get: function () { try { return JSON.parse(window.localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } },
    set: function (v) { try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { } },
    del: function () { try { window.localStorage.removeItem(KEY); } catch (e) { } }
  };

  var IDS = ['pgQuestion', 'pgT1', 'pgT2', 'pgT3', 'pgT4', 'pgVerdict', 'pgMinutes'];
  [1, 2, 3].forEach(function (n) { ['r', 'e', 's', 'l'].forEach(function (k) { IDS.push('pgP' + n + k); }); });
  function el(id) { return document.getElementById(id); }
  function val(id) { var e = el(id); return e ? e.value.trim() : ''; }

  var status = el('pgStatus');
  function say(html, warn) { status.innerHTML = html; status.classList.toggle('warn', !!warn); }

  // ---------- autosave ----------
  function save() {
    var data = {};
    IDS.forEach(function (id) { data[id] = el(id).value; });
    store.set(data);
  }
  (function load() {
    var data = store.get();
    IDS.forEach(function (id) { if (data[id] != null) el(id).value = data[id]; });
  })();
  box.addEventListener('input', save);
  box.addEventListener('change', save);

  // ---------- timer ----------
  var timerBtn = el('pgTimer'), clock = el('pgClock'), started = 0, tick = null;
  function fmt(s) { var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function draw() {
    var gone = Math.floor((Date.now() - started) / 1000), left = PLAN_SECONDS - gone;
    clock.textContent = left >= 0 ? fmt(left) + ' left' : 'Time is up (' + fmt(-left) + ' over)';
    clock.classList.toggle('over', left < 0);
  }
  function stopTimer() {
    if (!started) return;
    var mins = Math.max(1, Math.ceil((Date.now() - started) / 60000));
    clearInterval(tick); tick = null; started = 0;
    el('pgMinutes').value = mins; save();
    timerBtn.textContent = 'Start 7-minute timer';
    clock.textContent = 'Stopped at ' + mins + (mins === 1 ? ' minute' : ' minutes');
    clock.classList.remove('over');
  }
  timerBtn.addEventListener('click', function () {
    if (started) { stopTimer(); return; }
    started = Date.now();
    timerBtn.textContent = 'Stop timer';
    draw(); tick = setInterval(draw, 1000);
  });

  // ---------- compose ----------
  function thesis() {
    var a = val('pgT1'), b = val('pgT3'), c = val('pgT4');
    if (!a && !b && !c) return '';
    return (a || '...') + ' ' + val('pgT2') + ', because ' + (b || '...') + ', but mainly when ' + (c || '...') + '.';
  }
  function para(n) {
    var parts = [['Reason', 'r'], ['Evidence', 'e'], ['So what', 's'], ['Limit', 'l']], out = [];
    parts.forEach(function (p) { var v = val('pgP' + n + p[1]); if (v) out.push(p[0] + ': ' + v); });
    return out.join(' | ');
  }
  function plan() {
    return {
      question: val('pgQuestion'), thesis: thesis(),
      p1: para(1), p2: para(2), p3: para(3),
      verdict: val('pgVerdict'), minutes: val('pgMinutes')
    };
  }
  function asText(p) {
    return [
      'Question: ' + p.question,
      'Thesis: ' + p.thesis,
      'P1: ' + p.p1, 'P2: ' + p.p2, 'P3: ' + p.p3,
      'Verdict: ' + p.verdict,
      'Minutes taken: ' + p.minutes
    ].join('\n');
  }

  // ---------- send ----------
  el('pgSend').addEventListener('click', function () {
    if (started) stopTimer();
    var p = plan();
    if (!p.question) { say('Add the question you planned first.', true); el('pgQuestion').focus(); return; }
    if (!p.thesis && !p.p1) { say('Fill in at least the thesis or the first paragraph before you send.', true); el('pgT1').focus(); return; }
    var q = ['usp=pp_url'];
    Object.keys(ENTRY).forEach(function (k) { if (p[k]) q.push(ENTRY[k] + '=' + encodeURIComponent(p[k])); });
    var url = FORM + '?' + q.join('&');
    if (url.length > MAX_URL) {
      say('This plan is too long to send in one link. Shorten a few boxes (one line each) and try again, or use Copy plan.', true);
      return;
    }
    var w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (e) { } }
    say('The form has opened in a new tab. Check it, then press <b>Submit</b> there to send it. ' +
      'Nothing opened? <a href="' + url.replace(/"/g, '&quot;') + '" rel="noopener" target="_blank">Open the form</a>.');
  });

  // ---------- copy ----------
  el('pgCopy').addEventListener('click', function () {
    var text = asText(plan());
    function done() { say('Plan copied. You can paste it into an email or a document.'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
    function fallback() {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { say('Copy did not work in this browser. Select the boxes and copy them by hand.', true); }
      document.body.removeChild(t);
    }
  });

  // ---------- clear (press twice) ----------
  var clearBtn = el('pgClear'), armTimer = null;
  clearBtn.addEventListener('click', function () {
    if (!clearBtn.classList.contains('armed')) {
      clearBtn.classList.add('armed'); clearBtn.textContent = 'Press again to clear';
      armTimer = setTimeout(function () { clearBtn.classList.remove('armed'); clearBtn.textContent = 'Clear grid'; }, 4000);
      return;
    }
    clearTimeout(armTimer);
    if (started) { clearInterval(tick); tick = null; started = 0; timerBtn.textContent = 'Start 7-minute timer'; }
    IDS.forEach(function (id) { var e = el(id); e.value = e.tagName === 'SELECT' ? e.options[0].value : ''; });
    clock.textContent = ''; clock.classList.remove('over');
    store.del();
    clearBtn.classList.remove('armed'); clearBtn.textContent = 'Clear grid';
    say('Grid cleared.');
  });

  // ---------- "Plan this" buttons ----------
  function gridHasWork() {
    return IDS.some(function (id) { return id !== 'pgQuestion' && id !== 'pgT2' && val(id); });
  }
  function usePlanner(question) {
    var had = gridHasWork() && val('pgQuestion') && val('pgQuestion') !== question;
    el('pgQuestion').value = question; save();
    var card = document.getElementById('c-send');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    say(had ? 'Question added. The grid still holds your last plan: press Clear grid if you are starting fresh.'
      : 'Question added. Start the timer when you are ready.');
    setTimeout(function () { el('pgT1').focus({ preventScroll: true }); }, 400);
  }
  function planButton(label, getQuestion) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-line btn-sm pg-plan-btn'; b.textContent = label;
    b.addEventListener('click', function () { var q = getQuestion(); if (q) usePlanner(q); });
    return b;
  }

  // practice bank rows: the question is the second cell, minus its "Area of study" note
  document.querySelectorAll('#c-bank tbody tr').forEach(function (row) {
    var cell = row.cells[1];
    if (!cell) return;
    var copy = cell.cloneNode(true);
    copy.querySelectorAll('.small').forEach(function (n) { n.remove(); });
    var q = copy.textContent.replace(/\s+/g, ' ').trim();
    if (!q) return;
    var wrap = document.createElement('div');
    wrap.className = 'pg-plan-wrap';
    wrap.appendChild(planButton('Plan this', function () { return q; }));
    cell.appendChild(wrap);
  });

  // question builder
  var qbOut = document.getElementById('qbOut'), qbMeta = document.getElementById('qbMeta');
  if (qbOut && qbMeta) {
    var wrap = document.createElement('div');
    wrap.className = 'pg-plan-wrap';
    wrap.appendChild(planButton('Plan this question', function () { return qbOut.textContent.trim(); }));
    qbMeta.parentNode.insertBefore(wrap, qbMeta.nextSibling);
  }
})();
