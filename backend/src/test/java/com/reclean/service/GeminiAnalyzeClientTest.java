package com.reclean.service;

import com.reclean.dto.AnalyzeRequest;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class GeminiAnalyzeClientTest {
    private final GeminiAnalyzeClient client = new GeminiAnalyzeClient(
            JsonMapper.builder().build(), "fake-test-key", "gemini-3.5-flash-lite");
    private final AnalyzeRequest request = new AnalyzeRequest("v0.9-mvp", List.of(
            new AnalyzeRequest.AnalyzeItem("a", "저 사람은 실력이 없어"),
            new AnalyzeRequest.AnalyzeItem("b", "안녕하세요")));

    @Test
    void preservesOrderAndRejectsInventedEvidence() {
        String aiJson = """
                {"results":[
                  {"id":"b","analysisStatus":"SUCCEEDED","reviewPriority":"LOW",
                   "categories":[],"reason":"일반적인 인사입니다.","evidence":[]},
                  {"id":"a","analysisStatus":"SUCCEEDED","reviewPriority":"MEDIUM",
                   "categories":["조롱 가능성"],"reason":"특정 인물의 능력을 비판합니다.",
                   "evidence":["실력이 없어", "존재하지 않는 문구"]}
                ]}
                """;
        var results = client.parseResults(aiJson, request);
        assertEquals(List.of("a", "b"), results.stream().map(r -> r.id()).toList());
        assertEquals("MEDIUM", results.get(0).reviewPriority());
        assertEquals(List.of("실력이 없어"), results.get(0).evidence());
    }

    @Test
    void rejectsMissingItemsRatherThanSilentlyMarkingThemLow() {
        String incomplete = """
                {"results":[{"id":"a","analysisStatus":"SUCCEEDED","reviewPriority":"LOW",
                 "categories":[],"reason":"이유","evidence":[]}]}
                """;
        assertThrows(ResponseStatusException.class, () -> client.parseResults(incomplete, request));
    }

    @Test
    void missingKeyFailsWithoutMakingUpAClassification() {
        var noKey = new GeminiAnalyzeClient(JsonMapper.builder().build(), "", "gemini-3.5-flash-lite");
        assertThrows(ResponseStatusException.class, () -> noKey.classify(request));
    }
}
