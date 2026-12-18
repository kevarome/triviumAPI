# TriviumAPI

TriviumAPI is a Spring Boot trivia app for authoring questions, playing quizzes, and tracking all-time standings. It uses a local H2 file database.

The [illustrated design guide](docs/DESIGN.md) explains the interface, motion, themes and study flows, with a [gallery of Star Atlas rewards](docs/DESIGN.md#reward-gallery).

The [performance and cleanup guide](docs/OPTIMIZATION.md) documents idle measurements, code changes and how to repeat the checks.

## Run locally

The [local setup guide](HOW_TO_RUN.md) includes installation commands for [Windows](HOW_TO_RUN.md#windows) and [macOS and Linux](HOW_TO_RUN.md#macos-and-linux), plus steps to clone the repo, play a round, and troubleshoot startup errors.

Install JDK 27 and Maven 3.10.2, then run this command from the repository root.

```sh
mvn spring-boot:run
```

The app listens on `127.0.0.1:8080` and stores its database under `data/`. Use **Play quiz** on the home page to start a round. [Play](http://localhost:8080/play/) · [Leaderboard](http://localhost:8080/) · [API docs](http://localhost:8080/swagger-ui/index.html)

Run `mvn verify` to build the app and exercise the API against an in-memory H2 database.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `TRIVIUM_ADMIN_KEY` | `super-secret-admin-key` | Key for `X-ADMIN-KEY` |
| `TRIVIUM_BIND_ADDRESS` | `127.0.0.1` | Interface address for the HTTP server |
| `TRIVIUM_STARTER_QUESTIONS` | `true` | Load 843 starter questions for an empty bank, expand databases with the original starter set, and add the ISA and OS banks to existing databases |

## Project structure and assets

**A fresh clone includes all the visual assets needed to run Trivium.** The app serves images, fonts, and interface code from [static/](src/main/resources/static/). CSS, JavaScript, and SVG draw and animate the cards, constellations, and mastery effects in the browser.

```text
src/main/resources/
├── starter-questions/    Starter question banks
└── static/
    ├── isa/              Question images (PNG)
    ├── fonts/            Barlow Condensed and its license
    ├── play/             Category deck, quiz, and animations
    ├── profile/          Star Atlas, personal universe, and mastery rewards
    └── appearance.css    Shared theme styles
docs/images/              Screenshots for the documentation
```

Two local folders are [excluded from Git](.gitignore) for different reasons.

- **`target/`** contains generated build files. Maven copies resources into `target/classes/` during the build. Make changes in `src/main/resources/` so they survive a clean rebuild.
- **`data/`** contains the local H2 database. Trivium creates it on first launch. Keep this folder to preserve your players, scores, and question edits.

## Play a quiz

Choose a player name, select **Mixed** or a category, pick a round of 3, 5, or 10 questions, and select **Start quiz**. Finish the round to see your score, all-time rank, and answer review. The review shows your choices, the correct answers, and any explanations. If the selected category has fewer questions than requested, the round uses the available questions.

Use **Mark for review** on questions you want to revisit. After scoring, choose **Review answers** and **Marked** to find them. The scorecard shows accuracy, elapsed time and the longest run of correct answers once the review is available. It compares points with the previous round played by the same player in this browser using the same settings. Daily rounds compare with the last Daily, and retries are excluded.

Choose **All** under **Round length** for every active question in the selected pool. Open **Question sources** to filter a Mixed round or select specific quizzes, exams or lectures when available. The deck shows the size of the available pool and the start button shows the selected round length.

With **ISA** and **All** selected, check any combination of **Quiz 1** through **Quiz 13** to play questions from those source quizzes. Leave the checkboxes empty to play the full ISA bank. API clients can send `{"category":"ISA","all":true,"isaQuizzes":[1,13]}` to `POST /api/quiz/start`.

With **OS** and **All** selected, check any combination of **Quiz 1**, **Quiz 2**, **Quiz 3**, **Midterm**, and **Final**. Each checkbox covers all imported terms for that source type. Leave them unchecked to play the full OS bank. API clients can send `{"category":"OS","all":true,"osExams":[1,4,5]}` to select Quiz 1, Midterm, and Final.

With **OS Lectures** and **All** selected, check any combination of **Lecture 1** through **Lecture 11**. Leave them unchecked to play all 110 lecture questions. API clients can send `{"category":"OS_LECTURES","all":true,"osLectures":[2,11]}` to select Lectures 2 and 11.

Open a source image to zoom with a pinch, scroll wheel or the zoom controls. Double-click or choose **Fit** to reset. Select the copy icon on a question to copy a PNG of the prompt and choices.

In Practice, enable **Instant feedback** before starting. **Next question** or **Finish quiz** locks the selection and advances immediately if it is correct. A wrong answer highlights the correct choices and waits for **Continue** or **See results**.

The browser remembers your player key. Refreshing the same tab restores your selections. To play on another device, open your profile in the navigation bar, select **Copy key**, then choose **Use an existing player key** on the other device.

## Play controls and preferences

Open **Settings** in the Play header or press **?** for keyboard shortcuts, sound, haptics and motion. Sounds start off. Supported touch devices give a light tap when a card snaps into place. Motion follows the device preference until you choose **Full**, **Subtle** or **Reduced**. Full includes rolling question counts, Subtle keeps brief fades and Reduced uses immediate updates. The browser remembers these preferences and each player's last Practice settings, including source filters.

During a quiz, press **1–4** for the first four choices, **Enter** to continue and **F** to flag the question. Higher number keys work when there are additional choices. Select the same answer again or use **Clear answer** to undo your selection before checking or submitting. **Focus** hides the main navigation and decorations for the current round. Select it again or press **Esc** to return.

Choose **Bookmark** on a question or in answer review. On the Play screen, open **Bookmarks** to select saved questions for an unranked study round. Bookmarks follow your player key across devices. Live Daily questions unlock after midnight UTC. Questions saved during an exam or friend challenge unlock when your attempt ends.

Choose **Report** to send an incorrect answer, unclear wording or broken image to the administrator. An optional note can include up to 500 characters. Open **Player reports** in the [question bank](http://localhost:8080/admin/index.html) to review the original version of the question, check its answers, edit eligible questions and resolve reports.

## Practice and study tools

During Practice, choose **Exit quiz** and then **Save & exit** to save your position, answer order, choices, guesses, flags and feedback. Use the same player key on any device connected to the same server to continue from the play screen. **Discard & exit** deletes the unfinished attempt. Completed rounds disappear from the saved list.

**Smart Review** builds a personal deck from practice, exam and review submissions. A missed question is due in the next session. Mark **I guessed** to schedule a correct answer for tomorrow. Answer a due card correctly without guessing to move it to three days, then seven days. The separate **Mark** button flags a question for this round's review.

**Build exam** lets you combine exact question counts from multiple categories and sources. Set a pass mark, choose whether to shuffle choices and enable instant feedback, and set the timer to zero for an untimed exam. You can restrict the pool to previous misses or exclude questions seen in the past seven days. Named presets are saved in this browser. **Copy setup link** shares the settings so another player can draw a fresh set.

Use **P** and **N** to move through exam questions, **F** to toggle a flag, and **G** to open the question grid. You can submit from the grid after checking the unanswered and flagged counts. Blank questions earn zero. When the timer expires, the app submits automatically. A late submission uses only answers that reached the server before the deadline.

**Challenge someone** on a practice scorecard creates a link for one opponent. The other player gets the same questions. Once both finish, open the link to compare scores, replay the answers or start a rematch. Share a link from an address the other player can reach. A link to localhost only works on that computer.

Open [My statistics](http://localhost:8080/profile/) for recent rounds, accuracy, average time, Daily streaks, frequently missed questions and targeted practice. [Star Atlas](http://localhost:8080/profile/#atlas) shows six milestones per category. Complete all six to unlock that category's foil card. The profile tracks distinct questions answered correctly across the active bank.

Only Practice counts toward the main leaderboard. Custom exams, Smart Review, bookmark study rounds, friend challenges, retries and past Daily practice are unranked.

## Live rooms

Open **Play → Live rooms** or the [room page](http://localhost:8080/play/rooms.html). Choose **Host a room**, a category, the number of questions and the time per question. Share the six-character code, invite link or QR code. The browser generates the QR code locally. Each player uses a separate Trivium player name or signs in with an existing player key.

- The host plays too. Start once everyone has joined, with 2 to 64 players in the room. New players cannot join after the first question starts.
- Everyone receives the same question, choice order and server deadline. Select one answer or all applicable answers and press **Lock answer**. Only the count of submitted answers is public while the question is open.
- The reveal starts when everyone has locked in, time runs out or the host closes the question. Each exact match earns one point. The leaderboard shows everyone's choices and equal scores share a rank. The host advances after discussion and opens the podium after the final reveal.
- Reopen the link with the same player key to resume, including as host. Leaving mid-game keeps the seat. Live games are unranked and stay in memory on one server for up to two hours from creation. Restarting the server ends them.

### Joining from other devices

The default server listens only on this computer. An invite created at `localhost` or `127.0.0.1` will also point to the scanning device's own computer. For a class, use a shared HTTPS address and open it on the host's device **before creating the room**. Everyone must reach the same server, including players entering a code manually.

For local testing on a trusted private network, set `TRIVIUM_BIND_ADDRESS` to the computer's LAN address and replace the default `TRIVIUM_ADMIN_KEY` before starting the server. Open the app at that LAN address on each device. Use test accounts for plain HTTP. On browsers without clipboard access, **Copy link** selects the invitation for manual copying.

## Daily Challenge

Select **Daily Challenge** to play five shared questions, one from each category. Each player gets one ranked round per UTC date. Reopening the challenge uses the same attempt or shows the saved score. An unfinished attempt closes at midnight UTC.

Open **Daily collection** from the play screen or the Daily scorecard. Each completed day displays its constellation, score and placement. Explanations unlock after midnight UTC. Select a missed date to play that day's questions without affecting the leaderboard, collection or streak.

Daily scores have their own standings. Use **Copy result** on the scorecard to share the date, score, and standings link. Correct answers and explanations unlock when that date's challenge closes. [Play today's challenge](http://localhost:8080/play/?mode=daily) · [Daily standings](http://localhost:8080/daily/)

For API clients, `GET /api/daily` provides the deadline, `POST /api/daily/start` uses the player key, and `GET /api/daily/leaderboard?date=YYYY-MM-DD` reads the public standings for a date. Submit daily answers through the same quiz submission endpoint as practice.

## Manage the question bank

Select **Manage questions** at the bottom of the leaderboard and enter the configured admin key. Use the category and status filters to find a question, then create, edit, or archive it. Editing publishes a new revision. Active and completed rounds retain the question and choices they were originally assigned. [Question admin](http://localhost:8080/admin/index.html)

**Import JSON** accepts a batch of 1 to 100 questions in a `{"questions":[...]}` object. Use the same question format as the admin POST example below. Each question needs 2 to 10 choices. Mark one choice correct, or set `"multiple": true` and mark at least two correct. The app saves the whole batch only if every question is valid.

## Try the API directly

Use **Try it out** in Swagger UI for each request and **Authorize** to configure the keys.

1. Register with `POST /api/auth/register` and save the returned `apiKey` for authenticated quiz requests.

   ```json
   {"username": "alex"}
   ```

2. Add a question with `POST /api/admin/questions` and the `X-ADMIN-KEY` header. Mark one choice as correct for a single-answer question. The response contains the new question's `id`.

   ```json
   {
     "text": "Which planet has the shortest year?",
     "category": "SCIENCE_NATURE",
     "explanation": "Mercury completes one orbit of the Sun in about 88 Earth days.",
     "choices": [
       {"text": "Mercury", "correct": true},
       {"text": "Venus", "correct": false}
     ]
   }
   ```

3. Start a quiz with `POST /api/quiz/start` and the `X-API-KEY` header. Request 1 to 100 questions with `count`, request every active question with `"all": true`, or omit the body to request up to 10. An optional `category` filters the round. Fetch the supported IDs and active counts from `GET /api/quiz/categories`. The response includes a `sessionToken` and each question's choices. If fewer questions are available, the quiz uses the available questions. A selection with no available questions returns HTTP 409.

4. Submit with `POST /api/quiz/submit` and the `X-API-KEY` header. Replace the sample token and IDs below with values from the start response. Include one entry per question. For a question with `multiple: true`, use `choiceIds` with an array of selected IDs in place of `choiceId`. A question scores one point when the selection exactly matches its correct choices. The result contains `score`, `total`, and `review`. Resubmitting a scored quiz returns HTTP 409. To retrieve the saved result, make an authenticated request to `GET /api/quiz/{token}/result`.

   ```json
   {
     "sessionToken": "SESSION_TOKEN",
     "answers": [
       {"questionId": 1, "choiceId": 1}
     ]
   }
   ```

## View the standings

Open the [leaderboard](http://localhost:8080/) and select **Refresh** after submitting a quiz. Each correct answer earns one point. The page displays up to 50 players, their completed quiz counts, and their accuracy across all answered questions. Equal point totals share a rank. Tied players appear in username order.

The podium shows the top three players. Your placement stays visible as you scroll past your row. Weekly rankings begin Monday at 00:00 UTC and include rounds with recorded completion times. Category rankings include matching questions from Mixed rounds when their answers were saved. Older score-only results remain on the all-time board.

Use `GET /api/leaderboard` for the first 50 entries and total player count, or `GET /api/leaderboard/me` with your player key for your placement. Both accept `period=weekly` and `category=OS` individually or together. Daily challenges have separate standings.

The [recreation report](docs/RECREATE.md) covers the build, database model, endpoints, interface, animations, and verification steps.
