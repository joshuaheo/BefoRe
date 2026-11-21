package com.reclean.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Matches frontend/src/types/activity.ts - AnalyzeApiRequest. */
public record AnalyzeRequest(
        @NotBlank String policyVersion,
        @NotEmpty @Size(max = 10) List<@Valid AnalyzeItem> items
) {
    public record AnalyzeItem(
            @NotBlank @Size(max = 120) String id,
            @NotBlank @Size(max = 5000) String text
    ) {}
}
