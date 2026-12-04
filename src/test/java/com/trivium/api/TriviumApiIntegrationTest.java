package com.trivium.api;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "server.address=127.0.0.1",
        "trivium.starter-questions=false",
        "spring.datasource.url=jdbc:h2:mem:trivium-test;DB_CLOSE_DELAY=-1",
        "trivium.admin-key=integration-admin-key"
})
class TriviumApiIntegrationTest {
    private static final String REGISTER = "/api/auth/register";
    private static final String QUESTIONS = "/api/admin/questions";
    private static final String START = "/api/quiz/start";
    private static final String SUBMIT = "/api/quiz/submit";
    private static final String PLAYER_HEADER = "X-API-KEY";
    private static final String ADMIN_HEADER = "X-ADMIN-KEY";
    private static final String ADMIN_KEY = "integration-admin-key";

    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();

    @LocalServerPort
    private int port;

    @Test
    void registersPlayersAndScoresEachQuizOnce() throws Exception {
        String playerKey = register("ada");
        String otherKey = register("grace");
        assertThat(playerKey).isNotEqualTo(otherKey);
        assertThat(getWithPlayerKey("/api/auth/me", playerKey, 200).get("username").stringValue())
                .isEqualTo("ada");
        getWithPlayerKey("/api/auth/me", "unknown-key", 401);
        post(REGISTER, Map.of("username", "ada"), 409);
        post(START, null, 401, PLAYER_HEADER, "bad-key");
        post(START, null, 409, PLAYER_HEADER, playerKey);

        String planetPrompt = "Which planet is closest to the Sun?";
        String birdPrompt = "Which bird cannot fly?";
        String explanation = "Mercury orbits closer to the Sun than any other planet.";
        var planet = Map.of("text", planetPrompt, "choices", choices("Mercury", "Venus"),
                "explanation", explanation);
        var bird = Map.of("text", birdPrompt, "choices", choices("Emu", "Eagle"));
        post(QUESTIONS, planet, 401, ADMIN_HEADER, "bad-key");
        long planetId = post(QUESTIONS, planet, 201, ADMIN_HEADER, ADMIN_KEY).get("id").longValue();
        long birdId = post(QUESTIONS, bird, 201, ADMIN_HEADER, ADMIN_KEY).get("id").longValue();

        var singleQuestionQuiz = post(START, Map.of("count", 1), 200, PLAYER_HEADER, playerKey);
        assertThat(singleQuestionQuiz.get("questions").size()).isEqualTo(1);
        var quiz = post(START, null, 200, PLAYER_HEADER, playerKey);
        String sessionToken = quiz.get("sessionToken").stringValue();
        String resultUrl = "/api/quiz/" + sessionToken + "/result";
        getWithPlayerKey(resultUrl, playerKey, 409);
        JsonNode questions = quiz.get("questions");
        assertThat(questions.size()).isEqualTo(2);
        for (JsonNode question : questions) {
            assertThat(question.has("explanation")).isFalse();
            assertThat(question.has("correctChoiceId")).isFalse();
            assertThat(question.has("correctChoiceText")).isFalse();
            for (JsonNode choice : question.get("choices")) {
                assertThat(choice.has("correct")).isFalse();
            }
        }

        long mercuryId = choiceId(questions, planetId, "Mercury");
        long emuId = choiceId(questions, birdId, "Emu");
        long eagleId = choiceId(questions, birdId, "Eagle");
        var rightAnswer = Map.of("questionId", planetId, "choiceId", mercuryId);
        var wrongAnswer = Map.of("questionId", birdId, "choiceId", eagleId);
        var foreignChoice = Map.of("questionId", birdId, "choiceId", mercuryId);
        // Always submit in reverse order, regardless of which question was assigned first.
        int planetPosition = questions.get(0).get("id").longValue() == planetId ? 0 : 1;
        int birdPosition = 1 - planetPosition;
        var answers = submission(sessionToken, planetPosition == 0
                ? List.of(wrongAnswer, rightAnswer) : List.of(rightAnswer, wrongAnswer));

        post(SUBMIT, answers, 404, PLAYER_HEADER, otherKey);
        post(SUBMIT, submission(sessionToken, List.of(rightAnswer)), 400, PLAYER_HEADER, playerKey);
        post(SUBMIT, submission(sessionToken, List.of(rightAnswer, foreignChoice)), 400,
                PLAYER_HEADER, playerKey);

        var request = postRequest(SUBMIT, answers, PLAYER_HEADER, playerKey);
        var firstSubmission = client.sendAsync(request, HttpResponse.BodyHandlers.ofString());
        var secondSubmission = client.sendAsync(request, HttpResponse.BodyHandlers.ofString());
        var first = firstSubmission.get(10, TimeUnit.SECONDS);
        var second = secondSubmission.get(10, TimeUnit.SECONDS);
        assertThat(List.of(first.statusCode(), second.statusCode())).containsExactlyInAnyOrder(200, 409);
        JsonNode result = json.readTree(first.statusCode() == 200 ? first.body() : second.body());
        assertThat(result.get("score").intValue()).isEqualTo(1);
        assertThat(result.get("total").intValue()).isEqualTo(2);
        JsonNode review = result.get("review");
        assertThat(review.size()).isEqualTo(2);
        assertThat(review.get(planetPosition)).isEqualTo(json.readTree("""
                {
                  "questionId": %d, "questionText": "%s",
                  "selectedChoiceId": %d, "selectedChoiceText": "Mercury",
                  "correctChoiceId": %d, "correctChoiceText": "Mercury",
                  "correct": true, "explanation": "%s"
                }
                """.formatted(planetId, planetPrompt, mercuryId, mercuryId, explanation)));
        assertThat(review.get(birdPosition)).isEqualTo(json.readTree("""
                {
                  "questionId": %d, "questionText": "%s",
                  "selectedChoiceId": %d, "selectedChoiceText": "Eagle",
                  "correctChoiceId": %d, "correctChoiceText": "Emu",
                  "correct": false, "explanation": null
                }
                """.formatted(birdId, birdPrompt, eagleId, emuId)));
        assertThat(getWithPlayerKey(resultUrl, playerKey, 200)).isEqualTo(result);
        getWithPlayerKey(resultUrl, otherKey, 404);

        var standingsRequest = HttpRequest.newBuilder(uri("/api/leaderboard")).GET().build();
        var standingsResponse = client.send(standingsRequest, HttpResponse.BodyHandlers.ofString());
        assertThat(standingsResponse.statusCode()).isEqualTo(200);
        JsonNode board = json.readTree(standingsResponse.body());
        assertThat(board.get("rankedPlayers").intValue()).isEqualTo(1);
        JsonNode leader = board.get("entries").get(0);
        assertThat(leader.get("username").stringValue()).isEqualTo("ada");
        assertThat(leader.get("correctAnswers").intValue()).isEqualTo(1);
        assertThat(leader.get("questionsAnswered").intValue()).isEqualTo(2);
        assertThat(leader.get("quizzesPlayed").intValue()).isEqualTo(1);
    }

