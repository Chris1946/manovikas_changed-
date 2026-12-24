"""Assessment-runner camera: consent gate, video-only access, persisted
observations (admin list) and zero camera calls without consent.
Uses a synthetic canvas MediaStream in an isolated browser; no physical camera."""
from staff_test import staff
from playwright.sync_api import sync_playwright
import os
import json

FAKE = """()=>{
  window.calls=0; window.streams=[]; window.mediaOpts=[];
  navigator.mediaDevices.getUserMedia=async opts=>{
    window.calls++; window.mediaOpts.push(JSON.stringify(opts));
    const c=document.createElement('canvas');c.width=640;c.height=480;
    const g=c.getContext('2d');const stream=c.captureStream(5);window.streams.push(stream);
    setInterval(()=>{if(!stream.active)return;g.fillStyle='#456';g.fillRect(0,0,640,480)},200);
    return stream;
  };
  const WorkerBase=Worker;
  window.Worker=class extends WorkerBase{constructor(...a){super(...a);this.addEventListener('message',e=>{if(e.data.error)console.error('WORKERERR',e.data.error)})}}
}"""


def make_student(page, sid, consented):
    return page.evaluate(
        """async (cfg)=>{
            const m=window.manovikas;
            const s=await m.students.create({id:cfg.sid,name:cfg.sid});
            const set=await m.questionSets.create({name:'camassess',items:[{activity_id:'builtin-color-identify'},{activity_id:'builtin-color-hunt'}]});
            const a=await m.assessments.create({student_id:s.id,question_set_id:set.id});
            if (cfg.consented)
              await m.adaptive.saveConsentRecord({studentId:cfg.sid,consentType:'CAMERA_OBSERVATION',granted:true});
            return a.id;
        }""", {'sid': sid, 'consented': consented})


def run_assessment(page, aid):
    page.evaluate("id=>location.hash='/student/run/'+id", aid)
    page.locator('.play-shell').wait_for()


def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
            '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        p = b.new_page(viewport={'width': 1280, 'height': 900})
        p.set_default_timeout(12000)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append('console:' + m.text) if m.type == 'error' else None)

        p.goto('http://127.0.0.1:5189/')
        staff(p, 'admin')
        p.wait_for_function('!!window.manovikas')
        aid = make_student(p, 'CAMASSESS', True)
        p.evaluate('window.manovikas.auth.logout()')
        p.reload()
        staff(p, 'teacher')
        p.wait_for_function('!!window.manovikas')
        p.evaluate(FAKE)
        run_assessment(p, aid)
        p.wait_for_function('window.streams.length===1 && window.streams[0].active')
        opts = json.loads(p.evaluate('window.mediaOpts[0]'))
        assert set(opts) == {'video'}, opts
        assert set(opts['video']) == {'width', 'height'}, opts
        assert p.evaluate('window.calls') == 1
        assert p.locator('.mv-camera-stop').count() >= 1
        stop_text = p.locator('.mv-camera-stop').first.inner_text()
        assert ('Stop camera' in stop_text) or ('നിർത്തുക' in stop_text), stop_text
        # Teacher tools camera details
        p.get_by_role('button', name='Teacher tools', exact=True).click()
        p.locator('.camera-details summary').click()
        p.wait_for_function('window.manovikas.adaptive')
        details = p.locator('.camera-details').inner_text()
        assert 'Camera observation state:' in details, details
        assert 'ACTIVE (camera active)' in details, details

        # Observations are flushed while the camera is active (no face -> missing counts).
        p.wait_for_timeout(3200)
        # Stop the camera from the header control.
        p.locator('.mv-camera-stop').first.click()
        p.wait_for_function('window.streams.length===1 && !window.streams[0].active')

        # Without consent there must be no getUserMedia call at all.
        aid2 = make_student(p, 'NOCAM', False)
        p.evaluate(FAKE)
        p.evaluate('window.calls=0;window.streams=[];window.mediaOpts=[]')
        run_assessment(p, aid2)
        p.wait_for_timeout(1500)
        assert p.evaluate('window.calls') == 0, p.evaluate('window.calls')
        assert p.locator('.mv-camera-stop').count() == 0
        # Enabling the camera from teacher tools reports the consent requirement.
        p.get_by_role('button', name='Teacher tools', exact=True).click()
        p.locator('.camera-details summary').click()
        p.locator('.camera-details input[type=checkbox]').check()
        p.wait_for_function('window.manovikas.adaptive && /consent required/i.test(document.body.textContent)')
        p.locator('.camera-details').inner_text()

        # Admin login is required to list vision observations.
        p.evaluate('window.manovikas.auth.logout()')
        p.reload()
        staff(p, 'admin')
        p.wait_for_function('!!window.manovikas')
        rows = p.evaluate("""async ()=>{const r=await window.manovikas.adaptive.listVisionObservations('CAMASSESS', 10); return r}""")
        assert len(rows) >= 1, rows
        first = rows[0]
        assert first['studentId'] == 'CAMASSESS', first
        assert first['configurationVersion'] == 'continuous-v1', first
        assert (first['dedupeKey'] or '').startswith('continuous-'), first
        none = p.evaluate("""async ()=>{const r=await window.manovikas.adaptive.listVisionObservations('NOCAM', 10); return r}""")
        assert none == [], none

        assert not [e for e in errors if 'TensorFlow' not in e], errors[:8]
        print('PASS assessment camera consent gate, video-only access, persisted observations')
        b.close()


if __name__ == '__main__':
    main()
