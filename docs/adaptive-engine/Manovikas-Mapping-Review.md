# Manovikas • Task 1B.3 mapping review
Independent source review of the uploaded snapshot. No student records used. These are draft design recommendations for staff, with no publication or scoring changes.
## How to read the table
Current is the resolver output. Suggested is one possible first route to practise the objective. Match, Order and Choice are candidates for existing controls with new content. They still need Malayalam-only presentation, correct feedback, access checks and testing. Teacher means a teacher records the action or reviews a response. New tool means that full digital delivery would need another control or a verified integration. Paper or supervised tasks can still work. No row is approved.

| Route | Count |
|---|---:|
|Match|12|
|Teacher|60|
|Order|7|
|Choice|12|
|New tool|12|

## Engineering checks
The existing 143 tests, TypeScript and production build passed. A separate check joined handbookDraft(), all 28 seeded IDs and categories from electron/lib/db.ts, and ACTIVITY_MAPPINGS. validateCurriculum rejected all six activity–objective links in the five entries. See handbook.ts line 66 and curriculum/index.ts line 152.
Use activity IDs and supported modes for compatibility. Do not bypass validation by accepting all categories. Keep draft lookups separate from student eligibility. Replace regex-based fallback labels with reviewed decisions and keep unresolved rows explicit. Test mixed direct/configurable cases and archived entries.
The first recommended pilot is M02A01-O01. Configure distinct habitat pairs, confirm the actual target prompt and feedback, and use new examples. Do not infer practical performance from a screen answer.

## Module 1

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M01A01-O01 | Read domestic animal names | unmapped | Match | Pair പൂച്ച with 🐈 and നായ with 🐕. No spoken target or duplicated text label. |
| M01A01-O02 | Write animal names | unmapped | Teacher | Use an unprompted picture and observe typing. Copying a displayed target changes the task. |
| M01A01-O03 | Explain how a domestic animal helps | unmapped | Teacher | Gives one example and records it in words or symbols. |
| M01A01-O04 | Build a sentence | unmapped | Order | Use Malayalam word tiles. Allow other valid sentences through teacher review. |
| M01A02-O01 | Classify animals using their characteristics | unmapped | Teacher | Observe grouping by a named property. One-to-one pairs cannot represent shared categories. |
| M01A02-O02 | Extend an animal song | unmapped | Teacher | Contributes a new line related to the animal. |
| M01A02-O03 | Describe an animal through clues | unmapped | Teacher | Provides a distinctive clue without naming the animal. |
| M01A03-O01 | Describe a reptile | CONFIGURABLE | Teacher | Ask for a feature of the reptile. Naming or copying its name is insufficient. |
| M01A03-O02 | Perform a puppet scene | unmapped | Teacher | Moves a puppet or supplies a line at the chosen point. |
| M01A03-O03 | Identify reptiles by name | CONFIGURABLE | Choice | Show a reptile symbol and offer distinct names. Ask for recognition only. |
| M01A04-O01 | Identify the butterfly life cycle | unmapped | Order | Use scrambled Malayalam stage labels. Offer physical picture cards if reading is a barrier. |
| M01A04-O02 | Recognise the featured writers | unmapped | Teacher | Pairs a familiar writer with a portrait or work. |
| M01A04-O03 | Participate in the song | unmapped | Teacher | Joins a chosen line using voice, rhythm or signs. |
| M01A04-O04 | Identify and label insects | unmapped | Teacher | Check both identification and original written output. Do not show the word to copy. |
| M01A05-O01 | Share a travel experience | unmapped | Teacher | Communicates one remembered detail of a trip. |
| M01A05-O02 | Express a feeling about a trip | unmapped | Teacher | Communicates a self-chosen feeling or reaction to one event. |
| M01A05-O03 | Use observation and imagination | unmapped | Teacher | Identifies a visible detail and imagines what might happen next. |

## Module 2

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M02A01-O01 | Identify animal habitats | unmapped | Match | Choose unique animal and habitat pairs. Avoid ambiguous habitats. |
| M02A01-O02 | Connect a feature to its function | unmapped | Match | Match one feature with one function using distinct alternatives. |
| M02A01-O03 | Compare animals across habitats | unmapped | Teacher | Points out one difference between animals living in different places. |
| M02A01-O04 | Explain fish adaptations | unmapped | Match | Match fins with movement and gills with breathing. Assess explanation separately. |
| M02A01-O05 | Tabulate features by region | unmapped | New tool | A multi-column chart needs grid entry or teacher recording. |
| M02A02-O01 | Describe dependence within an ecosystem | unmapped | Teacher | Shows how one creature depends on a tree. |
| M02A02-O02 | Describe an ecosystem | unmapped | Teacher | Shows living things and their surroundings as parts of one system. |
| M02A02-O03 | Connect living and nonliving elements | unmapped | Match | Match specific uses to nonliving resources with unambiguous pairs. |
| M02A02-O04 | List organisms by habitat | unmapped | New tool | Support adding several observations per habitat in a table. |
| M02A02-O05 | Explain habitat loss and protection | unmapped | Teacher | Connects a change to its effect and proposes one protective action. |
| M02A03-O01 | Identify wildlife feeding habits | unmapped | Match | Use an animal and food set with a single supported answer per pair. |
| M02A03-O02 | Recognise wildlife diversity | unmapped | Choice | Ask which of two pictured animals has a visible feature. |
| M02A03-O03 | Match wildlife to habitats | unmapped | Match | Use a different habitat per animal for this exercise. |
| M02A03-O04 | Discuss animal welfare | unmapped | Teacher | Gives a reason for protecting an animal or its habitat. |

