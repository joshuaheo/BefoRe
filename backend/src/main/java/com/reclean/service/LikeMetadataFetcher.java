package com.reclean.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Safely fetches publicly visible metadata (OpenGraph caption/title and thumbnail) from allowed
 * Instagram/YouTube URLs without bypassing logins, private restrictions, or anti-bot gates.
 *
 * Security guards (spec section 5-2):
 * - HTTPS only, strict host allowlist, no custom ports
 * - DNS resolution check rejecting loopback, private, link-local, multicast, and wildcard IPs (SSRF)
 * - Manual redirect validation (max 2 hops) re-checking host and IP on every hop
 * - Strict connect/read timeouts and hard response byte limits
 */
@Component
public class LikeMetadataFetcher {
    private static final Logger log = LoggerFactory.getLogger(LikeMetadataFetcher.class);
    private static final int MAX_REDIRECTS = 2;
    private static final int MAX_HTML_BYTES = 1_024 * 1_024;      // 1 MB
    private static final int MAX_IMAGE_BYTES = 2 * 1_024 * 1_024; // 2 MB
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(8);
    private static final String USER_AGENT =
            "Mozilla/5.0 (compatible; ReCleanMetadataCheck/1.0; +https://github.com/joshuaheo/BefoRe)";

    private static final Set<String> ALLOWED_PAGE_HOSTS = Set.of(
            "instagram.com",
            "www.instagram.com",
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "youtu.be"
    );

    private static final Set<String> ALLOWED_IMAGE_SUFFIXES = Set.of(
            ".cdninstagram.com",
            ".fbcdn.net",
            ".ytimg.com",
            ".googleusercontent.com"
    );

    private static final Set<String> ALLOWED_IMAGE_EXACT = Set.of(
            "i.ytimg.com",
            "img.youtube.com"
    );

