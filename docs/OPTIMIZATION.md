# Trivium performance and cleanup

The Play screen kept updating while the player was reading or away from the keyboard. In a five-second idle sample, Chrome recalculated styles **301 times on Mixed and 300 times on a Legendary card**. After the changes, both samples recorded **zero**. The opening sequence still plays, and the deck still responds to the pointer and shuffles on demand.

[Idle measurements](#idle-measurements) · [Play screen](#play-screen) · [Star Atlas](#star-atlas) · [Quiz and scorecard](#quiz-and-scorecard) · [Server queries](#server-queries) · [Stylesheet cleanup](#stylesheet-cleanup) · [Verification](#verification)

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

## Server queries

### Give the deck a smaller profile response

The Play screen only needs category progress to decorate the cards. [`atlas-cards.js:131`](../src/main/resources/static/profile/atlas-cards.js#L131) now requests the category array directly. The authenticated endpoint in [`ProfileController.java:39`](../src/main/java/com/trivium/api/ProfileController.java#L39) sends `Cache-Control: no-store` for player-specific data.

```java
@GetMapping("/api/profile/cards")
@ResponseBody
ResponseEntity<List<ProfileService.Category>> cards(@RequestHeader(value = "X-API-KEY", required = false) String key) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(profiles.cards(auth.requirePlayer(key)));
}
```

[`ProfileService.java:49`](../src/main/java/com/trivium/api/ProfileService.java#L49) shares the category calculation with unlocks. It still reads answer history for mastery, but skips the dashboard’s streaks, weak topics, most-missed questions and recent-round summaries. The Statistics page continues to use the full dashboard.

### Let the database summarize Smart Review

| Operation | Source and behavior |
| --- | --- |
| Record a submission | [`SmartReviewService.java:25`](../src/main/java/com/trivium/api/SmartReviewService.java#L25) uses [`forQuestions()`](../src/main/java/com/trivium/api/domain/ReviewCardRepository.java#L10) to fetch the player’s cards for assigned questions. The transaction tracks updates to existing cards. Only new cards need an explicit save. |
| Show the schedule | [`summary()`](../src/main/java/com/trivium/api/SmartReviewService.java#L44) combines one result per stage to get the total due and the earliest future review time. |
| Deal a review | [`due()`](../src/main/java/com/trivium/api/domain/ReviewCardRepository.java#L18) selects due questions in due-time order, breaking ties by card ID. The shared [`ACTIVE` predicate](../src/main/java/com/trivium/api/domain/ReviewCardRepository.java#L13) excludes archived and superseded questions from the schedule and the deal. |

The grouped query in [`ReviewCardRepository.java:28`](../src/main/java/com/trivium/api/domain/ReviewCardRepository.java#L28) replaces loading every active review card into Java to count the stages.

```java
@Query("""
        select c.stage as stage, count(c) as total,
               sum(case when c.dueAt <= :now then 1 else 0 end) as due,
               min(case when c.dueAt > :now then c.dueAt end) as nextDue
        """ + ACTIVE + " group by c.stage")
List<StageSummary> summary(long player, Instant now);
```

## Stylesheet cleanup

The Play page now requests one fewer stylesheet. The cleanup also puts related rules together so changes to mobile layouts have fewer competing selectors.

| Location | What moved or was removed |
| --- | --- |
| [`index.html:28`](../src/main/resources/static/play/index.html#L28) and [`control-panel.css:65`](../src/main/resources/static/play/control-panel.css#L65) | Removed `src/main/resources/static/play/daily-round.css` and its link. The active game mode, Daily information and sharing styles live in the control panel. The [mode fieldset](../src/main/resources/static/play/index.html#L94) no longer needs the `game-modes` class. |
| [`category-hand.css:6`](../src/main/resources/static/play/category-hand.css#L6) and [`deck-depth.css:30`](../src/main/resources/static/play/deck-depth.css#L30) | Consolidated the deck count, **View all cards** button and narrow-screen rules in the category hand stylesheet. Removed the old absolutely positioned count from deck depth styles. |
| [`quiz.css:126`](../src/main/resources/static/play/quiz.css#L126) and [`focused-question.css:47`](../src/main/resources/static/play/focused-question.css#L47) | Removed duplicate setup, profile and question layout rules. The focused question stylesheet owns the printable question area. |
| [`quiz-progress.css:142`](../src/main/resources/static/play/quiz-progress.css#L142) and [`appearance.css:282`](../src/main/resources/static/appearance.css#L282) | Removed overridden meter sizing and mobile layout rules, plus the obsolete `#shortcut-hint` theme selector. |

To inspect the deleted stylesheet, run `git show 067132e:src/main/resources/static/play/daily-round.css` from the repository root.

## Verification

### Automated checks

All **37 Maven tests passed** with no failures, errors or skips. All **63 JavaScript files** passed a syntax check. The browser checks below were separate from Maven.

- [`ProfileIntegrationTest.java:85`](../src/test/java/com/trivium/api/ProfileIntegrationTest.java#L85) checks that card data agrees with the dashboard, respects player boundaries, requires authentication, disables response caching and excludes retired content.
- [`StudyDeckIntegrationTest.java:123`](../src/test/java/com/trivium/api/StudyDeckIntegrationTest.java#L123) checks stage totals, due counts, the next scheduled date, archived questions and the order in which due cards are dealt.

Use the [local setup instructions](../README.md#run-locally) and run the suite from the repository root.

```sh
mvn test
```

### Repeat the idle check

1. Start the app with `mvn spring-boot:run`. Open [Play](http://localhost:8080/play/) in Chrome, select **Full** motion and choose **Mixed**.
2. Move the pointer outside the deck. Keep the tab visible and wait 15 seconds after the card appears. In Chrome DevTools, record five seconds on the **Performance** panel without interacting with the page.
3. Inspect the main thread for repeated **Recalculate Style** events. For a numerical comparison, take two samples of Chrome DevTools Protocol’s `Performance.getMetrics` five seconds apart after `Performance.enable`. Subtract the first `RecalcStyleCount` and `TaskDuration` values from the second. Multiply the duration difference by 1,000 for milliseconds.
4. Repeat with a fully mastered **General knowledge** card if available. Use the same browser, viewport and motion preference for each comparison. Browser extensions and other activity can affect the results.

To identify a remaining animation, run this in the page’s DevTools console after the entrance settles. An empty array means the browser reports no running document animations at that moment. Canvas callbacks and network timers need separate checks.

```js
document.getAnimations()
  .filter(animation => animation.playState === "running")
  .map(animation => ({
    name: animation.animationName ?? animation.constructor.name,
    element: animation.effect?.target
  }));
```

### Browser checks completed

| Flow | Observed behavior |
| --- | --- |
| Play and Atlas | Shuffle and category selection worked. Mobile controls fit at 390 px. Statistics opened without building the universe overview. Atlas navigation reused it once built. |
| Answering | Skipping, preview jumps, keyboard and touch navigation, elimination, save and resume all worked. Instant-feedback answers stayed locked on return. |
| Review and retry | A synthetic 843-answer scorecard initially rendered only the shortcuts. Jumping to the final question opened the review and focused its heading. Marked filtering, retry and return to the original scorecard worked. |
| Daily and copying | The Daily envelope opened and the five-question round completed. All five themes produced a PNG using a test clipboard. The operating system clipboard was untouched. |
