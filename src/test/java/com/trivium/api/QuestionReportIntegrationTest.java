package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "server.address=127.0.0.1",
        "trivium.starter-questions=false",
        "spring.datasource.url=jdbc:h2:mem:reports-test",
        "trivium.admin-key=reports-admin"
})
class QuestionReportIntegrationTest {
    private static final String INBOX = "/api/admin/questions/reports";
    private static final String ADMIN = "reports-admin";
    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();

    @LocalServerPort int port;
    @Autowired PlayerAuth auth;
    @Autowired QuizService quizzes;
    @Autowired QuestionRepository questions;
    @Autowired QuizSessionRepository sessions;
    @Autowired DailyService daily;

    @Test
    void onlyPlayersAssignedTheRevisionCanReportAndOnlyAdminsCanReadOrResolve() throws Exception {
        String key = auth.register("Reporter");
        User player = auth.requirePlayer(key);
        String other = auth.register("Other player");
        Question question = new Question("What is 1+1?");
        question.addChoice("2", true);
        question.addChoice("3", false);
        questions.saveAndFlush(question);
        String token = UUID.randomUUID().toString();
        sessions.saveAndFlush(new QuizSession(player, token, List.of(question)));
        String path = "/api/quiz/" + token + "/report";
        var details = Map.of("questionId", question.getId(), "reason", "incorrect", "note", "Check this answer");
        send(path, "wrong", details, 401);
        send(path, other, details, 404);
        send(path, key, Map.of("questionId", 9999, "reason", "image"), 404);
        send(path, key, Map.of("questionId", question.getId(), "reason", "unspecified"), 400);
        send(path, key, Map.of("questionId", question.getId(), "reason", "image", "note", "x".repeat(501)), 400);
        send(path, key, details, 204);
        send(path, key, Map.of("questionId", question.getId(), "reason", "unclear", "note", "  Please check  "), 204);
        quizzes.discard(player, token);
        send(INBOX, key, null, 401);
        var inbox = send(INBOX, ADMIN, null, 200);
        assertThat(inbox.path("totalElements").asInt()).isOne();
        var issue = inbox.at("/reports/0");
        assertThat(issue.path("reason").stringValue()).isEqualTo("unclear");
        assertThat(issue.path("note").stringValue()).isEqualTo("Please check");
        assertThat(issue.at("/question/id").longValue()).isEqualTo(question.getId());
        assertThat(issue.path("daily").asBoolean()).isFalse();
        assertThat(issue.toString()).doesNotContain(key, token, "Reporter");
        String resolution = INBOX + "/" + issue.path("id").longValue() + "/resolve";
        send(resolution, key, Map.of(), 401);
        send(resolution, ADMIN, Map.of(), 204);
        assertThat(send(INBOX, ADMIN, null, 200).path("totalElements").asInt()).isZero();
    }

    @Test
    void dailyReportsDoNotOpenFeedbackOrRequireAnEditableRevision() throws Exception {
        String key = auth.register("Daily reporter");
        var day = daily.start(auth.requirePlayer(key));
        long id = day.questions().getFirst().id();
        send("/api/quiz/" + day.sessionToken() + "/report", key, Map.of("questionId", id, "reason", "image"), 204);
        var issue = send(INBOX, ADMIN, null, 200).at("/reports/0");
        assertThat(issue.at("/question/id").longValue()).isEqualTo(id);
        assertThat(issue.path("daily").asBoolean()).isTrue();
        send(INBOX + "/" + issue.path("id").longValue() + "/resolve", ADMIN, Map.of(), 204);
    }

    private JsonNode send(String path, String key, Object body, int status) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header(path.startsWith(INBOX) ? "X-ADMIN-KEY" : "X-API-KEY", key);
        if (body != null) request.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path + " " + response.body()).isEqualTo(status);
        if (status == 204) {
            assertThat(response.body()).isEmpty();
            return null;
        }
        return json.readTree(response.body());
    }
}
