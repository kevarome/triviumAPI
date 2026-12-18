# TriviumAPI design guide

The same book-shaped constellation appears on a category card, beside a question, on a scorecard and in Star Atlas. Each time, it answers a different question. *What am I choosing? What am I playing? What did I finish? How much have I learned?*

That continuity is the main design choice behind Trivium. Cards represent things a player can pick up and use. Stars record what happened over time. The biggest movements happen when a card changes hands or a star changes state. Once a player starts reading, the question gets the space.

![The Midnight Play screen with a five-question Mixed round, the main navigation and the question-mark deck](images/design/play.png)

*The two most important numbers here are 5 and 843. Five is the commitment the player is making. The other number describes the pool the deck can draw from.*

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
