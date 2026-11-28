package com.reclean.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public final class PostAnalysis {
    private PostAnalysis() {}

    public record Request(@NotEmpty @Size(max = 9) List<@NotNull @Valid Item> items) {}

    public enum Source { INSTAGRAM_LIKED_POSTS }

    public record Item(@NotNull Source source, @NotBlank @Size(max = 120) String id, @NotBlank @Size(max = 1024) String url) {}

    public record Job(UUID jobId, String status, int total, List<Result> results) {}

    public record Sources(String caption, String hashtags, String thumbnail) {}

    public record Result(String id, String analysisStatus, List<String> categories,
            Sources sourceStatus, String captionEvidence, String visibleThumbnailDetails,
            String inferredContext, String reason, String statusDetail) {
        public Result withId(String originalId) {
            return new Result(originalId, analysisStatus, categories, sourceStatus, captionEvidence,
                    visibleThumbnailDetails, inferredContext, reason, statusDetail);
        }
    }
}
