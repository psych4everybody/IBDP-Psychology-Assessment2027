#!/usr/bin/env python3
"""Build the Section A term cards in paper1.html (the #a-bank card).

Source: tools/section_a_cards.json (own words: prompts, two example routes,
"What earns the marks", a model answer and one trap per term) plus the short
definitions in tools/content_terms.json.

Run from the repo root, then run tools/build_content_terms.py so each card gets
its link to the Content terms page:
    python3 tools/build_section_a.py && python3 tools/build_content_terms.py
Running it twice changes nothing.
"""
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = json.load(open(os.path.join(ROOT, "tools", "section_a_cards.json"), encoding="utf-8"))["cards"]
TERMS = {t["bank"]: t for t in json.load(open(os.path.join(ROOT, "tools", "content_terms.json"), encoding="utf-8"))["terms"] if "bank" in t}
GROUPS = ["Biological approach", "Cognitive approach", "Sociocultural approach"]
GKEY = {"Biological approach": "bio", "Cognitive approach": "cog", "Sociocultural approach": "soc"}

e = lambda s: html.escape(s, quote=False)
a = lambda s: html.escape(s, quote=True)

for c in CARDS:
    for k, v in c.items():
        if isinstance(v, str) and ("—" in v or "–" in v):
            sys.exit(f"Dash found in {c['slug']}.{k}: student-facing text avoids em and en dashes")
    if c["term"] not in TERMS:
        sys.exit(f"No content term for {c['term']}")


def card(c):
    t = TERMS[c["term"]]
    name = t["name"]
    vocab = "".join(f'<span class="chip">{e(v.strip())}</span>' for v in c["vocab"].split(","))
    earn = "".join(f'<li><label><input type="checkbox"/> {e(x)}</label></li>' for x in c["earn"])
    m = c["model"]
    lower = name[0].lower() + name[1:] if not name.isupper() else name
    return f'''<details class="tcard" id="term-{c["slug"]}" data-approach="{a(c["approach"])}" data-group="{GKEY[c["approach"]]}" data-q="{a(c["describe"] + "||" + c["explain"])}" data-study="{a(c["study"])}" data-term="{a(c["term"])}" data-vocab="{a(c["vocab"])}">
<summary><span class="tc-name">{e(name)}</span><span class="tc-plain">{e(t["def"])}</span></summary>
<div class="tc-body">
<p class="key">{e(c["term"])}</p>
<h4>How the question could look</h4>
<ul class="tc-prompts">
<li><span class="tc-verb">Describe</span> {e(c["describe"])} [4]</li>
<li><span class="tc-verb tc-verb-x">Explain</span> {e(c["explain"])} [4]</li>
</ul>
<h4>Two ways to anchor it</h4>
<div class="tc-routes">
<div class="tc-route"><span class="tc-label">A study</span><p><b>{e(c.get("study_main", c["study"]))}</b>: {e(c["study_how"])}</p></div>
<div class="tc-route"><span class="tc-label">A real or hypothetical situation</span><p>{e(c["everyday"])}</p></div>
</div>
<h4>Build it with TAG</h4>
<ol class="tc-frames">
<li><b>T</b> {e(name)} is ... <span class="small">(use one or two of the words below)</span></li>
<li><b>A</b> For example, ... <span class="small">(the study or the situation above, in one sentence)</span></li>
<li><b>G</b> This shows {e(lower)} because ... <span class="small">(what in your example shows the term, and why)</span></li>
</ol>
<div class="chips tc-vocab">{vocab}</div>
<details class="more"><summary>What earns the marks: check your answer</summary><div><ul class="checklist">{earn}</ul></div></details>
<details class="more"><summary>Model answer (4 marks)</summary><div class="tc-model">
<p><span class="tc-m tc-t">T</span> {e(m["t"])}</p>
<p><span class="tc-m tc-a">A</span> {e(m["a"])}</p>
<p><span class="tc-m tc-g">G</span> {e(m["g"])}</p>
</div></details>
<p class="tc-trap"><strong>Watch out:</strong> {e(c["trap"])}</p>
</div>
</details>'''


groups = []
for g in GROUPS:
    cs = [c for c in CARDS if c["approach"] == g]
    groups.append(f'<h3 class="tc-group" data-group="{GKEY[g]}">{g} <span class="small">({len(cs)} terms)</span></h3>\n'
                  f'<div class="tc-list" data-group="{GKEY[g]}">\n' + "\n".join(card(c) for c in cs) + "\n</div>")

SECTION = f'''<section class="card" data-toc="Term cards" id="a-bank">
<div class="sec-label">Term cards</div>
<h2>Every Section A term, one card each</h2>
<p>Tap a term to open its card. Each card shows how the question could be worded, two ways to anchor your answer (a study, or a real or hypothetical situation, which earn the same marks), sentence starters for TAG, a check for your answer, a model answer and one common mistake.</p>
<div class="callout c-tip">
<strong class="tag">Describe or explain?</strong>
<p><b>Describe</b> asks how the idea works in your example. <b>Explain</b> also asks <em>why</em>: the reason or the mechanism. An explain answer that only describes usually stops at 2 or 3 out of 4.</p>
</div>
<div class="callout c-tip">
<strong class="tag">Random question</strong>
<p>Get a random question, write a TAG answer in 10 minutes, then check it against the card.</p>
<div class="sa-pick">
<button class="btn btn-dark" id="saGo" type="button">Give me a Section A question</button>
<div aria-live="polite" class="sa-out" id="saOut"></div>
<div class="sa-actions" hidden id="saActions">
<button class="btn btn-line btn-sm" id="saTimer" type="button">Start 10-minute timer</button>
<button class="btn btn-line btn-sm" id="saCheck" type="button">Check my answer on the card</button>
<span aria-live="polite" class="sa-clock" id="saClock"></span>
</div>
</div>
</div>
<div class="tc-tools">
<div aria-label="Show terms from" class="tc-filter" role="group">
<button aria-pressed="true" class="chip" data-filter="all" type="button">All 27</button>
<button aria-pressed="false" class="chip" data-filter="bio" type="button">Biological</button>
<button aria-pressed="false" class="chip" data-filter="cog" type="button">Cognitive</button>
<button aria-pressed="false" class="chip" data-filter="soc" type="button">Sociocultural</button>
</div>
<label class="tc-search"><span class="small">Find a term</span><input autocomplete="off" id="tcSearch" placeholder="For example: schema, reinforcement, Asch" type="search"/></label>
<p aria-live="polite" class="small tc-count" id="tcCount"></p>
</div>
<p class="small">The 27 core content terms from the guide are here, grouped by approach. A Section A question uses psychological terminology from the content section and never names a context. Only your first example is credited, so choose one and explain it well.</p>
{chr(10).join(groups)}
</section>'''

path = os.path.join(ROOT, "paper1.html")
s = open(path, encoding="utf-8").read()
m = re.search(r'<section class="card" data-toc="[^"]*" id="a-bank">.*?</section>', s, re.S)
if not m:
    sys.exit("Could not find the #a-bank card in paper1.html")
s = s[:m.start()] + SECTION + s[m.end():]
open(path, "w", encoding="utf-8").write(s)
print(f"Built {len(CARDS)} term cards")
