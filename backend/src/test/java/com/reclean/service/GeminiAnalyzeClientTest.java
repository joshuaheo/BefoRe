package com.reclean.service;

import com.reclean.dto.AnalyzeRequest;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

@org.junit.jupiter.api.extension.ExtendWith(org.springframework.boot.test.system.OutputCaptureExtension.class)
class GeminiAnalyzeClientTest {
    @Test
    void provider400IsSafeAndConsistent(org.springframework.boot.test.system.CapturedOutput output) throws Exception {
        var server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        server.createContext("/v1beta/models/test-model:generateContent", exchange -> {
            calls.incrementAndGet();
            byte[] body = """
                    {"error":{"code":400,"status":"INVALID_ARGUMENT","message":"fake-test-key private-comment",
                    "details":[{"reason":"API_KEY_INVALID"},{"reason":"PRIVATE_SENTINEL"}]}}
                    """.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(400, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        try {
            var mock = new GeminiAnalyzeClient(JsonMapper.builder().build(), "fake-test-key", "test-model",
                    java.net.http.HttpClient.newHttpClient(), "http://127.0.0.1:" + server.getAddress().getPort() + "/v1beta/models/");
            var like = new com.reclean.dto.LikeAnalyzeRequest("v1", "id", "youtube", null, "private-comment", null, List.of(), null);
            List<Runnable> operations = List.of(() -> mock.classify(request),
                    () -> mock.classifyLike(like, LikeMetadataFetcher.FetchedMetadata.unavailable("")),
                    () -> mock.classifyLikeBatchTextOnly(List.of(like), "v1"));
            for (var operation : operations) {
                var failure = assertThrows(ResponseStatusException.class, operation::run);
                assertEquals(424, failure.getStatusCode().value());
            }
            assertEquals(3, calls.get());
            String logs = output.getAll();
            assertTrue(logs.contains("providerStatus=400 errorCode=400 errorStatus=INVALID_ARGUMENT reasons=[API_KEY_INVALID]"));
            for (String secret : List.of("fake-test-key", "private-comment", "PRIVATE_SENTINEL", "저 사람은 실력이 없어")) {
                assertFalse(logs.contains(secret));
            }
        } finally {
            server.stop(0);
        }
    }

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
