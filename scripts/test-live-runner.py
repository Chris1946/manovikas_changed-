from staff_test import staff,tab
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as s:
    b = s.chromium.launch(executable_path=os.getenv("CHROMIUM"))

    # ------------------------------------------------------------------
    # Scenario 1: Task 8 live runner (unchanged behaviour, current labels)
    # ------------------------------------------------------------------
    p = b.new_page(viewport={'width': 1280, 'height': 900})
    p.set_default_timeout(6500)
    errors = []

    def error(e):
        errors.append(str(e))
        print(str(e)[:250])

    p.on('pageerror', error)
    p.on('console', lambda m: error(m.text) if m.type == 'error' else None)
    p.goto('http://127.0.0.1:5189/')
    staff(p,'teacher')
    p.wait_for_function('!!window.manovikas')
    p.wait_for_timeout(400)
    a = p.evaluate("""async()=>{let m=window.manovikas;const t=await m.auth.session()
 const s=await m.students.create({name:'Sample',id:'TEST8'})
 const set=await m.questionSets.create({name:'test8',items:Array.from({length:5},()=>({activity_id:'builtin-num-recognize'}))})
 const a=await m.assessments.create({student_id:s.id,question_set_id:set.id})
 await m.adaptive.saveLearningProfile({studentId:s.id,teacherVerified:true,instructionLanguage:'ml',preferences:{profile4B:{largeTargets:'yes',visualDemonstration:'yes',narrationLanguage:'ml'}}})
 return a.id}""")
    p.wait_for_timeout(500)
    p.reload();staff(p,'teacher')
    p.wait_for_function("!!window.manovikas")
    p.wait_for_timeout(750)
    p.evaluate("id=>location.hash='/student/run/'+id", a)
    p.wait_for_timeout(1350)
    print(p.locator('body').inner_text()[:300])

    btn = lambda x: p.get_by_role('button', name=x, exact=True)
    click = lambda x: btn(x).click()
    tools = lambda: click('Teacher tools')
    replay_btn = lambda: p.get_by_role('button', name='വീണ്ടും കേൾക്കാം', exact=True)

    tools()
    print(p.locator('aside').inner_text()[:420])
    assert p.locator('[data-size=LARGE]').count()
    click('Mute session audio')
    assert replay_btn().is_disabled()
    click('Restore session audio')
    replay_btn().click()
    click('Pause activity')
    assert replay_btn().is_disabled()
    click('Resume')
    click('Approve')
    p.locator('.access-example').wait_for()
    click('✕')
    q = p.evaluate('id=>window.manovikas.assessments.getQuestions(id)', a)
    print(q[0]['config'])
    print(p.locator('.choice-btn').all_text_contents())

    def level(n):
        p.locator(f'.mv-progress[aria-valuenow="{n}"]').wait_for()

    def choose(n):
        p.locator('.choice-btn').nth(n - 1).click()

    choose(3)
    click('ഇടവേള')
    p.wait_for_timeout(1400)
    assert not p.locator('.celebration-overlay').count()
    click('തുടരാം')
    level(2)
    tools()
    assert btn('Approve').count() == 1
    p.get_by_role('textbox', name='Reason for change').fill('Synthetic test')
    p.locator('aside select').first.select_option(label='Hide timer')
    click('Override')
    p.get_by_text('Teacher decision saved', exact=False).wait_for()
    assert not p.locator('.mv-time').count()

    click('Skip to next level')
    level(3)
    tools()
    assert btn('Approve').count() == 0
    click('Skip to next level')
    level(4)
    tools()
    click('Reject')
    p.get_by_text('Teacher decision saved', exact=False).wait_for()
    click('✕')
    choose(1)
    p.locator('[data-result=retry]').wait_for()
    p.wait_for_timeout(3100)
    level(4)
    assert not p.locator('[data-result=correct]').count()
    p.locator('[data-result=retry] button').click()
    choose(3)
    p.locator('[data-result=correct]').wait_for()
    level(5)
    assert p.evaluate("async id => (await window.manovikas.attempts.list(id)).map(x=>x.is_correct)",q[3]['id']) == [0,1]
    tools()
    click('Stop and exit')
    p.wait_for_timeout(600)
    outcome = p.evaluate("""async qs=>{
 const api=window.manovikas.adaptive
 const run=(await api.getSessionHistory('TEST8',10))[0]
 const ds=await api.listDecisions(run.id)
 return {status:run.state,decisions:ds.map(d=>d.ruleId),reviews:ds.filter(d=>d.ruleId==='TEACHER').map(d=>[d.evidence.kind,d.evidence.teacher_id,d.reason]),
 grades:await Promise.all(qs.slice(0,4).map(async q=>(await window.manovikas.attempts.list(q.id))[0].is_correct)),
 events:(await api.listInteractionEvents(run.id)).map(e=>e.eventType),
 stimuli:(await api.listStimulusEvents(run.id)).filter(x=>x.content.field==='presentation').map(x=>x.content.newValue)}
 }""", q)
    print(outcome['status'], outcome['reviews'], outcome['grades'], len(outcome['stimuli']))
    assert outcome['status'] == 'CANCELLED'
    assert sorted(r[0] for r in outcome['reviews'] if r[1]) == ['APPROVED', 'OVERRIDE', 'REJECTED']
    assert outcome['grades'] == [1, None, None, 0]
    assert 'ASSISTANCE_REQUESTED' in outcome['events']
    assert len(outcome['stimuli']) >= 5
    assert outcome['decisions'].count('PROFILE') == 6
    assert not errors
    p.close()
    print('PASS live runner')

    # ------------------------------------------------------------------
    # Scenario 2: Task 8A optional automatic Malayalam replay
    #
    # The browser speech boundary is stubbed only for this isolated context
    # so confirmation/voice selection are deterministic on any machine. A
    # 30000 ms timer is shortened to 900 ms only for this context; the
    # shipped waiting period remains the existing 30 s inactivity threshold.
    # ------------------------------------------------------------------
    c = b.new_context(viewport={'width': 1280, 'height': 900})
    c.add_init_script("""(() => {
      const nativeSetTimeout = window.setTimeout.bind(window);
      const nativeClearTimeout = window.clearTimeout.bind(window);
      window.setTimeout = function (fn, ms, ...args) {
        return nativeSetTimeout(fn, ms === 30000 ? 900 : ms, ...args);
      };
      const voices = [
        { lang: 'ml-IN', name: 'Synthetic Malayalam', default: true, localService: true, voiceURI: 'synthetic-ml' },
        { lang: 'en-IN', name: 'Synthetic English', default: false, localService: true, voiceURI: 'synthetic-en' },
      ];
      let active = null;
      let timer = null;
      window.__spoken = [];
      window.__audioUrls = [];
      window.Audio = class {
        constructor(url) {
          this.src = url; this.volume = 1; this.playbackRate = 1; this.preload = '';
          window.__audioUrls.push(String(url));
        }
        play() { return Promise.reject(new Error('synthetic clip playback disabled')); }
        pause() {}
      };
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text; this.lang = ''; this.rate = 1; this.pitch = 1;
          this.volume = 1; this.voice = null; this.onend = null; this.onerror = null;
        }
      };
      const synth = {
        getVoices: () => voices,
        speak(utterance) {
          window.__spoken.push({ text: utterance.text, lang: utterance.lang, voiceLang: utterance.voice && utterance.voice.lang });
          active = utterance;
          utterance.onstart?.();
          if (timer) nativeClearTimeout(timer);
          timer = nativeSetTimeout(() => {
            timer = null;
            if (active === utterance) {
              active = null;
              if (typeof utterance.onend === 'function') utterance.onend();
            }
          }, 120);
        },
        cancel() {
          if (timer) { nativeClearTimeout(timer); timer = null; }
          active = null;
        },
        pause() {}, resume() {},
        get speaking() { return !!active; },
        get pending() { return false; },
        get paused() { return false; },
        onvoiceschanged: null,
      };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    })();""")
    p2 = c.new_page()
    p2.set_default_timeout(6500)
    errors2 = []

    def error2(e):
        errors2.append(str(e))
        print(str(e)[:250])

    p2.on('pageerror', error2)
    p2.on('console', lambda m: error2(m.text) if m.type == 'error' else None)
    p2.goto('http://127.0.0.1:5189/')
    staff(p2,'teacher')
    p2.wait_for_function('!!window.manovikas')
    p2.wait_for_timeout(400)
    a2 = p2.evaluate("""async()=>{let m=window.manovikas;const t=await m.auth.session()
 const s=await m.students.create({name:'Replay Sample',id:'TEST8A'})
 const set=await m.questionSets.create({name:'test8a',items:Array.from({length:2},()=>({activity_id:'builtin-num-recognize'}))})
 const a=await m.assessments.create({student_id:s.id,question_set_id:set.id})
 await m.adaptive.saveLearningProfile({studentId:s.id,teacherVerified:true,instructionLanguage:'ml',preferences:{profile4B:{largeTargets:'yes',repeatInstructions:'yes',narrationLanguage:'ml'}}})
 return a.id}""")
    p2.wait_for_timeout(500)
    p2.reload();staff(p2,'teacher')
    p2.wait_for_function("!!window.manovikas")
    p2.wait_for_timeout(750)
    p2.evaluate("id=>location.hash='/student/run/'+id", a2)
    p2.wait_for_timeout(1350)

    btn2 = lambda x: p2.get_by_role('button', name=x, exact=True)
    click2 = lambda x: btn2(x).click()
    tool2 = lambda: click2('Teacher tools')
    replay2 = lambda: p2.get_by_role('button', name='വീണ്ടും കേൾക്കാം', exact=True)
    stop2 = lambda: p2.locator('button[aria-label="നിർത്തുക"]')
    switch2 = lambda: p2.get_by_role('switch')

    def level2(n):
        p2.locator(f'.mv-progress[aria-valuenow="{n}"]').wait_for()

    # Original instruction completes and, while opt-in is still off, no
    # automatic replay or stop control appears.
    level2(1)
    p2.wait_for_timeout(1400)
    assert p2.evaluate('window.__spoken.length') == 1
    assert stop2().count() == 0

    # Teacher-only opt-in starts Off and turns On inside Teacher tools.
    tool2()
    assert switch2().get_attribute('aria-checked') == 'false'
    assert 'Automatic Malayalam replay (this session): Off' in switch2().inner_text()
    click2('✕')
    p2.wait_for_timeout(1400)
    assert p2.evaluate('window.__spoken.length') == 1
    assert stop2().count() == 0

    tool2()
    switch2().click()
    assert switch2().get_attribute('aria-checked') == 'true'
    assert 'Automatic Malayalam replay (this session): On' in switch2().inner_text()
    # Closing the drawer starts a fresh full wait for the untouched trial.
    click2('✕')
    stop2().wait_for(state='visible')
    # Opening Teacher tools cancels that pending wait; closing again without
    # touching the activity starts another fresh full wait.
    tool2()
    p2.wait_for_timeout(250)
    assert stop2().count() == 0
    click2('✕')
    stop2().wait_for(state='visible')
    before_auto = p2.evaluate('window.__spoken.length')
    p2.wait_for_function('window.__spoken.length > ' + str(before_auto))
    stop2().wait_for(state='detached')
    p2.wait_for_timeout(400)
    spoken_after_auto = p2.evaluate('window.__spoken')
    assert len(spoken_after_auto) == before_auto + 1
    assert spoken_after_auto[-1]['voiceLang'] == 'ml-IN'
    assert spoken_after_auto[-1]['lang'] == 'ml-IN'
    assert not spoken_after_auto[-1]['text'].isascii()

    # Manual replay remains available and is logged as assistance. Once used,
    # it never rearms automatic replay for the same trial.
    before_manual = p2.evaluate('window.__spoken.length')
    replay2().click()
    p2.wait_for_function('window.__spoken.length > ' + str(before_manual))
    p2.wait_for_timeout(1300)
    assert p2.evaluate('window.__spoken.length') == before_manual + 1
    assert stop2().count() == 0
    assert replay2().is_enabled()

    # Completing the level moves to a fresh trial. Session opt-in remains On,
    # so a new pending wait appears; the large accessible stop control cancels
    # it, resets the session opt-in and never rearms this trial.
    p2.locator('.choice-btn').nth(2).click()
    level2(2)
    stop2().wait_for(state='visible')
    stop2().click()
    stop2().wait_for(state='detached')
    p2.wait_for_timeout(1300)
    assert stop2().count() == 0
    tool2()
    assert switch2().get_attribute('aria-checked') == 'false'
    assert 'Automatic Malayalam replay (this session): Off' in switch2().inner_text()
    assert stop2().count() == 0

    click2('Stop and exit')
    p2.wait_for_timeout(600)
    outcome2 = p2.evaluate("""async()=>{
 const api=window.manovikas.adaptive
 const run=(await api.getSessionHistory('TEST8A',10))[0]
 const ints=await api.listInteractionEvents(run.id)
 const stims=await api.listStimulusEvents(run.id)
 return {
   status:run.state,
   assistance:ints.filter(e=>e.eventType==='ASSISTANCE_REQUESTED').length,
   auto:stims.filter(s=>s.stimulusType==='AUDIO' && s.content.source==='AUTO_REPLAY').map(s=>({lang:s.language, asset:s.content.audioAssetId, category:s.content.audioCategory, interrupted:s.content.interrupted, source:s.content.source})),
   audio:stims.filter(s=>s.stimulusType==='AUDIO').map(s=>({asset:s.content.audioAssetId, source:s.content.source, interrupted:s.content.interrupted, lang:s.language})),
   spoken:window.__spoken
 }
 }""")
    print('8A', outcome2['status'], outcome2['assistance'], outcome2['auto'], len(outcome2['spoken']))
    assert outcome2['status'] == 'CANCELLED'
    assert outcome2['assistance'] == 1
    assert len(outcome2['auto']) == 1
    auto = outcome2['auto'][0]
    assert auto['lang'] == 'ml'
    assert auto['asset'] == 'instruction-replay-ml'
    assert auto['category'] == 'INSTRUCTION'
    assert auto['interrupted'] is False
    assert auto['source'] == 'AUTO_REPLAY'
    # Manual replay remains an ordinary instruction narration (not AUTO_REPLAY).
    assert any(x['asset'] == 'instruction-ml' and x['source'] is None for x in outcome2['audio'])
    # No English text was ever sent through the Malayalam voice in this run.
    assert all(x['voiceLang'] == 'ml-IN' for x in outcome2['spoken'])
    assert all(not x['lang'].lower().startswith('en') for x in outcome2['spoken'])
    assert not errors2
    c.close()
    print('PASS Task 8A automatic replay')

    # ------------------------------------------------------------------
    # Scenario 3: Focus redesign and bundled Meera/Arjun voice integration
    #
    # Clip playback is stubbed in an isolated context so playback URL, rate,
    # cancellation and completed-clip confirmation are deterministic. System
    # speech is stubbed only to detect accidental duplicate/fallback speech.
    # ------------------------------------------------------------------
    c3 = b.new_context(viewport={'width': 1280, 'height': 900})
    c3.add_init_script("""(() => {
      const nativeSetTimeout = window.setTimeout.bind(window);
      const nativeClearTimeout = window.clearTimeout.bind(window);
      window.__clips = [];
      window.__clipMode = 'end';
      window.__activeClips = 0;
      window.__speech = [];
      class FakeAudio {
        constructor(url) {
          this.src = url;
          this.volume = 1;
          this.playbackRate = 1;
          this.preload = '';
          this.preservesPitch = true;
          this.paused = false;
          this.onended = null;
          this.onerror = null;
          this._timer = null;
        }
        play() {
          this.paused = false;
          window.__activeClips++;
          window.__clips.push({ src: String(this.src), rate: this.playbackRate, volume: this.volume });
          const self = this;
          if (window.__clipMode === 'end') {
            return new Promise((resolve) => {
              self._timer = nativeSetTimeout(() => {
                if (self.paused) { resolve(); return; }
                window.__activeClips = Math.max(0, window.__activeClips - 1);
                if (typeof self.onended === 'function') self.onended();
                resolve();
              }, 90);
            });
          }
          if (window.__clipMode === 'fail') {
            return Promise.reject(new Error('synthetic clip failure'));
          }
          return new Promise(() => {});
        }
        pause() {
          if (this.paused) return;
          this.paused = true;
          if (this._timer) nativeClearTimeout(this._timer);
          window.__activeClips = Math.max(0, window.__activeClips - 1);
        }
      }
      window.Audio = FakeAudio;
      class FakeUtterance {
        constructor(text) {
          this.text = text; this.lang = ''; this.rate = 1; this.pitch = 1;
          this.volume = 1; this.voice = null; this.onend = null; this.onerror = null;
        }
      }
      window.SpeechSynthesisUtterance = FakeUtterance;
      const synth = {
        getVoices: () => [
          { lang: 'ml-IN', name: 'Synthetic Malayalam', default: true, localService: true, voiceURI: 'synthetic-ml' },
          { lang: 'en-IN', name: 'Synthetic English', default: false, localService: true, voiceURI: 'synthetic-en' },
        ],
        speak(u) {
          window.__speech.push({ text: u.text, lang: u.lang });
          u.onstart?.();
          nativeSetTimeout(() => { if (typeof u.onend === 'function') u.onend(); }, 30);
        },
        cancel() {},
        onvoiceschanged: null,
      };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    })();""")
    p3 = c3.new_page()
    p3.set_default_timeout(6500)
    errors3 = []
    external3 = []

    def error3(e):
        errors3.append(str(e))
        print(str(e)[:250])

    p3.on('pageerror', error3)
    def request3(request):
        url = request.url
        if not (
            url.startswith('http://127.0.0.1:5189/')
            or url.startswith('ws://127.0.0.1:5189/')
            or url.startswith('data:')
            or url.startswith('blob:')
        ):
            external3.append(url)
    p3.on('request', request3)
    p3.on('console', lambda m: error3(m.text) if m.type == 'error' else None)
    p3.goto('http://127.0.0.1:5189/')
    staff(p3,'teacher')
    p3.wait_for_function('!!window.manovikas')
    p3.wait_for_timeout(400)
    fresh = p3.evaluate("""async()=>{const s=await window.manovikas.settings.get(); return {lang:s.language,music:s.musicEnabled,effects:s.soundEffects,narration:s.narrationLanguage}}""")
    print('fresh settings', fresh)
    assert fresh['lang'] == 'ml'
    assert fresh['music'] is False
    assert fresh['effects'] is False
    assert fresh['narration'] == 'ml'
    p3.evaluate("""async()=>{let m=window.manovikas;const t=await m.auth.session()}""")
    p3.reload();staff(p3,'teacher')
    p3.wait_for_function('!!window.manovikas')
    p3.wait_for_timeout(400)
    p3.evaluate("location.hash='/settings'")
    p3.locator('select[aria-label="Malayalam voice"]').wait_for()

    def set_range(label, value):
        p3.locator(f'input[aria-label="{label}"]').evaluate(
            """(el,v)=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; setter.call(el,String(v)); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));}""",
            value,
        )

    # Teacher preview with Arjun at 0.9x, then Meera at 1.1x.
    p3.locator('select[aria-label="Malayalam voice"]').select_option('arjun')
    set_range('Speaking pace', 0.9)
    p3.wait_for_timeout(250)
    p3.get_by_role('button', name='🔊 Test Malayalam', exact=True).click()
    p3.wait_for_function('window.__clips.length === 1')
    clip = p3.evaluate('window.__clips[0]')
    print('arjun preview', clip)
    assert clip['src'].endswith('/audio/arjun/phrase-6.mp3'), clip
    assert abs(clip['rate'] - 0.9) < 0.001, clip
    p3.wait_for_timeout(150)

    p3.locator('select[aria-label="Malayalam voice"]').select_option('meera')
    set_range('Speaking pace', 1.1)
    p3.wait_for_timeout(250)
    p3.get_by_role('button', name='🔊 Test Malayalam', exact=True).click()
    p3.wait_for_function('window.__clips.length === 2')
    clip2 = p3.evaluate('window.__clips[1]')
    print('meera preview', clip2)
    assert clip2['src'].endswith('/audio/meera/phrase-6.mp3'), clip2
    assert abs(clip2['rate'] - 1.1) < 0.001, clip2
    p3.wait_for_timeout(150)

    p3.locator('select[aria-label="Malayalam voice"]').select_option('arjun')
    set_range('Speaking pace', 0.9)
    p3.wait_for_timeout(250)
    a3 = p3.evaluate("""async()=>{let m=window.manovikas
 const s=await m.students.create({name:'Focus Sample',id:'FOCUS3'})
 const set=await m.questionSets.create({name:'focus3',items:Array.from({length:2},()=>({activity_id:'builtin-num-recognize'}))})
 const a=await m.assessments.create({student_id:s.id,question_set_id:set.id})
 await m.adaptive.saveLearningProfile({studentId:s.id,teacherVerified:true,instructionLanguage:'ml',preferences:{profile4B:{largeTargets:'yes',visualDemonstration:'yes',narrationLanguage:'ml'}}})
 return a.id}""")
    p3.wait_for_timeout(300)
    persisted = p3.evaluate("async()=>{const s=await window.manovikas.settings.get(); return {sp:s.mlSpeaker,r:s.mlRate}}")
    assert persisted == {'sp': 'arjun', 'r': 0.9}, persisted

    # Simplified welcome waits for Start instead of an automatic countdown.
    p3.evaluate("id=>location.hash='/student/welcome/'+id", a3)
    p3.get_by_text('നമുക്ക് തുടങ്ങാം?', exact=True).wait_for()
    p3.wait_for_timeout(650)
    assert '/student/welcome/' in p3.evaluate('location.hash')
    p3.get_by_role('button', name='തുടങ്ങാം', exact=True).click()
    p3.wait_for_function("() => location.hash.includes('/student/run/')")
    p3.locator('.mv-progress[aria-valuenow="1"]').wait_for()

    # Intro clip uses the selected offline pack and rate; no speech duplicate.
    p3.wait_for_function('window.__clips.length === 3')
    intro = p3.evaluate('window.__clips[2]')
    print('runner intro', intro)
    assert intro['src'].endswith('/audio/arjun/builtin-num-recognize.mp3'), intro
    assert abs(intro['rate'] - 0.9) < 0.001, intro
    p3.wait_for_timeout(300)
    assert p3.evaluate('window.__speech.length') == 0, p3.evaluate('window.__speech')

    btn3 = lambda x: p3.get_by_role('button', name=x, exact=True)
    click3 = lambda x: btn3(x).click()
    assert btn3('വീണ്ടും കേൾക്കാം').count() == 1
    btn3('വീണ്ടും കേൾക്കാം').click()
    p3.wait_for_function('window.__clips.length === 4')
    replay_clip = p3.evaluate('window.__clips[3]')
    assert replay_clip['src'].endswith('/audio/arjun/builtin-num-recognize.mp3'), replay_clip
    assert abs(replay_clip['rate'] - 0.9) < 0.001, replay_clip

    # Session mute applies to the voice pack and disables replay.
    click3('Mute session audio')
    assert btn3('വീണ്ടും കേൾക്കാം').is_disabled()
    click3('Restore session audio')
    assert btn3('വീണ്ടും കേൾക്കാം').is_enabled()

    # Pause cancels pending clip playback and prevents advancement.
    p3.wait_for_timeout(200)
    p3.evaluate("window.__clipMode = 'hang'")
    before_hang = p3.evaluate('window.__clips.length')
    btn3('വീണ്ടും കേൾക്കാം').click()
    p3.wait_for_function(f'window.__clips.length === {before_hang + 1}')
    p3.wait_for_timeout(120)
    assert p3.evaluate('window.__activeClips') >= 1
    click3('ഇടവേള')
    p3.wait_for_timeout(250)
    assert p3.evaluate('window.__activeClips') == 0, p3.evaluate('window.__activeClips')
    assert btn3('വീണ്ടും കേൾക്കാം').is_disabled()
    assert btn3('തുടരാം').is_visible()
    p3.evaluate("window.__clipMode = 'end'")
    click3('തുടരാം')
    p3.wait_for_timeout(200)
    assert btn3('വീണ്ടും കേൾക്കാം').is_enabled()

    # Teacher controls remain available in the redesigned drawer; skip works.
    click3('Teacher tools')
    p3.locator('aside.teacher-drawer').wait_for()
    assert btn3('Pause activity').count() == 1
    assert p3.get_by_role('switch').count() == 1
    click3('Skip to next level')
    p3.locator('.mv-progress[aria-valuenow="2"]').wait_for()
    p3.wait_for_timeout(900)

    # Switch to Meera at 1.1x and verify the runner uses that pack/speed too.
    p3.evaluate("location.hash='/settings'")
    p3.locator('select[aria-label="Malayalam voice"]').wait_for()
    p3.locator('select[aria-label="Malayalam voice"]').select_option('meera')
    p3.wait_for_timeout(150)
    set_range('Speaking pace', 1.1)
    p3.wait_for_timeout(250)
    before_meera = p3.evaluate('window.__clips.length')
    p3.evaluate("id=>location.hash='/student/run/'+id", a3)
    p3.locator('.mv-progress[aria-valuenow="2"]').wait_for()
    p3.wait_for_function(f'window.__clips.length > {before_meera}')
    meera_intro = p3.evaluate(f'window.__clips[{before_meera}]')
    print('meera runner intro', meera_intro)
    assert meera_intro['src'].endswith('/audio/meera/builtin-num-recognize.mp3'), meera_intro
    assert abs(meera_intro['rate'] - 1.1) < 0.001, meera_intro
    p3.wait_for_timeout(250)
    assert p3.evaluate('window.__speech.length') == 0, p3.evaluate('window.__speech')

    # Saved preferences survive a reload/restart; all requests stay local.
    p3.reload();staff(p3,'teacher')
    p3.wait_for_function('!!window.manovikas')
    p3.wait_for_timeout(400)
    saved = p3.evaluate("async()=>{const s=await window.manovikas.settings.get(); return {sp:s.mlSpeaker,r:s.mlRate}}")
    assert saved == {'sp': 'meera', 'r': 1.1}, saved
    assert not external3, external3
    assert not errors3
    c3.close()
    print('PASS focus voice integration')
    b.close()
