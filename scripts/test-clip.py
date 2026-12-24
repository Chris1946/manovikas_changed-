from staff_test import staff,tab
"""Synthetic student, real local audio, actual repository acceptance and withdrawal."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as s:
    b=s.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--autoplay-policy=no-user-gesture-required'])
    p=b.new_page()
    p.on('pageerror',lambda e:print(e))
    p.goto('http://127.0.0.1:5189/')
    staff(p,'admin')
    p.wait_for_function('!!window.manovikas')
    p.wait_for_timeout(500)
    a=p.evaluate("""async()=>{
      const m=window.manovikas
      await m.auth.session()
      const student=await m.students.create({id:'CLIP8',name:'Synthetic'})
      const set=await m.questionSets.create({name:'Audio',items:[{activity_id:'builtin-num-recognize'}]})
      return (await m.assessments.create({student_id:student.id,question_set_id:set.id})).id
    }""")
    p.wait_for_timeout(700)
    p.reload();staff(p,'admin')
    p.wait_for_function('!!window.manovikas')
    p.wait_for_timeout(500)
    tab(p,'Audio')
    p.locator('.voice-lab>summary').click()
    p.get_by_text('Optional student playback history').click()
    p.get_by_label('Playback history student').select_option('CLIP8')
    p.get_by_label('I have documented permission',exact=False).check()
    p.get_by_text('Enable history',exact=True).click()
    p.get_by_text('Withdraw permission',exact=True).wait_for()
    staff(p)
    p.evaluate("""id=>{
      window.events=[]
      const a=window.manovikas.adaptive, save=a.saveClipEvent
      a.saveClipEvent=async e=>{const ok=await save(e);events.push({...e,ok});return ok}
      location.hash='/student/run/'+id
    }""",a)
    p.locator(".mv-progress").wait_for(timeout=6000)
    p.wait_for_timeout(2400)
    print(p.locator("body").inner_text()[:260], p.evaluate("events"))
    p.wait_for_function("events.length>0",timeout=15000)
    e=p.evaluate('events[0]')
    print(e)
    assert e['ok'] and e['started'] and e['status']=='completed'
    p.evaluate("""async()=>{await window.manovikas.login('admin','synthetic-admin');await window.manovikas.adaptive.saveConsentRecord({studentId:'CLIP8',consentType:'AUDIO_RESPONSE',granted:false,withdrawnAt:new Date().toISOString()});await window.manovikas.login('teacher','synthetic-teacher')}""")
    p.get_by_role('button',name='വീണ്ടും കേൾക്കാം').click()
    p.wait_for_function('events.length>1',timeout=15000)
    e=p.evaluate('events[1]')
    assert e['source']=='MANUAL_REPLAY' and not e['ok'],e
    print('PASS real runner clip, consent, withdrawal')
    b.close()
