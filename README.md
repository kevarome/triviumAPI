# TriviumAPI

TriviumAPI is a Spring Boot REST API for authoring trivia questions, starting quizzes, and scoring answers. It uses a local H2 file database.

## Run locally

Install JDK 27 and Maven 3.10.2, then run this command from the repository root.

```sh
mvn spring-boot:run
```

The API listens on `127.0.0.1:8080` by default and stores its database under `data/`. Open [Swagger UI](http://localhost:8080/swagger-ui/index.html) to try the endpoints.

Run `mvn verify` to build the app and exercise the API against an in-memory H2 database.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `TRIVIUM_ADMIN_KEY` | `super-secret-admin-key` | Key for `X-ADMIN-KEY` |
| `TRIVIUM_BIND_ADDRESS` | `127.0.0.1` | Interface address for the HTTP server |

## Play a quiz

Use **Try it out** in Swagger UI for each request and **Authorize** to configure the keys.

1. Register with `POST /api/auth/register` and save the returned `apiKey` for authenticated quiz requests.

   ```json
   {"username": "alex"}
   ```

2. Add a question with `POST /api/admin/questions` and the `X-ADMIN-KEY` header. Mark exactly one choice as correct. The response contains the new question's `id`.

   ```json
   {
     "text": "Which planet has the shortest year?",
     "choices": [
       {"text": "Mercury", "correct": true},
       {"text": "Venus", "correct": false}
     ]
   }
   ```

3. Start a quiz with `POST /api/quiz/start` and the `X-API-KEY` header. Request 1 to 100 questions with `count`, or omit the body to request up to 10. The response includes a `sessionToken` and each question's choices. If fewer questions are available, the quiz uses the available questions. An empty question bank returns HTTP 409.

4. Submit with `POST /api/quiz/submit` and the `X-API-KEY` header. Replace the sample token and IDs below with values from the start response. Include one answer per question. The result contains `score` and `total`. Resubmitting a scored quiz returns HTTP 409.

   ```json
   {
     "sessionToken": "SESSION_TOKEN",
     "answers": [
       {"questionId": 1, "choiceId": 1}
     ]
   }
   ```
