from staff_test import staff,tab
"""Exercise every lesson against a disposable browser database. Requires Python Playwright."""
import json,os,re,subprocess,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
content={m[1]:re.findall(r"'([^']+)'",m[2]) for m in re.finditer(r"(M\d\dA\d\d)\s*:\s*\[([^\]]+)\]",Path('src/learning-engine/curriculum/practice.ts').read_text())}
assert len(content)==27
with sync_playwright() as s,tempfile.TemporaryDirectory() as tmp:
 b=s.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 p=b.new_page(viewport={'width':1350,'height':850})
 p.set_default_timeout(5500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('http://127.0.0.1:5189/')
 staff(p,'teacher')
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(500)
 p.evaluate("""async()=>{const m=window.manovikas;await m.auth.session();await m.students.create({id:'PRACTICE',name:'Sample'})}""")
 p.wait_for_timeout(600)
 p.reload();staff(p,'teacher')
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(500)
 p.evaluate("location.hash='#/'")
 p.get_by_role('button',name='Start Learning').click()
 p.locator('.lesson-grid').wait_for()
 p.screenshot(path='../lessons.png')
 assert p.locator('[data-lesson]').count()==27
 def click(sel):
  p.locator(sel).first.evaluate('b=>b.click()')
 def opt(answer):
  p.locator('.lesson-options').get_by_text(answer,exact=True).evaluate('b=>b.click()')
 p.evaluate("""()=>{
 window.rates=[];window.mediaRates=[]
 const post=Worker.prototype.postMessage
 Worker.prototype.postMessage=function(v,...rest){if(v.enginePitch)rates.push(v.rate);return post.call(this,v,...rest)}
 Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'ml-IN',localService:true}],speak:u=>rates.push(u.rate),cancel:()=>{}}})
 window.SpeechSynthesisUtterance=class {constructor(t){this.text=t}}
 const play=HTMLMediaElement.prototype.play
 HTMLMediaElement.prototype.play=function(...a){if(this.tagName==='AUDIO')mediaRates.push(this.playbackRate);return play.apply(this,a)}
 }""")
 click('[data-lesson=M01A01]')
 p.locator('.learn-home select').select_option('PRACTICE')
 for run in range(2):
  if run==0:p.get_by_text('I reviewed',exact=False).locator('input').check()
  p.get_by_text('Start lesson',exact=True).click()
  click('[data-skip]')
  click('main button.primary')
  click('.lesson-player footer button')
  click('.lesson-player footer button')
  assert .75 in p.evaluate('rates') or any(r<0.9 for r in p.evaluate('mediaRates'))
  assert p.locator('.lesson-options button').count()==3
  opt('🐄');click('[data-answer=retry] button')
  assert p.locator('.lesson-options button').count()==2
  opt('🐓');click('[data-answer=retry] button')
  p.locator('.lesson-clue').wait_for()
  opt('🐈');click('[data-answer=correct] button')
  opt('🧵 നൂൽ');click('[data-answer=retry] button')
  opt('🥛 പാൽ');click('[data-answer=correct] button')
  for w in content['M01A01'][4].split('|'):opt(w)
  click('[data-answer=correct] button')
  while p.locator('.observe').count():click('.observe button')
  click('main button.primary')
  p.locator('.lesson-player').wait_for(state='detached')
  p.locator('[data-support-history]').wait_for()
  results=p.evaluate("""async()=>{const a=window.manovikas.adaptive;const sessions=await a.getSessionHistory('PRACTICE');const ds=await a.listDecisions(sessions[0].id);return Promise.all(ds.map(async d=>[d.ruleId,(await a.listDecisionOutcomes(d.decisionId)).length]))}""")
  print(results)
  assert len(results)==4 and all(n==1 for _,n in results)
  if run==0:assert not p.locator('[data-apply-support]').count()
 p.locator('[data-apply-support]').click()
 for text in ['Start with two choices','Start with slower narration']:
  assert p.get_by_label(text).is_checked()
 p.locator('.learn-home select').select_option('')
 p.locator('[data-support-history]').wait_for(state='detached')
 assert not p.get_by_label('Start with two choices').is_checked()
 p.get_by_label('Adapt retries and replays').uncheck()
 p.get_by_text('Preview lesson',exact=True).click()
 click('[data-skip]')
 click('main button.primary')
 opt('🐄');click('[data-answer=retry] button')
 assert p.locator('.lesson-options button').count()==3
 assert not errors,errors
 print('PASS two sessions, replay speed, retry, hint, outcomes, teacher approval, reset, override')
 b.close()
