package com.trivium.api;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration(proxyBeanMethods = false)
class DailyClockConfiguration {
    @Bean
    Clock dailyClock() {
        return Clock.systemUTC();
    }
}
