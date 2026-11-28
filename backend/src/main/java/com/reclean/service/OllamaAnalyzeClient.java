package com.reclean.service;

import com.reclean.dto.AnalyzeItemResponse;
import com.reclean.dto.AnalyzeRequest;
import com.reclean.dto.LikeAnalyzeRequest;
import com.reclean.dto.LikeAnalyzeResponse;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Local Ollama client supporting both text comment batches and multimodal like content analysis. */
@Component
public class OllamaAnalyzeClient {
    private static final Logger log = LoggerFactory.getLogger(OllamaAnalyzeClient.class);
    private static final int MAX_RESPONSE_CHARS = 200_000;
    private static final String SCOPE = "마스킹된 단일 댓글 텍스트 기준 (로컬 Ollama AI)";

    private final JsonMapper json;
    private final GeminiAnalyzeClient validator;
    private final String model;
    private final boolean thinkEnabled;
    private final HttpClient httpClient;
    private final URI endpoint;

    @Autowired
    public OllamaAnalyzeClient(
            JsonMapper json,
            GeminiAnalyzeClient validator,
            @Value("${ollama.base-url:http://localhost:11434}") String baseUrl,
            @Value("${ollama.model:qwen2.5:7b}") String model,
            @Value("${ollama.think:false}") boolean thinkEnabled) {
        this.json = json;
        this.validator = validator;
        this.model = model == null || model.isBlank() ? "qwen2.5:7b" : model.trim();
        this.thinkEnabled = thinkEnabled;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        String normalizedBase = (baseUrl == null || baseUrl.isBlank() ? "http://localhost:11434" : baseUrl.trim())
                .replaceAll("/+$", "");
        this.endpoint = URI.create(normalizedBase + "/api/chat");
    }

    public List<AnalyzeItemResponse> classify(AnalyzeRequest request) {
        var minimalItems = request.items().stream()
                .map(item -> Map.of("id", item.id(), "text", item.text()))
                .toList();
        String userContent = json.writeValueAsString(Map.of("items", minimalItems));
        String content = callOllamaChat(GeminiAnalyzeClient.INSTRUCTIONS, userContent, null, 45);
        return validator.parseResults(content, request, SCOPE + " · " + model);
    }

    public LikeAnalyzeResponse classifyLike(
            LikeAnalyzeRequest request,
            LikeMetadataFetcher.FetchedMetadata fetched) {
        String userPrompt = GeminiAnalyzeClient.buildLikePromptText(request, fetched);
        boolean hasText = !userPrompt.isBlank();
        boolean hasImage = fetched.hasThumbnail();

        if (!hasText && !hasImage) {
            return GeminiAnalyzeClient.buildUnavailableLikeResponse(request, fetched);
        }

        String effectivePrompt = hasText
                ? userPrompt
                : "제공된 공개 썸네일 이미지의 시각적 뉘앙스만 기준으로 검토 우선순위를 분류하세요.";

        boolean thumbnailUsed = hasImage;
        String content;
        if (hasImage) {
            try {
                content = callOllamaChat(
                        GeminiAnalyzeClient.LIKE_INSTRUCTIONS,
                        effectivePrompt,
                        List.of(fetched.thumbnailBase64()),
                        55
                );
            } catch (ResponseStatusException e) {
                // If the local model does not support vision inputs (e.g. text-only model), fall back to text if available.
                if (hasText && e.getStatusCode() == HttpStatus.BAD_GATEWAY) {
                    log.info("Ollama vision request rejected; falling back to text-only analysis for model={}", model);
                    thumbnailUsed = false;
                    content = callOllamaChat(GeminiAnalyzeClient.LIKE_INSTRUCTIONS, userPrompt, null, 55);
                } else {
                    throw e;
                }
            }
        } else {
            content = callOllamaChat(GeminiAnalyzeClient.LIKE_INSTRUCTIONS, userPrompt, null, 55);
        }

        String scope = GeminiAnalyzeClient.buildLikeScopeLabel(
                request, fetched, thumbnailUsed, "로컬 Ollama AI · " + model);
        return validator.parseLikeResult(content, request, fetched, userPrompt, scope, thumbnailUsed);
    }

