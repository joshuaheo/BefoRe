package com.reclean.dto;

import java.util.List;

/** Matches frontend/src/types/activity.ts - AnalyzeApiResponse. */
public record AnalyzeResponse(
        String policyVersion,
        List<AnalyzeItemResponse> results
) {}
