# Model data v1

## What the model does

The existing offline MediaPipe worker provides transient landmark measurements. No raw video, microphone samples, face images or identity embeddings enter the model dataset. The new temporal CNN takes four consecutive tracking availability fractions, from 0 to 1. It characterises signal coverage only. The four classes are steady coverage, low coverage, coverage dropping and coverage recovering. The classes are illustrative telemetry, never learning labels.

The model uses six width-two convolution filters, ReLU and a dense four-output classifier. The 18 hidden activations are exported with each eligible four-second segment. Source code and reproducible synthetic training are in scripts/train-coverage.py and electron/lib/vectors.ts. Running the Python script from the root with NumPy regenerates electron/lib/coverageWeights.json. It reads no student data. Synthetic prototypes are deliberately simple and do not establish real-world accuracy. For decisions about missing data, inspect the measured values first.

## Permission and use

Select one student in Admin → Camera to record documented camera permission. Select the same student in Research and Model data for research export and separate model research permission. Eligibility begins at the latest of these three grant times. Preview and download recompute eligibility. Stop or withdraw any of the three grants to prevent further model downloads. Withdrawing research-only permission leaves ordinary camera permission unchanged. To stop observations revoke camera permission or use the session stop control. Permission withdrawal does not recall manual downloads or erase backups. Track those copies separately.

The dashboard reads up to the 2,000 most recent local camera windows for that participant. The preview shows the last 12 eligible records. Each download requires a new purpose confirmation and the admin password. Data is sensitive and pseudonymous. Do not send student data to public LLMs. There is no background upload, automatic fine-tuning or automatic classroom decision from this model.

## NDJSON fields

Each line is a JSON object with schema mv-window-v1, modelVersion synthetic-coverage-v1, a fresh random participant code per file, per-file session alias, sequence number, optional allowlisted handbook lesson code, durationMs, quality, fields, values, mask, model and summary. Dates, raw student and session identifiers, names, face templates and arbitrary text are excluded. Summary is generated locally from the structured values and can be read by a text model. These vectors cannot be inserted into arbitrary LLM embedding layers.

The six values are yaw, pitch and roll in degrees, movement magnitude in degrees, change in relative face size and valid sample fraction. A mask of zero indicates null. Multiple faces mask the whole vector. Poor or unknown quality masks pose and motion. Never substitute zero for missing measurements. The CNN uses only nonempty one-second coverage fractions. It resets at gaps, partial windows, multiple participants and changes in session, trial or activity. Its output can be null even when an individual window contains valid measurements. The vector export and learning export have independent pseudonyms. Do not assume they join across files.

For future supervised research define the target, collect genuinely independent labels under specific approval and split by participant before preparing overlapping sequences. Keep participant grouping in a controlled study process as download codes rotate. Review bias, missingness and false positives. No confusion, engagement, emotion, diagnosis or skill scores can be inferred from this demonstration. Do not use its own predictions as ground truth.

## Checks

Run npm run verify:all. Serve dist on port 5189 with python3 -m http.server 5189 --bind 127.0.0.1 -d dist. With Python Playwright and Chromium installed, run python3 scripts/test-admin.py in another terminal. Other regression scripts cover the handbook, runner, support suggestions, permissions, painting and sound. They use synthetic profiles. Mac hardware and school validation remain separate.
