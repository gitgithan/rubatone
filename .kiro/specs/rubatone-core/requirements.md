# Rubatone: Requirements (draft 2)

Rubatone helps piano learners get a piece into their hands faster. It reads a PDF score, simplifies it in steps, shows a fingering that fits the learner's hand before they play, and trains rhythm and finger order on a computer keyboard for people without a piano.

## Users and pain points
- **Learners of any level, with or without a piano at home.** Level is a setting, not a filter.
- **Pain 1:** "I find out my fingering is wrong only after I have played the passage."
- **Pain 2:** "There are too many notes, so I cannot get the basic coordination and rhythm down."
- **Also:** people returning to a piece they forgot, and students preparing for graded exams (ABRSM first).

## Glossary
- **Score:** the notes, durations, hands, and bars of a piece.
- **Layer:** a simplified version of the score (for example melody only, melody plus bass, full).
- **Fingering:** a finger number (1 to 5) for every note, per hand.
- **Run:** one play-through of a layer, with timed key presses.

## Requirements (EARS)

### R1 Score import
1. When the user uploads a PDF of a piano score, the system shall produce a Score with notes, durations, hands, key signature, time signature, and bars.
2. When a bar's note durations do not add up to the time signature, the system shall repair the bar when a single most likely fix exists, and otherwise mark the bar as needing review.
3. When the user opens a bar marked for review, the system shall let the user correct pitches and durations and shall replay the corrected bar.
4. If the PDF cannot be read, then the system shall say so and offer the bundled example pieces.
5. The system shall include four well-known example pieces, one per era, each an opening of about 20 seconds, from easy to harder (Baroque, easy: Minuet in G, BWV Anh. 114, bars 1-8; Classical, middle: Beethoven, Moonlight Sonata, 1st movement, bars 1-6; Romantic, middle-harder: Chopin, Nocturne Op. 9 No. 2, bars 1-4; 20th century, harder: Debussy, Clair de Lune, bars 1-5), each with its source and license shown.

### R2 Layers (fewer notes)
1. The system shall offer layers of every Score, from fewest to most notes.
2. When the user selects a layer, the system shall keep the bar lengths, the key, and the tempo of the original.
3. The notes of a simpler layer shall be a subset of, or a documented reduction of, the notes of the next fuller layer.
4. The user shall be able to choose each hand separately (left only, right only, both).
5. Layer 1 shall have no more than one note sounding at a time per hand. In layer 1 the left hand keeps only the lowest note on beat one of each bar, lengthened until the next kept note or the end of the bar.

### R3 Listen
1. When the user presses play on any layer, the system shall play it in the browser at an adjustable tempo.
2. While playing, the system shall highlight the current note and finger.

### R4 Fingering before playing
1. When a layer is chosen, the system shall assign a finger to every note for the chosen hand size: small (comfortable reach of an octave, 12 semitones), medium (a ninth, 14), large (a tenth, 16).
2. The system shall show the fingering on the score and on an on-screen keyboard before the user plays.
3. When a passage needs a stretch beyond the chosen reach, a hand shift of an octave or more on the same finger, or larger than an octave, between consecutive notes, a thumb on a black key, or a finger crossing other than the thumb, the system shall flag it before the user plays, naming the bar and the reason.
6. The fingering for a whole piece shall be computed in under one second in the browser for the three example pieces.
4. The user shall be able to override any finger, and the system shall recompute the neighbouring fingers.
5. When a Run shows repeated errors in a passage, the system shall offer to recompute the fingering for that passage.
7. The system shall include a hand-size check that draws piano keys at real size on the screen so the user can lay a hand on it:
   - First, calibration: the user holds a bank card (ISO/IEC 7810 ID-1, 85.60 mm wide) against the screen and drags a slider until the outline matches. The scale is saved on the device.
   - Then the system draws white keys 23.5 mm wide (an octave of 7 white keys is about 165 mm) with black keys in place, from C up to the E a tenth above, with markers on the octave (C), ninth (D) and tenth (E).
   - The user puts the thumb on the first C and taps the furthest key the little finger reaches comfortably. The system sets the hand size: octave = small, ninth = medium, tenth or more = large. Less than an octave is treated as small, with a note that some octave flags will be expected.
   - If the screen is too narrow for a tenth at real size, the system shall say so and let the user pick the size by hand.
   - The user can skip the check and choose a size directly. The chosen size feeds R4.1.

