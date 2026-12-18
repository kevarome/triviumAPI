package com.trivium.api;

import com.trivium.api.LiveRoom.Phase;
import com.trivium.api.LiveRoom.State;
import com.trivium.api.domain.QuestionCategory;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.async.DeferredResult;

import java.util.List;

@RestController
@RequestMapping("/api/rooms")
@SecurityRequirement(name = "playerKey")
class LiveRoomController {
    private final LiveRooms rooms;
    private final PlayerAuth auth;

    LiveRoomController(LiveRooms rooms, PlayerAuth auth) {
        this.rooms = rooms;
        this.auth = auth;
    }

    record Setup(QuestionCategory category, @Min(1) @Max(20) int count, @Min(10) @Max(120) int seconds) {}
    record Advance(@NotNull Phase phase, @Min(0) int number) {}
    record Answer(@Min(1) int number, @NotNull @Size(min = 1, max = 100) List<@NotNull Long> choices) {}

    @ModelAttribute
    void noStore(HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
    }

    @PostMapping
    State create(@RequestHeader(value = "X-API-KEY", required = false) String key, @Valid @RequestBody Setup setup) {
        return rooms.create(auth.requirePlayer(key).getUsername(), setup.category(), setup.count(), setup.seconds());
    }

    @PostMapping("/{code}/join")
    State join(@RequestHeader(value = "X-API-KEY", required = false) String key, @PathVariable String code) {
        String name = auth.requirePlayer(key).getUsername();
        return rooms.get(code).join(name);
    }

    @PostMapping("/{code}/leave")
    ResponseEntity<Void> leave(@RequestHeader(value = "X-API-KEY", required = false) String key, @PathVariable String code) {
        String name = auth.requirePlayer(key).getUsername();
        rooms.leave(code, name);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{code}")
    DeferredResult<ResponseEntity<State>> watch(@RequestHeader(value = "X-API-KEY", required = false) String key,
            @PathVariable String code, @RequestParam(defaultValue = "0") long after) {
        String name = auth.requirePlayer(key).getUsername();
        return rooms.get(code).watch(name, after);
    }

    @PostMapping("/{code}/advance")
    State advance(@RequestHeader(value = "X-API-KEY", required = false) String key,
                  @PathVariable String code, @Valid @RequestBody Advance step) {
        String name = auth.requirePlayer(key).getUsername();
        return rooms.get(code).advance(name, step.phase(), step.number());
    }

    @PostMapping("/{code}/answer")
    State answer(@RequestHeader(value = "X-API-KEY", required = false) String key,
                 @PathVariable String code, @Valid @RequestBody Answer answer) {
        String name = auth.requirePlayer(key).getUsername();
        return rooms.get(code).answer(name, answer.number(), answer.choices());
    }
}
