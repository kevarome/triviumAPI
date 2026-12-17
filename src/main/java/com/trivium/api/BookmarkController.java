package com.trivium.api;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/quiz")
@SecurityRequirement(name = "playerKey")
class BookmarkController {
    private final PlayerAuth auth;
    private final BookmarkService bookmarks;

    BookmarkController(PlayerAuth auth, BookmarkService bookmarks) {
        this.auth = auth;
        this.bookmarks = bookmarks;
    }

    @PutMapping("/{token}/bookmarks/{questionId}")
    BookmarkService.Card save(@RequestHeader(name = "X-API-KEY", required = false) String key,
                              @PathVariable String token, @PathVariable long questionId) {
        return bookmarks.save(auth.requirePlayer(key), token, questionId);
    }

    @DeleteMapping("/bookmarks/{questionId}")
    ResponseEntity<Void> remove(@RequestHeader(name = "X-API-KEY", required = false) String key,
                                @PathVariable long questionId) {
        bookmarks.remove(auth.requirePlayer(key), questionId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/bookmarks")
    ResponseEntity<List<BookmarkService.Card>> list(@RequestHeader(name = "X-API-KEY", required = false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(bookmarks.list(auth.requirePlayer(key)));
    }

    record StudyRequest(@Size(min = 1) List<@NotNull @Positive Long> questionIds) {}

    @PostMapping("/bookmarks/start")
    QuizController.StartedQuiz start(@RequestHeader(name = "X-API-KEY", required = false) String key,
                                     @Valid @RequestBody(required = false) StudyRequest request) {
        return bookmarks.start(auth.requirePlayer(key), request == null ? null : request.questionIds());
    }
}
