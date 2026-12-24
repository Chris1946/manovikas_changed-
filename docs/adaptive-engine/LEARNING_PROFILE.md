# Task 4B • Learning Profile

Teachers can open Students, choose a student and select Set preferences or Edit profile. The panel sits above Assessment History. It only writes after a teacher checks the review box and saves. Editing any field resets the check. Collapse keeps unsaved edits on the current page. Cancel restores the loaded values. Clear form prepares empty choices and requires another confirmed save. Save or cancel before navigating to another page.

The service reads the existing learning_profiles row using the adaptive bridge. Opening a student creates no profile. An existing research ID stays unchanged. Student details, scores, runner events and curriculum approvals are independent. A pre-save read detects a newer record. Reloading after an error requires discarding local edits. This check cannot prevent two simultaneous writes between the read and save.

## Meaning of the data

The preferences_json.profile4B fields retain explicit choices. An empty choice or UNSPECIFIED means no individual setting. An explicit no is distinct from an unset value. Communication, sensory preferences and input supports carry no assessment or diagnostic meaning. Never treat unknown as refusal, a need for help or a low skill score.

The language controls display the actual global settings, with Malayalam as the fallback when unavailable. A stored instruction language is a snapshot for compatibility. If profile4B.instructionLanguage is empty, future consumers should use the current app language. Preferences are recorded for future use. No live playback, activity layout, decision rules or assessment timing changes are applied here.

Preferences store four lists of interests, sound and motion preferences, input supports and prompts. Lists accept comma-separated text in Malayalam or English, up to 400 characters per field. Empty items and duplicate entries are removed. Notes are local free text limited to 1,500 characters. Avoid personal or medical details. The notes column is separate from the activity event stream. Protect the local database and backups. Review is a teacher action and is separate from research consent.

The accessibility field keeps explicit teacher-confirmed accommodations and unrelated legacy entries. The program never populates a preference from demographics, events or decision suggestions. No camera, microphone, external service, schema change or automatic export was added.

## Checks

Run npm run typecheck, npm run test:engine and npm run build. The profile suite covers unset defaults, isolation, existing data, save confirmation, invalid input, stale saves, failed writes, restart and clearing choices. Browser verification used synthetic students. A separate check used compiled Electron handlers with simulated IPC and real sql.js storage. Verify the native desktop interface on macOS before classroom use.
