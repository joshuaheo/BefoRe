package com.reclean.service;

import com.reclean.dto.AnalyzeRequest;
import com.reclean.dto.AnalyzeResponse;
import org.springframework.stereotype.Service;

@Service
public class AnalyzeService {
    private final GeminiAnalyzeClient gemini;

    public AnalyzeService(GeminiAnalyzeClient gemini) {
        this.gemini = gemini;
    }

    public AnalyzeResponse analyze(AnalyzeRequest request) {
        return new AnalyzeResponse(request.policyVersion(), gemini.classify(request));
    }
}
