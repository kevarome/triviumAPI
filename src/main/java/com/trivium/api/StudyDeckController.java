package com.trivium.api;

import com.trivium.api.domain.MistakeNote;
import com.trivium.api.domain.ReviewCard;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/quiz")
@SecurityRequirement(name = "playerKey")
class StudyDeckController {
    private final PlayerAuth auth;
    private final MistakeNotebook notebook;
    private final FlashcardService flashcards;

    StudyDeckController(PlayerAuth auth, MistakeNotebook notebook, FlashcardService flashcards) {
        this.auth = auth;
        this.notebook = notebook;
        this.flashcards = flashcards;
    }

    @GetMapping("/mistakes")
    ResponseEntity<List<MistakeNotebook.Entry>> mistakes(@RequestHeader(name = "X-API-KEY", required = false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(notebook.entries(auth.requirePlayer(key)));
    }

    record Annotation(MistakeNote.Reason reason, @NotNull @Size(max = 1000) String note) {}

    @PutMapping("/mistakes/{id}")
    ResponseEntity<Void> update(@RequestHeader(name = "X-API-KEY", required = false) String key,
                                @PathVariable long id, @Valid @RequestBody Annotation body) {
        notebook.update(auth.requirePlayer(key), id, body.reason, body.note);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/flashcards")
    ResponseEntity<List<Flashcard>> deck(@RequestHeader(name = "X-API-KEY", required = false) String key,
                                         @Valid @RequestBody FlashcardService.Deck deck) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(flashcards.deck(auth.requirePlayer(key), deck));
    }

    record Rating(@NotNull ReviewCard.Recall recall) {}

    @PutMapping("/flashcards/{id}")
    ResponseEntity<Void> rate(@RequestHeader(name = "X-API-KEY", required = false) String key,
                              @PathVariable long id, @Valid @RequestBody Rating body) {
        flashcards.rate(auth.requirePlayer(key), id, body.recall);
        return ResponseEntity.noContent().build();
    }
}
