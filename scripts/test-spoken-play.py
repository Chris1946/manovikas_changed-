"""Verify audible playback and visible ordering in an isolated browser with no OS voices."""
from staff_test import staff
from playwright.sync_api import sync_playwright
import json, os

lines = json.load(open('src/lib/lessonLines.json'))
clip = {v['original']: k for k, v in lines.items()}

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ['CHROMIUM'])
    p = b.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(30000)
    p.goto('http://127.0.0.1:5189/')
    staff(p)
    p.evaluate("""()=>{
    window.sent=[];window.sounds=[];window.played=[];window.ended=[];
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){}}});
    const post=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(v,...rest){
      if(v.enginePitch)sent.push(v.text);
      return post.call(this,v,...rest)
    };
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      const el=this;
      const name=()=>{const m=el.src.match(/\\/([^/]+\\.mp3)(?:$|\\?)/);return m?m[1]:el.src};
      el.addEventListener('playing',()=>{sounds.push(el);played.push(name())},{once:true});
      el.addEventListener('ended',()=>{ended.push(name())},{once:true});
      return play.apply(this,args)
    };
    location.hash='/learn?activity=M01A01'
    }""")
    def reset():
        p.evaluate('()=>{window.played=[];window.ended=[];window.sent=[];window.sounds=[]}')
    def wait_clips(keys):
        ids = [clip[k] + '.mp3' for k in keys]
        p.wait_for_function(
            'ids=>ids.length===0 || ids.every((id,i)=>window.played[i]===id)',
            arg=ids, timeout=30000)
        assert p.evaluate('sent.length') == 0, p.evaluate('sent')
    def wait_only(keys):
        ids = [clip[k] + '.mp3' for k in keys]
        p.wait_for_function(
            'ids=>ids.length===0 || (ids.every((id,i)=>window.played[i]===id) && ids.every(id=>window.ended.includes(id)))',
            arg=ids, timeout=30000)
        p.wait_for_timeout(200)
        assert p.evaluate('sent.length') == 0, p.evaluate('sent')
        assert p.evaluate('played') == ids, p.evaluate('played')
    def wait_fallback(fragment):
        p.wait_for_function(
            's=>sent.length && sent.at(-1).includes(s) && sounds.length && !sounds.at(-1).paused',
            arg=fragment)
        assert p.evaluate('sounds.filter(s=>!s.paused).length') == 1
    def click(css):
        p.locator(css).first.click()
    def option_labels():
        return p.locator('.lesson-options button').evaluate_all(
            "nodes=>nodes.map(n=>n.dataset.spoken)")

    p.get_by_text('Preview lesson', exact=True).click()
    wait_only(['മണിയൻ എങ്ങോട്ട് പോകട്ടെ', 'പൂച്ച', 'തിരഞ്ഞെടുക്കാം',
               'മരച്ചുവട്ടിലേക്ക്', 'പൂന്തോട്ടത്തിലേക്ക്'])
    assert not any(x.startswith('chapter-') for x in p.evaluate('played'))
    reset()
    click('[data-story-replay]')
    p.wait_for_function("window.played.includes('chapter-M01A01.mp3')")
    reset()
    click('[data-skip]')
    wait_only(['മണിയൻ ഒരു പൂച്ചയാണ്', 'വഴിയിൽ അവൻ ഒരു പശുവിനെ കണ്ടു', 'പൂച്ച'])
    reset()
    click('main button.primary')
    q1 = 'പൂച്ച ഏതാണ്'
    labels = option_labels()
    wait_only([q1, 'തിരഞ്ഞെടുക്കാം'] + labels)
    assert set(labels) == {'പൂച്ച', 'പശു', 'കോഴി'}, labels
    reset()
    click('[data-spoken="പശു"]')
    wait_only(['ഒന്നുകൂടി ശ്രമിക്കാം', 'വീണ്ടും'])
    # A teacher can replay the question and choices after a wrong answer.
    assert p.locator('[data-replay-question]').is_enabled()
    assert p.locator('[data-replay-teacher]').is_enabled()
    reset()
    click('[data-replay-question]')
    wait_only([q1, 'തിരഞ്ഞെടുക്കാം'] + labels)
    reset()
    click('[data-answer=retry] button.primary')
    retry_labels = option_labels()
    wait_only([q1, 'തിരഞ്ഞെടുക്കാം'] + retry_labels)
    reset()
    p.get_by_text('സഹായം', exact=True).click()
    wait_only([q1, 'തിരഞ്ഞെടുക്കാം'] + retry_labels + ['സൂചന', 'പൂച്ച'])
    reset()
    click('[data-spoken="പൂച്ച"]')
    wait_only(['വളരെ നന്നായി', 'അടുത്തത്'])
    reset()
    click('[data-answer=correct] button.primary')
    q2 = 'പശു നമുക്ക് എന്തു തരുന്നു'
    q2_labels = option_labels()
    assert set(q2_labels) == {'പാൽ', 'നൂൽ', 'പുസ്തകം'}, q2_labels
    wait_clips([q2, 'തിരഞ്ഞെടുക്കാം'] + q2_labels)
    p.get_by_text('Mute', exact=True).click()
    p.wait_for_function('sounds.every(s=>s.paused)')
    reset()
    p.get_by_text('← Exit', exact=True).click()
    p.get_by_text('← All lessons', exact=True).click()
    reset()
    p.get_by_text('Everyday practice', exact=False).click()
    reset()
    p.get_by_text('Shopping', exact=False).click()
    wait_fallback('പഴം എടുക്കൂ')
    assert 'പഴം അഞ്ച് രൂപ' in p.evaluate('sent.at(-1)')
    reset()
    p.get_by_text('മടങ്ങാം', exact=False).first.click()
    reset()
    p.get_by_text('Free painting', exact=False).first.click()
    reset()
    wait_fallback('ബ്രഷ്')
    reset()
    click('[data-tool=fill]')
    wait_fallback('നിറയ്ക്കാം')
    reset()
    p.locator('.ink').nth(2).click()
    wait_fallback('ചുവപ്പ്')
    assert not errors, errors
    print('PASS ordered neural lesson speech, teacher replay, retries, clues, feedback, mute, everyday fallback, painting fallback')
    b.close()
