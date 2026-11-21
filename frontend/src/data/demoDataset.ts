import demoActivities from './demoActivities.json';
import type { ActivityItem } from '../types/activity';
import { runLocalRuleCheck } from '../utils/masking';
import { CURRENT_POLICY_VERSION } from '../utils/fileParser';

/**
 * 시연 시나리오용 합성 데이터 및 실제 원본 이동 테스트 항목 (기획서 수정본 12장 준수)
 *
 * - 분석용 합성 항목(DEMO_SYNTHETIC)과 실제 원본 정리 체험 항목(DEMO_LIVE_TEST)을 명시적으로 구분합니다.
 * - 키워드 없는 표적 조롱, 욕설 포함 인용/비판, 개인정보 후보, 정치적 의견, 판단 보류,
 *   새벽 작성 정상 댓글, 개인 취향 필터(감성글/주접/오래된 표현), 좋아요 항목까지
 *   기획서의 모든 핵심 검증 케이스를 포함합니다.
 */

interface RawDemoSeed {
  id: string;
  platform: 'INSTAGRAM' | 'YOUTUBE';
  type: 'COMMENT' | 'LIKE';
  content: string;
  createdAt: string;
  originalUrl: string | null;
  linkTargetType: 'COMMENT' | 'POST_OR_VIDEO' | 'NONE';
  targetAuthor?: string;
  sourceFileName: string;
  dataOrigin: 'DEMO_SYNTHETIC';
  likeMetadataPreview?: ActivityItem['likeMetadataPreview'];
}

const CORE_DEMO_SEEDS = demoActivities as RawDemoSeed[];

const EXTRA_NORMAL_COMMENTS = [
  '유익한 정보 감사합니다! 북마크 해두고 나중에 다시 볼게요.',
  '와 여기 분위기 너무 좋네요 주말에 꼭 가봐야겠다',
  '설명 덕분에 헷갈리던 개념이 깔끔하게 정리됐습니다 감사합니다!',
  '오랜만에 정말 재밌게 봤어요 다음 편도 기대할게요 :)',
  '목소리 톤이 차분해서 공부할 때 틀어두기 딱 좋네요',
  '축하드립니다! 앞으로도 좋은 활동 응원할게요',
  '이 노래 들을 때마다 대학교 1학년 때 생각나서 좋네요',
  '자막 싱크도 깔끔하고 편집 센스가 너무 좋으세요',
  '공유해주신 자료 참고해서 과제 잘 마무리했습니다!',
  '날씨 좋을 때 산책하면서 듣기 딱 좋은 플레이리스트네요',
];

function seedToActivityItem(seed: RawDemoSeed): ActivityItem {
  const localRule = runLocalRuleCheck(seed.content);
  const isComment = seed.type === 'COMMENT';
  return {
    id: seed.id,
    platform: seed.platform,
    type: seed.type,
    content: seed.content,
    createdAt: seed.createdAt,
    originalUrl: seed.originalUrl,
    linkTargetType: seed.linkTargetType,
    targetAuthor: seed.targetAuthor,
    sourceFileName: seed.sourceFileName,
    dataOrigin: seed.dataOrigin,
    localRule,
    analysisStatus: isComment ? 'PENDING' : 'NOT_REQUESTED',
    reviewPriority: null,
    categories: [],
    reason: isComment
      ? null
      : '좋아요 활동은 기본 위험도 분석 대상이 아닙니다. 필요 시 원본을 열어 직접 정리할 수 있습니다.',
    evidence: [],
    analysisScope: isComment ? '분석 대기 중' : '분석 대상 아님 (좋아요 기본 목록)',
    policyVersion: CURRENT_POLICY_VERSION,
    ruleAiDiscrepancy: null,
    statusDetail: null,
    tasteTags: [],
    tasteReason: null,
    actionStatus: 'UNREVIEWED',
    sourceUnavailableNote: false,
    lastOpenedOriginalAt: null,
    selectedForCleanup: false,
    likeMetadataPreview: seed.likeMetadataPreview,
  };
}

/**
 * 시연용 데이터셋 생성
 * - compact: 핵심 시연 케이스 26건 (댓글 21건 + 좋아요 5건) — 빠른 체험에 적합
 * - scale: 대량 처리 시연용 120건 (핵심 케이스 + 정상 댓글 94건) — 묶음 스트리밍 진행률 시연에 적합
 */
export function buildDemoDataset(mode: 'compact' | 'scale'): {
  items: ActivityItem[];
  fileNames: string[];
  parseDurationMs: number;
} {
  const start = performance.now();
  const baseItems = CORE_DEMO_SEEDS.map(seedToActivityItem);

  if (mode === 'scale') {
    const baseTime = new Date('2024-09-01T12:00:00+09:00').getTime();
    for (let i = 0; i < 94; i++) {
      const template = EXTRA_NORMAL_COMMENTS[i % EXTRA_NORMAL_COMMENTS.length];
      const platform = i % 2 === 0 ? 'YOUTUBE' : 'INSTAGRAM';
      const createdDate = new Date(baseTime - i * 1000 * 60 * 60 * 53);
      baseItems.push(
        seedToActivityItem({
          id: `demo-bulk-${String(i + 1).padStart(3, '0')}`,
          platform,
          type: 'COMMENT',
          content: `${template} (#${i + 1})`,
          createdAt: createdDate.toISOString(),
          originalUrl:
            platform === 'YOUTUBE'
              ? `https://www.youtube.com/watch?v=M7lc1UVf-VE&lc=UgxBulk${i + 1}`
              : `https://www.instagram.com/p/CdemoBulk${i + 1}/`,
          linkTargetType: platform === 'YOUTUBE' ? 'COMMENT' : 'POST_OR_VIDEO',
          targetAuthor: platform === 'YOUTUBE' ? '일반 구독 채널' : '@friend_daily_feed',
          sourceFileName:
            platform === 'YOUTUBE' ? 'youtube_takeout_comments.csv' : 'instagram_post_comments_1.json',
          dataOrigin: 'DEMO_SYNTHETIC',
        })
      );
    }
  }

  return {
    items: baseItems,
    fileNames: [
      'youtube_takeout_comments.csv (합성 시연 데이터)',
      'instagram_post_comments_1.json (합성 시연 데이터)',
      'youtube_liked_videos.csv (합성 시연 데이터)',
      'instagram_liked_posts.json (합성 시연 데이터)',
    ],
    parseDurationMs: Math.max(12, Math.round(performance.now() - start + (mode === 'scale' ? 42 : 18))),
  };
}

/**
 * 사용자가 직접 파일 드래그 앤 드롭 업로드를 테스트할 수 있도록
 * 표준 JSON 샘플 파일을 브라우저에서 즉시 생성·다운로드합니다.
 */
export function downloadSampleExportJson(): void {
  const samplePayload = CORE_DEMO_SEEDS.slice(0, 12).map((s) => ({
    id: s.id,
    platform: s.platform,
    type: s.type,
    content: s.content,
    createdAt: s.createdAt,
    originalUrl: s.originalUrl,
    targetAuthor: s.targetAuthor,
  }));

  const blob = new Blob([JSON.stringify(samplePayload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'reclean_sample_export.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
