package com.reclean.service;

import com.reclean.dto.AnalyzeItemResponse;
import com.reclean.dto.AnalyzeRequest;
import com.reclean.dto.AnalyzeResponse;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class AnalyzeService {

    /**
     * Connection-test stub. No AI is called and no risk decision is made.
     * Replace this method with the real model integration in the next step.
     */
    public AnalyzeResponse analyze(AnalyzeRequest request) {
        List<AnalyzeItemResponse> results = request.items().stream()
                .map(item -> new AnalyzeItemResponse(
                        item.id(),
                        "UNDETERMINED",
                        null,
                        List.of(),
                        "백엔드 연결 성공. 실제 AI 분석은 아직 연결되지 않았습니다.",
                        List.of(),
                        "백엔드 연동 테스트 (AI 미사용)",
                        request.policyVersion(),
                        "실제 위험도 판정이 아닌 통신 확인용 응답입니다."
                ))
                .toList();
        return new AnalyzeResponse(request.policyVersion(), results);
    }
}
