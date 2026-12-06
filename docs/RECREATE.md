# Recreating TriviumAPI

TriviumAPI lets an administrator write trivia questions and players take quizzes. The public leaderboard uses the scores from those quizzes. One Spring Boot process serves the API, the playable quiz, the leaderboard, and Swagger UI. H2 keeps the data in a local file.

The initial brief called for Spring Boot 3.3 and Java 17. The request for current releases led to the Spring Boot 4.2.0 and Java 27 build recorded here.

![The leaderboard with six players, their quiz counts, accuracy, and scores](images/leaderboard.png)

The preview uses six test players who registered and submitted answers through the API in a separate database. The phone layout moves quiz count and accuracy beneath each username. [Phone screenshot](images/leaderboard-mobile.png)

## 1. Set up the build

Install Git, Eclipse Temurin JDK 27.0.1.1+4, and Apache Maven 3.10.2. Set `JAVA_HOME` to the JDK directory and add the JDK and Maven `bin` directories to your path. These versions reproduce the original verified build. [Temurin downloads](https://adoptium.net/temurin/releases/) · [Maven downloads](https://maven.apache.org/download.cgi) · [Git downloads](https://git-scm.com/downloads/)

```sh
git --version
java --version
mvn --version
```

Check that Maven reports Java 27. For an exact rebuild from the supplied Git repository, run the following in the **parent directory** of the original `triviumAPI` folder. Use a fresh destination. This brings over the committed sources and history, so you can inspect the implementation at each step.

```sh
git init -b main trivium-rebuild
cd trivium-rebuild
git fetch ../triviumAPI main
git merge --ff-only FETCH_HEAD
git log --oneline --reverse
```

For a manual implementation, start with the `git init` and `cd` commands, then build the files in steps 2 through 6 using the reference checkout alongside yours. Run the commands in steps 7 and 8 from your rebuild directory.

## 2. Bootstrap Spring Boot and the database

1. Create a Maven project with group `com.trivium`, artifact `trivium-api`, and version `0.1.0-SNAPSHOT`. Set `spring-boot-starter-parent` to `4.2.0` and `java.version` to `27`. Add the Spring Boot Maven plugin so `mvn package` produces an executable JAR.
2. Add the Web MVC, Data JPA, and Validation starters. Add H2 `2.5.252` with runtime scope, `springdoc-openapi-starter-webmvc-ui` `3.2.1`, and the Spring Boot test starter with test scope. Maven resolves the dependencies on the first build. See the complete [pom.xml](../pom.xml).
3. Create `src/main/java/com/trivium/api/TriviumApplication.java`. Annotate it with `@SpringBootApplication` and run it from `main`. Put controllers, services, entities, and repositories in this package or its descendants so Spring discovers them.
4. On the application class, declare an OpenAPI title and two header security schemes. Name them `playerKey` for `X-API-KEY` and `adminKey` for `X-ADMIN-KEY`. Reference the appropriate scheme on each protected controller. Swagger UI can then attach the same headers that an HTTP client would use.
5. Configure H2 with `jdbc:h2:file:./data/trivium;WRITE_DELAY=0`, database user `sa`, and Hibernate schema updates. Turn off Open Session in View so transactional service methods load the data their responses need. Enable MVC problem details for API errors. Default the web server to `127.0.0.1`. See [application.properties](../src/main/resources/application.properties).
6. Ignore `target/`, `data/`, IDE metadata, and local environment files in Git. This keeps a fresh checkout independent of the developer's question bank and registered players.

## 3. Model the data

Create the four JPA entities under `com.trivium.api.domain`. Use generated numeric IDs and a protected no-argument constructor for each. The question assignments in the join table let a session be scored after a restart. [Entity and repository sources](../src/main/java/com/trivium/api/domain)

| Entity | Table | Data and relationships |
| --- | --- | --- |
| `User` | `players` | Unique username and unique SHA-256 API key digest. |
| `Question` | `questions` | Prompt and a list of choices. Persist new choices when saving their question. |
| `Choice` | `choices` | Answer text, correctness flag, and required question reference. |
| `QuizSession` | `quiz_sessions` | Player, unique UUID token, and nullable score. The ordered `quiz_session_questions` join table stores the assigned questions. |

Extend `JpaRepository` for users, questions, and quiz sessions. Give the user repository lookups by username and key digest. Give the question repository a random-order query with a page size. In the session repository, look up a session by both token and player ID and acquire a pessimistic write lock for scoring.

## 4. Register players and author questions

In `AuthController`, accept a nonblank username up to 80 characters long, trim it, and delegate registration to `PlayerAuth`. Generate 32 random bytes with `SecureRandom` and encode them as URL-safe Base64. Return the key once in a `201 Created` response with `Cache-Control: no-store`. Save its SHA-256 digest and use the same digest operation when authenticating a quiz request. A database unique constraint resolves registrations that race for one username. [Registration](../src/main/java/com/trivium/api/AuthController.java) · [Authentication](../src/main/java/com/trivium/api/PlayerAuth.java)

In `AdminQuestionController`, authenticate the admin header against the configured key. Accept a prompt up to 500 characters and 2 to 10 choices, each with nonblank text up to 250 characters and a Boolean `correct` flag. Require one correct choice by default, or at least two when the author enables `multiple`. Save the question and its choices, and return the new question ID. [Question authoring](../src/main/java/com/trivium/api/AdminQuestionController.java)

## 5. Start and score a quiz

Use request and response records in `QuizController` and put each state change in a transaction in `QuizService`. [HTTP contracts](../src/main/java/com/trivium/api/QuizController.java) · [Quiz service](../src/main/java/com/trivium/api/QuizService.java)

1. Authenticate the player. On start, accept a requested count from 1 to 100. An omitted body or count defaults to 10.
2. Select up to that many random questions. For an empty bank, return HTTP 409. For a populated bank, create a session with its owner, UUID token, and ordered question IDs. A null score means the quiz is open.
3. Return the token, prompts, and shuffled choices. Expose choice IDs and text so the client can answer without learning which choice is correct.
4. On submit, lock the session for its owner. Return HTTP 404 if that lookup fails or HTTP 409 if the score is already set. Require one answer for every assigned question. Check for repeated question IDs and verify that each choice belongs to its question.
5. Count exact matches to each question's correct choices and store the score and selections in the same transaction. Save one-choice selections in the original table and use a separate collection for questions submitted with several selections. Zero is a completed score. The lock prevents two concurrent submissions from scoring the same quiz twice. Return `score`, `total`, and `review` in question order.
6. Add an optional explanation to each question. Include it with the selected and correct choices in the completed round response. Keep the explanation and answer key out of the start response. A round scored before choices were saved keeps its score and returns an empty review.

## 6. Build the leaderboard

Expose `GET /api/leaderboard` to the public. Use completed quiz sessions as the source of truth so older scores appear as soon as the feature is installed.

1. In `LeaderboardRepository`, use one SQL statement through `JdbcTemplate`. Start with a common table expression that counts assigned questions per completed session. Keep one row per session here. Otherwise a three-question quiz could contribute its score three times.
2. In a second common table expression, group by player. Sum the session scores into `correctAnswers`, sum the assignment counts into `questionsAnswered`, and count the sessions into `quizzesPlayed`.
3. Apply `RANK()` over descending correct-answer totals. For scores of 5, 5, and 2, the ranks are 1, 1, and 3. Apply `COUNT(*) OVER ()` before limiting the response to 50 rows so `rankedPlayers` includes everyone. Order equal scorers by username, then player ID. Map the result to the response records and return them from the controller. [Ranking query](../src/main/java/com/trivium/api/LeaderboardRepository.java) · [Response model](../src/main/java/com/trivium/api/Leaderboard.java) · [Endpoint](../src/main/java/com/trivium/api/LeaderboardController.java)
4. Put `index.html` and its local assets in `src/main/resources/static/`. Fetch the public endpoint from `standings.js` on load and when the reader selects Refresh. Insert usernames as text. Show the empty state until the first scored quiz. On a failed refresh, retain the previous results and announce the error. [Leaderboard page and assets](../src/main/resources/static)
5. Use a dark field, bright accent, and condensed display lettering across the page. Copy the Latin subset of Barlow Condensed 800 from Google Fonts into the static `fonts/` directory alongside its SIL Open Font License. Load the bundled WOFF2 file through CSS. Build the trophy, orbital field, and podium in CSS. [Bundled font and license](../src/main/resources/static/fonts)
6. Render points from `correctAnswers`. For accuracy, divide that player's total correct answers by their total answered questions and round once to a whole percentage. Render the same value in the desktop accuracy meter and the text on mobile. [Table rendering](../src/main/resources/static/standings.js) · [Layout](../src/main/resources/static/styles.css)
7. Key the row transitions by username so movement follows the player through a tie or a change of place. Measure row positions before and after replacing the rows, animate the vertical difference to zero, and highlight changed scores. Stagger new arrivals briefly and skip the movement when reduced motion is enabled. The trophy entrance and shine use CSS keyframes under the same motion preference. [Row animations](../src/main/resources/static/standings-motion.js) · [Trophy illustration](../src/main/resources/static/trophy.css)

### Add the browser quiz

1. Seed 50 starter questions for each of the original five categories and 89 for DevOps in a transactional application runner. Keep the original prompts and choices for identifying existing starter databases. Store the additional questions in UTF-8 tab-separated files named for their categories. On upgrade, match the original starter set by prompt and choices, add missing metadata, and insert missing prompts. Include archived and superseded versions in the lookup so retired starters stay retired. [Question files](../src/main/resources/starter-questions) · [Startup runner](../src/main/java/com/trivium/api/StarterQuestions.java)

2. Add a player-key lookup at `GET /api/auth/me` and an owner-scoped score lookup at `GET /api/quiz/{token}/result`. Compute personal placement at `GET /api/leaderboard/me` by filtering the ranked result after the window functions run. This returns an accurate position beyond the public top 50.
3. Create welcome, question, and result sections in the same page and redirect `/play` there. Share the leaderboard typeface and colors. Give options native radio inputs, group them under the question heading, and move focus to the new heading as the player advances. [Page and styles](../src/main/resources/static/play)
4. Register new players, or validate a supplied key for returning players. Keep the current identity in local storage. Save the assigned questions, chosen IDs, index, and submission state in tab-scoped session storage after each interaction. Build the submission from those IDs. After a dropped response, recover the score from the server. [Session handling](../src/main/resources/static/play/quiz-session.js) · [Gameplay](../src/main/resources/static/play/play.js)
5. Serve the Motion 14.14.0 browser bundle locally alongside its MIT license. To reproduce the dependency, download the pinned npm archive, check its SHA-512 digest, then copy `package/dist/motion.js` and `package/LICENSE.md` into the vendor directory under their committed names. Spring Boot packages these assets into the JAR. [Archive and integrity value](../src/main/resources/static/vendor/Motion-NOTICE.txt)
6. Sequence question entrances and answer selections with Motion. Draw the card deck and score medal in CSS. Start the score reveal after the API returns the result, expose the final value to assistive technology, and honor reduced motion. [Animation module](../src/main/resources/static/play/motion.js)
7. On devices with a fine pointer and motion enabled, map the pointer position over the deck to two small rotation angles and a foil highlight. Paint at most once per animation frame, then return to the resting pose when the pointer leaves. [Card interaction](../src/main/resources/static/play/card-tilt.js)

![The quiz welcome screen with player setup and an illustrated deck of cards](images/play-welcome.png)

### Add question-bank management

1. Store the category, archive flag, and replacement reference on each question revision. Treat a legacy row without a category as General Knowledge. Exclude archived and superseded questions when selecting new rounds and counting available questions.
2. Accept the optional category in `POST /api/quiz/start`. Feed the player dropdown from the public category counts at `GET /api/quiz/categories`.
3. Protect the bank endpoints with the admin key. List and filter current revisions with `GET /api/admin/questions`, add with `POST`, edit with `PUT /api/admin/questions/{id}`, archive with `DELETE /api/admin/questions/{id}`, and batch import with `POST /api/admin/questions/import`. Lock the current revision before editing or archiving. An edit creates fresh choices and links the old revision to its replacement so already-assigned rounds retain the original answers. [Admin service](../src/main/java/com/trivium/api/AdminQuestionService.java)
4. Build the admin page with a filtered list, editor, archive confirmation, and JSON import. Keep the admin key in page memory and clear it when the page is locked. [Admin frontend](../src/main/resources/static/admin)

### DevOps questions and multi-select

1. Transcribe the supplied quiz PDFs. In the DevOps file, keep the source quiz and question number, the comma-separated positions of the correct choices (starting at 1), the prompt, the explanation, and the choices. Rewrite prompts that depend on a screenshot, and convert short-answer prompts to multiple choice. Use official documentation to resolve ambiguous or incorrect marked answers. [DevOps question bank](../src/main/resources/starter-questions/DEVOPS.tsv) · [Dockerfile instructions](https://docs.docker.com/reference/dockerfile/) · [Swarm concepts](https://docs.docker.com/engine/swarm/key-concepts/) · [Macvlan](https://docs.docker.com/engine/network/drivers/macvlan/) · [AWS CodeDeploy with GitHub](https://docs.aws.amazon.com/codedeploy/latest/userguide/integrations-partners-github.html)
2. Flag questions with multiple correct choices in the start response. Render those questions with checkboxes, keep the selection array when the tab reloads, and submit it as `choiceIds`. Award one point for an exact match and list the selected and correct choices in the review. Continue accepting the single-choice `choiceId` format and rendering older review responses. [Quiz service](../src/main/java/com/trivium/api/QuizService.java) · [Player UI](../src/main/resources/static/play/play.js)
3. Extend the native H2 category enum before the seed runner inserts DevOps rows into an older database. Check the existing enum values first so later startups skip the migration. [Category upgrade](../src/main/java/com/trivium/api/QuestionCategorySchema.java)

### Add the Daily Challenge

1. Author a separate question deck and pick one question per category using the UTC date. Save the selected question revisions and their order the first time that date is played. Keep daily questions out of practice and the admin bank so a practice review cannot reveal the day's answers. [Question deck](../src/main/java/com/trivium/api/DailyQuestionDeck.java) · [Daily challenge entity](../src/main/java/com/trivium/api/domain/DailyChallenge.java)
2. Store the challenge date on the quiz session. Add a unique constraint on player and date. Start or resume that same attempt inside one transaction and use the existing owner-checked quiz submission route. Unfinished attempts expire at midnight UTC. Completed attempts store the selections and score, then release reviews after the cutoff. [Daily service](../src/main/java/com/trivium/api/DailyService.java) · [Quiz service](../src/main/java/com/trivium/api/QuizService.java)
3. Rank completed daily attempts by score for the requested date, with shared ranks for ties. Keep the existing all-time standings based on practice rounds. [Daily ranking query](../src/main/java/com/trivium/api/DailyLeaderboardRepository.java)
4. Reuse the play flow and keep daily progress separate from practice in tab storage. Link the scorecard to the dated daily standings and copy only the date, score, and link. [Daily play behavior](../src/main/resources/static/play/daily-round.js) · [Daily board](../src/main/resources/static/daily/index.html)

### Polish the round and results

1. Update a native progress element from the count of selected answers. Add a visual segment for each question in short rounds. Fill the segment when the player makes a selection and move the current-question outline when they advance. Keep the native bar for long rounds and forced colors. [Progress styles and rendering](../src/main/resources/static/play/quiz-progress.js)
2. Make the answer review an expandable panel with a button that exposes its state. Animate the panel height and stagger the first few explanation cards. Focus the heading when the review opens and move focus back to the button when Escape closes it. Reduced motion opens and closes the panel immediately. [Review rendering](../src/main/resources/static/play/answer-review.js)
3. Record the player's starting practice rank and the first placement returned after scoring in the saved round. Show the two positions and the number of places moved, when available. Daily completions show their first placement for that date. Render the final rank as accessible text while the visual number moves into place. [Placement rendering](../src/main/resources/static/play/rank-reveal.js)

## 7. Build, run, and test

From the repository root, run the verification lifecycle, then launch the packaged application from the same directory.

```sh
mvn verify
java -jar target/trivium-api-0.1.0-SNAPSHOT.jar
```

The JAR starts the embedded HTTP server on port 8080. During development you can start it with `mvn spring-boot:run`. Stop the running instance with Ctrl+C before starting another against the same database file.

| Open in a browser | What to check |
| --- | --- |
| [Play](http://localhost:8080/play/) | Register, select answers, refresh the tab mid-quiz, and finish the round to see your saved score. |
| [Daily standings](http://localhost:8080/daily/) | Play the same day's questions with two player keys. Both attempts belong to that UTC date and can be resumed. |
| [Leaderboard](http://localhost:8080/) | A new database shows the empty standings. A scored quiz adds a row on refresh. |
| [Leaderboard JSON](http://localhost:8080/api/leaderboard) | A new database returns `{"entries":[],"rankedPlayers":0}`. |
| [Swagger UI](http://localhost:8080/swagger-ui/index.html) | Expand the operations and use **Authorize** to enter the admin or player key. |
| [OpenAPI document](http://localhost:8080/v3/api-docs) | Inspect the schemas, routes, and header security definitions. |

The HTTP integration tests start the app on an available port with an in-memory H2 database. They exercise registration, invalid keys, quiz ownership, answer validation, simultaneous submissions, and OpenAPI publication. They also request the leaderboard after simultaneous submissions to verify that one accepted result produces one counted quiz. [HTTP integration tests](../src/test/java/com/trivium/api/TriviumApiIntegrationTest.java)

The repository tests give two players the same total through different numbers of quizzes, add a zero-score player, and leave another quiz open. They assert the ranks, totals, and tie order. A second case awards 51 players one point each and expects 50 rows with a total population of 51. A passing build ends with `BUILD SUCCESS`. Maven writes individual results under `target/surefire-reports/`. [Ranking tests](../src/test/java/com/trivium/api/LeaderboardRepositoryTest.java)

## 8. Play a quiz and check persistence

For this deterministic one-question exercise, start the JAR from a new working directory with `--trivium.starter-questions=false` before its first run. Use that same directory and option when restarting. Open a second PowerShell terminal for the following commands. The helper sends JSON explicitly so PowerShell uses the API's expected media type.

```powershell
$baseUrl = 'http://localhost:8080'
function Send-QuizPost($path, $body, $headers = @{}) {
    $json = $body | ConvertTo-Json -Depth 6
    Invoke-RestMethod -Method Post -Uri "$baseUrl$path" -Headers $headers -ContentType 'application/json' -Body $json
}

$player = Send-QuizPost '/api/auth/register' @{ username = 'Ada' }
$playerHeaders = @{ 'X-API-KEY' = $player.apiKey }
$adminHeaders = @{ 'X-ADMIN-KEY' = 'super-secret-admin-key' }

$question = @{
    text = 'Which planet has the shortest year?'
    choices = @(
        @{ text = 'Mercury'; correct = $true }
        @{ text = 'Venus'; correct = $false }
    )
}
Send-QuizPost '/api/admin/questions' $question $adminHeaders
$quiz = Send-QuizPost '/api/quiz/start' @{ count = 1 } $playerHeaders
```

To reproduce the restart check, stop the server, then start the JAR again from the same working directory. Leave the second terminal open so it retains the player key and session token. Read the actual IDs from the start response because choice order is randomized.

```powershell
$firstQuestion = $quiz.questions[0]
$mercury = $firstQuestion.choices | Where-Object text -eq 'Mercury'
$submission = @{
    sessionToken = $quiz.sessionToken
    answers = @(@{ questionId = $firstQuestion.id; choiceId = $mercury.id })
}
Send-QuizPost '/api/quiz/submit' $submission $playerHeaders
Invoke-RestMethod "$baseUrl/api/leaderboard" | ConvertTo-Json -Depth 4
```

Expect `score` and `total` to both equal 1, with Mercury marked correct in `review`. Refresh the page to see Ada's first result.

```json
{
  "entries": [
    {"rank": 1, "username": "Ada", "correctAnswers": 1, "questionsAnswered": 1, "quizzesPlayed": 1}
  ],
  "rankedPlayers": 1
}
```

For a tie, register a second player, start a separate quiz with that player's key, and submit the correct choice. Both players should rank first. Repeat with a third player and a wrong choice. That player should rank third with zero correct answers. A new session affects the standings only after its first valid submission.

To check the animation, open the board and leave it on screen. Give the third player two more correct answers through the API, then tab to Refresh and activate it. The player should move into first place with two points. Repeat with reduced motion enabled in your operating system or browser developer tools and verify the new order still appears. At phone width, check that long usernames and player stats remain readable. After loading a populated board, switch the browser offline and refresh the standings to check the error message and the last successful results.

## Implementation history

The original API was assembled in seven local commits. Run `git show --stat <commit>` to see the files for a stage, or `git show <commit>` to read the implementation.

| Commit | Checkpoint |
| --- | --- |
| `3aca4ee` | Create the Maven build, application entry point, H2 configuration, and ignore rules. |
| `12e4312` | Add the four JPA entities and their repositories. |
| `417804c` | Register players, issue keys, and verify credentials. |
| `e274b96` | Accept and validate admin-authored questions. |
| `37cb9b0` | Persist sessions, serve randomized quizzes, and serialize scoring. |
| `2a2b688` | Exercise the HTTP workflow and Swagger documentation against in-memory H2. |
| `e5d5f28` | Document setup and the first playable quiz. |

During the original packaged-JAR check, stopping the JVM immediately after starting a quiz exposed H2's write delay. Setting `WRITE_DELAY=0` made the new session available when the app reopened its database. The restart exercise above checks the same player, question, and session through the public API.

Inspect the leaderboard changes in implementation order with `git log --reverse --oneline e5d5f28..HEAD`. Each commit can be compared with its parent to reproduce that step.

## Verification results

| Check performed | Observed outcome |
| --- | --- |
| Ran `mvn verify` with JDK 27 and Maven 3.10.2 | All four tests passed and Maven packaged the executable JAR. |
| Opened the packaged app in Chrome with a fresh H2 file | The empty board loaded. Submitting quizzes and refreshing populated it using the public API. |
| Changed the leader, then repeated the change with reduced motion enabled | Rows animated into their new positions during the first refresh. The second refresh updated the order immediately. |
| Forced a failed refresh, restored the connection, and pressed Enter on Refresh | Previous results stayed visible during the failure. The response updated and keyboard focus stayed on the button. |
| Checked layouts at 1440, 600, 390, and 320 pixels wide | The page fit the viewport at each width. The locally bundled font loaded. |
| Stopped and restarted the executable JAR against the same file database | The public leaderboard returned the same entries, ranks, totals, and player count. |
| Played a three-question browser round and reloaded after selecting an answer | The selection survived refresh. The server awarded 2/3 and the scorecard showed first place in the isolated test database. |
| Opened a second round with an existing key and recovered an already-accepted submission | The browser displayed the stored score. The leaderboard counted exactly two completed rounds. |
| Moved a pointer across the card deck and replayed with reduced motion | The foil and tilt tracked the pointer and settled on exit. The reduced-motion round displayed its final score without running the reveal. |

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Maven reports an unsupported release, or Java reports an unsupported class version | Check both `mvn --version` and `java --version`. Point the compiler and runtime to JDK 27. |
| HTTP 401 | Use the player key returned by registration for quiz requests. Use the configured admin key for authoring. Set `TRIVIUM_ADMIN_KEY` in the server environment before startup to override the local default. |
| HTTP 415 on a POST | Send `Content-Type: application/json` with a JSON body. For quiz start, `{}` requests the default count. |
| HTTP 409 | Check the error detail. The username may be taken, the question bank may be empty, or the session may already be scored. |
| The board looks empty after restart | Verify that both processes started in the same working directory and reopened the same `data/trivium.mv.db` file. Finish a quiz and refresh the page. |
