package com.reclean.dto;

import java.util.List;

/** Matches frontend/src/types/activity.ts - AnalyzeApiItemResponse. */
public record AnalyzeItemResponse(
        String id,
        String analysisStatus,
        String reviewPriority,
        List<String> categories,
        String reason,
        List<String> evidence,
        String analysisScope,
        String policyVersion,
        String statusDetail
) {}
