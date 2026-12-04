package com.trivium.api;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
class PlayPageController {
    @GetMapping({"/play", "/play/"})
    String play() {
        return "redirect:/play/index.html";
    }
}
