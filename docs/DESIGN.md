# TriviumAPI design guide

The same book-shaped constellation appears on a category card, beside a question, on a scorecard and in Star Atlas. Each time, it answers a different question. *What am I choosing? What am I playing? What did I finish? How much have I learned?*

That continuity is the main design choice behind Trivium. Cards represent things a player can pick up and use. Stars record what happened over time. The biggest movements happen when a card changes hands or a star changes state. Once a player starts reading, the question gets the space.

![The Midnight Play screen with a five-question Mixed round, the main navigation and the question-mark deck](images/design/play.png)

*The two most important numbers here are 5 and 843. Five is the commitment the player is making. The other number describes the pool the deck can draw from.*

[Choosing a round](#choosing-a-round) · [Answering questions](#answering-questions) · [The scorecard](#the-scorecard) · [Study tools](#study-tools) · [Daily Challenge](#daily-challenge) · [Standings and statistics](#standings-and-statistics) · [Star Atlas](#star-atlas) · [Reward gallery](#reward-gallery) · [Themes](#themes) · [Motion and access](#motion-and-access)

## Choosing a round

### Two ways to choose, one selection

The desktop Play panel gives a little more than half its width to setup. A returning player can read down the left side, confirm the mode, category, length and feedback setting, then start. The right side offers a more exploratory way to make the same decision.

| Mixed | Mid-shuffle | General knowledge |
| --- | --- | --- |
| ![The question mark at rest](images/design/theme-midnight.png) | ![The question mark travels left as the next face comes forward](images/design/shuffle.png) | ![The book constellation and General knowledge card settle into place](images/design/revealed.png) |

Clicking advances one category. Dragging sideways gives a peek, a short pull can spring back, and a fast flick carries momentum. The outgoing card moves behind the stack, so the player can see where the next one came from. Rapid clicks speed up the sequence. After the last category, the question mark returns.

The **Category** field, deck face, available count and sky follow the same choice. Round length and feedback stay in place when applicable. A single category gets its own constellation. Mixed leaves the sky clear of category symbols, which keeps the question mark legible and avoids suggesting a particular topic.

**View all cards** serves a player who knows what to look for. The cards spread out from the deck and fold back after selection. Each face combines a drawing, a name, a count and a background pattern. The book, musical notes and hourglass remain recognizable even when their colors change.

![Dawn category picker showing ten engraved cards with their constellations and available question counts](images/design/hand.png)

*In Dawn, dark ink and pale paper keep the labels readable across all ten category colors. The counts let a player compare the scope of two subjects before choosing.*

### Keep the first decision small

Practice offers **3**, **5**, **10** and **All**. Changing the length adds or removes visible card edges. The stack caps the number of extra edges at twelve, which keeps a large bank from swallowing the illustration. The exact number stays in text.

**Question sources** folds away the less common decisions. Mixed can include a subset of categories. With **All**, supported categories can narrow the bank to ISA quizzes, OS quizzes and exams, or OS lectures. Changing a filter rolls the digits that changed. The count by **Start quiz** lets the player catch an unexpectedly small pool before starting.

**Instant feedback** uses a gray track when off, the theme accent when on and a white thumb at both ends. Position and color each carry the state. The browser remembers a player's Practice setup, including source filters, so repeating yesterday's exercise takes fewer decisions.

### Navigation follows the task

| Where | What belongs there | Design reason |
| --- | --- | --- |
| Play | Practice, Daily Challenge, custom exam, friend challenge | Choose the rules for a round. |
| Study | Smart Review, bookmarks, mistake notebook, flashcards | Return to questions with a particular purpose. Saved and due counts help a player decide where to start. |
| Explore | Leaderboards, Daily standings, Star Atlas, Daily collection, achievements, API docs | Look beyond the current round. |
| Settings and the player menu | Appearance, motion, sound, keyboard controls, statistics, Star Atlas, preferences and player identity | Keep device preferences and personal history within reach across pages. |

The same header returns on the scorecard, standings, statistics and Star Atlas. During a question, navigation recedes. **Focus** hides the remaining header and decoration for that round. The Study menu keeps secondary destinations off the bottom of the setup form, leaving **Start quiz** as its clear endpoint.

## Answering questions

![Eclipse desktop question with 25% crossed out, 75% selected, a progress strip and keyboard hints](images/design/question.png)

*The player has ruled out A and selected D. The check here means “selected.” Grading adds explicit feedback after the answer is checked.*

### Let the content determine the layout

A short prompt can be large enough to read at a glance. A prompt over 78 characters or containing a line break switches to a denser reading style. Short choices fit in pairs. A long, multiline or illustrated answer moves the set to one column so the player can compare complete statements.

On wide screens, an image can sit beside the choices. Code keeps its line breaks and uses syntax coloring. A source image opens in a viewer with zoom, pan and **Fit**. The copy control exports the prompt and choices as a PNG, useful for discussing a technical question without copying the entire interface.

| On a phone | Returning to an earlier question |
| --- | --- |
| ![The same Eclipse question at phone width, with stacked answers and a wide Next question button](images/design/mobile.png) | ![Dawn progress preview showing a Roman numeral question, the player's choice, a Locked label and Go to question](images/design/preview.png) |
| The action bar sticks to the bottom on small screens and allows for the device's safe area. The next action stays reachable while the choices scroll. | The preview repeats the prompt and the player's choice. **Locked** tells the player what they can do before they jump back. |

### Make it safe to change your mind

- **Select or undo.** A letter tile, tinted surface and check mark move together. Select a radio answer again to undo it, or use **Clear answer**. Multiple-answer questions show how many choices are selected. A point requires the exact set.
- **Eliminate.** The strike follows each wrapped line. Muted text, a dashed edge and an undo icon keep a discarded option distinguishable from an untouched one. The player can bring it back.
- **Skip and return.** A blank question offers **Skip question** when another question needs attention. Practice returns to unfinished work before scoring. The current position and answered count are separate, so jumping to question five does not imply that four answers are complete.
- **Check.** In Practice with Instant feedback, a correct check advances immediately. A miss pauses to show the correct choice. A checked answer stays locked on return, even after resuming. With feedback off, selections can be revised before submission.

For up to 20 questions, the progress strip gives each question a segment. A filled segment records an answer, a dashed hatch records a skip and an outline marks the current position. Longer rounds use a continuous meter. The strip stays a single keyboard stop either way. Hover or use the arrow keys to preview, then select the preview or press **Enter** to jump. Touch opens the preview first, which gives a player a chance to confirm a small target.

### Four ways to save a thought

| Control | What the player wants | What happens later |
| --- | --- | --- |
| Mark for review | “Check this before I move on.” | A flag follows the question into the exam grid or the scorecard’s Marked filter. |
| I guessed | “I might have been lucky.” | A correct guess in an eligible round comes back in Smart Review tomorrow. |
| Bookmark | “Keep this one.” | It joins a personal deck tied to the player key. |
| Report | “Something about this question needs fixing.” | An administrator receives the issue and optional note against that question version. |

A refresh can restore the round in the same tab. **Save & exit** in Practice keeps the order, answers, guesses, flags and checked state for the same player key on another device. **Discard & exit** deletes the unfinished attempt. The dialog offers **Keep playing** first because losing a long round is costly.

## The scorecard

![Dawn scorecard showing 3 of 5, 60% accuracy, a two-answer streak, rank, two misses and a marked first question](images/design/score.png)

*The setup panel's two columns return. The deck has become a score ticket, and the setup controls have become choices about what to do next.*

The fraction and percentage answer different questions. **3/5** tells the player how many answers they got right. **60%** makes that result comparable with a longer round. Time, best streak and rank have less visual weight. A previous-score comparison uses comparable settings for the same player in this browser. A first score sets the benchmark, and a tie leaves it in place.

The numbered strip gives a short round a complete visual summary. Here, questions 1 and 4 were missed, and 1 was also marked. Select a number to open the corresponding explanation. If a filter was hiding that answer, the review switches back to **All**, moves focus to the question and briefly traces the destination.

![Dawn answer review with a berry cross for an incorrect response and a teal check for a correct one](images/design/review.png)

*Question 1 shows both the player's answer and the correction. Question 2 needs only one answer line. Both keep the explanation next to the evidence.*

**Review answers** unfolds below the result. All, Correct, Incorrect and, when relevant, Marked let players narrow a long list. **Retry misses** gathers only missed questions into a short unranked round. Its result counts recovered answers and offers a route back to the original scorecard. **Play again** uses the same rolling label as Start quiz, a familiar cue for beginning a fresh round.

A Practice scorecard can also create a **friend challenge**. One opponent gets the same questions. Once both finish, the shared link supports comparison, answer replay and a rematch. This makes the comparison about a common set of questions. A shared exam setup has a different purpose and can draw a fresh set each time.

## Study tools

### Turn a mistake into a specific exercise

The volleyball question from the review appears again below. The player chose five, learned that the answer was six, and can now record *why* five seemed plausible. That distinction matters. Misreading “on the court” calls for a different practice strategy from never having learned the rule.

![Nebula mistake notebook showing the two misses from the five-question round, category and reason filters, and a Practice focus button](images/design/notebook.png)

**Study note** opens the relevant notebook entry. Each entry can hold a private explanation and a reason such as a knowledge gap, a misread prompt, two confused answers or time pressure. The notebook groups repeated misses on the same question. It surfaces the most common category and the most frequent recorded reason within that category. **Practice focus** starts flashcards for that group. Search and filters let the player build a different set.

### Decide what to revisit and when

**Bookmarks** give players a handpicked list. **Smart Review** builds a due list from their answers. Misses return next session. Correct guesses return the next day. Confident answers on due cards extend the interval to three days and then seven. A player can work through the due questions as a quiz or use flashcards to practice recall.

![Nebula flashcard showing Milligram, an explanation and the four recall intervals](images/design/flash.png)

*The notebook's second question asks for a thousandth of a gram. The flashcard initially withholds the choices. After the flip, “Milligram” and its explanation take priority. The original question and choices are still available in a disclosure.*

Flashcards can draw from Practice settings, due reviews, bookmarks or notebook entries. The four buttons make the cost of each rating visible. **Again** puts the card in the immediate repeat pile and makes it due next session. **Hard**, **Good** and **Easy** schedule it for one, three and seven days respectively. A player can admit uncertainty without sacrificing leaderboard points.

### Give complex setup its own space

![Monochrome exam builder combining ten OS questions and ten General knowledge questions, with a 70% pass mark](images/design/exam.png)

*The builder translates a 70% target into 14 correct answers out of 20. That is easier to plan around than a percentage alone.*

The custom exam builder separates source rows, rules and the final total. Players can mix categories and source counts, shuffle choices, enable feedback, restrict the pool to past misses or exclude questions answered in the last seven days. Presets stay in the browser. A setup link shares the rules so another player can generate a fresh exam.

During the exam, a numbered grid can narrow the view to unanswered or flagged questions. This gives the player a way to budget remaining time. A zero-minute limit removes the deadline. A timed exam submits at expiry, with server checkpoints protecting answers received before the deadline. Blank answers earn zero. Exams are unranked.

## Daily Challenge

| Before opening | After opening |
| --- | --- |
| ![A dated envelope with a gold star seal and an instruction to drag or tap](images/design/sealed.png) | ![Five numbered cards emerging from the envelope beneath the day's constellation](images/design/opened.png) |

Daily replaces the category and length controls with a dated envelope. Everyone receives the same five questions for the UTC day. Showing five card backs tells the player how much time to set aside without revealing a question.

A horizontal drag breaks the seal. A tap or keyboard activation also opens it. The flap unfolds and cards I through V fan out under a constellation derived from the date. Releasing the drag leaves the envelope open so the player can look before starting. The main Play button can take the direct route through the same reveal.

As answers come in, stars light up. The last light waits for completion. The pattern records progress without giving away correctness. On the scorecard it becomes a foil emblem, then travels to the week's calendar and receives a score stamp.

![Daily scorecard with the same five-point constellation on the medal and a 2 out of 5 stamp in the weekly collection](images/design/daily.png)

*Follow the short vertical branch in the opened envelope, the medal and the stamp. These are three sizes of the same design for December 18.*

Each player has one ranked attempt per UTC date. Reopening the challenge returns to the attempt or its result. The player can share the score and standings link, while correct answers and explanations wait until the day closes. The **Daily collection** keeps completed days with their scores and placements. A missed date can become unranked archive practice without changing the original standings, collection or streak.

## Standings and statistics

### Public competition

![Midnight leaderboard with time and category filters and three ranked cards on a podium](images/design/podium.png)

The podium borrows the Play deck's angles, edges and metallic finishes. Gold occupies the raised center position, flanked by silver and bronze. Large rank numbers do the same job as the metals for anyone who cannot distinguish them. Below, a table gives each player a comparable row. The player's own placement stays visible as their row scrolls away.

Practice earns one point per correct answer. Equal totals share a rank. The all-time view rewards continued play, the weekly view restarts on Monday at 00:00 UTC, and category standings include relevant answers from Mixed rounds. Daily has its own board. Reviews, retries, exams, friend challenges and targeted study stay out of the Practice standings.

### Private progress

![Statistics showing 74% accuracy across eight rounds, a trend chart and a Practice next recommendation](images/design/statistics.png)

*This player has 59 correct answers but only 38 distinct questions mastered. The gap is useful. Repetition improves the score while coverage grows only when a new question is answered correctly.*

The top row separates accuracy, volume, coverage, pace and Daily streak. The trend chart puts the latest result in context. Beside it, **Practice next** identifies a weak topic and offers a direct route into a round. Category breakdowns, frequently missed questions and round history let the player investigate the recommendation.

The player key carries private progress, bookmarks, saved Practice rounds and study records between devices. The browser holds preferences, exam presets, selected card cosmetics and local score comparisons. **Copy key** and **Use an existing player key** reconnect the same player elsewhere. Treat that key as private.

## Star Atlas

### Find one question in a bank of hundreds

![Your universe with ten category spirals, each centered on a recognizable category icon and labeled with a coverage count](images/design/universe.png)

Each point around a category symbol is one active practice question. A spiral distributes points around a clear center. Related questions occupy nearby sectors, with lines joining questions from the same source or category. The varying density gives an immediate sense of scale. ISA has a visibly larger bank than Geography, and the fractions underneath give exact counts.

The map answers two different questions. **Coverage** counts each question the player has ever answered correctly once. **Star appearance** reflects the balance of correct answers and misses. That explains the amber ring around General knowledge at 50/50 in this example. The player has covered every question and still has reasons to revisit some.

| Star | What it means | Why it looks that way |
| --- | --- | --- |
| Unseen | No recorded attempts | Faint dots show the extent of the bank without dominating it. |
| Missed | A miss with no correct answer yet, below the frequent-miss threshold | A warm dot distinguishes a first difficulty from untouched material. |
| Correct | At least one correct answer, below the mastered threshold and outside the frequent-miss rule | A lit point records the first success. |
| Mastered | At least two correct answers and more correct answers than misses | The brightest treatment signals repeated success. |
| Often missed | At least two misses, with misses equal to or greater than correct answers | A pulsing amber point draws attention to where practice may help most. This rule takes priority. |

![Geography zoomed in with a selected star, the question about Greece and Turkey, its attempt record and a Practice question button](images/design/star.png)

Selecting a category expands the map. A ring locates the selected star, and a reading panel gives the prompt, counts and **Practice question** action. Dragging and zooming support exploration. Previous, next and arrow controls give a predictable route through dense regions. The single-question round is unranked and returns to the Atlas.

### Read the six milestone stars

![General knowledge selected in Constellations, with six earned milestones and three unlocked equipment menus](images/design/milestones.png)

The smaller constellation map gives each category six milestones regardless of bank size. Selecting a symbol puts the checklist, preview, next threshold and equipment in one panel. A player can tell which achievement is missing without guessing from an empty point.

For the 50-question General knowledge bank, the six goals are to finish a round, score at least 80% on five or more questions, get 25 different questions right, complete a perfect round of ten or more, attempt every question and answer every question correctly at least once. The numerical targets shrink for smaller banks. Where questions have sources, the coverage goal tracks completion across quizzes, exams or lectures.

The accuracy and perfect-round goals each measure a single round. Coverage accumulates across rounds. A later miss can change a question's appearance on the map while an earned milestone stays lit.

## Reward gallery

**The percentage changes the card automatically. The star count unlocks choices.** For example, getting ten different General knowledge questions right earns the 20% border. Whether the player can change its color depends on how many milestones they have earned.

### Six stages of the same card

| 0% · Printed | 20% · Embossed | 40% · Illuminated |
| --- | --- | --- |
| ![Printed lime General knowledge card with engraved stars](images/design/tier-0.png) | ![Embossed General knowledge card with a raised inner rim](images/design/tier-1.png) | ![Illuminated card with a glowing book constellation above the name](images/design/tier-2.png) |
| The name, pattern and category color establish the basic card. | A bevel just inside the edge rewards the first ten distinct correct answers. | The book appears in a lit medallion above the name, linking the card back to its Atlas symbol. |

| 60% · Animated | 80% · Holographic | 100% · Legendary |
| --- | --- | --- |
| ![Animated stage with a luminous sweep crossing the engraved pattern](images/design/tier-3.png) | ![Holographic stage with diagonal bands of iridescent foil](images/design/tier-4.png) | ![Legendary stage with a gold frame and starburst in the top corner](images/design/tier-5.png) |
| Light moves over the face and the engraving drifts behind the fixed title. | Iridescent bands catch the eye across a wider area of the card. | A gold frame, turning starburst and deeper three-dimensional shuffle mark full coverage. |

The card keeps its name, silhouette and central reading area throughout. The first change is at the edge. Later effects move inward, but the category remains identifiable in a fast shuffle. The full-motion Legendary turn takes about 680 ms at a deliberate pace, compared with 460 ms for a standard shuffle.

### What the player can equip

| Milestones in one category | Control unlocked | Choices |
| --- | --- | --- |
| 2 stars | Constellation color | Original, Aquamarine, Rose, Ice blue |
| 4 stars | Card back | Classic, Orbit, Lattice |
| 6 stars | Finish | Matte, Prismatic, Sunrise gold |

These four screenshots show the same fully mastered card. Compare the ink around the title, the exposed edges of the cards behind it and the light across the front.

| Original · Classic · Matte | Rose · Orbit · Prismatic |
| --- | --- |
| ![Lime matte face with diagonal Classic backs and a gold Legendary frame](images/design/reward-classic.png) | ![Pink face with rainbow foil and purple concentric Orbit backs](images/design/reward-orbit.png) |
| **Aquamarine · Lattice · Sunrise gold** | **Ice blue · Orbit · Matte** |
| ![Aquamarine center surrounded by Sunrise gold foil with crosshatched Lattice backs](images/design/reward-lattice.png) | ![Pale blue matte card and purple Orbit backs](images/design/reward-ice.png) |

The three menus work independently. An unlocked finish overrides the automatic hologram, so a player can equip Matte and keep the Legendary frame. Prismatic is the default after all six milestones. Selections are saved per player and category in the current browser. This lets a player give each subject its own look without changing the app-wide theme.

## Themes

### One visual hierarchy in five palettes

The Mixed card makes a useful comparison because it carries no category color. Look at the relationship between the question mark, paper, card backs and sky. Each palette changes all four together.

| Midnight | Eclipse | Dawn | Nebula | Monochrome |
| --- | --- | --- | --- | --- |
| ![Lime face and navy backs](images/design/theme-midnight.png) | ![Mint face and teal backs](images/design/theme-eclipse.png) | ![Ivory face and terracotta backs](images/design/theme-dawn.png) | ![Lilac face and violet backs](images/design/theme-nebula.png) | ![White face and graphite backs](images/design/theme-monochrome.png) |

| Theme | Page and primary accent | Design choice |
| --- | --- | --- |
| Midnight | `#10131F` and `#D7F85A` | The default navy leaves room for a bright lime action, individual category hues and the gold of a reward. |
| Eclipse | `#000000` and `#4DFDDE` | Black surrounds near-black panels. Fine teal edges and mint selection marks separate interactive surfaces. |
| Dawn | `#FBF3E6` and `#9D3729` | Warm paper, dark ink and terracotta keep the deck and page close in brightness. Darker constellation inks prevent pale stars from disappearing. |
| Nebula | `#130F2C` and `#E7A8FF` | A violet sky and lilac actions carry the theme into the card backs. Cyan and pink distinguish review outcomes. |
| Monochrome | `#111111` and `#EEEEEE` | Lightness, line weight and shape do most of the work. Category symbols and status labels remain useful when hues are subdued. |

Three kinds of color coexist. The **theme accent** identifies actions and selections. The **category color** identifies a subject across screens. **Outcome colors** explain a graded result. A selected answer can carry the theme accent before the app knows whether it is correct. After grading, words and symbols make the outcome explicit. In Dawn, teal checks and berry crosses work on warm paper without a bright border around every review card.

### Typography and spacing

Heavy **Barlow Condensed** gives short headlines and large scores a narrow footprint. A system sans serif handles instructions, choices and explanations. Monospaced labels and digits make a timer, fraction or question number easy to locate while it changes. Small uppercase labels describe the section, leaving the largest type for the decision or result.

The main page width caps at 1160 pixels. A centered header, consistent gutters and rounded panels keep the setup, quiz and results aligned. At 720 pixels and below, the setup becomes one column and the action bar sticks to the bottom. Compact four-choice sets can still use two columns at intermediate widths. The category picker and Atlas reflow independently because their smallest useful unit is a card or a constellation.

## Motion and access

### Spend time where the player needs an explanation

The first deal travels farther than the next question. Opening the deck changes the whole screen, so the card needs time to connect its starting and ending positions. By question ten the player already understands the relationship. Repeating a long flight on every answer would interrupt the reading rhythm.

| Interaction | What moves in Full motion | Why |
| --- | --- | --- |
| Arriving at Play | The headline draws in and a wave of theme color crosses the letters. The deck tilts and the dot field responds to the pointer. | The deck suggests that it can be handled before a player clicks it. |
| Hovering over an action | Primary buttons respond to pointer proximity. Start quiz and Play again roll their letters in sequence. Menu icons animate within their controls. | The action gets emphasis while the text and hit area stay predictable. |
| Changing category | The front card arcs away. Stars move between positions, and connecting lines redraw. The open hand staggers visible cards by 14 ms. | The same choice appears to move between the selector, sky and hand. |
| Starting a round | The front card expands into the question area over about 510 ms. | A player can follow the selected subject into the quiz. |
| Changing an answer | A themed highlight follows the pointer. The selection marker travels for about 200 ms, curving through the gaps between choices. | The player can see which choice lost selection and which gained it. |
| Saving a question | A miniature copy of the prompt flies toward the bookmark icon. | The movement identifies what was saved and where the action completed. |
| Advancing | The next question settles in about 245 ms. A small card returns toward the visible progress target. | The previous answer has a destination while the next prompt becomes readable quickly. |
| Finishing | The numbered result strip fades in at its final size. Short strips stagger by 10 ms per item. Above 12 items the whole strip fades together. | The score remains steady and a long exam avoids a long cascade. |
| Reviewing and retrying | Review unfolds in about 400 ms. A numbered jump traces its destination. Missed cards gather into a new pile for retry. | The player can follow a particular error from the summary to its explanation and back into practice. |
| Earning a result | Rank changes animate. Personal bests can receive laurels, a short perfect round gets sparkles, and longer perfect rounds get a burst. Retry recoveries have their own emblem. | A different visual treatment tells the player which achievement the app is recognizing. |

### Give the player control

![Settings with five theme swatches, three motion levels, sound and haptic switches and the shortcut legend](images/design/settings.png)

Motion follows the operating system's reduced-motion preference until the player chooses a level. **Full** includes the flights, tilt, rolling digits and star effects. **Subtle** keeps brief fades while removing decorative movement. **Reduced** goes straight to the resting state. The selected answer, earned frame, score and status text remain available at every level.

Sound starts off. Optional paper flicks accompany dealing, short tones acknowledge selections and saves, and a rising chord marks completion. A perfect result adds a higher note. Supported touch devices can give a brief vibration when a card snaps into place. Each cue has a visible equivalent.

| Context | Keyboard path |
| --- | --- |
| Quiz | **1–4** select or undo the first four choices. Higher number keys work for additional choices. **F** flags and **Enter** continues. |
| Progress strip | **Arrow keys** browse, **Home** and **End** reach the extremes, **Enter** or **Space** opens the previewed question, **Esc** dismisses the preview. |
| Exam | **P** and **N** move between questions. **G** opens the review grid. |
| Flashcards | With the card focused, **Space** flips it. **1–4** rate the revealed answer. |
| Preferences and focus | **?** opens Play settings. **Esc** leaves Focus mode. |

### Keeping the question bank trustworthy

Reporting stays beside the question so the player can identify incorrect answers, unclear wording or broken images while the context is visible. The administrator can inspect the original question and its answers, edit an eligible question and resolve the report. Editing creates a revision, so an old scorecard still refers to the question the player saw.

The question bank also supports category and status filters, authoring, archiving and validated JSON batch imports. The API documentation is available from Explore for people who want to work with the same questions and scoring rules programmatically.

---

*Screenshots were captured from the running app at revision `067132e` using temporary demo players and the 843-question starter bank. The desktop and phone examples use the same question. The shuffle is paused mid-flight, and the reward gallery shows real card states at successive thresholds. Names, ranks, timings and dates are examples.*
