package com.reclean.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

/** Matches frontend/src/types/activity.ts - AnalyzeApiRequest. */
public record AnalyzeRequest(
        @NotBlank String policyVersion,
        @NotEmpty List<@Valid AnalyzeItem> items
) {
    public record AnalyzeItem(
            @NotBlank String id,
            @NotBlank String text
    ) {}
}