    public List<LikeAnalyzeResponse> classifyLikeBatchTextOnly(
            List<LikeAnalyzeRequest> textItems,
            String policyVersion) {
        if (textItems.isEmpty()) return List.of();
        var emptyFetch = LikeMetadataFetcher.FetchedMetadata.unavailable("");
        var minimal = textItems.stream()
                .map(item -> Map.of("id", item.id(), "text", GeminiAnalyzeClient.buildLikePromptText(item, emptyFetch)))
                .toList();
        String userContent = json.writeValueAsString(Map.of("items", minimal));
        String content = callOllamaChat(GeminiAnalyzeClient.LIKE_BATCH_INSTRUCTIONS, userContent, null, 55);
        return validator.parseBatchLikeResults(
                content,
                textItems,
                policyVersion,
                "내보내기 파일 캡션·해시태그 기준 (빠른 묶음 분석 · 영상/이미지 미포함 · 로컬 Ollama AI · " + model + ")");
    }

    private String callOllamaChat(
            String systemPrompt,
            String userContent,
            List<String> images,
            int timeoutSeconds) {
        HttpResponse<String> response = sendChatRequest(systemPrompt, userContent, images, timeoutSeconds, true);
        // Older Ollama versions or models that reject the 'think' parameter return 400; retry once without it.
        if (response.statusCode() == 400 && !thinkEnabled) {
            response = sendChatRequest(systemPrompt, userContent, images, timeoutSeconds, false);
        }

        if (response.statusCode() != 200) {
            log.warn("Ollama HTTP error: status={} model={}", response.statusCode(), model);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "로컬 Ollama 응답 오류 (HTTP " + response.statusCode() + "). 모델(" + model + ")이 설치되어 있는지 확인하세요.");
        }

        String rawBody = response.body();
        if (rawBody == null || rawBody.length() > MAX_RESPONSE_CHARS) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "로컬 Ollama 응답 크기가 올바르지 않습니다.");
        }

        try {
            JsonNode root = json.readTree(rawBody);
            String content = root.path("message").path("content").asText("");
            if (content.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "로컬 Ollama 응답에 내용이 없습니다.");
            }
            return content;
        } catch (ResponseStatusException e) {
            throw e;
        } catch (RuntimeException e) {
            log.warn("Ollama response parse error: model={} error={}", model, e.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "로컬 Ollama JSON 응답을 해석하지 못했습니다. 다시 시도하세요.");
        }
    }

    private HttpResponse<String> sendChatRequest(
            String systemPrompt,
            String userContent,
            List<String> images,
            int timeoutSeconds,
            boolean includeThinkFlag) {
        Map<String, Object> userMsg = new LinkedHashMap<>();
        userMsg.put("role", "user");
        userMsg.put("content", userContent);
        if (images != null && !images.isEmpty()) {
            userMsg.put("images", images);
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("stream", false);
        body.put("format", "json");
        if (includeThinkFlag) {
            body.put("think", thinkEnabled);
        }
        body.put("options", Map.of("temperature", 0.2));
        body.put("messages", List.of(
                Map.of("role", "system", "content", systemPrompt),
                userMsg
        ));

        HttpRequest httpRequest = HttpRequest.newBuilder(endpoint)
                .header("Content-Type", "application/json; charset=utf-8")
                .timeout(Duration.ofSeconds(timeoutSeconds))
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build();

        try {
            return httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "로컬 Ollama 요청이 중단되었습니다.");
        } catch (IOException e) {
            log.warn("Ollama connection failed: endpoint={} model={} error={}", endpoint, model, e.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "로컬 Ollama 서버(" + endpoint + ")에 연결할 수 없습니다. Ollama가 실행 중인지 확인하세요.");
        }
    }
}
