package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "server.address=127.0.0.1",
        "trivium.admin-key=daily-test",
        "spring.datasource.url=jdbc:h2:mem:daily-challenge-test"
})
class DailyChallengeIntegrationTest {
    private static final String DAILY = "/api/daily";
    private static final String DAY = "2026-12-04";
    private static final String CLOSE = "2026-12-05T00:00:00Z";
    private static final Map<String, String> PUBLIC = Map.of();

    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();

    @LocalServerPort
    private int port;

    @Autowired
    private DailyTestClock clock;

    @Autowired
    private JdbcTemplate database;

    @Autowired
    private StarterQuestions starterQuestions;

    @Test
    void sharesOneRankedRoundPerDayAndReleasesReviewAfterUtcMidnight() throws Exception {
        var alice = player("Alice");
        var bao = player("Bao");
        var cam = player("Cam");
        assertThat(request("GET", DAILY, PUBLIC, null, 200).get("closesAt").stringValue()).isEqualTo(CLOSE);
        request("POST", DAILY + "/start", PUBLIC, null, 401);
        request("GET", DAILY + "/leaderboard?date=2026-12-05", PUBLIC, null, 400);
        request("GET", DAILY + "/leaderboard/me", PUBLIC, null, 401);
        request("GET", DAILY + "/leaderboard/me", cam, null, 404);

        JsonNode categories = request("GET", "/api/quiz/categories", PUBLIC, null, 200);
        assertThat(categories.size()).isEqualTo(10);
        for (JsonNode category : categories) {
            String id = category.get("id").stringValue();
            boolean devOps = id.equals("DEVOPS");
            boolean isa = id.equals("ISA");
            int count = switch (id) {
                case "DEVOPS" -> 89;
                case "ISA" -> 175;
                case "ISA_SECURITY" -> 60;
                case "OS" -> 159;
                case "OS_LECTURES" -> 110;
                default -> 50;
            };
            assertThat(category.get("questionCount").intValue()).isEqualTo(count);
            var settings = Map.of("all", true, "category", id);
            JsonNode round = questions(request("POST", "/api/quiz/start", alice, settings, 200));
            assertThat(round.size()).isEqualTo(count);
            var prompts = new ArrayList<String>();
            int multiple = 0;
            for (JsonNode question : round) {
                prompts.add(question.get("text").stringValue());
                assertThat(question.get("choices").size()).isBetween(devOps || isa ? 2 : 4, isa ? 10 : devOps ? 5 : 4);
                if (question.get("multiple").booleanValue()) {
                    multiple++;
                }
            }
            if (!id.equals("OS")) {
                assertThat(prompts).doesNotHaveDuplicates();
            }
            assertThat(multiple).isEqualTo(devOps ? 6 : isa ? 1 : 0);
            if (isa) {
                assertThat(prompts).anyMatch(prompt -> prompt.contains("[[isa:"));
            }
        }
        var startRequest = httpRequest("POST", DAILY + "/start", alice, null);
        var first = client.sendAsync(startRequest, HttpResponse.BodyHandlers.ofString());
        var second = client.sendAsync(startRequest, HttpResponse.BodyHandlers.ofString());
        JsonNode aliceQuiz = body(first.get(10, TimeUnit.SECONDS), 200);
        assertThat(body(second.get(10, TimeUnit.SECONDS), 200)).isEqualTo(aliceQuiz);
        JsonNode baoQuiz = request("POST", DAILY + "/start", bao, null, 200);
        JsonNode discarded = request("POST", DAILY + "/start", cam, null, 200);
        String discardedPath = "/api/quiz/" + discarded.get("sessionToken").stringValue();
        request("DELETE", discardedPath, PUBLIC, null, 401);
        request("DELETE", discardedPath, alice, null, 404);
        request("DELETE", discardedPath, cam, null, 204);
        request("GET", resultPath(discarded), cam, null, 404);
        request("POST", "/api/quiz/submit", cam, submission(discarded), 404);
        JsonNode camQuiz = request("POST", DAILY + "/start", cam, null, 200);
        assertThat(camQuiz.get("sessionToken")).isNotEqualTo(discarded.get("sessionToken"));
        assertThat(questions(camQuiz)).isEqualTo(questions(discarded));

        assertThat(questions(aliceQuiz).size()).isEqualTo(5);
        assertThat(questions(baoQuiz)).isEqualTo(questions(aliceQuiz));
        assertThat(aliceQuiz.get("date").stringValue()).isEqualTo(DAY);
        assertThat(aliceQuiz.get("sessionToken").stringValue()).isNotEqualTo(baoQuiz.get("sessionToken").stringValue());
        for (JsonNode question : questions(aliceQuiz)) {
            assertThat(question.has("explanation")).isFalse();
            for (JsonNode choice : question.get("choices")) {
                assertThat(choice.has("correct")).isFalse();
            }
        }
        assertThat(request("GET", "/api/quiz/categories", PUBLIC, null, 200)).isEqualTo(categories);
        var admin = Map.of("X-ADMIN-KEY", "daily-test");
        long dailyQuestionId = aliceQuiz.at("/questions/0/id").longValue();
        request("DELETE", "/api/admin/questions/" + dailyQuestionId, admin, null, 404);
        assertThat(request("GET", "/api/admin/questions?size=100", admin, null, 200)
                .get("totalElements").intValue()).isEqualTo(843);
        assertThat(questions(request("POST", "/api/quiz/start", alice, Map.of("count", 100), 200)).size())
                .isEqualTo(100);
        request("POST", "/api/quiz/start", alice, Map.of("count", 101), 400);
        request("POST", "/api/quiz/start", alice, Map.of("count", 5, "all", true), 400);

        JsonNode aliceScore = request("POST", "/api/quiz/submit", alice, submission(aliceQuiz), 200);
        JsonNode baoScore = request("POST", "/api/quiz/submit", bao, submission(baoQuiz), 200);
        assertThat(aliceScore.get("score")).isEqualTo(baoScore.get("score"));
        assertThat(aliceScore.get("review").size()).isZero();
        assertThat(aliceScore.get("reviewAvailableAt").stringValue()).isEqualTo(CLOSE);
        assertThat(request("GET", resultPath(aliceQuiz), alice, null, 200)).isEqualTo(aliceScore);
        request("GET", resultPath(aliceQuiz), bao, null, 404);
        request("POST", "/api/quiz/submit", alice, submission(aliceQuiz), 409);
        request("DELETE", "/api/quiz/" + aliceQuiz.get("sessionToken").stringValue(), alice, null, 409);
        assertThat(request("POST", DAILY + "/start", alice, null, 200).get("result")).isEqualTo(aliceScore);

        JsonNode board = request("GET", DAILY + "/leaderboard", PUBLIC, null, 200);
        assertThat(board.get("rankedPlayers").intValue()).isEqualTo(2);
        assertThat(board.at("/entries/0/username").stringValue()).isEqualTo("Alice");
        assertThat(board.at("/entries/1/username").stringValue()).isEqualTo("Bao");
        assertThat(board.at("/entries/0/rank").intValue()).isEqualTo(1);
        assertThat(board.at("/entries/1/rank").intValue()).isEqualTo(1);
        assertThat(request("GET", DAILY + "/leaderboard/me?date=" + DAY, alice, null, 200)
                .get("rank").intValue()).isEqualTo(1);
        assertThat(request("GET", "/api/leaderboard", PUBLIC, null, 200)
                .get("rankedPlayers").intValue()).isZero();

        clock.now = Instant.parse(CLOSE);
        request("POST", "/api/quiz/submit", cam, submission(camQuiz), 410);
        JsonNode revealed = request("GET", resultPath(aliceQuiz), alice, null, 200);
        assertThat(revealed.get("review").size()).isEqualTo(5);
        assertThat(revealed.at("/review/0/explanation").stringValue()).isNotBlank();
        assertThat(request("GET", DAILY + "/leaderboard?date=" + DAY, PUBLIC, null, 200)).isEqualTo(board);
        assertThat(request("GET", DAILY + "/leaderboard", PUBLIC, null, 200)
                .get("entries").size()).isZero();
        JsonNode nextQuiz = request("POST", DAILY + "/start", alice, null, 200);
        assertThat(nextQuiz.get("date").stringValue()).isEqualTo("2026-12-05");
        assertThat(nextQuiz.get("sessionToken")).isNotEqualTo(aliceQuiz.get("sessionToken"));
        var previousPrompts = new ArrayList<String>();
        for (JsonNode question : questions(aliceQuiz)) {
            previousPrompts.add(question.get("text").stringValue());
        }
        for (JsonNode question : questions(nextQuiz)) {
            assertThat(previousPrompts).doesNotContain(question.get("text").stringValue());
        }

        JsonNode fullBank = request("POST", "/api/quiz/start", alice, Map.of("all", true), 200);
        assertThat(questions(fullBank).size()).isEqualTo(843);
        JsonNode fullResult = request("POST", "/api/quiz/submit", alice, submission(fullBank), 200);
        assertThat(fullResult.get("total").intValue()).isEqualTo(843);
        assertThat(fullResult.get("review").size()).isEqualTo(843);
        assertThat(request("GET", resultPath(fullBank), alice, null, 200)).isEqualTo(fullResult);
    }