## Module 3

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M03A01-O01 | Recognise geometric shapes | unmapped | Choice | Use distinctive shape symbols with a Malayalam prompt. Move to real objects for transfer. |
| M03A01-O02 | Find shapes in structures | unmapped | Teacher | Traces a familiar shape within a larger design. |
| M03A01-O03 | Count sides and corners | DIRECT | Teacher | Use a visible quadrilateral and observe counting of both sides and corners. Do not use stars. |
| M03A01-O04 | Measure and compare sides | unmapped | Teacher | Aligns a ruler and reports side lengths of a rectangle or square. |
| M03A02-O01 | Use metric measurements | unmapped | Teacher | Compares two measured weights using the same unit. |
| M03A02-O02 | Solve a practical multiplication problem | unmapped | Choice | Ask for a total for equal groups. Confirm the strategy separately. |
| M03A02-O03 | Show addition and subtraction steps | unmapped | Teacher | Shows the steps for finding a total or remainder. |
| M03A02-O04 | Use place value in calculations | unmapped | New tool | Provide place-value columns or use physical number cards. |
| M03A03-O01 | Show multiplication as repeated addition | unmapped | Teacher | Shows that two groups of five total ten. |
| M03A03-O02 | Read a Roman numeral clock | unmapped | New tool | A clock with adjustable Roman numerals and hands requires a visual display. |
| M03A03-O03 | Identify measurement units | unmapped | Match | Pair a measurement with its appropriate unit. |
| M03A03-O04 | Practise a sale | unmapped | Teacher | Uses quantity and price in a pretend egg sale. |

## Module 4

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M04A01-O01 | Cooperate in a role play | unmapped | Teacher | Contributes an agreed action to a group scene. |
| M04A01-O02 | Show environmental awareness | unmapped | Teacher | Identifies a scene showing how to protect nature. |
| M04A02-O01 | Identify a caring action towards an animal | unmapped | Choice | Offer a concrete scenario and plausible alternatives. Record the choice only. |
| M04A02-O02 | Discuss a news item | unmapped | Teacher | Contributes one relevant idea from an animal news story. |
| M04A02-O03 | Identify a personal environmental responsibility | unmapped | Choice | Allow personal choice without a single correct answer. |
| M04A03-O01 | Welcome a guest | unmapped | Teacher | Greets a guest by a chosen communication method. |
| M04A03-O02 | Share hosting duties | unmapped | Teacher | Completes an agreed role alongside a peer. |
| M04A03-O03 | Thank another person | unmapped | Teacher | Expresses thanks in a chosen communication mode. |
| M04A03-O04 | Identify and arrange dishes | unmapped | Teacher | Observe real placement on a leaf or implement a spatial layout. |
| M04A03-O05 | Reflect on participation | unmapped | Teacher | Describes a contribution they chose to make. Do not score confidence. |

## Module 5

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M05A01-O01 | Recognise a potentially dangerous situation | observed | Teacher | Indicates when to seek adult help in a supervised pretend scenario. |
| M05A01-O02 | Recognise the purpose of first aid | observed | Teacher | Indicates the need for trained help in an educator-reviewed role play. |
| M05A02-O01 | Locate the expiry date on packaging | unmapped | Teacher | Use two real packages. A date-choice question cannot show where a learner looked. |
| M05A02-O02 | Trace milk from production to use | unmapped | Order | Use an ordered production chain with a clear start and finish. |
| M05A02-O03 | Explain food safety | observed | Teacher | Indicates why a package needs checking using a teacher-reviewed example. |
| M05A02-O04 | Recognise a nutritional property of milk | unmapped | Choice | Use an educator-reviewed prompt and alternatives. |

