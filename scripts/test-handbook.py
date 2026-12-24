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
 paths=["0101","012","0000","0123","010","012","012","012","0120","2110","0101010101","010","000","0123","000","20","012","012","0101","302103","0120","0123","0121","10","012","0120","102"]
 def play(path):
  for digit in path:
   if p.locator('[data-reveal]').count():click('[data-reveal]')
   click('[data-play="'+digit+'"]')
  click('[data-play-finish]')
 count=0
 for i,(key,v) in enumerate(content.items()):
  click('[data-lesson='+key+']')
  if i==0:
   p.locator('.learn-home select').select_option('PRACTICE')
   p.get_by_text('I reviewed',exact=False).locator('input').check()
   p.get_by_text('Start lesson',exact=True).click()
  else:p.get_by_text('Preview lesson',exact=True).click()
  p.locator('[data-game]').wait_for()
  if i==0:
   click('[data-play="1"]')
   p.get_by_text('ഇടവേള',exact=True).first.click()
   p.locator('.play-board').wait_for(state='hidden')
   p.get_by_text('തുടരാം',exact=True).first.click()
   click('[data-play="0"]')
   click('[data-play="2"]')
   assert p.locator('[data-guide=true]').count()==1
   assert p.locator('.p-track span').count()==1
   click('[data-undo]')
  if i==18:assert p.locator('.p-model').text_content()=='★◆★◆'
  if i==9:
   beam=p.locator('.p-scale g')
   assert beam.get_attribute('transform').startswith('rotate(-10 ')
   click('[data-play="2"]')
   click('[data-play="2"]')
   assert beam.get_attribute('transform').startswith('rotate(0 ')
   click('[data-undo]');click('[data-undo]')
  if i in [0,8,9,18,24]:p.screenshot(path='../scene'+str(i)+'.png')
  play(paths[i])
  click('main button.primary')
  for j in [2,3]:
   expected=v[j].split('|')
   if i==0 and j==2:
    opt(expected[2]);click('[data-answer=retry] button')
   opt(expected[1]);click('[data-answer=correct] button')
  if len(v)==5:
   for w in v[4].split('|'):opt(w)
   click('[data-answer=correct] button')
  while p.locator('.observe').count():
   click('.observe button');count+=1
  click('main button.primary')
  p.locator('.lesson-player').wait_for(state='detached')
  if i==0:
   h=p.evaluate("window.manovikas.adaptive.getSessionHistory('PRACTICE')")
   assert h[0]['state']=='COMPLETED' and len(h[0]['resumeState']['entries'])==10,h
   p.locator('.learn-home select').select_option('')
  click('.learn-home .btn-ghost')
  print('Passed',key,count)
 assert count==103 and not errors,errors
 video=Path(tmp)/'sample.webm'
 subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=c=green:s=200x150:d=3','-c:v','libvpx',str(video)],check=True)
 click('[data-lesson=M01A02]')
 p.locator('.lesson-plan input[accept^=video]').set_input_files(video)
 p.locator('.lesson-plan input[type=number]').evaluate("e=>{e.closest('details').open=true}")
 p.locator('.lesson-plan input[type=number]').fill('1')
 p.get_by_text('Preview lesson',exact=True).click()
 play(paths[1])
 click('main button.primary')
 p.locator('video').wait_for()
 opt(content['M01A02'][2].split('|')[1]);click('[data-answer=correct] button')
 p.locator('video').wait_for()
 p.locator('.lesson-options').wait_for()
 print('PASS video checkpoint and continuation',errors)
 assert not errors
 b.close()
