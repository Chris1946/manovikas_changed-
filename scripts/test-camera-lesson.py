"""Lesson-player camera button: consent guidance, auto-start, restart and retry.
Uses a synthetic canvas MediaStream in an isolated browser; no physical camera."""
from staff_test import staff
from playwright.sync_api import sync_playwright
import os

FAKE = """()=>{
  window.calls=0; window.streams=[];
  navigator.mediaDevices.getUserMedia=async opts=>{
    window.calls++; window.lastOpts=JSON.stringify(opts);
    const c=document.createElement('canvas');c.width=640;c.height=480;
    const g=c.getContext('2d');const stream=c.captureStream(5);window.streams.push(stream);
    setInterval(()=>{if(!stream.active)return;g.fillRect(0,0,640,480)},200);
    return stream;
  };
  const WorkerBase=Worker;
  window.Worker=class extends WorkerBase{constructor(...a){super(...a);this.addEventListener('message',e=>{if(e.data.error)console.error('WORKERERR',e.data.error)})}}
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
        '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    p = b.new_page(viewport={'width': 1280, 'height': 800})
    p.set_default_timeout(12000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))

    def start_lesson():
        p.evaluate("location.hash='/learn?activity=M01A01'")
        p.locator('select.select').first.select_option('CAMLEARN')
        p.wait_for_timeout(300)
        p.get_by_label('I reviewed this draft', exact=False).check()
        p.get_by_role('button', name='Start lesson', exact=True).click()
        p.locator('.lesson-player').wait_for()
        p.wait_for_timeout(500)

    p.goto('http://127.0.0.1:5189/')
    staff(p, 'admin')
    p.wait_for_function('!!window.manovikas')
    p.evaluate("""async()=>{const m=window.manovikas;await m.students.create({id:'CAMLEARN',name:'Cam Learner'})}""")
    p.evaluate('window.manovikas.auth.logout()')
    p.reload(); staff(p)
    p.wait_for_function('!!window.manovikas')
    p.evaluate("""async()=>{const m=window.manovikas;await m.adaptive.saveLearningProfile({studentId:'CAMLEARN',narrationEnabled:false})}""")
    p.evaluate(FAKE)
    start_lesson()
    p.get_by_role('button', name='Start camera', exact=True).click()
    p.get_by_text('Camera observation consent required', exact=False).first.wait_for()
    assert p.evaluate('window.calls') == 0
    assert p.locator('.lesson-player .camera-alert').is_visible()
    assert p.get_by_role('button', name='Retry camera', exact=True).count() == 1

    p.get_by_role('button', name='← Exit', exact=True).click()
    p.evaluate('window.manovikas.auth.logout()')
    p.reload(); staff(p, 'admin')
    p.wait_for_function('!!window.manovikas')
    p.evaluate("""async()=>{await window.manovikas.adaptive.saveConsentRecord({studentId:'CAMLEARN',consentType:'CAMERA_OBSERVATION',granted:true})}""")
    p.evaluate('window.manovikas.auth.logout()')
    p.reload(); staff(p)
    p.wait_for_function('!!window.manovikas')
    p.evaluate(FAKE)
    start_lesson()
    p.wait_for_function('window.streams.length===1 && window.streams[0].active')
    assert p.get_by_role('button', name='● Stop camera', exact=True).count() == 1
    assert not p.locator('.lesson-player .camera-alert').count()
    assert '"audio"' not in p.evaluate('window.lastOpts')
    p.get_by_role('button', name='● Stop camera', exact=True).click()
    p.wait_for_function('window.streams.length===1 && !window.streams[0].active')
    p.wait_for_timeout(200)
    p.get_by_role('button', name='Start camera', exact=True).click()
    p.wait_for_function('window.streams.length===2 && window.streams[1].active')
    p.wait_for_function("document.querySelector('.lesson-player header .stop-cam')!==null")
    assert not p.locator('.lesson-player .camera-alert').count()

    p.evaluate("""()=>{window.good=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}}""")
    p.get_by_role('button', name='● Stop camera', exact=True).click()
    p.wait_for_timeout(300)
    p.get_by_role('button', name='Start camera', exact=True).click()
    p.get_by_text('Camera access denied', exact=False).first.wait_for()
    assert p.locator('.lesson-player .camera-alert').is_visible()
    p.evaluate("""()=>{navigator.mediaDevices.getUserMedia=window.good}""")
    p.get_by_role('button', name='Retry camera', exact=True).click()
    p.wait_for_function('window.streams.length===3 && window.streams[2].active')
    p.wait_for_function("document.querySelector('.lesson-player header .stop-cam')!==null")
    assert not p.locator('.lesson-player .camera-alert').count()
    assert not errors, errors
    print('PASS lesson camera consent guidance, start/stop/restart, denied retry and video-only access')
    b.close()
