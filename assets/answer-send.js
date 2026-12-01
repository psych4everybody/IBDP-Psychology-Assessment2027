/* Paper 1 Sections A and B: answer boxes that send a written answer to the teacher.
   No new Google Form: the answer goes to the same Form as the Section C plans
   (FORM and ENTRY are set in plan-send.js, which must load first).

   How the boxes land in the Form's fields:
     question  "Section A | <question>"  or  "Section B | <scenario and question>"
     thesis    T (A)  or  C (B)
     p1        A (A)  or  L (B)
     p2        G (A)  or  U (B)
     p3        a note (A)  or  E (B)
     verdict   the student's own mark and reason
     minutes   minutes taken
   So in the response sheet, the first word of the Question column says which section it is.
   Answers are saved in this browser only (localStorage, guarded). */
(function () {
  'use strict';

  var CFG = window.P1_SEND_FORM;
  var MAX_URL = 7800;

  var KINDS = {
    A: {
      label: 'Section A', parts: ['T', 'A', 'G'], seconds: 10 * 60, outOf: 4,
      key: 'ibdp-p1a-answer-v1', card: 'a-send'
    },
    B: {
      label: 'Section B', parts: ['C', 'L', 'U', 'E'], seconds: 15 * 60, outOf: 6,
      key: 'ibdp-p1b-answer-v1', card: 'b-send'
    }
  };

  function guard(key) {
    return {
      get: function () { try { return JSON.parse(window.localStorage.getItem(key) || '{}'); } catch (e) { return {}; } },
      set: function (v) { try { window.localStorage.setItem(key, JSON.stringify(v)); } catch (e) { } },
      del: function () { try { window.localStorage.removeItem(key); } catch (e) { } }
    };
  }

  function copyText(text, ok, bad) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
    function fallback() {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); ok(); } catch (e) { bad(); }
      document.body.removeChild(t);
    }
  }

  var boxes = {};

  function setUp(box) {
    var kind = KINDS[box.dataset.kind];
    if (!kind) return;
    var store = guard(kind.key);
    var fields = {};
    box.querySelectorAll('[data-f]').forEach(function (n) { fields[n.dataset.f] = n; });
    var inputs = ['question', 'b1', 'b2', 'b3', 'b4', 'self', 'minutes'].filter(function (k) { return fields[k]; });
    var btn = {};
    box.querySelectorAll('[data-act]').forEach(function (n) { btn[n.dataset.act] = n; });
    var timerLabel = btn.timer.textContent;

    function val(k) { return fields[k] ? fields[k].value.trim() : ''; }
    function say(html, warn) { fields.status.innerHTML = html; fields.status.classList.toggle('warn', !!warn); }

    // ---------- autosave ----------
    function save() { var d = {}; inputs.forEach(function (k) { d[k] = fields[k].value; }); store.set(d); }
    (function load() { var d = store.get(); inputs.forEach(function (k) { if (d[k] != null) fields[k].value = d[k]; }); })();
    box.addEventListener('input', save);

    // ---------- timer ----------
    var started = 0, tick = null, clock = fields.clock;
    function fmt(s) { var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
    function draw() {
      var left = kind.seconds - Math.floor((Date.now() - started) / 1000);
      clock.textContent = left >= 0 ? fmt(left) + ' left' : 'Time is up (' + fmt(-left) + ' over)';
      clock.classList.toggle('over', left < 0);
    }
    function stopTimer() {
      if (!started) return;
      var mins = Math.max(1, Math.ceil((Date.now() - started) / 60000));
      clearInterval(tick); tick = null; started = 0;
      fields.minutes.value = mins; save();
      btn.timer.textContent = timerLabel;
      clock.textContent = 'Stopped at ' + mins + (mins === 1 ? ' minute' : ' minutes');
      clock.classList.remove('over');
    }
    btn.timer.addEventListener('click', function () {
      if (started) { stopTimer(); return; }
      started = Date.now(); btn.timer.textContent = 'Stop timer';
      draw(); tick = setInterval(draw, 1000);
    });

    // ---------- compose ----------
    function answer() {
      var a = {
        question: val('question') ? kind.label + ' | ' + val('question') : '',
        self: val('self'), minutes: val('minutes'), parts: []
      };
      kind.parts.forEach(function (letter, i) { a.parts.push({ letter: letter, text: val('b' + (i + 1)) }); });
      return a;
    }
    function formValues(a) {
      var p = a.parts, v = {
        question: a.question,
        thesis: p[0].text ? p[0].letter + ': ' + p[0].text : '',
        p1: p[1].text ? p[1].letter + ': ' + p[1].text : '',
        p2: p[2].text ? p[2].letter + ': ' + p[2].text : '',
        p3: p[3] ? (p[3].text ? p[3].letter + ': ' + p[3].text : '') : 'Not used for Section A (three parts only).',
        verdict: a.self ? 'Own mark: ' + a.self : '',
        minutes: a.minutes
      };
      return v;
    }
    function asText(a) {
      var lines = ['Question: ' + a.question];
      a.parts.forEach(function (p) { lines.push(p.letter + ': ' + p.text); });
      lines.push('Full answer: ' + a.parts.map(function (p) { return p.text; }).filter(Boolean).join(' '));
      lines.push('Own mark out of ' + kind.outOf + ': ' + a.self);
      lines.push('Minutes taken: ' + a.minutes);
      return lines.join('\n');
    }

    // ---------- send ----------
    btn.send.addEventListener('click', function () {
      if (started) stopTimer();
      var a = answer();
      if (!a.question) { say('Add the question you answered first.', true); fields.question.focus(); return; }
      var empty = a.parts.filter(function (p) { return !p.text; }).map(function (p) { return p.letter; });
      if (empty.length === a.parts.length) { say('Write your answer in the boxes before you send it.', true); fields.b1.focus(); return; }
      if (empty.length && !btn.send.dataset.warned) {
        btn.send.dataset.warned = '1';
        var list = empty.length === 1 ? 'Box ' + empty[0] + ' is'
          : 'Boxes ' + empty.slice(0, -1).join(', ') + ' and ' + empty[empty.length - 1] + ' are';
        say(list + ' still empty. Press <b>Send my answer</b> again if you want to send it anyway.', true);
        return;
      }
      delete btn.send.dataset.warned;
      var v = formValues(a), q = ['usp=pp_url'];
      Object.keys(CFG.entry).forEach(function (k) { if (v[k]) q.push(CFG.entry[k] + '=' + encodeURIComponent(v[k])); });
      var url = CFG.url + '?' + q.join('&');
      if (url.length > MAX_URL) {
        say('This answer is too long to send in one link. Cut it down a little (exam answers are shorter than this) and try again, or use Copy answer.', true);
        return;
      }
      var w = window.open(url, '_blank');
      if (w) { try { w.opener = null; } catch (e) { } }
      say('The form has opened in a new tab. Check it, then press <b>Submit</b> there to send it. ' +
        'Nothing opened? <a href="' + url.replace(/"/g, '&quot;') + '" rel="noopener" target="_blank">Open the form</a>.');
    });
    box.addEventListener('input', function () { delete btn.send.dataset.warned; });

    // ---------- copy ----------
    btn.copy.addEventListener('click', function () {
      copyText(asText(answer()),
        function () { say('Answer copied. You can paste it into an email or a document.'); },
        function () { say('Copy did not work in this browser. Select the boxes and copy them by hand.', true); });
    });

    // ---------- clear (press twice) ----------
    var clearLabel = btn.clear.textContent, armTimer = null;
    btn.clear.addEventListener('click', function () {
      if (!btn.clear.classList.contains('armed')) {
        btn.clear.classList.add('armed'); btn.clear.textContent = 'Press again to clear';
        armTimer = setTimeout(function () { btn.clear.classList.remove('armed'); btn.clear.textContent = clearLabel; }, 4000);
        return;
      }
      clearTimeout(armTimer);
      if (started) { clearInterval(tick); tick = null; started = 0; btn.timer.textContent = timerLabel; }
      inputs.forEach(function (k) { fields[k].value = ''; });
      clock.textContent = ''; clock.classList.remove('over');
      store.del();
      btn.clear.classList.remove('armed'); btn.clear.textContent = clearLabel;
      say('Boxes cleared.');
    });

    // ---------- fill the question from a button elsewhere on the page ----------
    function hasWork() { return ['b1', 'b2', 'b3', 'b4', 'self'].some(function (k) { return val(k); }); }
    function use(question) {
      var had = hasWork() && val('question') && val('question') !== question;
      fields.question.value = question; save();
      var card = document.getElementById(kind.card);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      say(had ? 'Question added. The boxes still hold your last answer: press Clear boxes if you are starting fresh.'
        : 'Question added. Start the timer when you are ready.');
      setTimeout(function () { fields.b1.focus({ preventScroll: true }); }, 400);
    }
    return { use: use };
  }

  if (!CFG) return;
  document.querySelectorAll('.ans-box').forEach(function (b) { boxes[b.dataset.kind] = setUp(b); });

  function makeBtn(label, onClick) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-line btn-sm pg-plan-btn'; b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }
  function tidy(t) { return t.replace(/\s+/g, ' ').trim(); }

  // Section A: every question on a term card
  if (boxes.A) {
    document.querySelectorAll('#a-bank details.tcard').forEach(function (card) {
      var approach = card.dataset.approach || '';
      card.querySelectorAll('.tc-prompts li').forEach(function (li) {
        var copy = li.cloneNode(true);
        copy.querySelectorAll('.tc-verb').forEach(function (n) { n.remove(); });
        var q = tidy(copy.textContent);
        if (!q) return;
        var wrap = document.createElement('div');
        wrap.className = 'pg-plan-wrap';
        wrap.appendChild(makeBtn('Write this one', function () { boxes.A.use((approach ? approach + ': ' : '') + q); }));
        li.appendChild(wrap);
      });
    });
    // and the random question
    var saOut = document.getElementById('saOut'), saActions = document.getElementById('saActions');
    if (saOut && saActions) {
      saActions.insertBefore(makeBtn('Write this one', function () {
        var tag = saOut.querySelector('.small'), copy = saOut.cloneNode(true);
        copy.querySelectorAll('.small').forEach(function (n) { n.remove(); });
        var q = tidy(copy.textContent);
        if (q) boxes.A.use((tag ? tidy(tag.textContent) + ': ' : '') + q);
      }), saActions.firstChild);
    }
  }

  // Section B: every scenario in the bank (the scenario text goes with the question)
  if (boxes.B) {
    document.querySelectorAll('#b-bank .scenario').forEach(function (s) {
      var qEl = s.querySelector('.scn-q');
      if (!qEl) return;
      var num = s.querySelector('.scn-num');
      var text = [].slice.call(s.querySelectorAll(':scope > p:not(.scn-q)')).map(function (p) { return tidy(p.textContent); }).join(' ');
      var q = (num ? tidy(num.textContent) + ': ' : '') + text + ' Question: ' + tidy(qEl.textContent);
      var wrap = document.createElement('div');
      wrap.className = 'pg-plan-wrap';
      wrap.appendChild(makeBtn('Answer this', function () { boxes.B.use(q); }));
      qEl.parentNode.insertBefore(wrap, qEl.nextSibling);
    });
  }
})();