    @Test
    void servesUpdatedNavigationEvenWhenTheBrowserHasAnOlderJarTimestamp() throws Exception {
        var request = HttpRequest.newBuilder(uri("/"))
                .header("If-Modified-Since", "Fri, 01 Feb 1980 00:00:00 GMT")
                .GET()
                .build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Cache-Control")).hasValue("no-cache");
        assertThat(response.body()).contains("<a href=\"/play/\">Play</a>");
    }

    @Test
    void publishesSwaggerUiAndOpenApiSecuritySchemes() throws Exception {
        var request = HttpRequest.newBuilder(uri("/v3/api-docs")).GET()
                .timeout(Duration.ofSeconds(10)).build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        JsonNode document = json.readTree(response.body());
        JsonNode paths = document.get("paths");
        for (String endpoint : List.of(REGISTER, QUESTIONS, START, SUBMIT)) {
            assertThat(paths.path(endpoint).has("post")).as(endpoint).isTrue();
        }
        assertThat(paths.path("/api/leaderboard").has("get")).isTrue();
        assertThat(paths.path(REGISTER).at("/post/responses/201").isObject()).isTrue();
        assertThat(paths.path(QUESTIONS).at("/post/security/0/adminKey").isArray()).isTrue();
        for (String endpoint : List.of(START, SUBMIT)) {
            assertThat(paths.path(endpoint).at("/post/security/0/playerKey").isArray()).isTrue();
        }
        assertThat(document.at("/components/securitySchemes/adminKey/name").stringValue())
                .isEqualTo(ADMIN_HEADER);
        assertThat(document.at("/components/securitySchemes/playerKey/name").stringValue())
                .isEqualTo(PLAYER_HEADER);

        var swaggerUi = HttpRequest.newBuilder(uri("/swagger-ui/index.html")).GET()
                .timeout(Duration.ofSeconds(10)).build();
        assertThat(client.send(swaggerUi, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);
    }

    private JsonNode getWithPlayerKey(String path, String key, int expectedStatus) throws Exception {
        var request = HttpRequest.newBuilder(uri(path)).header(PLAYER_HEADER, key).GET().build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path).isEqualTo(expectedStatus);
        return json.readTree(response.body());
    }

    private String register(String username) throws Exception {
        JsonNode registration = post(REGISTER, Map.of("username", username), 201);
        assertThat(registration.get("username").stringValue()).isEqualTo(username);
        String key = registration.get("apiKey").stringValue();
        assertThat(key).isNotBlank();
        return key;
    }

    private List<Map<String, Object>> choices(String correct, String incorrect) {
        return List.of(
                Map.of("text", correct, "correct", true),
                Map.of("text", incorrect, "correct", false));
    }

    private Map<String, Object> submission(String token, List<Map<String, Long>> answers) {
        return Map.of("sessionToken", token, "answers", answers);
    }

    private long choiceId(JsonNode questions, long questionId, String choiceText) {
        for (JsonNode question : questions) {
            if (question.get("id").longValue() == questionId) {
                for (JsonNode choice : question.get("choices")) {
                    if (choiceText.equals(choice.get("text").stringValue())) {
                        return choice.get("id").longValue();
                    }
                }
            }
        }
        throw new AssertionError("Missing choice '%s' for question %d".formatted(choiceText, questionId));
    }

    private JsonNode post(String path, Object body, int expectedStatus, String... headers) throws Exception {
        var response = client.send(postRequest(path, body, headers), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as("%s returned %s", path, response.body()).isEqualTo(expectedStatus);
        return response.body().isBlank() ? null : json.readTree(response.body());
    }

    private HttpRequest postRequest(String path, Object body, String... headers) {
        var request = HttpRequest.newBuilder(uri(path)).timeout(Duration.ofSeconds(10));
        if (headers.length > 0) {
            request.headers(headers);
        }
        if (body == null) {
            return request.POST(HttpRequest.BodyPublishers.noBody()).build();
        }
        return request.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
    }

    private URI uri(String path) {
        return URI.create("http://127.0.0.1:" + port + path);
    }
}
