# Rubatone: Requirements (draft 1)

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
5. The system shall include example pieces at several levels, each with its source and license shown.

### R2 Layers (fewer notes)
1. The system shall offer layers of every Score, from fewest to most notes.
2. When the user selects a layer, the system shall keep the bar lengths, the key, and the tempo of the original.
3. The notes of a simpler layer shall be a subset of, or a documented reduction of, the notes of the next fuller layer.
4. The user shall be able to choose each hand separately.

### R3 Listen
1. When the user presses play on any layer, the system shall play it in the browser at an adjustable tempo.
2. While playing, the system shall highlight the current note and finger.

### R4 Fingering before playing
1. When a layer is chosen, the system shall assign a finger to every note for the chosen hand size (small, medium, large).
2. The system shall show the fingering on the score and on an on-screen keyboard before the user plays.
3. When a passage needs a stretch, a hand shift, or a finger crossing that is hard for the chosen hand size, the system shall flag it before the user plays.
4. The user shall be able to override any finger, and the system shall recompute the neighbouring fingers.
5. When a Run shows repeated errors in a passage, the system shall offer to recompute the fingering for that passage.

### R5 Keyboard practice
1. The system shall let the user practice on a computer keyboard, where each key stands for a finger.
2. The system shall show upcoming notes as falling lanes per finger, and shall play the correct pitch when the right finger key is pressed on time.
3. Where the keyboard cannot register all keys of a chord pressed together, the system shall treat the chord as one lane.
4. The system shall judge each press as early, on time, or late, using timing windows that the user can widen or narrow.

### R6 Evaluation
1. When a Run ends, the system shall show accuracy for notes, rhythm, and steadiness of tempo per bar.
2. The system shall map results to ABRSM piano marking areas (to be verified against the official source) and shall give at most three concrete suggestions.
3. The system shall show where, in the Score, the user hurried or dragged.

### R7 Recording (optional)
1. Where the user uploads an audio or video recording, the system shall transcribe the notes and compare them with the Score using the same report as R6.

### R8 Privacy and licensing
1. The system shall not send an uploaded score or recording to a third party without the user's knowledge.
2. The repository shall contain only public-domain or openly licensed example scores, with attribution.

## Out of scope for this build
Reading hand position from video, scanning handwritten scores, multi-user accounts.

## Open questions
- Which grades and pieces form the example ladder (see journal of candidates).
- Which ABRSM marking criteria wording to use, once verified.
- How many keys the target keyboards register at once (test page needed).
