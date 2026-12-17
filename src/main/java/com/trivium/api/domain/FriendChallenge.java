package com.trivium.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.util.UUID;

@Entity
@Table(name = "friend_challenges")
public class FriendChallenge {
    @Id
    @Column(length = 36)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private QuizSession source;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User host;

    @ManyToOne(fetch = FetchType.LAZY)
    private User guest;

    // Exiting can delete either unfinished attempt. Keep the invitation and its
    // players intact so that only the same player can take that seat again.
    @Column(length = 36)
    private String hostToken;

    @Column(length = 36)
    private String guestToken;

    private boolean rematch;

    @Column(length = 36)
    private String nextCode;

    protected FriendChallenge() {
    }

    public FriendChallenge(User host, QuizSession source) {
        this.code = UUID.randomUUID().toString();
        this.source = source;
        this.host = host;
        this.hostToken = source.getToken();
    }

    public FriendChallenge rematch() {
        FriendChallenge next = new FriendChallenge(host, source);
        next.rematch = true;
        next.hostToken = null;
        next.guest = guest;
        nextCode = next.code;
        return next;
    }

    public String getCode() {
        return code;
    }

    public String getNextCode() {
        return nextCode;
    }

    public QuizSession getSource() {
        return source;
    }

    public User getHost() {
        return host;
    }

    public User getGuest() {
        return guest;
    }

    public boolean isRematch() {
        return rematch;
    }

    public boolean isHost(User player) {
        return player != null && host.getId().equals(player.getId());
    }

    public boolean isGuest(User player) {
        return player != null && guest != null && guest.getId().equals(player.getId());
    }

    public String tokenFor(User player) {
        return isHost(player) ? hostToken : isGuest(player) ? guestToken : null;
    }

    public void assign(User player, String token) {
        if (isHost(player)) {
            hostToken = token;
        } else if (guest == null || isGuest(player)) {
            guest = player;
            guestToken = token;
        } else {
            throw new IllegalStateException("Both seats are taken.");
        }
    }
}
