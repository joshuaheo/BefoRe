package com.reclean.dto;

import java.util.List;

/** Optional like content analysis response with explicit scope and accessibility metadata. */
public record LikeAnalyzeResponse(
        String id,
        String analysisStatus,
        String reviewPriority,
        List<String> categories,
        String reason,
        List<String> evidence,
        String analysisScope,
        String policyVersion,
        String statusDetail,
        String fetchedTitle,
        String fetchedDescription,
        boolean thumbnailAnalyzed,
        boolean linkAccessible
) {}
