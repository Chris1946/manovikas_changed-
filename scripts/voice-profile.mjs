// Offline calibration from the existing measured assets. Run from the repository root.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const rows=JSON.parse(fs.readFileSync('docs/adaptive-engine/AUDIO_ASSET_ANALYSIS.json','utf8'));
const result={};
for (const voice of ['meera','arjun']){
 const profiles=rows.filter(r=>r.voice===voice).map(({assetId,profile})=>{
 const bytes=fs.readFileSync('public/audio/'+assetId+'.mp3');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),profile.hash,'Stale measurements for '+assetId);
 assert.equal(profile.status,'AVAILABLE');
 return profile;
 });
 function median(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y);
 assert(a.length);
 return Math.round((a[(a.length-1)>>1]+a[a.length>>1])*5)/10;
 }
 result[voice]={clips:profiles.length,pitchHz:median(profiles.filter(p=>p.pitchStatus==='AVAILABLE').map(p=>p.pitchHz)),rmsDb:median(profiles.map(p=>p.rmsDbFS)),pauseMs:median(profiles.filter(p=>p.pauseCount>0).map(p=>p.meanPauseMs)),wpm:median(profiles.filter(p=>p.wordCount>=3).map(p=>p.estimatedWpm))};
}
console.log(result);
fs.writeFileSync('src/lib/voiceProfiles.json',JSON.stringify(result,null,2)+'\n');
