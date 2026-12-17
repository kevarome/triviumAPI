package com.trivium.api;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "server.address=127.0.0.1",
        "trivium.starter-questions=false",
        "trivium.admin-key=bank-test",
        "spring.datasource.url=jdbc:h2:mem:question-bank-test"
})
class QuestionBankIntegrationTest {
    private static final String BANK = "/api/admin/questions";
    private static final String CATEGORIES = "/api/quiz/categories";
    private static final String START = "/api/quiz/start";
    private static final Map<String, String> ADMIN = Map.of("X-ADMIN-KEY", "bank-test");
    private static final Map<String, String> PUBLIC = Map.of();

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate database;

    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void managesTheBankWithoutChangingQuestionsAlreadyAssignedToPlayers() throws Exception {
        var science = question("What does a barometer measure?", "Pressure", "Temperature", "SCIENCE_NATURE");
        var history = question("What did Gutenberg use to print books?", "Movable type", "Ink jets", "HISTORY");
        request("GET", BANK, PUBLIC, null, 401);
        request("POST", BANK + "/import", PUBLIC, Map.of("questions", List.of(science)), 401);

        var invalid = Map.of("text", "A question with two correct answers", "choices", List.of(
                Map.of("text", "First", "correct", true), Map.of("text", "Second", "correct", true)));
        request("POST", BANK + "/import", ADMIN, Map.of("questions", List.of(science, invalid)), 400);
        assertThat(request("GET", BANK, ADMIN, null, 200).get("totalElements").longValue()).isZero();

        JsonNode imported = request("POST", BANK + "/import", ADMIN, Map.of("questions", List.of(science, history)), 201);
        assertThat(imported.get("ids").size()).isEqualTo(2);
        long scienceId = imported.at("/ids/0").longValue();
        long historyId = imported.at("/ids/1").longValue();
        long legacyId = request("POST", BANK, ADMIN, Map.of(
                "text", "What is 2 + 2?", "choices", List.of(
                        Map.of("text", "4", "correct", true), Map.of("text", "5", "correct", false))),
                201).get("id").longValue();
        database.update("update questions set category = null where id = ?", legacyId);

        assertThat(categoryCount("GENERAL_KNOWLEDGE")).isEqualTo(1);
        assertThat(categoryCount("SCIENCE_NATURE")).isEqualTo(1);
        assertThat(categoryCount("HISTORY")).isEqualTo(1);
        JsonNode sciencePage = request("GET", BANK + "?category=SCIENCE_NATURE&size=1", ADMIN, null, 200);
        assertThat(sciencePage.at("/questions/0/id").longValue()).isEqualTo(scienceId);
        assertThat(sciencePage.at("/questions/0/choices/0/correct").booleanValue()).isTrue();
        assertThat(sciencePage.get("totalElements").longValue()).isEqualTo(1);

        String key = request("POST", "/api/auth/register", PUBLIC, Map.of("username", "Bank Player"), 201)
                .get("apiKey").stringValue();
        Map<String, String> player = Map.of("X-API-KEY", key);
        JsonNode originalQuiz = request("POST", START, player, Map.of("count", 10, "category", "SCIENCE_NATURE"), 200);
        assertThat(originalQuiz.get("questions").size()).isEqualTo(1);
        assertThat(originalQuiz.at("/questions/0/id").longValue()).isEqualTo(scienceId);
        long pressureId = choiceId(originalQuiz.at("/questions/0/choices"), "Pressure");

        var revised = question("What does a thermometer measure?", "Temperature", "Pressure", "SCIENCE_NATURE");
        request("PUT", BANK + "/" + scienceId, PUBLIC, revised, 401);
        long replacementId = request("PUT", BANK + "/" + scienceId, ADMIN, revised, 200).get("id").longValue();
        assertThat(replacementId).isNotEqualTo(scienceId);
        request("PUT", BANK + "/" + scienceId, ADMIN, revised, 409);
        request("DELETE", BANK + "/" + scienceId, ADMIN, null, 409);
        assertThat(categoryCount("SCIENCE_NATURE")).isEqualTo(1);
        JsonNode revisedQuiz = request("POST", START, player, Map.of("category", "SCIENCE_NATURE"), 200);
        assertThat(revisedQuiz.at("/questions/0/id").longValue()).isEqualTo(replacementId);

        request("DELETE", BANK + "/" + replacementId, ADMIN, null, 204);
        request("DELETE", BANK + "/" + replacementId, ADMIN, null, 204);
        assertThat(categoryCount("SCIENCE_NATURE")).isZero();
        request("POST", START, player, Map.of("category", "SCIENCE_NATURE"), 409);
        request("POST", START, player, Map.of("category", "SCIENCE_NATURE", "all", true), 409);
        JsonNode archived = request("GET", BANK + "?archived=true", ADMIN, null, 200);
        assertThat(archived.get("totalElements").longValue()).isEqualTo(1);
        assertThat(archived.at("/questions/0/id").longValue()).isEqualTo(replacementId);
        assertThat(archived.at("/questions/0/archived").booleanValue()).isTrue();

        JsonNode mixedQuiz = request("POST", START, player, Map.of("all", true), 200);
        List<Long> mixedIds = new ArrayList<>();
        for (JsonNode item : mixedQuiz.get("questions")) {
            mixedIds.add(item.get("id").longValue());
        }
        assertThat(mixedIds).containsExactlyInAnyOrder(legacyId, historyId);

        String token = originalQuiz.get("sessionToken").stringValue();
        JsonNode result = request("POST", "/api/quiz/submit", player, Map.of(
                "sessionToken", token, "answers", List.of(Map.of("questionId", scienceId, "choiceId", pressureId))),
                200);
        assertThat(result.get("score").intValue()).isEqualTo(1);
        assertThat(result.at("/review/0/questionText").stringValue()).isEqualTo(science.get("text"));
        assertThat(result.at("/review/0/correctChoiceText").stringValue()).isEqualTo("Pressure");
        assertThat(request("GET", "/api/quiz/" + token + "/result", player, null, 200)).isEqualTo(result);

        var multi = Map.of("text", "Which colours appear on a standard traffic light?", "category", "DEVOPS",
                "multiple", true, "choices", List.of(Map.of("text", "Red", "correct", true),
                        Map.of("text", "Green", "correct", true), Map.of("text", "Blue", "correct", false)));
        request("POST", BANK, ADMIN, multi, 201);
        var settings = Map.of("category", "DEVOPS");
        JsonNode multiQuiz = request("POST", START, player, settings, 200);
        JsonNode multiQuestion = multiQuiz.at("/questions/0");
        assertThat(multiQuestion.get("multiple").booleanValue()).isTrue();
        long questionId = multiQuestion.get("id").longValue();
        long red = choiceId(multiQuestion.get("choices"), "Red");
        long green = choiceId(multiQuestion.get("choices"), "Green");
        long blue = choiceId(multiQuestion.get("choices"), "Blue");
        String multiToken = multiQuiz.get("sessionToken").stringValue();
        String feedbackToken = request("POST", START, player, settings, 200).get("sessionToken").stringValue();
        String check = "/api/quiz/" + feedbackToken + "/check";
        var checkedAnswer = Map.of("questionId", questionId, "choiceIds", List.of(red, blue));
        JsonNode feedback = request("POST", check, player, checkedAnswer, 200);
        assertThat(feedback.get("correct").booleanValue()).isFalse();
        assertThat(feedback.get("correctChoices").size()).isEqualTo(2);
        assertThat(request("POST", check, player, Map.of("questionId", questionId, "choiceIds", List.of(red, green)),
                200)).isEqualTo(feedback);
        request("POST", "/api/quiz/submit", player, selections(feedbackToken, questionId, List.of(red, green)), 400);
        var lockedResult = request("POST", "/api/quiz/submit", player,
                selections(feedbackToken, questionId, List.of(blue, red)), 200);
        assertThat(lockedResult.get("score").intValue()).isZero();
        assertThat(lockedResult.at("/review/0")).isEqualTo(feedback);
        assertThat(request("GET", "/api/quiz/" + feedbackToken + "/result", player, null, 200)).isEqualTo(lockedResult);
        request("POST", "/api/quiz/submit", player, selections(multiToken, questionId, List.of(red, red)), 400);
        request("POST", "/api/quiz/submit", player, selections(multiToken, questionId, List.of(red, pressureId)), 400);
        JsonNode multiResult = request("POST", "/api/quiz/submit", player,
                selections(multiToken, questionId, List.of(green, red)), 200);
        assertThat(multiResult.get("score").intValue()).isEqualTo(1);
        assertThat(multiResult.at("/review/0/selectedChoices").size()).isEqualTo(2);
        assertThat(request("GET", "/api/quiz/" + multiToken + "/result", player, null, 200)).isEqualTo(multiResult);

        for (List<Long> wrong : List.of(List.of(red), List.of(red, green, blue))) {
            String retry = request("POST", START, player, settings, 200).get("sessionToken").stringValue();
            var wrongResult = request("POST", "/api/quiz/submit", player, selections(retry, questionId, wrong), 200);
            assertThat(wrongResult.get("score").intValue()).isZero();
            assertThat(wrongResult.at("/review/0/correctChoices").size()).isEqualTo(2);
            assertThat(request("GET", "/api/quiz/" + retry + "/result", player, null, 200)).isEqualTo(wrongResult);
        }
    }

