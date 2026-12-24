"""Check real offline rendering, replays and a simulated OS speech provider."""
from staff_test import staff
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--autoplay-policy=no-user-gesture-required'])
    p=b.new_page()
    p.set_default_timeout(16000)
    p.on('pageerror',lambda e:print(str(e)[:180]))
    p.goto('http://127.0.0.1:5189/')
    staff(p)
    p.evaluate("""()=>{
    location.hash='/settings';
    window.calls=[];window.buffers=[];window.voices=[];window.media=[];
    const post=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(v,...args){
      if(v.enginePitch)calls.push(v);return post.call(this,v,...args)
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer.duration>.5)buffers.push(this.buffer.getChannelData(0).reduce((a,x)=>Math.max(a,Math.abs(x)),0));
      return start.apply(this,args)
    };
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      this.addEventListener('playing',()=>media.push({src:this.src,rate:this.playbackRate}),{once:true});
      return play.apply(this,args)
    };
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel:()=>{}}})
    }""")
    preview=p.get_by_text('Preview lesson voice',exact=True)
    preview.click()
    p.wait_for_function('buffers.length===1')
    preview.click()
    p.wait_for_function('buffers.length===2')
    assert p.evaluate('calls.length===1')
    p.get_by_label('Malayalam voice',exact=True).select_option('arjun')
    p.wait_for_timeout(350)
    preview.click()
    p.wait_for_function('buffers.length===3')
    assert p.evaluate('calls[1].enginePitch<calls[0].enginePitch && buffers.every(x=>x>.01&&x<.881)')
    p.get_by_text('Stop preview').click()
    p.evaluate("""()=>{
    window.SpeechSynthesisUtterance=class {constructor(t){this.text=t}};
    speechSynthesis.getVoices=()=>[{lang:'ml-IN',localService:true}];
    speechSynthesis.speak=u=>{voices.push(u);u.onstart();u.onend()}
    }""")
    p.get_by_label('Speaking pace',exact=True).press('ArrowLeft')
    p.wait_for_timeout(300)
    p.get_by_label('Generated pitch',exact=True).press('ArrowDown')
    p.wait_for_timeout(300)
    # End without a start signal must switch to actual offline audio.
    p.evaluate('()=>{speechSynthesis.speak=u=>u.onend()}')
    preview.click()
    p.wait_for_function('buffers.length===4')
    p.evaluate('()=>{speechSynthesis.speak=u=>{voices.push(u);u.onstart();u.onend()}}')
    p.evaluate("location.hash='/learn?activity=M01A01'")
    p.get_by_text('Preview lesson',exact=True).click()
    p.locator('[data-story-replay=M01A01]').click()
    p.wait_for_function("media.some(x=>x.src.endsWith('/audio/arjun/chapter-M01A01.mp3'))")
    clip=p.evaluate("media.find(x=>x.src.endsWith('/audio/arjun/chapter-M01A01.mp3'))")
    print(clip)
    assert abs(clip['rate']-.95)<.001,clip
    print('PASS offline voice, cache, speaker change, curriculum pitch/pace and story clip')
    b.close()
