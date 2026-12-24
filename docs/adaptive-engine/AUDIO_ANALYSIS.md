# Task 8C.1 · Offline voice analysis

Open Admin → Audio → Analyse recordings. Select an instruction and preview Meera or Arjun. Headphones or speakers are optional for analysis. The voice switch controls previews. Measurements are descriptive. The app does not select a preferred voice, infer a mental state, alter scores or enable a camera.

## Local measurements

The registry pairs the two bundled packs by script key in src/lib/voiceLines.json. AUDIO_ASSET_ANALYSIS.json contains the browser measurements for all 72 files with the corresponding scripts. The Malayalam scripts are supplied metadata. A speaker has not independently checked pronunciation or transcript accuracy. Estimated words/minute uses whitespace-delimited script tokens and total duration. Active WPM uses time above the quiet threshold. Neither is a validated speech assessment.

| Instruction | Meera seconds | Arjun seconds | Meera RMS dBFS | Arjun RMS dBFS |
| --- | ---: | ---: | ---: | ---: |
| Identify computer parts | 2.79 | 3.67 | -18.41 | -17.98 |
| Match computer parts | 1.97 | 2.28 | -18.55 | -18.22 |
| Single click | 2.83 | 3.34 | -18.19 | -17.90 |
| Double click | 3.29 | 4.06 | -18.09 | -18.24 |
| Right click | 2.52 | 3.36 | -18.28 | -17.89 |

The decoder uses OfflineAudioContext at 24 kHz and averages channels before transferring PCM to one module worker. Sample rate describes this analysis buffer. The worker measures full-clip amplitude, peak and RMS relative to full scale, crest factor, near-clipping and zero crossings. The 1024-point Hann FFT uses 50% overlap and accumulates positive frequency power excluding DC. The eight band upper edges in Hz are 125, 250, 500, 1000, 2000, 4000, 8000 and Nyquist. Rolloff uses 85% of total power. Pitch is an approximate normalized autocorrelation estimate in 40 ms windows. A 20 ms frame under 0.01 RMS is quiet. Internal quiet runs of at least 150 ms count as pauses. Quiet time is an acoustic proxy. Unreliable pitch and undefined dBFS are null. Device volume and speed are recorded separately. No microphone is requested.

## Storage and privacy

The asset registry is static. The existing sql.js database stores one audio_feature_profiles row per asset. Analyse checks SHA-256 of local file bytes and analysis version before decoding. Updated profiles replace old rows in batches of 12. Clear measurements removes cached profiles. A separate 50-entry memory cache expires after 24 hours. No clips, PCM buffers or microphone data are stored in these tables.

Optional student playback history is disabled by default. Only record permission already obtained for the selected student. AUDIO_RESPONSE is independent of camera and export consent. The repository checks the latest decision, expiry, request time and trial ownership before saving. This covers the new bundled Malayalam clip history. Existing educational narration events remain separate. Teacher recordings, fallback speech, sound effects and music are outside the clip analysis. No student data enters the packaged JSON.

audio_playback_events stores clip identifiers, trial reference, source, rate, volume, requested/playing/end epoch times and terminal status. The audio_response_associations SQL view joins eligible events within the same student, session, trial and activity. Latency runs from actual playback start to each associated event. The next started clip ends the prior interval. Failed starts and feedback are excluded as instructions. No linked event means missing evidence. Timing alone cannot establish preference or causality. Student playback history is local and excluded from dedicated research export. Treat the full application database and backups as sensitive. Withdrawal stops future writes. Delete history removes previous playback rows. Existing stimulus retention and student deletion include these rows.

## Verification and limitations

Run npm run verify:all. For browser checks serve the built dist directory on localhost port 5189 and run scripts/test-audio.py and scripts/test-clip.py with Python Playwright. Set CHROMIUM to the browser executable if needed. REPORT=1 regenerates the measurement JSON. Use scripts/test-focus-ui.py and scripts/test-ui-details.py for Focus regression and scripts/test-live-runner.py against Vite on port 5189. Tests use synthetic records. The older test-activity-quality.py expects different feedback selectors and is retained as a historical scenario list. Its full 30-question run is unverified for this merged interface.

Test packaged Electron on macOS separately, including local worker loading, audible pronunciation, pause, permission withdrawal and closing the app. A macOS hardware camera test, field evaluation and teacher approval of curriculum mappings remain pending. Keep the development build on synthetic records until access controls, dependencies and consent procedures have been reviewed.


## Automatic Malayalam narration

Run `node scripts/voice-profile.mjs` from the project root to rebuild src/lib/voiceProfiles.json. The script verifies SHA-256 hashes against the existing 72 measurements. Refresh the measurements before replacing clips. It uses medians for available pitch estimates, whole-clip RMS, mean pauses in clips containing pauses, and estimated word rates in lines of at least three words.

The local OS Malayalam voice receives relative pitch and rate. The bundled reader uses a bounded pitch setting, WPM, word gap and peak-limited gain based on the profile. These are heuristic delivery settings, with no speaker cloning or claim of exact acoustic matching. Repeated short generated lines use an in-memory cache of up to 24 buffers. No student signals, microphone or network service are involved. Use scripts/test-voice-auto.py with the local build served on port 5189 to check rendering, replay, voice change and lesson settings. Manually review Malayalam pronunciation, sound quality and device output before use.
