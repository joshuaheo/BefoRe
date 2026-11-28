package com.reclean.service;

import com.reclean.dto.LikeAnalyzeRequest;
import java.net.InetAddress;
import java.net.URI;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class LikeMetadataFetcherTest {
    private final LikeMetadataFetcher fetcher = new LikeMetadataFetcher(JsonMapper.builder().build());

    @Test
    void allowsOnlyHttpsInstagramAndYouTubeHosts() {
        assertTrue(LikeMetadataFetcher.isAllowedPageUri(
                URI.create("https://www.instagram.com/reel/DfNVlTfvHhQ/"), "www.instagram.com"));
        assertTrue(LikeMetadataFetcher.isAllowedPageUri(
                URI.create("https://www.youtube.com/watch?v=M7lc1UVf-VE"), "www.youtube.com"));
        assertFalse(LikeMetadataFetcher.isAllowedPageUri(
                URI.create("http://www.instagram.com/reel/DfNVlTfvHhQ/"), "www.instagram.com"));
        assertFalse(LikeMetadataFetcher.isAllowedPageUri(
                URI.create("https://evil.example.com/reel/123"), "evil.example.com"));
        assertFalse(LikeMetadataFetcher.isAllowedPageUri(
                URI.create("https://www.instagram.com:8443/reel/123"), "www.instagram.com"));
    }

    @Test
    void blocksPrivateAndLoopbackAddresses() throws Exception {
        assertTrue(LikeMetadataFetcher.isPrivateOrSpecialAddress(InetAddress.getByName("127.0.0.1")));
        assertTrue(LikeMetadataFetcher.isPrivateOrSpecialAddress(InetAddress.getByName("10.0.0.1")));
        assertTrue(LikeMetadataFetcher.isPrivateOrSpecialAddress(InetAddress.getByName("192.168.1.10")));
        assertTrue(LikeMetadataFetcher.isPrivateOrSpecialAddress(InetAddress.getByName("169.254.169.254")));
        assertTrue(LikeMetadataFetcher.isPrivateOrSpecialAddress(InetAddress.getByName("100.64.0.1")));
        assertFalse(LikeMetadataFetcher.isPrivateOrSpecialAddress(InetAddress.getByName("8.8.8.8")));
    }

    @Test
    void extractsPublicOpenGraphCaptionAndRejectsGenericLoginShell() {
        String publicHtml = """
                <html><head>
                  <meta property="og:title" content="Jay Macc on Instagram: &quot;Downtown clip&quot;" />
                  <meta property="og:description" content="120 likes - #funny #downtown" />
                </head></html>
                """;
        var ok = fetcher.parseOpenGraph(publicHtml);
        assertTrue(ok.accessible());
        assertEquals("Jay Macc on Instagram: \"Downtown clip\"", ok.title());
        assertEquals("120 likes - #funny #downtown", ok.description());

        String loginShell = """
                <html><head>
                  <meta property="og:title" content="Instagram" />
                  <meta property="og:description" content="Create an account or log in to Instagram - Share what you're into." />
                </head></html>
                """;
        var blocked = fetcher.parseOpenGraph(loginShell);
        assertFalse(blocked.accessible());
    }

    @Test
    void unavailableLinkWithNoExportCaptionReturnsUnavailableWithoutMarkingSafe() {
        var req = new LikeAnalyzeRequest(
                "v0.9-mvp", "like-1", "INSTAGRAM", "https://www.instagram.com/p/private/",
                "@someone의 게시물에 좋아요", null, List.of(), "@someone");
        var fetched = LikeMetadataFetcher.FetchedMetadata.unavailable("로그인 제한");
        var response = GeminiAnalyzeClient.buildUnavailableLikeResponse(req, fetched);
        assertEquals("UNAVAILABLE", response.analysisStatus());
        assertNull(response.reviewPriority());
        assertFalse(response.linkAccessible());
    }
}
