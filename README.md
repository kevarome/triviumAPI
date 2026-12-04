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
| `TRIVIUM_STARTER_QUESTIONS` | `true` | Load twelve starter questions at startup if the bank is empty |

## Play a quiz

Choose a player name, pick a round of 3, 5, or 10 questions, and select **Start quiz**. Finish the round to see your score, all-time rank, and answer review. The review shows your choices, the correct answers, and any explanations. If your bank has fewer questions than requested, the round uses the available questions.

The browser remembers your player key. Refreshing the same tab restores your selections. To use your player on another device, choose **Copy key** on the welcome screen, then **Use an existing player key** on the other device.

## Try the API directly

Use **Try it out** in Swagger UI for each request and **Authorize** to configure the keys.

1. Register with `POST /api/auth/register` and save the returned `apiKey` for authenticated quiz requests.

   ```json
   {"username": "alex"}
   ```

2. Add a question with `POST /api/admin/questions` and the `X-ADMIN-KEY` header. Mark exactly one choice as correct. The response contains the new question's `id`.

   ```json
   {
     "text": "Which planet has the shortest year?",
     "explanation": "Mercury completes one orbit of the Sun in about 88 Earth days.",
     "choices": [
       {"text": "Mercury", "correct": true},
       {"text": "Venus", "correct": false}
     ]
   }
   ```

3. Start a quiz with `POST /api/quiz/start` and the `X-API-KEY` header. Request 1 to 100 questions with `count`, or omit the body to request up to 10. The response includes a `sessionToken` and each question's choices. If fewer questions are available, the quiz uses the available questions. An empty question bank returns HTTP 409.

4. Submit with `POST /api/quiz/submit` and the `X-API-KEY` header. Replace the sample token and IDs below with values from the start response. Include one answer per question. The result contains `score`, `total`, and `review`. Resubmitting a scored quiz returns HTTP 409. To retrieve the saved result, make an authenticated request to `GET /api/quiz/{token}/result`.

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
