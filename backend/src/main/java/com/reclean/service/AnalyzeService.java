package com.reclean.service;

import com.reclean.dto.AnalyzeRequest;
import com.reclean.dto.AnalyzeResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AnalyzeService {
    private final GeminiAnalyzeClient gemini;
    private final OllamaAnalyzeClient ollama;
    private final String provider;

    public AnalyzeService(GeminiAnalyzeClient gemini) {
        this(gemini, null, "gemini");
    }

    @Autowired
    public AnalyzeService(
            GeminiAnalyzeClient gemini,
            OllamaAnalyzeClient ollama,
            @Value("${ai.provider:gemini}") String provider) {
        this.gemini = gemini;
        this.ollama = ollama;
        this.provider = provider == null ? "gemini" : provider.trim().toLowerCase();
    }

    public AnalyzeResponse analyze(AnalyzeRequest request) {
        var results = "ollama".equals(provider) && ollama != null
                ? ollama.classify(request)
                : gemini.classify(request);
        return new AnalyzeResponse(request.policyVersion(), results);
    }
}
