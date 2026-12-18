package com.trivium.api;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

@Controller
class PlayPageController {
    @GetMapping({"/play", "/play/"})
    String play(@RequestParam java.util.Map<String, String> query,
                org.springframework.web.servlet.mvc.support.RedirectAttributes redirect) {
        for (String param : java.util.List.of("mode", "category", "source", "review", "exam", "collection", "tool")) {
            if (query.containsKey(param)) redirect.addAttribute(param, query.get(param));
        }
        return "redirect:/play/index.html";
    }

    @GetMapping({"/daily", "/daily/"})
    String daily() {
        return "forward:/daily/index.html";
    }
}
