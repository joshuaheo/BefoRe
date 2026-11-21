package com.reclean;

import com.reclean.controller.AnalyzeController;
import com.reclean.dto.AnalyzeItemResponse;
import com.reclean.dto.AnalyzeRequest;
import com.reclean.service.AnalyzeService;
import com.reclean.service.GeminiAnalyzeClient;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class AnalyzeControllerTest {
    @Test
    void passesExistingRequestAndResponseContractThroughTheController() {
        var fakeAi = new GeminiAnalyzeClient(JsonMapper.builder().build(), "unused", "gemini-3.5-flash-lite") {
            @Override
            public List<AnalyzeItemResponse> classify(AnalyzeRequest request) {
                return request.items().stream().map(item -> new AnalyzeItemResponse(
                        item.id(), "SUCCEEDED", "LOW", List.of(), "검토할 위험 신호가 적습니다.",
                        List.of(), "테스트용 AI 응답", request.policyVersion(), null)).toList();
            }
        };
        var controller = new AnalyzeController(new AnalyzeService(fakeAi));
        var request = new AnalyzeRequest("v0.9-mvp", List.of(
                new AnalyzeRequest.AnalyzeItem("a-1", "마스킹된 댓글"),
                new AnalyzeRequest.AnalyzeItem("a-2", "다른 댓글")));

        var response = controller.analyze(request);
        assertEquals("v0.9-mvp", response.policyVersion());
        assertEquals(List.of("a-1", "a-2"), response.results().stream().map(r -> r.id()).toList());
        assertTrue(response.results().stream().allMatch(r -> "SUCCEEDED".equals(r.analysisStatus())));
    }
}
