from staff_test import staff,tab
"""Playwright regression against Vite on localhost:5189 with an isolated synthetic browser database."""
from playwright.sync_api import sync_playwright
import os,json,pathlib
with sync_playwright() as s:
    b=s.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p=b.new_page()
    p.on('pageerror',lambda e:print(e))
    p.on('console',lambda e:print(e.text[:250]) if e.type=='error' else None)
    p.goto('http://127.0.0.1:5189/')
    staff(p,'admin')
    p.wait_for_function('!!window.manovikas')
    p.wait_for_timeout(500)
    p.evaluate("""async()=>await window.manovikas.auth.session()""")
    p.reload();staff(p,'admin')
    p.wait_for_function('!!window.manovikas')
    p.wait_for_timeout(500)
    tab(p,'Audio')
    p.locator('.voice-lab>summary').click(timeout=5000)
    p.get_by_text('Analyse recordings',exact=True).click()
    p.wait_for_timeout(1000)
    print(p.locator('.voice-lab').inner_text()[:400])
    p.get_by_text('Analyse recordings',exact=True).wait_for(timeout=90000)
    print(p.locator('.voice-lab').inner_text()[:500])
    rows=p.evaluate('window.manovikas.adaptive.listAudioProfiles()')
    assert len(rows)==72,len(rows)
    assert all(r['profile']['durationMs']>0 for r in rows)
    p.wait_for_timeout(700)
    p.reload();staff(p,'admin')
    p.wait_for_function('!!window.manovikas')
    p.wait_for_timeout(700)
    assert p.evaluate('window.manovikas.adaptive.listAudioProfiles()')==rows
    print('PASS 72 actual profiles, reload')
    if os.getenv('REPORT'):
        lines=json.loads(pathlib.Path('src/lib/voiceLines.json').read_text())
        for r in rows:
            voice,k=r['assetId'].split('/')
            r.update(voice=voice,language='ml',key=k,script=lines[k]['spoken'])
        pathlib.Path('docs/adaptive-engine/AUDIO_ASSET_ANALYSIS.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    b.close()
