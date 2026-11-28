package com.reclean.controller;

import com.reclean.dto.AnalyzeRequest;
import com.reclean.dto.AnalyzeResponse;
import com.reclean.dto.LikeAnalyzeRequest;
import com.reclean.dto.LikeAnalyzeResponse;
import com.reclean.dto.LikeBatchAnalyzeRequest;
import com.reclean.dto.LikeBatchAnalyzeResponse;
import com.reclean.service.AnalyzeService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AnalyzeController {

    private final AnalyzeService analyzeService;

    public AnalyzeController(AnalyzeService analyzeService) {
        this.analyzeService = analyzeService;
    }

    @PostMapping("/analyze")
    public AnalyzeResponse analyze(@Valid @RequestBody AnalyzeRequest request) {
        return analyzeService.analyze(request);
    }

    @GetMapping("/analyze/like/provider")
    public Map<String, String> likeProvider() {
        return Map.of("provider", analyzeService.likeProvider());
    }

    @PostMapping("/analyze/like")
    public LikeAnalyzeResponse analyzeLike(@Valid @RequestBody LikeAnalyzeRequest request) {
        return analyzeService.analyzeLike(request);
    }

    @PostMapping("/analyze/like/batch")
    public LikeBatchAnalyzeResponse analyzeLikeBatch(@Valid @RequestBody LikeBatchAnalyzeRequest request) {
        return analyzeService.analyzeLikeBatch(request);
    }
}
