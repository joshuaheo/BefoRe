package com.reclean.service;

import com.reclean.dto.AnalyzeRequest;
import com.reclean.dto.AnalyzeResponse;
import com.reclean.dto.LikeAnalyzeRequest;
import com.reclean.dto.LikeAnalyzeResponse;
import com.reclean.dto.LikeBatchAnalyzeRequest;
import com.reclean.dto.LikeBatchAnalyzeResponse;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AnalyzeService {
    private final GeminiAnalyzeClient gemini;
    private final OllamaAnalyzeClient ollama;
    private final LikeMetadataFetcher likeMetadataFetcher;
    private final String provider;

    public AnalyzeService(GeminiAnalyzeClient gemini) {
        this(gemini, null, null, "gemini");
    }

    @Autowired
    public AnalyzeService(
            GeminiAnalyzeClient gemini,
            OllamaAnalyzeClient ollama,
            LikeMetadataFetcher likeMetadataFetcher,
            @Value("${ai.provider:gemini}") String provider) {
        this.gemini = gemini;
        this.ollama = ollama;
        this.likeMetadataFetcher = likeMetadataFetcher;
        this.provider = provider == null ? "gemini" : provider.trim().toLowerCase();
    }

    public AnalyzeResponse analyze(AnalyzeRequest request) {
        var results = "ollama".equals(provider) && ollama != null
                ? ollama.classify(request)
                : gemini.classify(request);
        return new AnalyzeResponse(request.policyVersion(), results);
    }

    public String likeProvider() {
        return provider;
    }

    public LikeAnalyzeResponse analyzeLike(LikeAnalyzeRequest request) {
        var fetched = likeMetadataFetcher != null
                ? likeMetadataFetcher.fetch(request.originalUrl())
                : LikeMetadataFetcher.FetchedMetadata.unavailable("메타데이터 수집기가 비활성화되어 있습니다.");
        return "ollama".equals(provider) && ollama != null
                ? ollama.classifyLike(request, fetched)
                : gemini.classifyLike(request, fetched);
    }

    /**
     * Fast batch like analysis:
     * - Items that already contain export caption/title/hashtags are classified together in one fast text batch.
     * - Items without export text fall back individually to safe public link metadata + thumbnail analysis.
     */
    public LikeBatchAnalyzeResponse analyzeLikeBatch(LikeBatchAnalyzeRequest request) {
        List<LikeAnalyzeRequest> withExportText = new ArrayList<>();
        List<LikeAnalyzeRequest> withoutExportText = new ArrayList<>();
        for (LikeAnalyzeRequest item : request.items()) {
            if (GeminiAnalyzeClient.hasExportCaptionOrTags(item)) {
                withExportText.add(item);
            } else {
                withoutExportText.add(item);
            }
        }

        Map<String, LikeAnalyzeResponse> byId = new HashMap<>();
        if (!withExportText.isEmpty()) {
            List<LikeAnalyzeResponse> batchResults = "ollama".equals(provider) && ollama != null
                    ? ollama.classifyLikeBatchTextOnly(withExportText, request.policyVersion())
                    : gemini.classifyLikeBatchTextOnly(withExportText, request.policyVersion());
            for (LikeAnalyzeResponse res : batchResults) {
                byId.put(res.id(), res);
            }
        }

        for (LikeAnalyzeRequest item : withoutExportText) {
            LikeAnalyzeRequest normalized = new LikeAnalyzeRequest(
                    request.policyVersion(),
                    item.id(),
                    item.platform(),
                    item.originalUrl(),
                    item.caption(),
                    item.title(),
                    item.hashtags(),
                    item.targetAuthor()
            );
            byId.put(item.id(), analyzeLike(normalized));
        }

        List<LikeAnalyzeResponse> ordered = request.items().stream()
                .map(item -> byId.get(item.id()))
                .toList();
        return new LikeBatchAnalyzeResponse(request.policyVersion(), ordered);
    }
}
