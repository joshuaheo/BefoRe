package com.reclean.service;

import com.reclean.dto.PostAnalysis.Item;
import com.reclean.dto.PostAnalysis.Job;
import com.reclean.dto.PostAnalysis.Request;
import com.reclean.dto.PostAnalysis.Result;
import com.reclean.dto.PostAnalysis.Sources;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PostAnalyzeService {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(PostAnalyzeService.class);
    private static final long RETENTION_NANOS = Duration.ofMinutes(20).toNanos();
    private static final Sources NO_SOURCES = new Sources("MISSING", "MISSING", "MISSING");
    private final ApifyClient apify;
    private final GeminiPostAnalyzeClient gemini;
    private final Map<UUID, AnalysisJob> jobs = new ConcurrentHashMap<>();
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(8), Thread.ofPlatform().name("instagram-job-", 0).factory());

    PostAnalyzeService(ApifyClient apify, GeminiPostAnalyzeClient gemini) {
        this.apify = apify;
        this.gemini = gemini;
    }

    public synchronized Job start(Request request) {
        if (!apify.configured() || !gemini.configured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "게시물 분석 제공자 설정을 확인하세요.");
        }
        var ids = new HashSet<String>();
        var targets = new LinkedHashMap<String, ApifyClient.Link>();
        for (Item item : request.items()) {
            if (!ids.add(item.id())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "중복된 항목 ID입니다.");
            try {
                targets.put(item.id(), ApifyClient.Link.parse(item.url()));
            } catch (IllegalArgumentException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Instagram 게시물 또는 릴스 URL이 필요합니다.");
            }
        }
        jobs.values().removeIf(AnalysisJob::expired);
        if (jobs.size() >= 64) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "게시물 분석 작업이 많습니다.");
        var job = new AnalysisJob(targets);
        jobs.put(job.id, job);
        try {
            workers.execute(() -> process(job));
        } catch (RejectedExecutionException ex) {
            jobs.remove(job.id);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "게시물 분석 대기열이 가득 찼습니다.");
        }
        return new Job(job.id, "QUEUED", targets.size(), List.of());
    }

    public Job get(UUID id) {
        AnalysisJob job = jobs.get(id);
        if (job != null && !job.expired()) return job.snapshot();
        if (job != null) jobs.remove(id, job);
        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "게시물 분석 작업을 찾을 수 없습니다.");
    }

    private void process(AnalysisJob job) {
        job.status = "RUNNING";
        var unique = new LinkedHashMap<String, ApifyClient.Link>();
        job.targets.values().forEach(link -> unique.putIfAbsent(link.code(), link));
        try (var io = Executors.newVirtualThreadPerTaskExecutor()) {
            Map<String, Future<Map<String, ApifyClient.Collected>>> collecting = new LinkedHashMap<>();
            for (String type : List.of("p", "reel")) {
                var links = unique.values().stream().filter(link -> link.type().equals(type)).toList();
                if (!links.isEmpty()) collecting.put(type, io.submit(() -> collect(links)));
            }
            Map<String, ApifyClient.Collected> collected = new LinkedHashMap<>();
            for (var task : collecting.values()) collected.putAll(await(task));
            List<GeminiPostAnalyzeClient.Item> ready = new ArrayList<>();
            for (var link : unique.values()) {
                var source = collected.get(link.code());
                if (source == null || source.post() == null) {
                    String reason = source == null ? "APIFY_ITEM_MISSING" : source.error();
                    job.complete(failure(link.code(), "SOURCE_UNAVAILABLE".equals(reason) ? "UNAVAILABLE" : "FAILED",
                            NO_SOURCES, reason));
                }
            }
            List<ApifyClient.Link> available = unique.values().stream()
                    .filter(link -> !job.results.containsKey(link.code())).toList();
            for (int from = 0; from < available.size(); from += 3) {
                ready.clear();
                var slice = available.subList(from, Math.min(from + 3, available.size()));
                var thumbnails = slice.stream().map(link -> io.submit(() ->
                        prepare(link.code(), collected.get(link.code()).post()))).toList();
                for (var future : thumbnails) {
                    var item = await(future);
                    if (item.post().caption().isEmpty() && item.post().tags().isEmpty() && item.image() == null) {
                        job.complete(failure(item.id(), "UNDETERMINED", item.sources(), "INSUFFICIENT_EVIDENCE"));
                    } else {
                        ready.add(item);
                    }
                }
                if (!ready.isEmpty()) analyze(job, List.copyOf(ready));
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            job.failRemaining("JOB_INTERRUPTED");
        } catch (RuntimeException ex) {
            job.failRemaining("INTERNAL_ERROR");
        } finally {
            job.finish();
        }
    }

    private Map<String, ApifyClient.Collected> collect(List<ApifyClient.Link> links) throws InterruptedException {
        try {
            return apify.collect(links);
        } catch (IOException | RuntimeException ex) {
            String reason = safeReason(ex, "APIFY_CONNECTION_FAILED");
            var result = new LinkedHashMap<String, ApifyClient.Collected>();
            links.forEach(link -> result.put(link.code(), new ApifyClient.Collected(null, reason)));
            return result;
        }
    }

    private GeminiPostAnalyzeClient.Item prepare(String code, ApifyClient.Post post) throws InterruptedException {
        ApifyClient.Image image = null;
        String thumbnail = "MISSING";
        try {
            image = apify.thumbnail(post.thumbnail());
            if (image != null) thumbnail = "AVAILABLE";
        } catch (IOException | IllegalArgumentException ex) {
            thumbnail = "FAILED";
            String reason = ex.getMessage();
            log.warn("Post thumbnail unavailable: {}", reason != null && reason.matches("THUMBNAIL_[A-Z0-9_]+")
                    ? reason : ex.getClass().getSimpleName());
        }
        var sources = new Sources(post.caption().isEmpty() ? post.captionPresent() ? "EMPTY" : "MISSING" : "AVAILABLE",
                post.tags().isEmpty() ? post.tagsPresent() ? "EMPTY" : "MISSING" : "AVAILABLE", thumbnail);
        return new GeminiPostAnalyzeClient.Item(code, post, image, sources);
    }

    private void analyze(AnalysisJob job, List<GeminiPostAnalyzeClient.Item> items) throws InterruptedException {
        List<GeminiPostAnalyzeClient.Item> remaining = items;
        String failureReason = "GEMINI_ITEM_MISSING";
        for (int pass = 0; pass < 2 && !remaining.isEmpty(); pass++) {
            job.status = "QUEUED";
            try {
                var output = gemini.analyze(remaining, () -> job.status = "QUEUED", () -> job.status = "RUNNING");
                output.values().forEach(job::complete);
                remaining = remaining.stream().filter(item -> !output.containsKey(item.id())).toList();
            } catch (IOException ex) {
                failureReason = safeReason(ex, "GEMINI_CONNECTION_FAILED");
                break;
            }
        }
        String reason = failureReason;
        remaining.forEach(item -> job.complete(failure(item.id(), "FAILED", item.sources(), reason)));
        job.status = "RUNNING";
    }

    private static <T> T await(Future<T> future) throws InterruptedException {
        try {
            return future.get();
        } catch (java.util.concurrent.ExecutionException ex) {
            if (ex.getCause() instanceof InterruptedException interrupted) throw interrupted;
            throw new IllegalStateException("Post analysis worker failed");
        }
    }

    private static String safeReason(Exception ex, String fallback) {
        String message = ex.getMessage();
        return message != null && message.matches("(?:APIFY|GEMINI)_[A-Z0-9_]+") ? message : fallback;
    }

    private static Result failure(String id, String status, Sources sources, String detail) {
        return new Result(id, status, List.of(), sources, null, null, null, null, detail);
    }

    @PreDestroy
    void shutdown() { workers.shutdownNow(); }

    private static final class AnalysisJob {
        private final UUID id = UUID.randomUUID();
        private final Map<String, ApifyClient.Link> targets;
        private final Map<String, Result> results = new ConcurrentHashMap<>();
        private volatile String status = "QUEUED";
        private volatile long finishedAt;

        AnalysisJob(Map<String, ApifyClient.Link> targets) { this.targets = targets; }

        void complete(Result result) { results.put(result.id(), result); }

        void failRemaining(String reason) {
            targets.values().forEach(link -> results.putIfAbsent(link.code(), failure(link.code(), "FAILED", NO_SOURCES, reason)));
        }

        void finish() {
            status = results.values().stream().allMatch(result -> "FAILED".equals(result.analysisStatus())) ? "FAILED" : "COMPLETED";
            finishedAt = System.nanoTime();
        }

        boolean expired() { return finishedAt != 0 && System.nanoTime() - finishedAt >= RETENTION_NANOS; }

        Job snapshot() {
            String currentStatus = status;
            List<Result> output = new ArrayList<>();
            targets.forEach((id, link) -> {
                Result result = results.get(link.code());
                if (result != null) output.add(result.withId(id));
            });
            return new Job(id, currentStatus, targets.size(), List.copyOf(output));
        }
    }
}
