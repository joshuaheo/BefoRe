package com.reclean.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Batch request for fast caption/hashtag like analysis (up to 10 items per batch). */
public record LikeBatchAnalyzeRequest(
        @NotBlank String policyVersion,
        @NotEmpty @Size(max = 10) List<@Valid LikeAnalyzeRequest> items
) {}
