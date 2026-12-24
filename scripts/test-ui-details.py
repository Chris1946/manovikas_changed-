from staff_test import staff,tab
"""Synthetic browser checks. Does not request a physical camera."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p=b.new_page(viewport={'width':1024,'height':720})
    p.set_default_timeout(8500)
    errors=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:5189/')
    p.wait_for_function('!!window.manovikas')
    staff(p)
    p.locator('.dash-card').first.wait_for()
    p.evaluate("""async()=>{
    const m=window.manovikas
    for(const id of ['A','B'])await m.students.create({name:'Test '+id,id})
    await m.questionSets.create({name:'Match and write',items:['pic-match','kb-type-name'].map(a=>({activity_id:'builtin-'+a}))})
    }""")
    staff(p,'admin');tab(p,'Camera')
    sel=p.get_by_label('Student for camera consent')
    sel.select_option('B')
    p.get_by_label('I have verified',exact=False).check()
    p.get_by_role('button',name='Record consent').click()
    p.get_by_text('Consent recorded.',exact=False).wait_for()
    assert not p.evaluate('window.manovikas.adaptive.listConsentRecords("A")')
    p.get_by_role('button',name='Withdraw consent').click()
    p.get_by_text('Consent withdrawn.',exact=True).wait_for()
    assert not p.evaluate('(async()=>(await window.manovikas.adaptive.listConsentRecords("B"))[0].granted)()')
    print('PASS sign-in, student-specific consent and withdrawal')
    staff(p);p.get_by_role('link',name='Assess',exact=True).click()
    p.get_by_role('link',name='Question Sets').click()
    p.locator('.card-pad').filter(has_text='Match and write').get_by_role('button',name='Start',exact=True).click()
    p.locator('select').first.select_option('A')
    assert 'Match and write' in p.locator('select').nth(1).locator('option:checked').inner_text()
    p.get_by_role('button',name='Start Assessment',exact=True).click()
    p.get_by_role('button',name='തുടങ്ങാം').click()
    def match(rights):
        for l,r in zip(['Apple','Ball','Cat'],rights):
            p.locator('.match-col').first.get_by_text(l,exact=True).click()
            p.locator('.match-col').last.get_by_text(r,exact=True).click()
    match(['Ball','Apple','Cat'])
    p.locator('[data-result=retry] button').click()
    match(['Apple','Ball','Cat'])
    p.locator('[data-result=correct] button').click()
    p.locator('.type-input').fill('Sample')
    p.locator('.type-input').press('Enter')
    p.locator('[data-result=saved] button').click()
    p.wait_for_url('**/student/complete/*')
    a=p.evaluate('window.manovikas.assessments.listRecent(1)')[0]
    assert (a['correct_count'],a['graded_count'])==(1,2),a
    assert not errors,errors
    print('PASS set selection, welcome, wrong matching, retry, ungraded typing and 50% graded accuracy')
    p.evaluate("location.hash='#/analytics'")
    p.locator('.insights header select').select_option('A')
    p.get_by_role('button',name='Assessments',exact=True).click()
    p.get_by_text('50%',exact=True).wait_for()
    assert p.locator('.ins-metrics strong').all_text_contents()==['1','1 / 2','50%']
    print('PASS dashboard agrees with assessment report')
    b.close()