    private static Map<String, Object> selections(String token, long question, List<Long> choiceIds) {
        return Map.of("sessionToken", token, "answers", List.of(Map.of("questionId", question, "choiceIds", choiceIds)));
    }

    private long categoryCount(String category) throws Exception {
        JsonNode categories = request("GET", CATEGORIES, PUBLIC, null, 200);
        for (JsonNode item : categories) {
            if (category.equals(item.get("id").stringValue())) {
                return item.get("questionCount").longValue();
            }
        }
        throw new AssertionError("Category missing from response: " + category);
    }

    private static long choiceId(JsonNode choices, String text) {
        for (JsonNode choice : choices) {
            if (text.equals(choice.get("text").stringValue())) {
                return choice.get("id").longValue();
            }
        }
        throw new AssertionError("Choice missing from response: " + text);
    }

    private static Map<String, Object> question(String text, String correct, String distractor, String category) {
        return Map.of("text", text, "category", category, "choices", List.of(
                Map.of("text", correct, "correct", true), Map.of("text", distractor, "correct", false)));
    }

    private JsonNode request(String method, String path, Map<String, String> headers, Object body, int status)
            throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(10));
        headers.forEach(builder::header);
        if (body == null) {
            builder.method(method, HttpRequest.BodyPublishers.noBody());
        } else {
            builder.header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        }
        var response = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as("%s %s: %s", method, path, response.body()).isEqualTo(status);
        return response.body().isBlank() ? null : json.readTree(response.body());
    }
}
