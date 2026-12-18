# Trivium performance and cleanup

The Play screen kept updating while the player was reading or away from the keyboard. In a five-second idle sample, Chrome recalculated styles **301 times on Mixed and 300 times on a Legendary card**. After the changes, both samples recorded **zero**. The opening sequence still plays, and the deck still responds to the pointer and shuffles on demand.

## Idle measurements

The baseline was commit `067132e`. The comparison used the same Play screen in headless Chrome with GPU acceleration disabled, a 1425 × 920 viewport, Full motion and local test responses for the player and categories. Each run waited 15 seconds for the entrance to finish, then sampled five seconds without input.

| Chrome metric during the sample | Mixed before | Mixed after | Legendary before | Legendary after |
| --- | ---: | ---: | ---: | ---: |
| Style recalculations | 301 | 0 | 300 | 0 |
| Running animations at the end | 7 | 0 | 10 | 0 |
| Browser task time, rounded to milliseconds | 277 | 0 | 437 | 0 |

Style recalculations count how often Chrome worked out which CSS rules applied. Task time is the change in Chrome’s `TaskDuration` counter over the sample. A rounded zero can include a fraction of a millisecond. These measurements cover the idle page only. Laptop temperature, power draw, GPU use and server latency were not measured.

## Play screen

### Give decorative motion an end

The title gradient used to run a new wave every seven seconds. The last frame already matched the resting gradient, so removing the repeat lets Chrome stop updating it without a visible jump.

```diff
- animation: title-tide 7s ease-in-out infinite;
+ animation: title-tide 7s ease-in-out;
```