    @Test
    void selectsOnlyTheRequestedIsaSourceQuizzes() throws Exception {
        var player = player("ISA practice");
        String start = "/api/quiz/start";
        var quiz1 = request("POST", start, player, Map.of("category", "ISA", "all", true, "isaQuizzes", List.of(1)), 200);
        var quiz13 = request("POST", start, player, Map.of("category", "ISA", "all", true, "isaQuizzes", List.of(13)), 200);
        var combined = request("POST", start, player,
                Map.of("category", "ISA", "all", true, "isaQuizzes", List.of(1, 13)), 200);
        assertThat(questions(quiz1).size()).isEqualTo(20);
        assertThat(questions(quiz13).size()).isEqualTo(12);
        var expected = new ArrayList<Long>();
        questions(quiz1).forEach(question -> expected.add(question.get("id").longValue()));
        questions(quiz13).forEach(question -> expected.add(question.get("id").longValue()));
        var selected = new ArrayList<Long>();
        questions(combined).forEach(question -> selected.add(question.get("id").longValue()));
        assertThat(selected).containsExactlyInAnyOrderElementsOf(expected);
        request("POST", start, player, Map.of("category", "ISA", "count", 5, "isaQuizzes", List.of(1)), 400);
        request("POST", start, player, Map.of("category", "ISA_SECURITY", "all", true, "isaQuizzes", List.of(1)), 400);
        request("POST", start, player, Map.of("category", "ISA", "all", true, "isaQuizzes", List.of(14)), 400);
    }

