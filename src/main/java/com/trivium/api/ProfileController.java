package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.List;

@Controller
class ProfileController {
    private final PlayerAuth auth;
    private final ProfileService profiles;

    ProfileController(PlayerAuth auth, ProfileService profiles) {
        this.auth = auth;
        this.profiles = profiles;
    }

    @GetMapping("/profile")
    String redirect() {
        return "redirect:/profile/";
    }

    @GetMapping("/profile/")
    String profile() {
        return "forward:/profile/index.html";
    }

    @GetMapping("/api/profile")
    @ResponseBody
    ProfileService.Profile dashboard(@RequestHeader(value = "X-API-KEY", required = false) String key) {
        return profiles.dashboard(auth.requirePlayer(key));
    }

    @GetMapping("/api/profile/cards")
    @ResponseBody
    ResponseEntity<List<ProfileService.Category>> cards(@RequestHeader(value = "X-API-KEY", required = false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(profiles.cards(auth.requirePlayer(key)));
    }

    @GetMapping("/api/profile/unlocks")
    @ResponseBody
    List<QuestionCategory> unlocks(@RequestHeader(value = "X-API-KEY", required = false) String key) {
        return profiles.unlocks(auth.requirePlayer(key));
    }

    @GetMapping("/api/profile/universe")
    @ResponseBody
    ResponseEntity<List<ProfileService.QuestionStar>> universe(@RequestHeader(value = "X-API-KEY", required = false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(profiles.universe(auth.requirePlayer(key)));
    }
}
