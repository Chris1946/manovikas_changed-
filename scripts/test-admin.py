from staff_test import staff,tab
from playwright.sync_api import sync_playwright
import os,json
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 p=b.new_page(viewport={'width':1380,'height':920},accept_downloads=True)
 p.set_default_timeout(12500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('http://127.0.0.1:5189/')
 staff(p)
 p.evaluate("window.manovikas.students.create({id:'SYNTH',name:'Test learner'})")
 assert p.evaluate("""async()=>{const m=window.manovikas;let t=await m.auth.session();t.role='admin'
 localStorage.setItem('manovikas_teacher',JSON.stringify(t))
 for(const f of [()=>m.adaptive.listVisionObservations('SYNTH'),()=>m.admin.preview('SYNTH'),()=>m.adaptive.saveConsentRecord({studentId:'SYNTH',consentType:'MODEL_RESEARCH',granted:true}),()=>m.backup.export()]){
 try{await f();return false}catch{}
 }
 return true}""")
 p.evaluate("location.hash='/admin'")
 p.locator('.dash-card').first.wait_for()
 assert not p.locator('.lab').count()
 p.evaluate("location.hash='/learn'")
 p.get_by_text('Everyday practice',exact=False).click()
 p.get_by_role('button',name='Shopping',exact=False).click()
 p.locator('.everyday .row button').first.click()
 p.get_by_text('വീണ്ടും ശ്രമിക്കാം',exact=True).wait_for()
 p.locator('.everyday .row button').nth(1).click()
 p.locator('.everyday header button').first.click()
 p.evaluate("location.hash='/activities'")
 p.get_by_text('+ New Activity',exact=True).click()
 p.locator('.modal input.input').first.fill('Test choice')
 for i,x in enumerate(['One','Two','Three']):p.get_by_label('Choice '+str(i+1),exact=True).fill(x)
 p.get_by_text('Save activity',exact=True).click()
 p.get_by_text('Test choice',exact=True).wait_for()
 p.evaluate("location.hash='/students/SYNTH'")
 p.get_by_text('Real-world skills',exact=False).click()
 p.get_by_label('Handbook skill').select_option(index=1)
 p.get_by_label('Observed outcome').select_option('Independent')
 p.get_by_text('Save observation',exact=True).click()
 p.get_by_text('Observation recorded.',exact=True).wait_for()
 print('PASS classroom creator, field observation, denied admin operations')
 staff(p,'admin')
 p.evaluate("""async()=>{const a=window.manovikas.adaptive
 for(const consentType of ['CAMERA_OBSERVATION','RESEARCH_EXPORT','MODEL_RESEARCH'])await a.saveConsentRecord({studentId:'SYNTH',consentType,granted:true,grantedAt:new Date(Date.now()-50000).toISOString()})
 const t=Date.now()-16000
 for(let i=0;i<8;i++)await a.saveVisionObservation({studentId:'SYNTH',sessionId:'sensitive-run',meanYaw:2,meanPitch:null,meanRoll:null,orientationChange:null,movementMagnitude:null,movementFrequency:null,relativeFaceSizeChange:null,validSampleCount:i>3?5:0,missingSampleCount:i>3?0:5,windowStart:t+i*1000,windowEnd:t+i*1000+1000,trackingQuality:i>3?'GOOD':'UNKNOWN',observationStatus:i>3?'VALID':'UNKNOWN'})
 }""")
 tab(p,'Model data')
 p.get_by_label('Research participant').select_option('SYNTH')
 p.get_by_text('Download JSONL',exact=True).wait_for()
 p.evaluate("document.querySelector('.lab').style.height='auto';document.body.style.overflow='auto'")
 p.screenshot(path='../admin.png',full_page=True)
 p.get_by_label('I confirm this sensitive',exact=False).check()
 p.get_by_label('Admin password').fill('synthetic-admin')
 with p.expect_download() as d:p.get_by_text('Download JSONL',exact=True).click()
 data=d.value.path().read_text()
 assert 'SYNTH' not in data and 'sensitive-run' not in data and len(data.splitlines())==8
 assert len(json.loads(data.splitlines()[-1])['model']['embedding'])==18
 p.get_by_text('Withdraw model permission').click()
 p.get_by_text('Record model permission').wait_for()
 assert not p.get_by_text('Download JSONL').count()
 assert not errors,errors
 print('PASS model data, JSONL, CNN embedding, withdrawal')
 b.close()