### R5 Keyboard practice
1. The system shall let the user practice on a computer keyboard, where each key stands for a finger: left hand A S D F for fingers 5 4 3 2, right hand J K L ; for fingers 2 3 4 5, and Space for both thumbs. These nine keys sit on the typing home row and the space bar, which most keyboards register together.
   - A note is played by pressing its key on time and holding it for the note's length.
   - Because both thumbs share Space, a thumb note counts as pressed on time if Space is already held when the note is due. Known limitation, shown in the app and README: the game cannot tell the left thumb from the right, and cannot check that a thumb was re-struck while the other thumb holds Space.
2. The system shall show upcoming notes as falling lanes per finger, and shall play the correct pitch when the right finger key is pressed on time.
3. Where the keyboard cannot register all keys of a chord pressed together, the system shall treat the chord as one lane.
4. The system shall judge each press as perfect (within 50 ms), good (within 120 ms), early or late (beyond 120 ms), or missed, with windows that the user can widen or narrow.
5. The system shall let the user slow the tempo to 50 percent and loop any range of bars.
6. The system shall include a keyboard check: a picture of the whole keyboard that lights each key the browser sees held, shows the largest set of keys held together, and lets the user pin a set of keys and confirm they all register together. It shall show whether the nine game keys register together, and state that some keyboards cannot (key ghosting, or a 6-key limit on many USB and Bluetooth keyboards).
7. The system shall remember which game-key combinations the keyboard check saw registering, and the most held at once. For the chosen piece, layer and hands, the practice screen shall show how many keys are held at once. It shall warn when a combination has not been tested, with a link that opens the check with those keys pinned. When the passage needs more keys than the keyboard registered, it shall say so and suggest a lower layer, one hand, or an N-key-rollover keyboard. The keyboard check shall show which demo pieces and layers this keyboard can play. The run report shall say when misses fell on untested combinations.

### R6 Evaluation
1. When a Run ends, the system shall show accuracy for notes, rhythm, and steadiness of tempo per bar.
2. The system shall map results to ABRSM piano marking areas (to be verified against the official source) and shall give at most three concrete suggestions.
3. The system shall show where, in the Score, the user hurried or dragged.

### R7 Recording (optional)
1. Where the user uploads an audio or video recording, the system shall transcribe the notes and compare them with the Score using the same report as R6.

### R9 Learn by masking (user feedback, wave 2)
1. The system shall show the full score at every layer. Notes outside the chosen layer shall be shown in grey (masked) and not judged, so the learner sees the main line, then the bass, then the harmony, and where the complexity comes from.
2. When the user steps from layer 1 to layer 4, the same piece and bars shall stay in view; only which notes are masked changes.
3. The demo shall need only two or three pieces, each learned through its layers.
4. Fingering shall be computed once on the full score. A note shall keep the same finger in every layer and bar range, and a learner's override shall apply in every layer, so what is learned in a simpler layer transfers to the fuller ones.
5. When a layer above 1 is chosen, the system shall be able to highlight the notes that layer adds over the layer below, on the sheet music and the piano roll, and list how many it adds in each bar. Layers nest, so stepping up only adds notes; notes held longer in layer 1 and played at written length above are counted separately.
6. Only one comparison shall be highlighted at a time (notes added by the layer, or fingers that change between a small and a large hand), always in the same accent colour, and every highlight shall also be listed in text so colour is never the only cue.

### R10 Read while playing (user feedback, wave 2)
1. The system shall show the piece as sheet music (treble and bass staves, note values, rests, key and time signature) in the preview and during the game, so the learner can read ahead and see how long each note lasts.
2. The finger number of every note in the chosen layer shall be printed on the sheet music and on the falling notes.
3. While playing or listening, a cursor on the sheet music shall follow the current position.

