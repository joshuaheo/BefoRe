package com.reclean.service;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Flow;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
class ApifyClient {
    private static final String API = "https://api.apify.com/v2/";
    private static final int MAX_IMAGE_BYTES = 3_000_000;
    private static final Pattern HASHTAG = Pattern.compile("#[\\p{L}\\p{N}_]+");
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final JsonMapper json;
    private final String token;

    ApifyClient(JsonMapper json, @Value("${apify.api-token:}") String token) {
        this.json = json;
        this.token = token.trim();
    }

    boolean configured() { return !token.isBlank(); }

    record Link(String type, String code) {
        static Link parse(String raw) {
            URI uri = URI.create(raw.trim());
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null
                    || (!host.equalsIgnoreCase("instagram.com") && !host.equalsIgnoreCase("www.instagram.com"))
                    || uri.getRawUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) {
                throw new IllegalArgumentException("Invalid Instagram URL");
            }
            var match = Pattern.compile("^/(p|reel)/([A-Za-z0-9_-]{1,64})/?$").matcher(uri.getRawPath());
            if (!match.matches()) throw new IllegalArgumentException("Invalid Instagram post path");
            return new Link(match.group(1), match.group(2));
        }

        String url() { return "https://www.instagram.com/" + type + "/" + code + "/"; }
    }

    record Post(String caption, boolean captionPresent, List<String> tags, boolean tagsPresent, String thumbnail) {}
    record Collected(Post post, String error) {}
    record Image(String mime, byte[] bytes) {}

    Map<String, Collected> collect(List<Link> links) throws InterruptedException, IOException {
        boolean reels = "reel".equals(links.getFirst().type());
        Map<String, Object> input = new HashMap<>();
        input.put("username", links.stream().map(Link::url).toList());
        input.put("resultsLimit", links.size());
        if (reels) {
            input.put("includeSharesCount", false);
            input.put("includeTranscript", false);
            input.put("includeDownloadedVideo", false);
        } else {
            input.put("dataDetailLevel", "detailedData");
        }
        String actor = reels ? "instagram-reel-scraper" : "instagram-post-scraper";
        JsonNode run = request("acts/apify~" + actor + "/runs?maxTotalChargeUsd=0.30&timeout=90", input).path("data");
        String runId = safeId(run.path("id").asText());
        long deadline = System.nanoTime() + Duration.ofSeconds(100).toNanos();
        while (List.of("READY", "RUNNING", "TIMING-OUT", "ABORTING").contains(run.path("status").asText())
                && System.nanoTime() < deadline) {
            Thread.sleep(2500);
            run = request("actor-runs/" + runId, null).path("data");
        }
        if (!"SUCCEEDED".equals(run.path("status").asText())) throw new IOException(
                System.nanoTime() >= deadline || "TIMED-OUT".equals(run.path("status").asText())
                        ? "APIFY_TIMEOUT" : "APIFY_RUN_FAILED");
        JsonNode rows = request("datasets/" + safeId(run.path("defaultDatasetId").asText()) + "/items?limit=30", null);
        if (!rows.isArray()) throw new IOException("APIFY_INVALID_RESPONSE");
        Map<String, Collected> output = new HashMap<>();
        for (JsonNode row : rows) {
            String code = row.path("shortCode").asText(row.path("shortcode").asText(""));
            if (code.isEmpty()) code = fromUrl(row.path("url").asText(""));
            if (code.isEmpty()) code = fromUrl(row.path("inputUrl").asText(""));
            String resolvedCode = code;
            if (links.stream().noneMatch(link -> link.code().equals(resolvedCode))) continue;
            if (row.hasNonNull("error")) {
                String error = (row.path("error").asText("") + " " + row.path("errorDescription").asText(""))
                        .toLowerCase(java.util.Locale.ROOT);
                String reason = error.matches("(?s).*(private|not.?found|deleted|restricted|unavailable).*")
                        ? "SOURCE_UNAVAILABLE" : "APIFY_ITEM_FAILED";
                output.putIfAbsent(code, new Collected(null, reason));
                continue;
            }
            String caption = limit(row.path("caption").asText("").strip(), 5000);
            List<String> tags = new ArrayList<>();
            JsonNode tagNode = row.path("hashtags");
            if (tagNode.isArray()) {
                for (JsonNode tag : tagNode) if (tag.isTextual() && !tag.asText().isBlank()) tags.add(limit(tag.asText(), 120));
            }
            boolean tagsPresent = tagNode.isArray();
            if (tags.isEmpty()) HASHTAG.matcher(caption).results().limit(40).forEach(m -> tags.add(limit(m.group(), 120)));
            String image = row.path("displayUrl").asText(row.path("thumbnailUrl").asText(row.path("images").path(0).asText("")));
            output.put(code, new Collected(new Post(caption, row.path("caption").isTextual(),
                    tags.stream().distinct().limit(40).toList(), tagsPresent, image), null));
        }
        return output;
    }

    Image thumbnail(String url) throws InterruptedException, IOException {
        if (url.isBlank()) return null;
        URI uri = URI.create(url);
        String host = uri.getHost();
        if (!allowedImageUri(uri)) {
            throw new IOException("THUMBNAIL_HOST_REJECTED");
        }
        for (InetAddress address : InetAddress.getAllByName(host)) {
            if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                    || address.isSiteLocalAddress() || address.isMulticastAddress()
                    || (address.getAddress().length == 16 && (address.getAddress()[0] & 0xfe) == 0xfc)) {
                throw new IOException("THUMBNAIL_ADDRESS_REJECTED");
            }
        }
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10)).GET().build();
        var response = http.sendAsync(request, info -> boundedBody(MAX_IMAGE_BYTES));
        HttpResponse<byte[]> received;
        try {
            received = response.get(12, java.util.concurrent.TimeUnit.SECONDS);
        } catch (java.util.concurrent.TimeoutException ex) {
            response.cancel(true);
            throw new IOException("THUMBNAIL_TIMEOUT");
        } catch (java.util.concurrent.ExecutionException ex) {
            response.cancel(true);
            String reason = ex.getCause() instanceof java.net.http.HttpTimeoutException ? "THUMBNAIL_TIMEOUT"
                    : ex.getCause() instanceof javax.net.ssl.SSLException ? "THUMBNAIL_TLS_FAILED"
                    : "THUMBNAIL_DOWNLOAD_FAILED";
            throw new IOException(reason);
        } catch (InterruptedException ex) {
            response.cancel(true);
            throw ex;
        }
        String mime = received.headers().firstValue("Content-Type").orElse("").split(";", 2)[0];
        if (received.statusCode() != 200) throw new IOException("THUMBNAIL_HTTP_" + received.statusCode());
        if (!List.of("image/jpeg", "image/png").contains(mime)) throw new IOException("THUMBNAIL_UNSUPPORTED_FORMAT");
        byte[] bytes = received.body();
        try (var stream = new MemoryCacheImageInputStream(new java.io.ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw new IOException("THUMBNAIL_INVALID_IMAGE");
            var reader = readers.next();
            try {
                reader.setInput(stream);
                String format = reader.getFormatName();
                if (!mime.equalsIgnoreCase("image/" + format) || (long) reader.getWidth(0) * reader.getHeight(0) > 12_000_000
                        || reader.read(0) == null) throw new IOException("THUMBNAIL_INVALID_IMAGE");
            } finally {
                reader.dispose();
            }
        }
        return new Image(mime, bytes);
    }

    static boolean allowedImageUri(URI uri) {
        String host = uri.getHost();
        return "https".equalsIgnoreCase(uri.getScheme()) && host != null && uri.getRawUserInfo() == null
                && (uri.getPort() == -1 || uri.getPort() == 443)
                && host.matches("(?i)(?:[a-z0-9-]+\\.)+(?:cdninstagram\\.com|fbcdn\\.net)");
    }

    private JsonNode request(String path, Map<String, Object> body) throws InterruptedException, IOException {
        var builder = HttpRequest.newBuilder(URI.create(API + path)).timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + token);
        if (body != null) builder.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        HttpResponse<byte[]> response;
        try {
            response = http.send(builder.build(), info -> boundedBody(2_000_000));
        } catch (java.net.http.HttpTimeoutException ex) {
            throw new IOException("APIFY_TIMEOUT");
        }
        if (response.statusCode() != 200 && response.statusCode() != 201) {
            throw new IOException("APIFY_HTTP_" + response.statusCode());
        }
        return json.readTree(response.body());
    }

    static HttpResponse.BodySubscriber<byte[]> boundedBody(int maxBytes) {
        var delegate = HttpResponse.BodySubscribers.ofByteArray();
        return new HttpResponse.BodySubscriber<>() {
            private Flow.Subscription subscription;
            private long bytes;

            public java.util.concurrent.CompletionStage<byte[]> getBody() { return delegate.getBody(); }
            public void onSubscribe(Flow.Subscription value) {
                subscription = value;
                delegate.onSubscribe(value);
            }
            public void onNext(List<ByteBuffer> buffers) {
                for (ByteBuffer buffer : buffers) bytes += buffer.remaining();
                if (bytes > maxBytes) {
                    subscription.cancel();
                    delegate.onError(new IOException("RESPONSE_TOO_LARGE"));
                } else delegate.onNext(buffers);
            }
            public void onError(Throwable error) { delegate.onError(error); }
            public void onComplete() { delegate.onComplete(); }
        };
    }

    private static String safeId(String id) throws IOException {
        if (!id.matches("[A-Za-z0-9_-]{1,80}")) throw new IOException("APIFY_INVALID_RESPONSE");
        return id;
    }

    private static String fromUrl(String url) {
        try { return Link.parse(url).code(); } catch (IllegalArgumentException ex) { return ""; }
    }

    static String limit(String value, int size) {
        return value.length() <= size ? value : value.substring(0, size);
    }
}
