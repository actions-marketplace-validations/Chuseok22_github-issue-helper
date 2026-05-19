import {
  extractIssueTitle,
  normalizeTitle,
  createBranchName,
  renderCommitMessage,
  formatDateYYYYMMDD,
  extractIssueNumber,
} from '../src/normalize';

describe('extractIssueTitle', () => {
  it('[태그]와 이모지를 제거하고 trim한다', () => {
    expect(extractIssueTitle('⚙️ [기능추가][github] issue comment 작성')).toBe('issue comment 작성');
  });

  it('태그가 없으면 이모지만 제거한다', () => {
    expect(extractIssueTitle('🔥 긴급 수정')).toBe('긴급 수정');
  });

  it('제거 후 빈 문자열이면 원본을 반환한다', () => {
    expect(extractIssueTitle('[태그]')).toBe('[태그]');
  });
});

describe('normalizeTitle', () => {
  it('한글/영문/숫자 외 문자를 언더바로 치환한다', () => {
    expect(normalizeTitle('issue comment 작성 후')).toBe('issue_comment_작성_후');
  });

  it('연속 언더바를 하나로 축약한다', () => {
    expect(normalizeTitle('a  b')).toBe('a_b');
  });

  it('앞뒤 언더바를 제거한다', () => {
    expect(normalizeTitle(' hello ')).toBe('hello');
  });
});

describe('createBranchName', () => {
  it('prefix 없이 브랜치명을 생성한다', () => {
    const result = createBranchName('issue comment', '1', '20260519', '', 120);
    expect(result).toBe('20260519_#1_issue_comment');
  });

  it('prefix가 있으면 앞에 붙인다', () => {
    const result = createBranchName('fix bug', '42', '20260101', 'feat/', 120);
    expect(result).toBe('feat/20260101_#42_fix_bug');
  });

  it('maxBranchLength로 잘린다', () => {
    const result = createBranchName('a'.repeat(200), '1', '20260519', '', 20);
    expect(result.length).toBeLessThanOrEqual(20);
  });

  it('maxBranchLength가 0이면 자르지 않는다', () => {
    const result = createBranchName('a'.repeat(200), '1', '20260519', '', 0);
    expect(result.length).toBeGreaterThan(20);
  });
});

describe('renderCommitMessage', () => {
  it('템플릿 변수를 치환한다', () => {
    const result = renderCommitMessage(
      '${issueTitle} : feat : {설명} ${issueUrl}',
      {
        issueTitle: 'issue_comment',
        issueUrl: 'https://github.com/owner/repo/issues/1',
        issueNumber: '1',
        branchName: '20260519_#1_issue_comment',
        dateYYYYMMDD: '20260519',
      }
    );
    expect(result).toBe('issue_comment : feat : {설명} https://github.com/owner/repo/issues/1');
  });

  it('${branchName}, ${issueNumber}, ${date} 변수를 치환한다', () => {
    const result = renderCommitMessage(
      '${branchName} ${issueNumber} ${date}',
      {
        issueTitle: 'title',
        issueUrl: 'https://url',
        issueNumber: '42',
        branchName: 'my_branch',
        dateYYYYMMDD: '20260519',
      }
    );
    expect(result).toBe('my_branch 42 20260519');
  });
});

describe('extractIssueNumber', () => {
  it('URL 마지막 세그먼트를 반환한다', () => {
    expect(extractIssueNumber('https://github.com/owner/repo/issues/123')).toBe('123');
  });

  it('후행 슬래시를 무시한다', () => {
    expect(extractIssueNumber('https://github.com/owner/repo/issues/5/')).toBe('5');
  });

  it('빈 문자열이면 빈 문자열을 반환한다', () => {
    expect(extractIssueNumber('')).toBe('');
  });
});

describe('formatDateYYYYMMDD', () => {
  it('YYYYMMDD 형식으로 반환한다', () => {
    const d = new Date('2026-05-19T00:00:00Z');
    const result = formatDateYYYYMMDD(d);
    expect(result).toMatch(/^\d{8}$/);
  });

  it('로컬 날짜를 YYYYMMDD 형식으로 반환한다', () => {
    const d = new Date(2026, 4, 19); // 로컬 기준 2026-05-19 (월은 0-indexed)
    expect(formatDateYYYYMMDD(d)).toBe('20260519');
  });
});