### R11 Sound and defaults (user feedback, wave 2)
1. Playback and key presses shall use a sampled acoustic piano, not a synthesizer.
2. The practice screen shall open with both hands selected.

### R12 PDF preview and line selection (user feedback, wave 3)
Detail, design and tasks: `.kiro/specs/pdf-preview/`. This refines R1.1 and R1.4 for speed.
1. When the user chooses a PDF, the system shall show a thumbnail of each of the first 8 pages in the browser before anything is sent.
2. When the user drags across whole lines of music (staff systems, from clef to end of line) on a page, the system shall add a box; boxes are at least one staff high, at most 12, ordered by page then position.
3. When the user starts reading, the system shall render each box at 300 dpi in the browser and send only those images; the service shall read each image in its own container at the same time and return the results in box order, which the system joins into one Score.
4. The service shall validate every image (PNG signature, count, size in bytes, pixel count, minimum height) before starting any container, and shall answer with the standard error envelope and a stable code; the daily rate limits are shared with the whole-PDF upload.
5. While reading, the system shall show progress for each image and overall.
6. The system shall always offer to read the whole page or the whole PDF instead.
7. The picker shall be usable with the keyboard alone (select a page, a default box per page, resize and remove boxes) and shall announce changes.
8. Before sending, the system shall say which part of the file leaves the device and that it is not kept after the job (see R8.1).
9. The claimed speed-up shall be stated only after it has been measured (see pdf-preview tasks PV9).

### R13 Only sheet music is read (user feedback, wave 3)
Bugfix and review: `.kiro/specs/sheet-music-guard/`.
1. Before uploading, the system shall check every selected line (or every page, for a whole-PDF read) for five-line staves, and shall refuse a selection without one, saying which and why, and send nothing.
2. The service shall run the same check before reading an image, skip reading an image with no staff, and answer `NOT_SHEET_MUSIC` when a selection is not music or when no page of a PDF is; pages without music (a title page) are dropped.
3. The check shall accept real printed music, including beams touching a staff line, a short last system and scans skewed by up to 1°, and shall refuse text, photos, lined paper and blank pages. The TypeScript and Python detectors shall agree on a shared fixture.

### R14 Saved scores (user feedback, wave 3)
1. When a reading finishes, the system shall keep the readings and the learner's finger changes in this browser only (IndexedDB), listed under "Your scores", with a way to delete each.
2. When the same PDF and the same selection are read again, the system shall open the saved copy without uploading.
3. Anything read back from storage shall be validated; a malformed entry is dropped, never trusted.

### R15 Playback follows the learner (user feedback, wave 3)
1. While listening, a change of layer, hands or tempo shall take effect at once.
2. The tempo shall range from 30% to 200%.
3. When the learner clicks the sheet or empty space on the piano roll, listening shall start from there; while playing, it shall jump there at once. A click on a note selects it instead.
4. A voice that overruns its bar by exactly 3/2, made of standard note values, shall be read as triplets (simile triplets in printed editions); see `.kiro/specs/simile-triplets/`.

### R16 Export (user feedback, wave 3)
1. The system shall export the version being practised (layer, bars, hands) with its fingering, as a printable page (print or save as PDF) and as MusicXML.
2. The export shall hold exactly the practised notes, in ink with no masking colours, with the piece title and a subtitle naming the layer, bars, hands and hand size.

### R8 Privacy and licensing
1. The system shall not send an uploaded score or recording to a third party without the user's knowledge.
2. The repository shall contain only public-domain or openly licensed example scores, with attribution.

## Out of scope for this build
Reading hand position from video, scanning handwritten scores, multi-user accounts.

## Open questions
- Which ABRSM marking criteria wording to use, once verified.
- Resolved: thumb keys. Separate thumb keys were tested on one laptop; at most 9 keys registered together, and ' failed while K L ; were held. Both thumbs now share Space (R5.1).
