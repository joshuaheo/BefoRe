package com.reclean.service;

import com.reclean.dto.PostAnalysis.Sources;
import java.net.http.HttpHeaders;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class PostAnalysisTest {
    @Test
    void acceptsCanonicalPostLinksAndRejectsLookalikes() {
        assertEquals("https://www.instagram.com/reel/Example_1/",
                ApifyClient.Link.parse("https://instagram.com/reel/Example_1?igsh=ignored").url());
        for (String link : List.of("https://www.instagram.com.evil.test/p/abc/",
                "https://user@www.instagram.com/p/abc/", "https://www.instagram.com/p/abc/comments/",
                "https://www.instagram.com:444/p/abc/", "http://instagram.com/p/abc/")) {
            assertThrows(IllegalArgumentException.class, () -> ApifyClient.Link.parse(link));
        }
    }

    @Test
    void acceptsMetaImageCdnHostVariantsWithBoundedTransport() {
        for (String url : List.of("https://scontent-iad3-2.cdninstagram.com/example.jpg",
                "https://instagram.ficn1-1.fna.fbcdn.net/example.jpg")) {
            assertTrue(ApifyClient.allowedImageUri(java.net.URI.create(url)));
        }
        for (String url : List.of("https://cdninstagram.com.example.test/image.jpg",
                "http://instagram.ficn1-1.fna.fbcdn.net/image.jpg",
                "https://user@cdn.example.fbcdn.net/image.jpg", "https://127.0.0.1/image.jpg")) {
            assertFalse(ApifyClient.allowedImageUri(java.net.URI.create(url)));
        }
    }

    @Test
    void sharesRollingBudgetAndProviderCooldownAcrossCallers() throws InterruptedException {
        var limiter = new GeminiCallLimiter(2);
        assertTrue(limiter.acquire(true, Duration.ZERO));
        assertTrue(limiter.acquire(false, Duration.ZERO));
        assertFalse(limiter.acquire(true, Duration.ZERO));

        var fresh = new GeminiCallLimiter(2);
        fresh.defer(HttpHeaders.of(Map.of("Retry-After", List.of("1")), (name, value) -> true));
        assertFalse(fresh.acquire(true, Duration.ZERO));
        assertFalse(fresh.acquire(false, Duration.ZERO));
    }

    @Test
    void preservesValidSiblingAndRejectsCrossPostEvidenceAndDuplicateIds() throws Exception {
        var json = JsonMapper.builder().build();
        var client = new GeminiPostAnalyzeClient(json, new GeminiCallLimiter(12), "", "gemini-3.5-flash-lite");
        var sources = new Sources("AVAILABLE", "EMPTY", "MISSING");
        var first = new GeminiPostAnalyzeClient.Item("first",
                new ApifyClient.Post("첫 번째 캡션", true, List.of(), true, ""), null, sources);
        var second = new GeminiPostAnalyzeClient.Item("second",
                new ApifyClient.Post("두 번째 캡션", true, List.of(), true, ""), null, sources);
        String reply = """
                {"results":[
                  {"id":"first","analysisStatus":"SUCCEEDED","categories":["정치"],
                   "captionEvidence":"두 번째 캡션","visibleThumbnailDetails":"보이는 장면","reason":"정책 토론"},
                  {"id":"second","analysisStatus":"SUCCEEDED","categories":[],"reason":"분류 없음"},
                  {"id":"second","analysisStatus":"SUCCEEDED","categories":[],"reason":"중복"}
                ]}
                """;
        byte[] body = json.writeValueAsBytes(Map.of("candidates", List.of(
                Map.of("content", Map.of("parts", List.of(Map.of("text", reply)))))));
        var results = client.parseResponse(List.of(first, second), body);
        assertEquals(List.of("first"), List.copyOf(results.keySet()));
        assertEquals(List.of("정치"), results.get("first").categories());
        assertNull(results.get("first").captionEvidence());
        assertNull(results.get("first").visibleThumbnailDetails());
    }
}