    private static final Pattern META_TAG_PATTERN = Pattern.compile(
            "<meta\\s+[^>]*>", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern ATTR_PATTERN = Pattern.compile(
            "([a-zA-Z0-9:_-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", Pattern.DOTALL);
    private static final Pattern NUMERIC_ENTITY_PATTERN = Pattern.compile("&#(x?[0-9a-fA-F]+);");

    private final HttpClient httpClient;
    private final JsonMapper json;

    public LikeMetadataFetcher(JsonMapper json) {
        this.json = json;
        this.httpClient = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public record FetchedMetadata(
            boolean accessible,
            String title,
            String description,
            String thumbnailBase64,
            String thumbnailMimeType,
            String inaccessibleReason
    ) {
        public static FetchedMetadata unavailable(String reason) {
            return new FetchedMetadata(false, null, null, null, null, reason);
        }

        public boolean hasText() {
            return (title != null && !title.isBlank()) || (description != null && !description.isBlank());
        }

        public boolean hasThumbnail() {
            return thumbnailBase64 != null && !thumbnailBase64.isBlank();
        }
    }

    public FetchedMetadata fetch(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return FetchedMetadata.unavailable("원본 링크가 제공되지 않았습니다.");
        }
        URI uri;
        try {
            uri = URI.create(rawUrl.trim());
        } catch (IllegalArgumentException e) {
            return FetchedMetadata.unavailable("올바르지 않은 URL 형식입니다.");
        }

        String host = normalizeHost(uri);
        if (host == null || !isAllowedPageUri(uri, host)) {
            return FetchedMetadata.unavailable("허용된 플랫폼 도메인(Instagram·YouTube HTTPS)이 아닙니다.");
        }

        // YouTube URLs expose reliable public title/thumbnail via oEmbed without scraping.
        if (isYouTubeHost(host)) {
            FetchedMetadata yt = fetchYouTubeOEmbed(uri);
            if (yt.accessible()) {
                return yt;
            }
        }

        try {
            HttpResponse<InputStream> response = sendWithSafeRedirects(uri, true);
            if (response == null) {
                return FetchedMetadata.unavailable("리디렉션 대상이 허용 범위를 벗어났거나 로그인 페이지로 이동했습니다.");
            }
            int status = response.statusCode();
            try (InputStream bodyStream = response.body()) {
                if (status != 200) {
                    return FetchedMetadata.unavailable("원본 페이지에 공개 접근할 수 없습니다 (HTTP " + status + ").");
                }
                byte[] bytes = readLimited(bodyStream, MAX_HTML_BYTES);
                String html = new String(bytes, StandardCharsets.UTF_8);
                return parseOpenGraph(html);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return FetchedMetadata.unavailable("메타데이터 요청이 중단되었습니다.");
        } catch (IOException | SecurityException e) {
            log.info("Metadata fetch skipped/failed: host={} reason={}", host, e.getClass().getSimpleName());
            return FetchedMetadata.unavailable("원본 링크 메타데이터에 접근하지 못했습니다 (" + e.getMessage() + ").");
        }
    }

    private FetchedMetadata fetchYouTubeOEmbed(URI targetUri) {
        try {
            String encoded = URLEncoder.encode(targetUri.toString(), StandardCharsets.UTF_8);
            URI oembedUri = URI.create("https://www.youtube.com/oembed?url=" + encoded + "&format=json");
            HttpResponse<InputStream> response = sendWithSafeRedirects(oembedUri, true);
            if (response == null) {
                return FetchedMetadata.unavailable("YouTube 공개 정보를 확인하지 못했습니다.");
            }
            try (InputStream stream = response.body()) {
                if (response.statusCode() != 200) {
                    return FetchedMetadata.unavailable("비공개 또는 삭제된 동영상입니다 (HTTP " + response.statusCode() + ").");
                }
                byte[] bytes = readLimited(stream, 256 * 1024);
                JsonNode root = json.readTree(new String(bytes, StandardCharsets.UTF_8));
                String title = cleanText(root.path("title").asText(null));
                String author = cleanText(root.path("author_name").asText(null));
                String thumbUrl = root.path("thumbnail_url").asText(null);
                ImagePayload image = fetchThumbnailIfAllowed(thumbUrl);
                if (title == null && image == null) {
                    return FetchedMetadata.unavailable("공개 제목 및 썸네일을 확보하지 못했습니다.");
                }
                String desc = author != null ? "채널: " + author : null;
                return new FetchedMetadata(
                        true,
                        title,
                        desc,
                        image != null ? image.base64() : null,
                        image != null ? image.mimeType() : null,
                        null
                );
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return FetchedMetadata.unavailable("요청이 중단되었습니다.");
        } catch (IOException | RuntimeException e) {
            return FetchedMetadata.unavailable("YouTube 공개 메타데이터를 가져오지 못했습니다.");
        }
    }

    FetchedMetadata parseOpenGraph(String html) {
        String ogTitle = null;
        String ogDesc = null;
        String ogImage = null;

        Matcher tagMatcher = META_TAG_PATTERN.matcher(html);
        while (tagMatcher.find()) {
            String tag = tagMatcher.group();
            String key = null;
            String content = null;
            Matcher attrMatcher = ATTR_PATTERN.matcher(tag);
            while (attrMatcher.find()) {
                String attrName = attrMatcher.group(1).toLowerCase(Locale.ROOT);
                String attrVal = attrMatcher.group(2) != null ? attrMatcher.group(2) : attrMatcher.group(3);
                if ("property".equals(attrName) || "name".equals(attrName)) {
                    key = attrVal.trim().toLowerCase(Locale.ROOT);
                } else if ("content".equals(attrName)) {
                    content = attrVal;
                }
            }
            if (key == null || content == null || content.isBlank()) continue;
            if (("og:title".equals(key) || "twitter:title".equals(key)) && ogTitle == null) {
                ogTitle = decodeHtmlEntities(content);
            } else if (("og:description".equals(key) || "twitter:description".equals(key) || "description".equals(key))
                    && ogDesc == null) {
                ogDesc = decodeHtmlEntities(content);
            } else if (("og:image".equals(key) || "twitter:image".equals(key)) && ogImage == null) {
                ogImage = decodeHtmlEntities(content);
            }
        }

        ogTitle = cleanGenericInstagramShell(cleanText(ogTitle));
        ogDesc = cleanGenericInstagramShell(cleanText(ogDesc));

        ImagePayload image = fetchThumbnailIfAllowed(ogImage);
        boolean hasUsefulContent = ogTitle != null || ogDesc != null || image != null;
        if (!hasUsefulContent) {
            return FetchedMetadata.unavailable(
                    "로그인 제한·비공개·삭제 등의 이유로 공개 캡션이나 썸네일을 확보하지 못했습니다.");
        }
        return new FetchedMetadata(
                true,
                ogTitle,
                ogDesc,
                image != null ? image.base64() : null,
                image != null ? image.mimeType() : null,
                null
        );
    }

    private record ImagePayload(String base64, String mimeType) {}

    private ImagePayload fetchThumbnailIfAllowed(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) return null;
        URI uri;
        try {
            uri = URI.create(imageUrl.trim());
        } catch (IllegalArgumentException e) {
            return null;
        }
        String host = normalizeHost(uri);
        if (host == null || !isAllowedImageUri(uri, host)) {
            return null;
        }
        try {
            HttpResponse<InputStream> response = sendWithSafeRedirects(uri, false);
            if (response == null) return null;
            try (InputStream stream = response.body()) {
                if (response.statusCode() != 200) return null;
                String contentType = response.headers().firstValue("content-type").orElse("").toLowerCase(Locale.ROOT);
                String mime = contentType.contains("png") ? "image/png"
                        : contentType.contains("webp") ? "image/webp"
                        : contentType.contains("jpeg") || contentType.contains("jpg") ? "image/jpeg"
                        : null;
                if (mime == null) return null;
                byte[] bytes = readLimited(stream, MAX_IMAGE_BYTES);
                if (bytes.length == 0) return null;
                return new ImagePayload(Base64.getEncoder().encodeToString(bytes), mime);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } catch (IOException | SecurityException e) {
            return null;
        }
    }

    private HttpResponse<InputStream> sendWithSafeRedirects(URI initialUri, boolean pageMode)
            throws IOException, InterruptedException {
        URI current = initialUri;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            String host = normalizeHost(current);
            if (host == null) return null;
            if (pageMode ? !isAllowedPageUri(current, host) : !isAllowedImageUri(current, host)) {
                return null;
            }
            if (pageMode && isLoginOrChallengePath(current.getPath())) {
                return null;
            }
            ensurePublicIp(host);

            HttpRequest request = HttpRequest.newBuilder(current)
                    .timeout(REQUEST_TIMEOUT)
                    .header("User-Agent", USER_AGENT)
                    .header("Accept-Language", "ko-KR,ko;q=0.9,en-US;q=0.8")
                    .GET()
                    .build();
            HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());
            int status = response.statusCode();
            if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                try (InputStream ignored = response.body()) {
                    // Drain/close redirect body before following.
                }
                String location = response.headers().firstValue("location").orElse(null);
                if (location == null || location.isBlank() || hop == MAX_REDIRECTS) {
                    return null;
                }
                current = current.resolve(location.trim());
                continue;
            }
            return response;
        }
        return null;
    }

