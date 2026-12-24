from staff_test import staff,tab
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as s:
 b=s.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
 p=b.new_page()
 p.set_default_timeout(9000)
 p.on('pageerror',lambda e:print('error',e))
 p.on('console',lambda e:print(e.text[:220]) if e.type in ['error','warning'] else None)
 p.goto('http://127.0.0.1:5189/')
 staff(p,'admin')
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(500)
 aid=p.evaluate("""async()=>{
 const m=window.manovikas
 await m.auth.session()
 const st=await m.students.create({id:'CAM8',name:'Sample'})
 await m.adaptive.saveConsentRecord({studentId:st.id,consentType:'CAMERA_OBSERVATION',granted:true})
 const set=await m.questionSets.create({name:'Test',items:[1,2].map(()=>({activity_id:'builtin-num-recognize'}))})
 return (await m.assessments.create({student_id:st.id,question_set_id:set.id})).id
 }""")
 p.wait_for_timeout(700)
 p.reload();staff(p)
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(500)
 p.evaluate("""id=>{
 window.streams=[]
 window.saved=[]
 const a=window.manovikas.adaptive,save=a.saveVisionObservation
 a.saveVisionObservation=async input=>{const result=await save(input);saved.push(input);return result}
 navigator.mediaDevices.getUserMedia=async opts=>{
 if(opts.audio)throw Error('unexpected audio')
 const c=document.createElement('canvas');c.width=640;c.height=480
 const g=c.getContext('2d')
 const stream=c.captureStream(10);streams.push(stream)
 const timer=setInterval(()=>{if(!stream.active)clearInterval(timer);g.fillRect(0,0,640,480)},90)
 return stream}
 const WorkerBase=Worker
 window.Worker=class extends WorkerBase{constructor(...a){super(...a);this.addEventListener('message',e=>{if(e.data.error)console.error(e.data.error)})}}
 location.hash='/student/run/'+id
 }""",aid)
 p.wait_for_timeout(4200)
 print(p.locator('body').inner_text()[:220])
 def records():return p.evaluate("window.saved")
 r=records()
 print('records',len(r),r[:1])
 assert len(r)>=2 and all(x['trialId'] and x['missingSampleCount'] for x in r)
 p.locator('.choice-btn').first.click()
 p.locator('[data-result=retry] button').click()
 p.wait_for_timeout(1700)
 assert len({x['trialId'] for x in records()})>1
 assert p.evaluate('streams.length===1 && streams[0].active')
 p.locator('.mv-camera-stop').click()
 p.locator('.choice-btn').nth(2).click()
 p.locator('[data-result=correct] button').click()
 p.wait_for_timeout(1500)
 assert p.evaluate('streams.length===1 && !streams[0].active')
 staff(p,'admin')
 assert len(p.evaluate("window.manovikas.adaptive.listVisionObservations('CAM8',100)"))>=len(r)
 print('PASS continuous windows across retry, stop across advancement')
 b.close()
