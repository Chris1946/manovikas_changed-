from staff_test import staff,tab
"""Run on an isolated browser database at port 5189 with Python Playwright."""
from playwright.sync_api import sync_playwright
import json, os,csv
with sync_playwright() as s:
 b=s.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 p=b.new_page(viewport={'width':1380,'height':940},accept_downloads=True)
 p.set_default_timeout(9000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('http://127.0.0.1:5189/')
 staff(p,'teacher')
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(500)
 p.evaluate("""async()=>{
 const m=window.manovikas,a=m.adaptive
 await m.auth.session()
 await m.students.create({id:'PRIVATE-ID',name:'Synthetic learner'})
 await m.students.create({id:'SECOND-ID',name:'Other learner'})
 for(let i=0;i<4;i++){
 const startedAt=new Date(Date.now()-86400000*(i+1)).toISOString()
 const entries=[{step:'Question 1',result:i%2?'Correct':'Retry',ms:4500,replays:0,supports:[]},
 ...(i%2?[]:[{step:'Question 1',result:'Correct',ms:3100,choices:2,supports:['two'],replays:2}]),
 {step:'Question 2',result:'Correct',ms:6500,replays:0,supports:[]},
 {step:'M01A01-O01',result:i?'Independent':'With support'},{step:'Interactive',result:'Practised'}]
 await a.saveSession({id:'ORIGINAL-'+i,studentId:'PRIVATE-ID',mode:'HANDBOOK_PRACTICE',state:'COMPLETED',startedAt,endedAt:startedAt,activityIds:['M01A01'],config:{name:'Sensitive'},resumeState:{version:2,entries}})
 }
 }""")
 p.wait_for_timeout(500)
 p.reload();staff(p,'teacher')
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(600)
 p.evaluate("location.hash='#/'")
 p.get_by_role('link',name='Progress').click()
 student=p.locator('.insights header select')
 student.select_option('PRIVATE-ID')
 p.get_by_text('6 / 8',exact=True).wait_for()
 p.screenshot(path='../insights.png',full_page=True)
 p.get_by_label('Module',exact=True).select_option('2')
 p.get_by_text('No completed practice',exact=False).wait_for()
 p.get_by_label('Module',exact=True).select_option('0')
 def button(text):return p.get_by_role('button',name=text,exact=True)
 button('Skills').click()
 assert p.locator('.ins-row b').first.inner_text()=='With support'
 button('Assessments').click()
 p.get_by_text('No completed assessments',exact=False).wait_for()
 assert not button('Research').count()
 student.select_option('SECOND-ID')
 p.get_by_text('No completed practice',exact=False).wait_for()
 assert not p.locator('.ins-bar').count()
 staff(p,'admin')
 tab(p,'Research')
 p.get_by_label('Research participant').select_option('PRIVATE-ID')
 p.get_by_text('No active permission',exact=True).wait_for()
 assert not button('Download JSON').count()
 p.get_by_role('checkbox').check()
 button('Record permission').click()
 p.get_by_text('Active permission',exact=True).wait_for()
 for fmt in ['JSON','CSV']:
  p.get_by_role('checkbox').check()
  p.get_by_label('Admin password').fill('synthetic-admin')
  with p.expect_download() as dl:button('Download '+fmt).click()
  data=dl.value.path().read_text()
  assert not any(secret in data for secret in ['PRIVATE-ID','Synthetic learner','Sensitive','ORIGINAL','manovikas_teacher','SECOND-ID'])
  if fmt=='JSON':
   rows=json.loads(data)['rows']
   assert len(rows)==4
  else:
   parsed=list(csv.DictReader(data.splitlines()))
   assert len(parsed)==4 and parsed[0]['participant']!=rows[0]['participant']
 button('Withdraw permission').click()
 p.get_by_text('No active permission',exact=True).wait_for()
 assert not p.evaluate("window.manovikas.adaptive.hasResearchConsent('PRIVATE-ID')")
 assert not errors,errors
 print('PASS practice, filters, skills, assessments, research permission, JSON, CSV, withdrawal and profile switching')
 b.close()
