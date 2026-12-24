"""Check actual offline audio from all 27 learner openings and the curriculum page."""
import json, os
from playwright.sync_api import sync_playwright
from staff_test import staff
rows = json.load(open('src/learning-engine/curriculum/handbook.json'))
stories = json.load(open('src/lib/storyLines.json'))
assert len(rows) == 27 and len(stories) == 27
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p = b.new_page(viewport={'width': 1360, 'height': 900})
    p.set_default_timeout(20000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto('http://127.0.0.1:5189/')
    staff(p)
    p.evaluate("""()=>{
      window.lines=[];window.renders=[];window.clips=[];window.audios=[];window.mediaCount=0;
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        if(this.src.startsWith('blob:')){
          const bytes=fetch(this.src).then(r=>r.arrayBuffer());
          this.addEventListener('playing',async()=>{
            const pcm=new Int16Array(await bytes,44);
            const peak=pcm.reduce((m,x)=>Math.max(m,Math.abs(x)),0)/32768;
            mediaCount++;
            renders.push([this.duration,peak,this.paused?'paused':'running']);
          },{once:true});
        } else {
          this.addEventListener('playing',()=>clips.push([this.src,this.duration,this.paused?'paused':'running']),{once:true});
        }
        audios.push(this);
        return play.call(this);
      };
      Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){}}});
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(data,...rest){
        if(data.enginePitch)lines.push(data.text);
        return post.call(this,data,...rest);
      };
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        const result=start.apply(this,args);
        const pcm=this.buffer.getChannelData(0);
        renders.push([this.buffer.duration,pcm.reduce((v,x)=>Math.max(v,Math.abs(x))),this.context.state]);
        return result;
      };
      location.hash='/curriculum';
    }""")
    def check_clip(name):
        p.wait_for_function("n=>clips.some(c=>c[0].endsWith(n))", arg=name)
        clip = p.evaluate("n=>clips.find(c=>c[0].endsWith(n))", arg=name)
        assert clip[1] > 5 and clip[2] == 'running', clip
    def check():
        p.wait_for_function('renders.length>0')
        duration, peak, state = p.evaluate('renders.at(-1)')
        assert duration > 0.5 and peak > .01 and state == 'running', (duration, peak, state)
    p.locator('[data-chapter=M01A01]').click()
    check_clip('/audio/meera/chapter-M01A01.mp3')
    p.locator('[data-chapter=M01A01]').click()
    p.wait_for_function('audios.every(a=>a.paused)')
    p.evaluate('()=>{clips.length=0;renders.length=0;lines.length=0}')
    p.locator('[data-guide-audio=M01A01]').click()
    check_clip('/audio/meera/chapter-M01A01.mp3')
    p.wait_for_function('lines.some(t=>t.includes("പഠന ലക്ഷ്യങ്ങൾ"))', timeout=60000)
    p.wait_for_function('mediaCount>0')
    check()
    p.locator('[data-guide-audio=M01A01]').click()
    print('PASS chapter clip, stop and guide continuation')
    p.evaluate("location.hash='/learn'")
    for row in rows:
        key = row['id']
        p.locator('[data-lesson=' + key + ']').click()
        p.locator('[data-chapter=' + key + ']').wait_for()
        p.evaluate('()=>{clips.length=0;renders.length=0;lines.length=0}')
        p.get_by_text('Preview lesson', exact=True).click()
        p.locator('[data-story-replay=' + key + ']').click()
        check_clip('/audio/meera/chapter-' + key + '.mp3')
        if key == 'M01A01':
            p.get_by_text('Mute', exact=True).click()
            p.wait_for_function('audios.every(a=>a.paused)')
            assert p.locator('[data-story-replay]').count() == 0
        print('PASS', key)
        p.get_by_text('← Exit', exact=True).click()
        p.get_by_text('← All lessons', exact=True).click()
    assert not errors, errors
    print('PASS 27 chapter openings from 9 modules')
    b.close()
