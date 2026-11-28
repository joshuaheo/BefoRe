package com.reclean.dto;

import java.util.List;

/** Batch response for fast caption/hashtag like analysis. */
public record LikeBatchAnalyzeResponse(
        String policyVersion,
        List<LikeAnalyzeResponse> results
) {}
