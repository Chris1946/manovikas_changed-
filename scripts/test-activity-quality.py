"""
Task 8B.3 end-to-end quality regression for every built-in activity renderer.

Runs in a real Chromium page against the Vite dev server on port 5189 and
exercises the actual rendered interactions of all 28 built-in activities,
plus synthetic multi-select and strict-assessment item configurations.

For each question it verifies:
- wrong answers stay on the same level with gentle corrective feedback
- retries are persisted as separate attempt rows (never overwritten)
- correct answers show feedback and only then advance
- teacher-observed / missing-key activities are never auto-graded correct
- assessment mode with withheld feedback advances without revealing success
- the final persisted attempts and response_json match the interaction
"""
from playwright.sync_api import sync_playwright
import os
import re

BASE = os.getenv("BASE_URL", "http://127.0.0.1:5189")

with sync_playwright() as s:
    b = s.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p = b.new_page(viewport={"width": 1366, "height": 950})
    p.set_default_timeout(10000)
    errors = []

    def on_error(e):
        errors.append(str(e))
        print("PAGE ERROR:", str(e)[:300])

    p.on("pageerror", on_error)
    p.on("console", lambda m: on_error(m.text) if m.type == "error" else None)

    p.goto(BASE + "/")
    p.wait_for_function("!!window.manovikas")
    p.wait_for_timeout(400)

    setup = p.evaluate(
        """async () => {
      const m = window.manovikas
      const t = await m.login('teacher', 'manovikas')
      localStorage.setItem('manovikas_teacher', JSON.stringify(t))
      const s = await m.students.create({ name: 'Quality Sample', id: 'QUAL8B3' })
      const items = [
        { activity_id: 'builtin-ca-identify-parts' },
        { activity_id: 'builtin-ca-match-parts' },
        { activity_id: 'builtin-mouse-single-click' },
        { activity_id: 'builtin-mouse-double-click' },
        { activity_id: 'builtin-mouse-right-click' },
        { activity_id: 'builtin-mouse-group-select' },
        { activity_id: 'builtin-kb-type-name' },
        { activity_id: 'builtin-kb-type-number' },
        { activity_id: 'builtin-kb-space' },
        { activity_id: 'builtin-kb-enter' },
        { activity_id: 'builtin-kb-backspace' },
        { activity_id: 'builtin-kb-small-word' },
        { activity_id: 'builtin-color-identify' },
        { activity_id: 'builtin-color-hunt' },
        { activity_id: 'builtin-color-match' },
        { activity_id: 'builtin-color-picture' },
        { activity_id: 'builtin-color-fill-heart' },
        { activity_id: 'builtin-pic-match' },
        { activity_id: 'builtin-pic-identify' },
        { activity_id: 'builtin-num-recognize' },
        { activity_id: 'builtin-num-count' },
        { activity_id: 'builtin-num-order' },
        { activity_id: 'builtin-alpha-recognize' },
        { activity_id: 'builtin-alpha-match-case' },
        { activity_id: 'builtin-alpha-order' },
        { activity_id: 'builtin-word-type' },
        { activity_id: 'builtin-draw-free' },
        { activity_id: 'builtin-draw-color-shape' },
        { activity_id: 'builtin-num-recognize', config: {
            prompt: 'Select 2 and 4', answer: null, answers: ['2', '4'], multiSelect: true,
          } },
        { activity_id: 'builtin-num-recognize', config: { strictAssessment: true } },
      ]
      const set = await m.questionSets.create({ name: 'quality-8b3', items })
      const a = await m.assessments.create({ student_id: s.id, question_set_id: set.id })
      return { assessmentId: a.id, studentId: s.id }
    }"""
    )
    aid = setup["assessmentId"]
    p.wait_for_timeout(400)
    p.reload()
    p.wait_for_function("!!window.manovikas")
    p.wait_for_timeout(600)

    qs = p.evaluate("id => window.manovikas.assessments.getQuestions(id)", aid)
    assert len(qs) == 30, len(qs)
    # Question-set item overrides must be applied before the runner starts.
    assert any(
        q["config"].get("multiSelect") is True
        and q["config"].get("answers") == ["2", "4"]
        for q in qs
    ), "multi-select item config override missing"
    assert any(q["config"].get("strictAssessment") is True for q in qs)

    p.evaluate("id => { location.hash = '/student/run/' + id }", aid)
    p.wait_for_function("() => location.hash.includes('/student/run/')")

    def level(n):
        p.locator(f'.mv-progress[aria-valuenow="{n}"]').wait_for(timeout=12000)

    def choice_grid():
        return p.locator(".choice-grid .choice-btn")

    def inline_status(status):
        loc = p.locator(f'.activity-feedback[data-status="{status}"]')
        loc.wait_for(timeout=8000)
        return loc

    def terminal(status):
        loc = p.locator(f'.level-feedback[data-status="{status}"]')
        loc.wait_for(timeout=12000)
        return loc

    def next_level(n):
        p.locator(".level-feedback .level-feedback-next").click()
        level(n)

    def assert_wrong_retry(status="INCORRECT", malayalam="ഒന്നുകൂടി ശ്രമിക്കാം"):
        loc = inline_status(status)
        assert p.locator(".level-feedback").count() == 0, "wrong answer opened terminal feedback"
        text = loc.inner_text()
        assert malayalam in text, text
        return loc

    def wait_attempt_count(qid, n):
        p.wait_for_function(
            "async (a) => (await window.manovikas.attempts.list(a.qid)).length >= a.n",
            arg={"qid": qid, "n": n},
        )

    def choose_index(i):
        choice_grid().nth(i).click()

    def type_input(value):
        inp = p.locator(".type-input")
        inp.wait_for(state="visible")
        inp.fill(value)

    def clear_order():
        p.get_by_role("button", name="Clear order", exact=True).click()

    def tap_order(label):
        btn = p.locator(".order-row button.order-chip", has_text=re.compile("^" + re.escape(label) + "$"))
        btn.first.click()

    def match_click(col_idx, text):
        col = p.locator(".match-col").nth(col_idx)
        btns = col.locator("button.match-item")
        for i in range(btns.count()):
            b = btns.nth(i)
            if b.inner_text().strip() == text and b.is_enabled():
                b.click()
                return
        raise AssertionError(f"enabled match item {text!r} not found in column {col_idx}")

    report = []

    def mark(name, note=""):
        report.append((name, note))
        print(f"ok {len(report):02d} {name} {note}")

    # 1. builtin-ca-identify-parts: missing answer key -> INVALID_CONFIGURATION.
    level(1)
    # Pause/resume integrity before the first attempt.
    pause = p.get_by_role("button", name=re.compile(r"^(ഇടവേള|Pause)$"))
    resume = p.get_by_role("button", name=re.compile(r"^(തുടരാം|Resume)$"))
    pause.click()
    p.locator(".pause-veil").wait_for()
    p.wait_for_timeout(250)
    assert p.locator('.mv-progress[aria-valuenow="1"]').count() == 1
    resume.click()
    p.locator(".pause-veil").wait_for(state="detached")
    # Mute / restore controls.
    p.locator('button[aria-label="Mute session audio"]').click()
    p.locator('button[aria-label="Restore session audio"]').wait_for()
    p.locator('button[aria-label="Restore session audio"]').click()
    p.locator('button[aria-label="Mute session audio"]').wait_for()

    choose_index(0)
    fb = terminal("INVALID_CONFIGURATION")
    assert "answer key" in fb.inner_text().lower() or "അധ്യാപക" in fb.inner_text(), fb.inner_text()
    mark("builtin-ca-identify-parts", "missing key -> INVALID_CONFIGURATION")
    next_level(2)

    # 2. builtin-ca-match-parts: wrong match then retry all correct.
    level(2)
    match_click(0, "Monitor")
    match_click(1, "Mouse")
    assert_wrong_retry()
    assert p.locator('.mv-progress[aria-valuenow="2"]').count() == 1
    p.wait_for_timeout(500)
    assert p.locator('.mv-progress[aria-valuenow="3"]').count() == 0, "premature advance after wrong match"
    wait_attempt_count(qs[1]["id"], 1)
    for left, right in [("Monitor", "Monitor"), ("Keyboard", "Keyboard"), ("Mouse", "Mouse"), ("CPU", "CPU")]:
        match_click(0, left)
        match_click(1, right)
    terminal("CORRECT")
    mark("builtin-ca-match-parts", "wrong -> retry -> all matched")
    next_level(3)

    # 3. builtin-mouse-single-click: teacher observed.
    level(3)
    p.locator("button.big-target").click()
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-mouse-single-click", "pending teacher review")
    next_level(4)

    # 4. builtin-mouse-double-click
    level(4)
    p.locator("button.big-target").dblclick()
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-mouse-double-click", "pending teacher review")
    next_level(5)

    # 5. builtin-mouse-right-click
    level(5)
    p.locator("button.big-target").click(button="right")
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-mouse-right-click", "pending teacher review")
    next_level(6)

    # 6. builtin-mouse-group-select
    level(6)
    for key in ("g0", "g1", "g2"):
        p.locator(f'.choice-btn[data-answer-id="{key}"]').click()
    terminal("CORRECT")
    mark("builtin-mouse-group-select", "all Stars selected")
    next_level(7)

    # 7. builtin-kb-type-name: free text without key -> pending review.
    level(7)
    type_input("Arun")
    p.locator(".type-input").press("Enter")
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-kb-type-name", "free text pending review")
    next_level(8)

    # 8. builtin-kb-type-number: wrong then correct.
    level(8)
    type_input("1 2 3")
    p.locator(".type-input").press("Enter")
    assert_wrong_retry()
    assert p.locator('.mv-progress[aria-valuenow="8"]').count() == 1
    type_input("1 2 3 4 5")
    p.locator(".type-input").press("Enter")
    terminal("CORRECT")
    mark("builtin-kb-type-number", "wrong -> retry -> correct")
    next_level(9)

    # 9. builtin-kb-space
    level(9)
    type_input("red ball")
    p.locator(".type-input").press("Enter")
    terminal("CORRECT")
    mark("builtin-kb-space", "correct")
    next_level(10)

    # 10. builtin-kb-enter: no key -> pending review.
    level(10)
    type_input("Arun")
    p.locator(".type-input").press("Enter")
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-kb-enter", "pending review")
    next_level(11)

    # 11. builtin-kb-backspace: fix catt -> cat.
    level(11)
    assert p.locator(".type-input").input_value() == "catt"
    type_input("cat")
    p.locator(".type-input").press("Enter")
    terminal("CORRECT")
    mark("builtin-kb-backspace", "correct")
    next_level(12)

    # 12. builtin-kb-small-word: wrong then correct.
    level(12)
    type_input("moon")
    p.locator(".type-input").press("Enter")
    assert_wrong_retry()
    type_input("sun")
    p.locator(".type-input").press("Enter")
    terminal("CORRECT")
    mark("builtin-kb-small-word", "wrong -> retry -> correct")
    next_level(13)

    # 13. builtin-color-identify: wrong Blue then correct Red.
    level(13)
    choose_index(1)
    assert_wrong_retry()
    assert p.locator('.mv-progress[aria-valuenow="13"]').count() == 1
    wait_attempt_count(qs[12]["id"], 1)
    choose_index(0)
    terminal("CORRECT")
    mark("builtin-color-identify", "wrong -> retry -> correct")
    next_level(14)

    # 14. builtin-color-hunt: wrong card is locally rejected, then all reds.
    level(14)
    p.locator('.choice-btn[data-answer-id="g1"]').click()
    local = p.locator(".activity-feedback").first
    local.wait_for()
    assert "right one" in local.inner_text() or "ശരിയായ" in local.inner_text(), local.inner_text()
    p.locator('.choice-btn[data-answer-id="g1"]').click()  # deselect wrong card
    for key in ("g0", "g2", "g4"):
        p.locator(f'.choice-btn[data-answer-id="{key}"]').click()
    terminal("CORRECT")
    mark("builtin-color-hunt", "wrong rejected locally, all reds selected")
    next_level(15)

    # 15. builtin-color-match: wrong pair, confirm shuffled ids/order stable, retry.
    level(15)
    before_order = p.locator(".match-col").nth(1).locator("button.match-item").evaluate_all(
        "els => els.map(e => [e.dataset.answerId, e.innerText.trim()])"
    )
    match_click(0, "Red")
    match_click(1, "Blue")
    assert_wrong_retry("INCORRECT")
    after_order = p.locator(".match-col").nth(1).locator("button.match-item").evaluate_all(
        "els => els.map(e => [e.dataset.answerId, e.innerText.trim()])"
    )
    assert before_order == after_order, (before_order, after_order)
    for colour in ("Red", "Blue", "Green", "Yellow", "Orange"):
        match_click(0, colour)
        match_click(1, colour)
    terminal("CORRECT")
    mark("builtin-color-match", "wrong -> shuffled ids stable -> retry correct")
    next_level(16)

    # 16. builtin-color-picture: identify-picture wrong then correct.
    level(16)
    choose_index(1)  # Banana
    assert_wrong_retry()
    choose_index(0)  # Apple
    terminal("CORRECT")
    mark("builtin-color-picture", "wrong -> retry -> correct")
    next_level(17)

    # 17. builtin-color-fill-heart: color-shape requires Done, pending review.
    level(17)
    p.locator(".color-swatch").nth(0).click()
    p.wait_for_timeout(300)
    assert p.locator(".level-feedback").count() == 0, "color-shape auto-completed on click"
    p.get_by_role("button", name=re.compile(r"I.m done")).click()
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-color-fill-heart", "no auto-complete, pending review on Done")
    next_level(18)

    # 18. builtin-pic-match
    level(18)
    for name in ("Apple", "Ball", "Cat"):
        match_click(0, name)
        match_click(1, name)
    terminal("CORRECT")
    mark("builtin-pic-match", "all matched")
    next_level(19)

    # 19. builtin-pic-identify: wrong then correct; verify auto-advance after feedback.
    level(19)
    choose_index(1)
    assert_wrong_retry()
    choose_index(0)
    terminal("CORRECT")
    assert p.locator('.mv-progress[aria-valuenow="19"]').count() == 1, "advanced before feedback"
    level(20)  # auto-advance without clicking Next
    mark("builtin-pic-identify", "wrong -> retry -> correct + auto-advance")
    # already at level 20; no next_level call

    # 20. builtin-num-recognize: wrong then correct (callback-based).
    level(20)
    choose_index(0)  # 1
    assert_wrong_retry()
    choose_index(2)  # 3
    terminal("CORRECT")
    mark("builtin-num-recognize", "wrong -> retry -> correct")
    next_level(21)

    # 21. builtin-num-count: two wrong attempts (support line) then correct.
    level(21)
    choose_index(0)  # 2
    first = assert_wrong_retry()
    assert "നമുക്ക് ഒരുമിച്ച് ചെയ്യാം" not in first.inner_text()
    wait_attempt_count(qs[20]["id"], 1)
    choose_index(1)  # 3
    second = inline_status("INCORRECT")
    assert "നമുക്ക് ഒരുമിച്ച് ചെയ്യാം" in second.inner_text(), second.inner_text()
    wait_attempt_count(qs[20]["id"], 2)
    choose_index(2)  # 4
    terminal("CORRECT")
    mark("builtin-num-count", "two wrongs persisted, support shown, retry correct")
    next_level(22)

    # 22. builtin-num-order: wrong order then clear and correct order.
    level(22)
    for lbl in ("3", "1", "4", "2"):
        tap_order(lbl)
    assert_wrong_retry("INCORRECT")
    clear_order()
    for lbl in ("1", "2", "3", "4"):
        tap_order(lbl)
    terminal("CORRECT")
    mark("builtin-num-order", "wrong order -> clear -> correct")
    next_level(23)

    # 23. builtin-alpha-recognize: wrong, then rapid double-click correct.
    level(23)
    choose_index(1)  # B
    assert_wrong_retry()
    wait_attempt_count(qs[22]["id"], 1)
    # dispatch two click events in the same tick to test the double-submit guard
    p.evaluate(
        """() => {
      const btn = document.querySelectorAll('.choice-grid .choice-btn')[0]
      btn.click(); btn.click()
    }"""
    )
    terminal("CORRECT")
    mark("builtin-alpha-recognize", "wrong -> retry; rapid double click recorded once")
    next_level(24)

    # 24. builtin-alpha-match-case
    level(24)
    for left, right in (("A", "a"), ("B", "b"), ("C", "c")):
        match_click(0, left)
        match_click(1, right)
    terminal("CORRECT")
    mark("builtin-alpha-match-case", "all matched")
    next_level(25)

    # 25. builtin-alpha-order
    level(25)
    for lbl in ("A", "B", "C", "D"):
        tap_order(lbl)
    terminal("CORRECT")
    mark("builtin-alpha-order", "correct")
    next_level(26)

    # 26. builtin-word-type: wrong then correct.
    level(26)
    type_input("bat")
    p.locator(".type-input").press("Enter")
    assert_wrong_retry()
    type_input("cat")
    p.locator(".type-input").press("Enter")
    terminal("CORRECT")
    mark("builtin-word-type", "wrong -> retry -> correct")
    next_level(27)

    # 27. builtin-draw-free: draw a stroke then Done.
    level(27)
    canvas = p.locator("canvas.draw-canvas")
    box = canvas.bounding_box()
    p.mouse.move(box["x"] + 40, box["y"] + 40)
    p.mouse.down()
    p.mouse.move(box["x"] + 140, box["y"] + 100, steps=6)
    p.mouse.up()
    p.get_by_role("button", name=re.compile(r"I.m done")).click()
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-draw-free", "drawing pending review")
    next_level(28)

    # 28. builtin-draw-color-shape
    level(28)
    p.locator(".color-swatch").nth(1).click()
    p.wait_for_timeout(250)
    assert p.locator(".level-feedback").count() == 0, "color-shape auto-completed before Done"
    p.get_by_role("button", name=re.compile(r"I.m done")).click()
    terminal("PENDING_TEACHER_REVIEW")
    mark("builtin-draw-color-shape", "pending review on Done")
    next_level(29)

    # 29. custom multi-select (item config override): partial then correct.
    level(29)
    choice_grid().nth(1).click()  # 2
    p.get_by_role("button", name="Check answer", exact=True).click()
    partial = inline_status("PARTIALLY_CORRECT")
    assert "കുറച്ചുകൂടി" in partial.inner_text() or "getting it" in partial.inner_text(), partial.inner_text()
    assert p.locator(".level-feedback").count() == 0
    choice_grid().nth(3).click()  # 4
    p.get_by_role("button", name="Check answer", exact=True).click()
    terminal("CORRECT")
    mark("custom-multi-select", "PARTIALLY_CORRECT -> retry -> CORRECT")
    next_level(30)

    # 30. custom strict assessment: wrong answer is recorded honestly but
    # correctness feedback is withheld and no retry is offered.
    level(30)
    choose_index(0)  # 1 (wrong; correct is 3)
    fb = terminal("INCORRECT")
    text = fb.inner_text()
    assert "വളരെ നന്നായി" not in text and "ഒന്നുകൂടി" not in text, text
    assert "recorded" in text.lower() or "രേഖപ്പെടുത്തി" in text, text
    assert p.locator(".level-feedback-next").is_enabled()
    mark("custom-strict-assessment", "incorrect recorded, feedback withheld, no retry")
    p.locator(".level-feedback .level-feedback-next").click()
    p.wait_for_function("() => location.hash.includes('/student/complete/')", timeout=15000)
    mark("finish", "navigated to completion page")

    # Persistent attempt verification.
    expected = [
        [(None, "INVALID_CONFIGURATION")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(1, "CORRECT")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(1, "CORRECT")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT"), (0, "INCORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(1, "CORRECT")],
        [(1, "CORRECT")],
        [(0, "INCORRECT"), (1, "CORRECT")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(None, "PENDING_TEACHER_REVIEW")],
        [(0, "PARTIALLY_CORRECT"), (1, "CORRECT")],
        [(0, "INCORRECT")],
    ]
    persisted = p.evaluate(
        """async (qs) => {
      const out = []
      for (const q of qs) {
        const rows = await window.manovikas.attempts.list(q.id)
        out.push({
          id: q.id,
          title: q.activity_title,
          rows: rows.map(r => ({ grade: r.is_correct, json: r.response_json || '' })),
        })
      }
      return out
    }""",
        qs,
    )
    for i, (item, exp) in enumerate(zip(persisted, expected), start=1):
        got = []
        for r in item["rows"]:
            try:
                parsed = p_json = __import__("json").loads(r["json"]) if r["json"] else {}
            except Exception:
                parsed = {}
            got.append((r["grade"], parsed.get("answer_status")))
        assert got == exp, f"question {i} {item['title']}: expected {exp}, got {got}"

    # Attempt histories in response_json must preserve earlier statuses.
    num_count = persisted[20]["rows"]
    assert len(num_count) == 3
    last = __import__("json").loads(num_count[2]["json"])
    assert [h["status"] for h in last.get("history", [])] == [
        "INCORRECT",
        "INCORRECT",
        "CORRECT",
    ], last.get("history")
    assert [h["attempt_number"] for h in last.get("history", [])] == [1, 2, 3]

    # Rapid double-click must not have created a duplicate correct attempt.
    rapid = persisted[22]["rows"]
    assert [r["grade"] for r in rapid] == [0, 1], rapid

    # Assessment report should still show every question and attempt.
    report_data = p.evaluate("id => window.manovikas.assessments.getReport(id)", aid)
    assert report_data and len(report_data["questions"]) == 30
    assert sum(len(q["attempts"]) for q in report_data["questions"]) == sum(len(e) for e in expected)
    assert not errors, errors

    print(f"PASS activity quality ({len(report)} steps, {len(persisted)} questions)")
    b.close()
