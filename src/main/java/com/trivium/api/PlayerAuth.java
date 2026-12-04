package com.trivium.api;

import com.trivium.api.domain.User;
import com.trivium.api.domain.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

@Service
class PlayerAuth {
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final byte[] adminKeyHash;

    PlayerAuth(UserRepository users, @Value("${trivium.admin-key}") String adminKey) {
        this.users = users;
        if (adminKey.isBlank()) {
            throw new IllegalArgumentException("The admin key must not be blank.");
        }
        this.adminKeyHash = digest(adminKey);
    }

    String register(String username) {
        if (users.existsByUsername(username)) {
            throw duplicateUsername();
        }

        byte[] keyBytes = new byte[32];
        RANDOM.nextBytes(keyBytes);
        String apiKey = Base64.getUrlEncoder().withoutPadding().encodeToString(keyBytes);
        try {
            users.saveAndFlush(new User(username, hash(apiKey)));
        } catch (DataIntegrityViolationException exception) {
            // A concurrent registration can win after the initial existence check.
            if (users.existsByUsername(username)) {
                throw duplicateUsername();
            }
            throw exception;
        }
        return apiKey;
    }

    User requirePlayer(String apiKey) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A valid X-API-KEY is required.");
        }
        return users.findByApiKeyHash(hash(apiKey))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "A valid X-API-KEY is required."));
    }

    void requireAdmin(String adminKey) {
        if (adminKey == null || !MessageDigest.isEqual(adminKeyHash, digest(adminKey))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A valid X-ADMIN-KEY is required.");
        }
    }

    private static ResponseStatusException duplicateUsername() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "That username is already registered.");
    }

    private static String hash(String key) {
        return HexFormat.of().formatHex(digest(key));
    }

    private static byte[] digest(String key) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable.", exception);
        }
    }
}
