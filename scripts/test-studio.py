from staff_test import staff,tab
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as s:
 b=s.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page()
 p.set_default_timeout(16000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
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
 const set=await m.questionSets.create({name:'Test',items:['draw-color-shape','draw-free'].map(x=>({activity_id:'builtin-'+x}))})
 return (await m.assessments.create({student_id:st.id,question_set_id:set.id})).id
 }""")
 p.wait_for_timeout(700)
 p.reload();staff(p,'admin')
 p.wait_for_function('!!window.manovikas')
 p.wait_for_timeout(500)
 tab(p,'Camera')
 p.evaluate("""id=>{
 window.streams=[]
 navigator.mediaDevices.getUserMedia=async opts=>{
 if(opts.audio)throw Error('unexpected audio')
 const c=document.createElement('canvas');c.width=640;c.height=480
 const g=c.getContext('2d')
 const stream=c.captureStream(10);streams.push(stream)
 const timer=setInterval(()=>{if(!stream.active)clearInterval(timer);g.fillRect(0,0,640,480)},90)
 return stream}
 const WorkerBase=Worker
 window.Worker=class extends WorkerBase{constructor(...a){super(...a);this.addEventListener('message',e=>{if(e.data.error)console.error(e.data.error)})}}
 window.played=[]
 const prev=HTMLMediaElement.prototype.play
 HTMLMediaElement.prototype.play=function(){
 if(this.src.startsWith('blob:')){
 const bytes=fetch(this.src).then(r=>r.arrayBuffer())
 this.addEventListener('playing',async()=>{if(new Int16Array(await bytes,44).some(v=>Math.abs(v)>100))played.push(this.duration)},{once:true})}
 else if(this.src.includes('/audio/')){
 this.addEventListener('playing',()=>played.push(this.duration),{once:true})}
 return prev.call(this)}
 Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel:()=>{}}})
 const start=AudioBufferSourceNode.prototype.start
 AudioBufferSourceNode.prototype.start=function(...args){
 if(this.buffer?.getChannelData(0).some(x=>Math.abs(x)>.002))played.push(this.buffer.duration)
 return start.apply(this,args)}

 }""",aid)
 def click(name):p.get_by_role('button',name=name,exact=True).click()
 p.get_by_label('Student for camera consent').select_option('CAM8')
 p.evaluate("""()=>{window.fakeCamera=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}}""")
 click('Test camera')
 p.get_by_text('Camera access denied.',exact=False).wait_for()
 p.evaluate('()=>{navigator.mediaDevices.getUserMedia=window.fakeCamera}')
 click('Test camera')
 p.get_by_text('Model running',exact=False).wait_for()
 assert p.evaluate('streams[0].active')
 click('Stop test')
 p.wait_for_function('!streams[0].active')
 print('PASS live camera diagnostic and shutdown')
 p.get_by_role('button',name='Log out').click()
 p.locator('#username').wait_for()
 staff(p)
 p.evaluate("location.hash='/curriculum'")
 p.locator('[data-narrate=intro]').click()
 p.wait_for_function('played.length>0')
 p.locator('[data-narrate=steps]').click()
 p.wait_for_function('played.length>1')
 p.get_by_role('link',name='Open lesson',exact=False).click()
 p.get_by_text('Preview lesson',exact=True).click()
 p.wait_for_function('played.length>2')
 print('PASS non-silent Malayalam fallback in curriculum and lesson',p.evaluate('played'))
 click('← Exit')
 p.evaluate("location.hash='/learn'")
 p.get_by_role('button',name='Free painting').click()
 c=p.locator('.paint-studio canvas')
 c.wait_for()
 p.get_by_label('Picture',exact=True).select_option('house')
 p.locator('.ink').nth(2).click()
 def pixel():return c.evaluate('c=>Array.from(c.getContext("2d").getImageData(480,240,1,1).data)')
 before=pixel()
 c.click()
 assert pixel()!=before
 click('Undo')
 assert pixel()==before
 click('Redo')
 assert pixel()!=before
 p.locator('[data-tool=pen]').click()
 c.click(position={'x':62,'y':67})
 with p.expect_download() as d:p.get_by_text('↓ PNG',exact=True).click()
 assert d.value.path().read_bytes().startswith(b'\x89PNG')
 print('PASS fill, undo, redo, brush, PNG')
 p.evaluate("id=>location.hash='/student/run/'+id",aid)
 for i in range(2):
  p.locator('.ink').nth(3).click()
  p.wait_for_timeout(1200)
  assert not p.locator('[data-result]').count()
  c.click()
  click('കഴിഞ്ഞു')
  p.locator('[data-result=saved] button').click()
 p.wait_for_url('**/student/complete/*')
 assert not errors, errors
 print('PASS both creative activities wait for Done and report saved')
 b.close()
