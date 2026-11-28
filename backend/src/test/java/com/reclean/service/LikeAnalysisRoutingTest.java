package com.reclean.service;

import com.reclean.controller.PostAnalyzeController;
import com.reclean.dto.LikeAnalyzeRequest;
import com.reclean.dto.LikeBatchAnalyzeRequest;
import com.reclean.dto.PostAnalysis.Job;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class LikeAnalysisRoutingTest {
    private final PostAnalyzeService posts = mock(PostAnalyzeService.class);
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withBean(PostAnalyzeService.class, () -> posts)
            .withUserConfiguration(PostAnalyzeController.class);

    @Test
    void ollamaKeepsLocalBatchAndDoesNotExposeCloudJobs() {
        context.withPropertyValues("ai.provider=ollama").run(app ->
                assertTrue(app.getBeansOfType(PostAnalyzeController.class).isEmpty()));
        var ollama = mock(OllamaAnalyzeClient.class);
        var gemini = mock(GeminiAnalyzeClient.class);
        var fetcher = mock(LikeMetadataFetcher.class);
        var item = new LikeAnalyzeRequest("v1", "a", "INSTAGRAM", null, "example caption", null, List.of(), null);
        var items = List.of(item);
        var row = mock(com.reclean.dto.LikeAnalyzeResponse.class);
        when(row.id()).thenReturn("a");
        when(ollama.classifyLikeBatchTextOnly(items, "v1")).thenReturn(List.of(row));
        var service = new AnalyzeService(gemini, ollama, fetcher, "ollama");
        assertEquals(List.of(row), service.analyzeLikeBatch(new LikeBatchAnalyzeRequest("v1", items)).results());
        verify(posts, never()).start(any());
        verifyNoInteractions(gemini, fetcher);
    }

    @Test
    void geminiJobRequiresExplicitPostLikeSource() {
        context.withPropertyValues("ai.provider=gemini").run(app -> {
            var mvc = MockMvcBuilders.standaloneSetup(app.getBean(PostAnalyzeController.class)).build();
            String path = "/api/instagram/posts/analyze";
            String item = "\"id\":\"a\",\"url\":\"https://www.instagram.com/p/example/\"";
            for (String source : List.of("", ",\"source\":\"INSTAGRAM_LIKED_COMMENTS\"")) {
                mvc.perform(post(path).contentType("application/json")
                                .content("{\"items\":[{" + item + source + "}]}"))
                        .andExpect(status().isBadRequest());
            }
            verifyNoInteractions(posts);
            var job = new Job(UUID.randomUUID(), "QUEUED", 1, List.of());
            when(posts.start(any())).thenReturn(job);
            mvc.perform(post(path).contentType("application/json")
                            .content("{\"items\":[{" + item + ",\"source\":\"INSTAGRAM_LIKED_POSTS\"}]}"))
                    .andExpect(status().isAccepted())
                    .andExpect(header().string("Location", path + "/" + job.jobId()));
            verify(posts).start(any());
        });
    }
}