    static boolean isAllowedPageUri(URI uri, String normalizedHost) {
        if (uri == null || normalizedHost == null) return false;
        if (!"https".equalsIgnoreCase(uri.getScheme())) return false;
        if (uri.getPort() != -1 && uri.getPort() != 443) return false;
        if (uri.getUserInfo() != null) return false;
        return ALLOWED_PAGE_HOSTS.contains(normalizedHost);
    }

    static boolean isAllowedImageUri(URI uri, String normalizedHost) {
        if (uri == null || normalizedHost == null) return false;
        if (!"https".equalsIgnoreCase(uri.getScheme())) return false;
        if (uri.getPort() != -1 && uri.getPort() != 443) return false;
        if (uri.getUserInfo() != null) return false;
        if (ALLOWED_IMAGE_EXACT.contains(normalizedHost)) return true;
        for (String suffix : ALLOWED_IMAGE_SUFFIXES) {
            if (normalizedHost.endsWith(suffix) && normalizedHost.length() > suffix.length()) {
                return true;
            }
        }
        return false;
    }

    static boolean isPrivateOrSpecialAddress(InetAddress address) {
        if (address.isAnyLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()
                || address.isSiteLocalAddress()
                || address.isMulticastAddress()) {
            return true;
        }
        byte[] raw = address.getAddress();
        if (raw.length == 4) {
            int b0 = raw[0] & 0xFF;
            int b1 = raw[1] & 0xFF;
            // Carrier-grade NAT 100.64.0.0/10 or reserved 0.0.0.0/8
            if (b0 == 0 || (b0 == 100 && (b1 & 0xC0) == 64)) return true;
        } else if (raw.length == 16) {
            int b0 = raw[0] & 0xFF;
            // IPv6 Unique Local Address fc00::/7
            if ((b0 & 0xFE) == 0xFC) return true;
        }
        return false;
    }