| Source | What changed |
| --- | --- |
| [`motion.css:164`](../src/main/resources/static/play/motion.css#L164) and [comet and stars](../src/main/resources/static/play/motion.css#L214) | The title sweeps once. The comet, glint and twinkles keep their staggered entrances and finish after one pass. |
| [`atlas-cards.css:85`](../src/main/resources/static/profile/atlas-cards.css#L85) | Foil sweeps finish after eight seconds. The engraved pattern runs once for 15 seconds and the Legendary orbit runs once for 12 seconds. The card keeps its earned finish. |
| [`motion.js:140`](../src/main/resources/static/play/motion.js#L140) | `playEntrance()` skips the Motion import for Subtle, Reduced and the question screen. A late library response cannot restart an entrance after the screen changes. |
| [`category-sky.js:62`](../src/main/resources/static/play/category-sky.js#L62) | Pages that reuse constellation helpers without a deck sky skip construction of the deck’s SVG symbols. |

### Limit particle physics to moving dots

In [`deck-particles.js:27`](../src/main/resources/static/play/deck-particles.js#L27), `prepareGrid()` reuses an unchanged grid and stores each dot’s curl. [`scatter()`](../src/main/resources/static/play/deck-particles.js#L91) checks squared distances before doing the more expensive direction and speed calculations. Only dots in range enter the active set.

The [frame loop](../src/main/resources/static/play/deck-particles.js#L58) removes dots once displacement and velocity are small enough. It exits before clearing the canvas or requesting another frame when the last dot settles.

```js
if (!active.size) {
  stop();
  return;
}
context.clearRect(0, 0, width, height);
draw(false);
draw(true);
if (!deck.hasAttribute("data-particles-active")) deck.setAttribute("data-particles-active", "");
frame = requestAnimationFrame(tick);
```

The base layer still draws the full grid during movement. Only moving dots need physics and highlight calculations. [Visibility handlers](../src/main/resources/static/play/deck-particles.js#L128) stop the effect and cancel a pending introduction when the tab is hidden or the deck leaves the viewport.

## Star Atlas

Opening Statistics previously built the constellation map even when the player never visited Star Atlas. [`profile.js:213`](../src/main/resources/static/profile/profile.js#L213) now waits for the Atlas view. The personal universe has two separate opportunities to reuse work.

1. **Overview.** [`buildUniverse()`](../src/main/resources/static/profile/universe.js#L171) groups questions by category in one pass. Returning to **All categories** reveals the existing buttons and SVG circles. Opening a direct question link skips the overview until the player asks for it.
2. **Category view.** [`explore()`](../src/main/resources/static/profile/universe.js#L95) computes a category’s detailed geometry on its first visit. Later visits reuse the stored points and paths for the lifetime of the profile page.

```js
const geometry = group.geometry ??= layout(questions);
```

The [overview guard](../src/main/resources/static/profile/universe.js#L185) prevents a full redraw on every return.

```js
if (!overview.childElementCount) {
  for (const group of groups.values()) {
    if (group.questions.length) overview.append(miniature(group));
  }
}
```

In [`universe.js:34`](../src/main/resources/static/profile/universe.js#L34), the nearest-star search compares squared distances once per candidate. [`draw()`](../src/main/resources/static/profile/universe.js#L59) puts frequently missed stars into one SVG group per miniature. [`universe.css:125`](../src/main/resources/static/profile/universe.css#L125) pulses opacity twice, then leaves the amber marker visible. This removes the continuously animated shadow on each star.

**Checks.** A simulated navigation test with 843 questions counted 10,116 SVG circle creations before the change and 843 afterward. A separate Chrome check confirmed that all 843 overview stars were present and the same category button survived four trips into a category and back. The simulation counts cumulative creations, not simultaneous nodes or memory usage.

## Quiz and scorecard

### Build the review when someone opens it

A player who finishes a long round may go straight to **Play again** or **Retry misses**. Previously the browser also created every review card, including explanations, question content and bookmark controls, while the review was hidden.

[`renderAnswerReview()`](../src/main/resources/static/play/answer-review.js#L295) now builds the numbered result strip first and holds the answer data in `pendingReview`. Both **Review answers** and a numbered shortcut call the same function in [`answer-review.js:261`](../src/main/resources/static/play/answer-review.js#L261).

```js
function buildReviewCards() {
  if (!pendingReview) return;
  list.replaceChildren(...pendingReview.map(createReviewItem));
  pendingReview = undefined;
  applyReviewFilter(activeFilter);
}
```

The first open still builds the entire list. This preserves direct jumps, marked questions and filtering. Closing and reopening the review reuses those cards. Leaving the scorecard calls [`resetAnswerReview()`](../src/main/resources/static/play/answer-review.js#L125) to drop pending data, shortcuts and rendered cards.

### Release the previous question

The answer controls had event handlers that retained a reference to the round. Hiding their parent left those handlers attached. [`showScreen()`](../src/main/resources/static/play/play.js#L53) now clears the question UI when switching away.

```js
if (screenId !== "question-screen") {
  clearExam();
  clearQuizProgress();
  clearQuestionCopyStatus();
  clearElimination();
  // Each choice's pencil-mark handlers close over the full round.
  choices.replaceChildren();
  byId("question-text").replaceChildren();
}
```

| Source | Work avoided |
| --- | --- |
| [`quiz-progress.js:45`](../src/main/resources/static/play/quiz-progress.js#L45) | `clearQuizProgress()` dismisses the preview and releases the round reference, selected index and displayed token. Saved attempts remain available to resume. |
| [`answer-elimination.js:79`](../src/main/resources/static/play/answer-elimination.js#L79) | The resize observer measures strike lines only for eliminated choices. Restoring a choice stops observation. [Leaving the question](../src/main/resources/static/play/answer-elimination.js#L42) disconnects the observer. |
| [`question-tools.js:41`](../src/main/resources/static/play/question-tools.js#L41) | A bookmark change refreshes controls for that question ID and the saved count. Loading a different player’s deck still refreshes all controls. |
| [`question-copy.js:38`](../src/main/resources/static/play/question-copy.js#L38) | The first copy action loads `html2canvas`. A version check prevents capturing a different question if the player moves on during loading. The exported clone omits unsupported hover gradients and keeps the selection border, letter and tick. |

### Avoid duplicate saves and background polls

**Timed exams.** The [guess handler](../src/main/resources/static/play/play.js#L132) and [answer handler](../src/main/resources/static/play/play.js#L449) route changes through `saveSelection()` in [`study.js:74`](../src/main/resources/static/play/study.js#L74). A timed exam’s [`saveProgress()`](../src/main/resources/static/play/study.js#L57) already increments the revision and writes the round locally before sending the checkpoint. Removing the preceding local write avoids serializing the same question bank twice. Other rounds still use `saveRound()`.

**Friend challenges.** [`challenge-page.js:68`](../src/main/resources/static/play/challenge-page.js#L68) schedules a refresh only when the waiting page is visible. The [visibility handler](../src/main/resources/static/play/challenge-page.js#L237) cancels a pending timer when the tab is hidden and schedules another on return. An already running request can finish.

```js
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  if (!document.hidden) refreshTimer = setTimeout(load, 7000);
}
```
