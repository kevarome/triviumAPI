package com.trivium.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
class AuthController {
    private final PlayerAuth auth;

    AuthController(PlayerAuth auth) {
        this.auth = auth;
    }

    @PostMapping("/register")
    @Operation(summary = "Register a player and issue an API key")
    @ApiResponse(responseCode = "201", description = "Player registered", useReturnTypeSchema = true)
    ResponseEntity<Registration> register(@Valid @RequestBody RegisterRequest request) {
        String username = request.username().strip();
        String apiKey = auth.register(username);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(new Registration(username, apiKey));
    }

    record RegisterRequest(@NotBlank @Size(max = 80) String username) {
    }

    record Registration(String username, String apiKey) {
    }

    @GetMapping("/me")
    @Operation(summary = "Look up the player for an existing API key")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<PlayerProfile> currentPlayer(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey) {
        String username = auth.requirePlayer(apiKey).getUsername();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new PlayerProfile(username));
    }

    record PlayerProfile(String username) {
    }
}