    @Test
    void restrictsMixedRoundsToSelectedCategories() throws Exception {
        var player = player("Mixed practice");
        String start = "/api/quiz/start";
        var categories = List.of("GENERAL_KNOWLEDGE", "ISA_SECURITY");
        var full = request("POST", start, player, Map.of("all", true, "categories", categories), 200);
        var expected = new ArrayList<Long>();
        for (String category : categories) {
            var round = request("POST", start, player, Map.of("all", true, "category", category), 200);
            questions(round).forEach(question -> expected.add(question.get("id").longValue()));
        }
        var selected = new ArrayList<Long>();
        questions(full).forEach(question -> selected.add(question.get("id").longValue()));
        assertThat(selected).containsExactlyInAnyOrderElementsOf(expected);
        var limited = request("POST", start, player, Map.of("count", 5, "categories", categories), 200);
        assertThat(questions(limited).size()).isEqualTo(5);
        questions(limited).forEach(question -> assertThat(expected).contains(question.get("id").longValue()));
        request("POST", start, player, Map.of("categories", List.of()), 400);
        request("POST", start, player, Map.of("category", "ISA", "categories", categories), 400);
    }

    @Test
    void filtersOsRoundsAcrossExamTypes() throws Exception {
        var player = player("OS practice");
        String start = "/api/quiz/start";
        var expectedCounts = List.of(12, 18, 23, 60, 46);
        var expectedIds = new ArrayList<Long>();
        for (int index = 0; index < expectedCounts.size(); index++) {
            var round = request("POST", start, player,
                    Map.of("category", "OS", "all", true, "osExams", List.of(index + 1)), 200);
            assertThat(questions(round).size()).isEqualTo(expectedCounts.get(index));
            questions(round).forEach(question ->
                    assertThat(question.get("text").stringValue()).doesNotMatch(".* \\[\\d{6} .*\\]$"));
            if (List.of(0, 3, 4).contains(index)) {
                questions(round).forEach(question -> expectedIds.add(question.get("id").longValue()));
            }
        }
        var mixed = request("POST", start, player,
                Map.of("category", "OS", "all", true, "osExams", List.of(1, 4, 5)), 200);
        assertThat(questions(mixed).size()).isEqualTo(118);
        var actualIds = new ArrayList<Long>();
        questions(mixed).forEach(question -> actualIds.add(question.get("id").longValue()));
        assertThat(actualIds).containsExactlyInAnyOrderElementsOf(expectedIds);
        request("POST", start, player, Map.of("category", "OS", "count", 5, "osExams", List.of(1)), 400);
        request("POST", start, player, Map.of("category", "ISA", "all", true, "osExams", List.of(1)), 400);
    }

