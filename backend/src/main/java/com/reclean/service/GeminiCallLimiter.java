package com.reclean.service;

import java.net.http.HttpHeaders;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.ArrayDeque;
import java.util.Deque;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class GeminiCallLimiter {
    private final int limit;
    private final long window = Duration.ofMinutes(1).toNanos();
    private final Deque<Long> calls = new ArrayDeque<>();
    private int waitingComments;
    private long cooldownUntil;

    public GeminiCallLimiter(@Value("${gemini.requests-per-minute:12}") int limit) {
        if (limit < 1) throw new IllegalArgumentException("Gemini request limit must be positive");
        this.limit = limit;
        this.cooldownUntil = System.nanoTime();
    }

    synchronized boolean acquire(boolean comment, Duration maximumWait) throws InterruptedException {
        long deadline = System.nanoTime() + maximumWait.toNanos();
        if (comment) waitingComments++;
        try {
            for (;;) {
                long now = System.nanoTime();
                while (!calls.isEmpty() && now - calls.getFirst() >= window) calls.removeFirst();
                if (now >= cooldownUntil && calls.size() < limit && (comment || waitingComments == 0)) {
                    calls.addLast(now);
                    return true;
                }
                long remaining = deadline - now;
                if (remaining <= 0) return false;
                long next = Math.max(cooldownUntil - now,
                        calls.size() == limit ? calls.getFirst() + window - now : 0);
                wait(Math.max(1, Duration.ofNanos(Math.min(remaining, next > 0 ? next : remaining)).toMillis()));
            }
        } finally {
            if (comment) {
                waitingComments--;
                notifyAll();
            }
        }
    }

    synchronized void defer(HttpHeaders headers) {
        long seconds = headers.firstValue("Retry-After").map(value -> {
            try {
                return Long.parseLong(value);
            } catch (NumberFormatException ignored) {
                try {
                    return Duration.between(Instant.now(), ZonedDateTime.parse(value,
                            java.time.format.DateTimeFormatter.RFC_1123_DATE_TIME).toInstant()).toSeconds();
                } catch (java.time.DateTimeException invalid) {
                    return 60L;
                }
            }
        }).orElse(60L);
        cooldownUntil = Math.max(cooldownUntil,
                System.nanoTime() + Duration.ofSeconds(Math.clamp(seconds, 1, 86400)).toNanos());
        notifyAll();
    }
}
