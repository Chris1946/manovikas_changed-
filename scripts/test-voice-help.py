"""Proof of clip routing only. This MP3 is a test sound, not the proper lesson narration."""
from staff_test import staff
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--autoplay-policy=no-user-gesture-required'])
 p=b.new_page()
 p.set_default_timeout(18000)
 p.goto('http://127.0.0.1:5189/')
 staff(p)
 p.evaluate("""()=>{
 window.plays=[]
 const play=HTMLMediaElement.prototype.play
 HTMLMediaElement.prototype.play=function(){this.addEventListener('playing',()=>plays.push(this.src),{once:true});return play.call(this)}
 location.hash='/learn?activity=M01A01'
 }""")
 p.get_by_text('Use teacher voice clips').click()
 p.locator('input[accept^=audio]').first.set_input_files('public/audio/meera/phrase-6.mp3')
 p.get_by_text('Preview lesson',exact=True).click()
 p.wait_for_function("plays.some(src=>src.startsWith('blob:'))")
 p.locator('[data-play="0"]').click()
 p.get_by_text('സഹായം',exact=True).click()
 p.locator('[data-guide=true]').first.wait_for()
 print('PASS teacher recording played locally and help marked the next option')
 b.close()
