package com.trivium.api;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
class PlayPageController {
    @GetMapping({"/play", "/play/"})
    String play(@RequestParam(required = false) String mode) {
        return "daily".equals(mode) ? "redirect:/play/index.html?mode=daily" : "redirect:/play/index.html";
    }

    @GetMapping({"/daily", "/daily/"})
    String daily() {
        return "forward:/daily/index.html";
    }
}