    private static void ensurePublicIp(String host) throws IOException {
        InetAddress[] addresses = InetAddress.getAllByName(host);
        if (addresses.length == 0) {
            throw new SecurityException("호스트 주소를 확인할 수 없습니다.");
        }
        for (InetAddress address : addresses) {
            if (isPrivateOrSpecialAddress(address)) {
                throw new SecurityException("사설 또는 내부 네트워크 주소 접근이 차단되었습니다.");
            }
        }
    }

    private static String normalizeHost(URI uri) {
        String host = uri.getHost();
        if (host == null || host.isBlank()) return null;
        return host.toLowerCase(Locale.ROOT);
    }

    private static boolean isYouTubeHost(String host) {
        return host.equals("youtube.com") || host.equals("www.youtube.com")
                || host.equals("m.youtube.com") || host.equals("youtu.be");
    }

    private static boolean isLoginOrChallengePath(String path) {
        if (path == null) return false;
        String lower = path.toLowerCase(Locale.ROOT);
        return lower.startsWith("/accounts/login")
                || lower.startsWith("/challenge")
                || lower.startsWith("/consent");
    }

    private static byte[] readLimited(InputStream stream, int maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int total = 0;
        int read;
        while ((read = stream.read(buf)) != -1) {
            total += read;
            if (total > maxBytes) {
                throw new IOException("응답 크기 제한 초과");
            }
            out.write(buf, 0, read);
        }
        return out.toByteArray();
    }

    private static String cleanText(String value) {
        if (value == null) return null;
        String cleaned = value.replaceAll("\\s+", " ").trim();
        return cleaned.isEmpty() ? null : cleaned;
    }

    private static String cleanGenericInstagramShell(String text) {
        if (text == null) return null;
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.equals("instagram")
                || lower.equals("login • instagram")
                || lower.startsWith("create an account or log in to instagram")
                || lower.startsWith("계정을 만들거나 instagram에 로그인")) {
            return null;
        }
        return text;
    }

    static String decodeHtmlEntities(String input) {
        String s = input
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&apos;", "'");
        Matcher matcher = NUMERIC_ENTITY_PATTERN.matcher(s);
        StringBuilder sb = new StringBuilder();
        while (matcher.find()) {
            String code = matcher.group(1);
            try {
                int cp = code.startsWith("x") || code.startsWith("X")
                        ? Integer.parseInt(code.substring(1), 16)
                        : Integer.parseInt(code, 10);
                matcher.appendReplacement(sb, Matcher.quoteReplacement(new String(Character.toChars(cp))));
            } catch (IllegalArgumentException ignored) {
                matcher.appendReplacement(sb, Matcher.quoteReplacement(matcher.group(0)));
            }
        }
        matcher.appendTail(sb);
        return sb.toString();
    }
}
