package com.reclean.service;

import com.reclean.dto.AnalyzeItemResponse;
import com.reclean.dto.AnalyzeRequest;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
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

/** Local Ollama client for unlimited offline/dev testing without external API quotas. */
@Component
public class OllamaAnalyzeClient {
    private static final Logger log = LoggerFactory.getLogger(OllamaAnalyzeClient.class);
    private static final int MAX_RESPONSE_CHARS = 200_000;
    private static final String SCOPE = "마스킹된 단일 댓글 텍스트 기준 (로컬 Ollama AI)";

    private final JsonMapper json;
    private final GeminiAnalyzeClient validator;
    private final String model;
    private final HttpClient httpClient;
    private final URI endpoint;

    @Autowired
    public OllamaAnalyzeClient(
            JsonMapper json,
            GeminiAnalyzeClient validator,
            @Value("${ollama.base-url:http://localhost:11434}") String baseUrl,
            @Value("${ollama.model:qwen2.5:7b}") String model) {
        this.json = json;
        this.validator = validator;
        this.model = model == null || model.isBlank() ? "qwen2.5:7b" : model.trim();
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
        var body = Map.of(
                "model", model,
                "stream", false,
                "format", "json",
                "options", Map.of("temperature", 0.2),
                "messages", List.of(
                        Map.of("role", "system", "content", GeminiAnalyzeClient.INSTRUCTIONS),
                        Map.of("role", "user", "content", json.writeValueAsString(Map.of("items", minimalItems)))
                )
        );

        HttpRequest httpRequest = HttpRequest.newBuilder(endpoint)
                .header("Content-Type", "application/json; charset=utf-8")
                .timeout(Duration.ofSeconds(40))
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build();

        HttpResponse<String> response;
        try {
            response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "로컬 Ollama 요청이 중단되었습니다.");
        } catch (IOException e) {
            log.warn("Ollama connection failed: endpoint={} model={} error={}", endpoint, model, e.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "로컬 Ollama 서버(" + endpoint + ")에 연결할 수 없습니다. Ollama가 실행 중인지 확인하세요.");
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
            return validator.parseResults(content, request, SCOPE + " · " + model);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (RuntimeException e) {
            log.warn("Ollama response parse error: model={} error={}", model, e.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "로컬 Ollama JSON 응답을 해석하지 못했습니다. 해당 묶음을 다시 시도하세요.");
        }
    }
}
