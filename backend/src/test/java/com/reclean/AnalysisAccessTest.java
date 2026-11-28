package com.reclean;

import com.reclean.dto.PostAnalysis.Job;
import com.reclean.service.AnalyzeService;
import com.reclean.service.PostAnalyzeService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "ai.provider=gemini")
class AnalysisAccessTest {
    @Value("${local.server.port}") int port;
    @MockitoBean AnalyzeService analysis;
    @MockitoBean PostAnalyzeService posts;
    private final HttpClient client = HttpClient.newHttpClient();

    @Test
    void anonymousRequestsReachEveryAnalysisHandler() throws Exception {
        String like = """
                {"policyVersion":"v1","id":"a","platform":"INSTAGRAM","originalUrl":"https://instagram.com/p/example/"}
                """;
        post("/api/analyze", "{\"policyVersion\":\"v1\",\"items\":[{\"id\":\"a\",\"text\":\"sample\"}]}", 200);
        post("/api/analyze/like", like, 200);
        post("/api/analyze/like/batch", "{\"policyVersion\":\"v1\",\"items\":[" + like + "]}", 200);
        verify(analysis).analyze(any());
        verify(analysis).analyzeLike(any());
        verify(analysis).analyzeLikeBatch(any());

        var job = new Job(UUID.randomUUID(), "QUEUED", 1, List.of());
        when(posts.start(any())).thenReturn(job);
        when(posts.get(job.jobId())).thenReturn(job);
        String path = "/api/instagram/posts/analyze";
        post(path, """
                {"items":[{"id":"a","source":"INSTAGRAM_LIKED_POSTS","url":"https://instagram.com/p/example/"}]}
                """, 202);
        var poll = HttpRequest.newBuilder(uri(path + "/" + job.jobId())).GET().build();
        assertEquals(200, client.send(poll, HttpResponse.BodyHandlers.discarding()).statusCode());
        verify(posts).get(job.jobId());
    }

    private URI uri(String path) { return URI.create("http://127.0.0.1:" + port + path); }

    private void post(String path, String json, int expected) throws Exception {
        var request = HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json)).build();
        assertEquals(expected, client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode(), path);
    }
}
