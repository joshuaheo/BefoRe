package com.reclean;

import com.reclean.controller.AnalyzeController;
import com.reclean.dto.AnalyzeRequest;
import com.reclean.service.AnalyzeService;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class AnalyzeControllerTest {

    @Test
    void preservesIdsAndReturnsUndeterminedWithoutAi() {
        var controller = new AnalyzeController(new AnalyzeService());
        var request = new AnalyzeRequest("v0.9-mvp", List.of(
                new AnalyzeRequest.AnalyzeItem("a-1", "마스킹된 댓글"),
                new AnalyzeRequest.AnalyzeItem("a-2", "다른 댓글")
        ));

        var response = controller.analyze(request);

        assertEquals("v0.9-mvp", response.policyVersion());
        assertEquals(2, response.results().size());
        assertEquals(List.of("a-1", "a-2"), response.results().stream().map(r -> r.id()).toList());
        assertTrue(response.results().stream().allMatch(r -> "UNDETERMINED".equals(r.analysisStatus())));
        assertTrue(response.results().stream().allMatch(r -> r.reviewPriority() == null));
    }
}
