import {prepareSpeech,speakMalayalam} from '../../lib/malayalam';
import React, { useState } from 'react';
import PageHeader from '../../components/ui/PageHeader';
import { useApp } from '../../state/AppContext';
import { audio } from '../../lib/audio';
import { PHRASES } from '../../lib/narration';


export default function SettingsPage() {
  const { settings, updateSetting } = useApp();
  const [message,status]=useState('');
  React.useEffect(()=>()=>audio.cancelSpeech(),[]);
  function preview(){
    audio.cancelSpeech();
    prepareSpeech();
    speakMalayalam('മണിയൻ എങ്ങോട്ടാണ് പോകുന്നത്? നമുക്ക് ഒരുമിച്ച് നോക്കാം.',.9,status,ok=>{if(ok) status('');});
  }
  const testVoice = async (mode: 'ml' | 'en' | 'both') => {
    status('');
    await audio.unlock();
    void audio.narrate(PHRASES.welcome, mode);
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Simple options for teachers. Keep the app calm and easy to use." />
      <div className="grid-2">
        <div className="card card-pad">
          <h3 style={{ marginTop: 0, color: '#2F5F5B' }}>Accessibility & Display</h3>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input type="checkbox" checked={!!settings.reduceMotion} onChange={e => updateSetting('reduceMotion', e.target.checked)} style={{ width: 22, height: 22 }} />
              Reduce motion / disable animations
            </label>
            <div className="helper">Turns off gentle animations and transitions for a calmer experience.</div>
          </div>
          <div className="field">
            <label>Language preference</label>
            <select className="select" value={settings.language} onChange={e => updateSetting('language', e.target.value as any)}>
              <option value="en">English</option>
              <option value="ml">Malayalam</option>
              <option value="both">Both (English + Malayalam)</option>
            </select>
            <div className="helper">Activity instructions can show English, Malayalam, or both when available.</div>
          </div>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input type="checkbox" checked={!!settings.autoAdvance} onChange={e => updateSetting('autoAdvance', e.target.checked)} style={{ width: 22, height: 22 }} />
              Auto-advance after success or an ungraded response
            </label>
            <div className="helper">Incorrect answers always stay on the same question for another try.</div>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Teacher display name</label>
            <input className="input" value={settings.teacherName} onChange={e => updateSetting('teacherName', e.target.value)} placeholder="Teacher" />
          </div>
        </div>

        <div className="card card-pad">
          <h3 style={{ marginTop: 0, color: '#2F5F5B' }}>Music, sounds & narration</h3>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input type="checkbox" checked={!!settings.musicEnabled} onChange={e => updateSetting('musicEnabled', e.target.checked)} style={{ width: 22, height: 22 }} />
              Background music during assessments
            </label>
            <div className="helper">A gentle, cheerful tune plays quietly while the child works.</div>
          </div>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input type="checkbox" checked={!!settings.soundEffects} onChange={e => updateSetting('soundEffects', e.target.checked)} style={{ width: 22, height: 22 }} />
              Sound effects for taps, stars and celebrations
            </label>
            <div className="helper">Friendly chimes and sparkles reward every interaction.</div>
          </div>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input type="checkbox" checked={!!settings.voiceNarration} onChange={e => updateSetting('voiceNarration', e.target.checked)} style={{ width: 22, height: 22 }} />
              Spoken instructions (Malayalam + English)
            </label>
            <div className="helper">Each round is read aloud in Malayalam, with English support.</div>
          </div>
          <div className="field">
            <label>Malayalam voice · offline</label>
            <select
              className="select"
              aria-label="Malayalam voice"
              value={settings.mlSpeaker || 'meera'}
              onChange={(e) => {
                audio.cancelSpeech();
                void updateSetting('mlSpeaker', e.target.value);
              }}
            >
              <option value="meera">Meera</option>
              <option value="arjun">Arjun</option>
            </select>
            <label>Speaking pace · {settings.mlRate || 1}×
              <input
                style={{ width: '100%' }}
                aria-label="Speaking pace"
                type="range"
                min=".85"
                max="1.1"
                step=".05"
                value={settings.mlRate || 1}
                onChange={(e) => {
                  audio.cancelSpeech();
                  void updateSetting('mlRate', Number(e.target.value));
                }}
              />
            </label>
            <label>Generated pitch · {settings.mlPitch || 1}×
              <input style={{width:'100%'}} type="range" min=".85" max="1.15" step=".05"
                aria-label="Generated pitch" value={settings.mlPitch || 1}
                onChange={e=>{audio.cancelSpeech();status('');void updateSetting('mlPitch',Number(e.target.value))}} />
            </label>
            <label>Narration language</label>
            <select className="select" value={settings.narrationLanguage} onChange={e => updateSetting('narrationLanguage', e.target.value as any)}>
              <option value="both">Malayalam + English</option>
              <option value="ml">Malayalam only</option>
              <option value="en">English only</option>
            </select>
            <div className="helper">
              Recorded lines use Meera or Arjun. Other Malayalam lines play automatically using a local voice tuned to the selected profile. The speaker may sound different.
            </div>
          </div>
          <div className="row wrap">
            <button className="btn btn-secondary" onClick={preview}>Preview lesson voice</button>
            <button className="btn btn-ghost" onClick={()=>{audio.cancelSpeech();status('')}}>Stop preview</button>
            <button className="btn btn-secondary" onClick={() => testVoice('ml')}>🔊 Test Malayalam</button>
            <button className="btn btn-secondary" onClick={() => testVoice('en')}>🔊 Test English</button>
            <button className="btn btn-ghost" onClick={async () => { await audio.unlock(); audio.sfx('sparkle'); }}>✨ Test sound</button>
          </div>
          <div role="status" className="helper">{message}</div>

        </div>
      </div>

    </div>
  );
}
