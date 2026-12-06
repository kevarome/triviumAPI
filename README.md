# TriviumAPI

TriviumAPI is a Spring Boot trivia app for authoring questions, playing quizzes, and tracking all-time standings. It uses a local H2 file database.

## Run locally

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
| `TRIVIUM_STARTER_QUESTIONS` | `true` | Load 339 starter questions (50 per original category and 89 in DevOps) for an empty bank and expand databases with the original starter set |

## Play a quiz

Choose a player name, select **Mixed** or a category, pick a round of 3, 5, or 10 questions, and select **Start quiz**. Finish the round to see your score, all-time rank, and answer review. The review shows your choices, the correct answers, and any explanations. If the selected category has fewer questions than requested, the round uses the available questions.

Each selected answer fills one segment on the question screen. On the scorecard, **Review answers** opens the round's explanation cards. When both practice ranks are available, the scorecard shows where you started and where you placed after the round.

Choose **All questions** under **Round length** to play every active question in the selected category. With **Mixed**, this plays the full practice bank.

The browser remembers your player key. Refreshing the same tab restores your selections. To use your player on another device, choose **Copy key** on the welcome screen, then **Use an existing player key** on the other device.

## Daily Challenge

Select **Daily Challenge** to play five shared questions, one from each category. Each player gets one ranked round per UTC date. Reopening the challenge uses the same attempt or shows the saved score. An unfinished attempt closes at midnight UTC.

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

Read the same standings from `GET /api/leaderboard`. The public endpoint returns `entries` and the total `rankedPlayers` count. A fresh database starts with an empty board.

The [recreation report](docs/RECREATE.md) covers the build, database model, endpoints, interface, animations, and verification steps.
