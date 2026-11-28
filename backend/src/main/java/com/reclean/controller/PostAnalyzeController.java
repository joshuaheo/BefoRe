package com.reclean.controller;

import com.reclean.dto.PostAnalysis.Job;
import com.reclean.dto.PostAnalysis.Request;
import com.reclean.service.PostAnalyzeService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@ConditionalOnProperty(name = "ai.provider", havingValue = "gemini", matchIfMissing = true)
@RequestMapping("/api/instagram/posts/analyze")
public class PostAnalyzeController {
    private final PostAnalyzeService service;

    public PostAnalyzeController(PostAnalyzeService service) { this.service = service; }

    @PostMapping
    public ResponseEntity<Job> start(@Valid @RequestBody Request request) {
        Job job = service.start(request);
        return ResponseEntity.accepted()
                .location(URI.create("/api/instagram/posts/analyze/" + job.jobId()))
                .cacheControl(CacheControl.noStore()).body(job);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Job> get(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.get(id));
    }
}
