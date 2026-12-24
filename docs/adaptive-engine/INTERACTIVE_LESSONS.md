# Task 9 · Interactive lessons

From the dashboard open Start Learning, choose one of the 27 lessons and press Preview lesson. The new stage appears first. Preview has no student, camera or saved practice records. To keep practice history, choose a student and review the lesson with the teacher before starting.

## Try three different activities

1. In Maniyan’s journey choose either path. Pick the cow, then grass. Choose the ending. Use തിരുത്താം to undo a move. Press അടുത്തത് to continue to the existing introduction, optional teacher video, quiz and observation cards.
2. In Measurement games put 500 g and 200 g on the scale. Adding another 500 g would exceed the target. Instead add 200 g and 100 g. The beam levels at 1,000 g. Two 500 g weights also work.
3. In Sing and dance, compose four beats by selecting movement symbols. With sound enabled, replay the pattern. A learner may point to a symbol or have a teacher enter a choice. No movement detection or timed performance is required.

## Activities by module

| Module | Interactive practice |
| --- | --- |
| Language | Maniyan’s journey, animal clues, puppet dialogue, butterfly life cycle, boat journey |
| Environment | Match animals to habitats, connect ecosystem features, pair wildlife with food |
| Mathematics | Connect triangle corners, balance weights, fill two five-egg trays |
| Social skills | Helping dialogue, nature message, serve a sadya |
| Health and daily living | Practise asking an adult for help, locate dates on two sample packets |
| Vocational skills | Fish growth log, hatching sequence, copy a keychain pattern |
| Arts | Design a beaded ring, compose a movement song, assemble a turtle |
| Movement | Baton relay signals, choose a movement and request a break |
| Digital and observation skills | Animal QR hunt, build a picture story, count visiting birds |

## How the player works

Each lesson has a distinct original practice exercise linked by handbook activity ID. Exercises share 15 types of interaction. The controls use taps or keyboard buttons, with no compulsory drag, speaking or time limit. Some depict physical tasks through symbols. The teacher still needs to demonstrate and observe the real task. Review the language, materials and teaching sequence with the school. These examples are not official replacements for the handbook.

Creative choices remain ungraded. In directed rounds a mistake keeps the learner on the same step. The adaptive setting can reduce choices where appropriate and outline a valid move after two misses. Shape positions and bead patterns retain their full layouts. Undo reverses one accepted move. Pause preserves the board. Skip continues into the existing lesson. Narration for new lines uses an installed Malayalam voice or offline synthesis. The instruments use local Web Audio. Visual prompts remain usable with sound off.

The QR hunt displays three local SVG codes containing short English facts. Tapping a code reveals its Malayalam clue. The app never turns on a scanner for this exercise. A teacher can demonstrate a separate scanner if available. The sample packet dates are fictional. The fish growth and bird counts are sample observations.

## Data and testing

The player uses the existing practice session. PLAY_ACTION events record a fixed item label, activity ID, action (placed, created, retry, undo or reveal) and position. The stage records Practised or Skipped, separate from graded questions and teacher observations. Selecting the correct image cannot certify a practical objective. The existing support recommendations use the later quiz attempts. No new database or camera permission was added.

The activities are defined in src/learning-engine/play/activities.ts and displayed by src/pages/teacher/Play.tsx. Run npm run verify:all. With dist served on port 5189, run python3 scripts/test-handbook.py with Playwright Chromium and ffmpeg, and python3 scripts/test-support.py for the skip path and session recommendations. Real device audio, QR scanning with an external phone, teacher validation and in-person testing remain separate.
