package com.trivium.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "players")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 80)
    private String username;

    @Column(nullable = false, unique = true, length = 64)
    private String apiKeyHash;

    protected User() {
    }

    public User(String username, String apiKeyHash) {
        this.username = username;
        this.apiKeyHash = apiKeyHash;
    }

    public Long getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }
}
