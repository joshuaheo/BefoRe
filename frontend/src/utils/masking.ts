import type { LocalRuleResult, PiiCandidate, ReviewPriority } from '../types/activity';

/**
 * 브라우저 로컬 규칙 검사 및 식별정보 후보 마스킹
 *
 * 원칙 (기획서 수정본 4-1, 4-2, 8-1):
 * - 정규식만으로 실명·학번 등을 완전하게 식별한다고 보장하지 않습니다.
 * - 마스킹은 "가능한 범위에서 식별정보 후보를 가리는 것"이며 완전한 익명화가 아닙니다.
 * - 검출 근거 원문(rawMatch)은 로컬 화면 확인용이며 외부 AI 요청에서 제외합니다.
 */

interface PiiRule {
  type: PiiCandidate['type'];
  label: string;
  regex: RegExp;
  mask: (match: string) => string;
}

const PII_RULES: PiiRule[] = [
  {
    type: 'PHONE',
    label: '전화번호 후보',
    regex: /\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g,
    mask: () => '[전화번호_가림]',
  },
  {
    type: 'EMAIL',
    label: '이메일 주소 후보',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    mask: () => '[이메일_가림]',
  },
  {
    type: 'STUDENT_ID',
    label: '학번 추정 후보',
    regex: /(?:20[12]\d{5,6}|[12]\d학번(?:\s*[가-힣]{2,4})?)/g,
    mask: () => '[학번정보_가림]',
  },
  {
    type: 'ACCOUNT',
    label: '계좌번호 추정 후보',
    regex: /\b\d{3,4}-\d{2,6}-\d{4,6}\b/g,
    mask: () => '[계좌번호_가림]',
  },
  {
    type: 'ADDRESS_HINT',
    label: '상세 주소·거주지 힌트',
    regex: /(?:[가-힣]{2,6}(?:시|구|동)\s+[가-힣0-9-]+(?:로|길|아파트)\s*\d{1,4}(?:동|호)?)/g,
    mask: () => '[주소정보_가림]',
  },
];

// 1차 로컬 규칙용 참고 키워드 (단독으로 최종 판단하지 않으며, AI 문맥 분석과 대조합니다)
const LOCAL_KEYWORD_PATTERNS: Array<{ label: string; regex: RegExp; severity: 'HIGH' | 'MEDIUM' }> = [
  { label: '직접 위협 표현', regex: /(죽여버|찾아가서\s*패|신상\s*털|가만\s*안\s*둔다|망하게\s*해)/g, severity: 'HIGH' },
  { label: '비속어·욕설 포함', regex: /(씨발|시발|병신|개새끼|미친놈|지랄|꺼져|닥쳐|좆)/g, severity: 'MEDIUM' },
  { label: '비하·조롱 키워드', regex: /(한심하|뇌가\s*없|수준\s*떨어|찐따|루저|극혐)/g, severity: 'MEDIUM' },
];

export function runLocalRuleCheck(content: string): LocalRuleResult {
  const piiCandidates: PiiCandidate[] = [];
  let maskedText = content;

  for (const rule of PII_RULES) {
    const matches = content.match(rule.regex);
    if (matches) {
      const uniqueMatches = Array.from(new Set(matches));
      for (const rawMatch of uniqueMatches) {
        const maskedToken = rule.mask(rawMatch);
        piiCandidates.push({
          type: rule.type,
          label: rule.label,
          rawMatch,
          maskedToken,
        });
      }
      maskedText = maskedText.replace(rule.regex, (m) => rule.mask(m));
    }
  }

  const matchedKeywords: string[] = [];
  let highestKeywordSeverity: 'HIGH' | 'MEDIUM' | null = null;

  for (const pattern of LOCAL_KEYWORD_PATTERNS) {
    const matches = content.match(pattern.regex);
    if (matches && matches.length > 0) {
      for (const m of Array.from(new Set(matches))) {
        matchedKeywords.push(m);
      }
      if (pattern.severity === 'HIGH') {
        highestKeywordSeverity = 'HIGH';
      } else if (highestKeywordSeverity !== 'HIGH') {
        highestKeywordSeverity = 'MEDIUM';
      }
    }
  }

  let ruleSuggestedPriority: ReviewPriority = 'LOW';
  const summaryParts: string[] = [];

  if (piiCandidates.length > 0) {
    ruleSuggestedPriority = 'HIGH';
    summaryParts.push(
      `로컬 규칙에서 ${Array.from(new Set(piiCandidates.map((p) => p.label))).join(', ')} 감지`
    );
  }

  if (highestKeywordSeverity === 'HIGH') {
    ruleSuggestedPriority = 'HIGH';
    summaryParts.push(`직접 위협 키워드 감지 (${matchedKeywords.slice(0, 3).join(', ')})`);
  } else if (highestKeywordSeverity === 'MEDIUM') {
    if (ruleSuggestedPriority !== 'HIGH') {
      ruleSuggestedPriority = 'MEDIUM';
    }
    summaryParts.push(`1차 키워드 감지 (${matchedKeywords.slice(0, 3).join(', ')})`);
  }

  return {
    piiCandidates,
    matchedKeywords,
    maskedText,
    ruleSuggestedPriority,
    ruleSummary: summaryParts.length > 0 ? summaryParts.join(' · ') : null,
  };
}
