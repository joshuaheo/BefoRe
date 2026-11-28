package com.reclean.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Optional per-item like analysis request (kept strictly separate from comment batch analysis). */
public record LikeAnalyzeRequest(
        @NotBlank String policyVersion,
        @NotBlank @Size(max = 120) String id,
        @NotBlank @Size(max = 20) String platform,
        @Size(max = 1000) String originalUrl,
        @Size(max = 5000) String caption,
        @Size(max = 500) String title,
        @Size(max = 30) List<@Size(max = 100) String> hashtags,
        @Size(max = 120) String targetAuthor
) {}