## Module 6

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M06A01-O01 | Describe fish pond preparation | CONFIGURABLE | Order | Replace letters with shuffled pond preparation stages. Assess sequence only. |
| M06A01-O02 | Discuss water quality | observed | Choice | Present a water-quality question. A teacher-supplied chart alone does not require observation. |
| M06A01-O03 | Identify freshwater fish habitats | unmapped | Match | Pair freshwater examples with appropriate habitats. |
| M06A01-O04 | Recognise how a small farm earns income | unmapped | Match | Pair each farm product with a plausible buyer. |
| M06A01-O05 | Record fish growth | new | New tool | Dated log with persistent entries or paper record. |
| M06A02-O01 | Identify stages of chick development | unmapped | Order | Use stage labels for sequencing. Use picture cards to assess photo ordering. |
| M06A02-O02 | Recognise poultry farming as work | unmapped | Match | Match a farm task with its product. |
| M06A02-O03 | Record observations during incubation | unmapped | New tool | Dated incubation log or teacher-recorded observations. |
| M06A02-O04 | Identify chick care needs | observed | Match | Match chick needs to care resources using teacher-reviewed examples. |
| M06A03-O01 | Wind thread for a keychain | unmapped | Teacher | Completes a demonstrated winding step. |
| M06A03-O02 | Select reusable materials | unmapped | Choice | Offer pictured material options and ask which can be reused. |
| M06A03-O03 | Discuss costs and value | unmapped | Teacher | Identifies a material cost for a handmade product. |
| M06A03-O04 | Plan keychain production | unmapped | Order | Use scrambled production stages. Making the keychain needs separate evidence. |

## Module 7

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M07A01-O01 | Thread beads for a dreamcatcher | unmapped | Teacher | Threads a bead using an accessible grip. |
| M07A01-O02 | Create an original design | unmapped | Teacher | Chooses a colour combination or arrangement for the hoop. |
| M07A01-O03 | Maintain a winding pattern | unmapped | Teacher | Resumes the demonstrated pattern at the next position. Record actions only. |
| M07A02-O01 | Express an idea through song or movement | unmapped | Teacher | Chooses a movement or vocal contribution to a song. |
| M07A02-O02 | Decorate a paper plate | unmapped | Teacher | Applies colour to a chosen section using an accessible tool. |
| M07A02-O03 | Move with a song | unmapped | Teacher | Repeats a chosen movement to the beat. |
| M07A02-O04 | Use words from the song | unmapped | Teacher | Uses one song word in a new phrase or symbol sequence. |
| M07A03-O01 | Construct a model from reused materials | unmapped | Teacher | Chooses a reused material for a model part. |
| M07A03-O02 | Recognise model structures | unmapped | Teacher | Matches a turtle or trophy part to its position on the model. |
| M07A03-O03 | Assemble a craft model | unmapped | Teacher | Positions a prepared piece using a chosen grip or support. |
| M07A03-O04 | Explain reuse and waste reduction | unmapped | Teacher | Indicates how reusing a shell reduces waste. |

## Module 8

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M08A01-O01 | Participate in a group movement game | unmapped | Teacher | Performs an agreed accessible movement on a turn. |
| M08A01-O02 | Choose a game strategy | unmapped | Choice | Present two routes with a clear rule before asking for a choice. |
| M08A01-O03 | Respond to a game signal | unmapped | Teacher | Responds to a chosen visual or spoken signal without a speed score. |
| M08A01-O04 | Follow the play sequence | unmapped | Order | Use the rules of one game to order turns. Real game participation needs observation. |
| M08A01-O05 | Cooperate during a relay | unmapped | Teacher | Passes the turn to a teammate in an accessible way. |
| M08A02-O01 | Practise balance through exercise | observed | Teacher | Demonstrates a teacher-selected adapted balance exercise. |
| M08A02-O02 | Practise strength and endurance | unmapped | Teacher | Repeats an educator-adapted movement within chosen limits. |
| M08A02-O03 | Follow exercise cues | unmapped | Teacher | Uses a cue to move to the next step. Do not infer attention. |
| M08A02-O04 | Choose a relaxation activity | unmapped | Choice | Offer rest, continue and stop with no scored answer. Never infer stress. |

## Module 9

| ID | Objective | Current | Suggested | Proposed task or evidence |
|---|---|---|---|---|
| M09A01-O01 | Retrieve information using a QR code | unmapped | New tool | Use a local QR reader or observe real scanning. Opening a picture is insufficient. |
| M09A01-O02 | Identify an animal fact | unmapped | Choice | Display a fact before asking for retrieval. Avoid leaking the answer. |
| M09A01-O03 | Organise digital information | observed | New tool | Use a sandboxed folder chooser or observe saving in a supervised environment. |
| M09A01-O04 | Solve a search task together | unmapped | Teacher | Shares a clue or a search result with a partner. |
| M09A02-O01 | Represent information visually | unmapped | New tool | Image ordering needs movable illustrations or physical cards. Current order mode uses strings. |
| M09A02-O02 | Operate a digital tool | unmapped | New tool | Observe actual file opening or provide a controlled file picker. |
| M09A02-O03 | Create an illustrated story | unmapped | New tool | A story canvas should allow alternative endings. Use teacher review. |
| M09A03-O01 | Make a bird feeder using reused materials | observed | Teacher | Contributes a supervised step to making a bird feeder. |
| M09A03-O02 | Explain bird protection | unmapped | Teacher | Communicates a reason to protect local birds. |
| M09A03-O03 | Assemble a prepared feeder part | observed | Teacher | Positions one prepared part during a supervised demonstration. |
| M09A03-O04 | Observe feeder visits | unmapped | New tool | Use a dated visit log including explicit no-visit observations. |