    @Test
    void filtersOsLectureQuestionsByAnyCombination() throws Exception {
        var player = player("OS lecture practice");
        String start = "/api/quiz/start";
        var combined = request("POST", start, player,
                Map.of("category", "OS_LECTURES", "all", true, "osLectures", List.of(1, 6, 11)), 200);
        var chosenIds = new ArrayList<Long>();
        questions(combined).forEach(question -> chosenIds.add(question.get("id").longValue()));
        assertThat(chosenIds).hasSize(30).doesNotHaveDuplicates();
        for (int number = 1; number <= 11; number++) {
            var round = request("POST", start, player,
                    Map.of("category", "OS_LECTURES", "all", true, "osLectures", List.of(number)), 200);
            assertThat(questions(round).size()).isEqualTo(10);
            boolean expected = List.of(1, 6, 11).contains(number);
            questions(round).forEach(question ->
                    assertThat(chosenIds.contains(question.get("id").longValue())).isEqualTo(expected));
        }
        request("POST", start, player, Map.of("category", "OS", "all", true, "osLectures", List.of(1)), 400);
        request("POST", start, player, Map.of("category", "OS_LECTURES", "all", true, "osLectures", List.of(12)), 400);
        request("POST", start, player, Map.of("category", "OS_LECTURES", "count", 5, "osLectures", List.of(2)), 400);
    }

    @Test
    void refreshesOriginalOsExplanationsButPreservesEditedOnes() {
        var bank = StarterQuestionBank.COURSE_QUESTIONS.stream()
                .filter(question -> question.category() == QuestionCategory.OS).toList();
        var quiz = bank.stream().filter(question -> question.sourceQuizNumber() == 1).findFirst().orElseThrow();
        var exam = bank.stream().filter(question -> question.sourceQuizNumber() == 5).findFirst().orElseThrow();
        String setExplanation = "update questions set explanation = ? where text = ?";
        String getExplanation = "select explanation from questions where text = ?";
        String localExplanation = "A teacher added a local explanation.";
        try {
            database.update(setExplanation, quiz.previousExplanation(), quiz.prompt());
            database.update(setExplanation, exam.previousExplanation(), exam.prompt());
            starterQuestions.run(null);
            assertThat(database.queryForObject(getExplanation, String.class, quiz.prompt())).isEqualTo(quiz.explanation());
            assertThat(database.queryForObject(getExplanation, String.class, exam.prompt())).isEqualTo(exam.explanation());

            database.update(setExplanation, localExplanation, quiz.prompt());
            starterQuestions.run(null);
            assertThat(database.queryForObject(getExplanation, String.class, quiz.prompt())).isEqualTo(localExplanation);
            assertThat(database.queryForObject(getExplanation, String.class, exam.prompt())).isEqualTo(exam.explanation());
        } finally {
            database.update(setExplanation, quiz.explanation(), quiz.prompt());
            database.update(setExplanation, exam.explanation(), exam.prompt());
        }
    }

    private Map<String, String> player(String username) throws Exception {
        return Map.of("X-API-KEY", request("POST", "/api/auth/register", PUBLIC, Map.of("username", username), 201)
                .get("apiKey").stringValue());
    }

    private static JsonNode questions(JsonNode quiz) {
        return quiz.get("questions");
    }

    private static String resultPath(JsonNode quiz) {
        return "/api/quiz/" + quiz.get("sessionToken").stringValue() + "/result";
    }

    private static Map<String, Object> submission(JsonNode quiz) {
        var answers = new ArrayList<Map<String, Long>>();
        for (JsonNode question : questions(quiz)) {
            answers.add(Map.of("questionId", question.get("id").longValue(),
                    "choiceId", question.at("/choices/0/id").longValue()));
        }
        return Map.of("sessionToken", quiz.get("sessionToken").stringValue(), "answers", List.copyOf(answers));
    }

    private JsonNode request(String method, String path, Map<String, String> headers, Object payload, int status)
            throws Exception {
        return body(client.send(httpRequest(method, path, headers, payload), HttpResponse.BodyHandlers.ofString()), status);
    }

    private HttpRequest httpRequest(String method, String path, Map<String, String> headers, Object payload) {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(10));
        headers.forEach(builder::header);
        if (payload != null) {
            builder.header("Content-Type", "application/json");
        }
        return builder.method(method, payload == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
    }

    private JsonNode body(HttpResponse<String> response, int status) {
        assertThat(response.statusCode()).as("%s %s", response.uri(), response.body()).isEqualTo(status);
        return json.readTree(response.body());
    }

    @TestConfiguration
    static class ClockOverride {
        @Bean
        @Primary
        DailyTestClock testClock() {
            return new DailyTestClock();
        }
    }

    static final class DailyTestClock extends Clock {
        private volatile Instant now = Instant.parse(DAY + "T23:59:59Z");

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
