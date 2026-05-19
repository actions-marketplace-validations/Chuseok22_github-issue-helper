# Auto Branch Creation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 이슈 댓글 생성 후 자동으로 GitHub 브랜치를 생성하는 기능을 github-issue-helper Action에 추가한다.

**Architecture:** `index.ts`의 댓글 작성 로직 이후 `create_branch` 옵션이 활성화된 경우 `octokit.rest.git` API를 통해 브랜치를 생성한다. 기준 브랜치는 `base_branch` 입력값 또는 저장소 기본 브랜치를 자동으로 사용하며, 이미 브랜치가 존재하면 에러 없이 스킵한다.

**Tech Stack:** TypeScript, @actions/core, @actions/github (octokit), Jest + ts-jest (테스트), @vercel/ncc (빌드)

---

## 파일 변경 목록

| 파일 | 구분 | 역할 |
|------|------|------|
| `package.json` | 수정 | Jest + ts-jest devDependencies 추가, test 스크립트 추가 |
| `jest.config.js` | 신규 | Jest 설정 (ts-jest 프리셋) |
| `src/types.ts` | 수정 | `RunInputs` 타입 추가 (Action 입력값 전체를 담는 타입) |
| `src/branch.ts` | 신규 | 브랜치 생성 로직 (octokit 호출, 중복 처리) |
| `src/index.ts` | 수정 | `create_branch` / `base_branch` 입력 파싱 및 branch.ts 호출 |
| `action.yml` | 수정 | `create_branch`, `base_branch` 입력 옵션 추가 |
| `tests/branch.test.ts` | 신규 | `createBranchIfNeeded` 유닛 테스트 |
| `tests/normalize.test.ts` | 신규 | 기존 normalize 함수 유닛 테스트 |
| `README.md` | 수정 | 새 입력 옵션 문서화 |

---

## Task 1: 테스트 프레임워크 설치

**Files:**
- Modify: `package.json`
- Create: `jest.config.js`

- [ ] **Step 1: devDependencies에 Jest + ts-jest 추가**

```bash
npm install --save-dev jest ts-jest @types/jest
```

- [ ] **Step 2: package.json의 test 스크립트 수정**

`package.json` scripts 섹션을 다음과 같이 수정:

```json
"scripts": {
  "build": "tsc",
  "package": "ncc build src/index.ts -o dist --source-map --license licenses.txt",
  "test": "jest",
  "test:watch": "jest --watch"
}
```

- [ ] **Step 3: jest.config.js 생성**

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.ts'],
  collectCoverageFrom: ['src/**/*.ts'],
};
```

- [ ] **Step 4: 테스트 디렉토리 생성 및 smoke test 실행**

```bash
mkdir -p tests
npm test
```

Expected: `No test files found` 경고 없이 0 suites 통과

- [ ] **Step 5: 커밋**

```bash
git add package.json package-lock.json jest.config.js
git commit -m "chore: add Jest + ts-jest test framework"
```

---

## Task 2: normalize.ts 유닛 테스트 작성

**Files:**
- Create: `tests/normalize.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```typescript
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
});

describe('extractIssueNumber', () => {
  it('URL 마지막 세그먼트를 반환한다', () => {
    expect(extractIssueNumber('https://github.com/owner/repo/issues/123')).toBe('123');
  });

  it('후행 슬래시를 무시한다', () => {
    expect(extractIssueNumber('https://github.com/owner/repo/issues/5/')).toBe('5');
  });
});

describe('formatDateYYYYMMDD', () => {
  it('YYYYMMDD 형식으로 반환한다', () => {
    const d = new Date('2026-05-19T00:00:00Z');
    // UTC 기준 날짜로 검증 (CI 환경에서 TZ 차이 방지)
    const result = formatDateYYYYMMDD(d);
    expect(result).toMatch(/^\d{8}$/);
  });
});
```

- [ ] **Step 2: 테스트 실행 → 실패 확인**

```bash
npm test -- tests/normalize.test.ts
```

Expected: 테스트 파일 로드 성공, 모든 케이스 PASS (기존 구현이 이미 있으므로)

> 이 태스크의 목적은 기존 동작을 테스트로 고정하는 것. PASS여야 정상.

- [ ] **Step 3: 커밋**

```bash
git add tests/normalize.test.ts
git commit -m "test: add unit tests for normalize functions"
```

---

## Task 3: 브랜치 생성 로직 모듈 작성 (TDD)

**Files:**
- Create: `src/branch.ts`
- Create: `tests/branch.test.ts`

- [ ] **Step 1: 실패하는 테스트 작성**

```typescript
// tests/branch.test.ts
import { createBranchIfNeeded } from '../src/branch';

describe('createBranchIfNeeded', () => {
  const makeOctokit = (overrides: Record<string, unknown> = {}) => ({
    rest: {
      repos: {
        get: jest.fn().mockResolvedValue({ data: { default_branch: 'main' } }),
      },
      git: {
        getRef: jest.fn().mockResolvedValue({ data: { object: { sha: 'abc123' } } }),
        createRef: jest.fn().mockResolvedValue({}),
      },
    },
    ...overrides,
  });

  it('create_branch가 false면 아무것도 하지 않는다', async () => {
    const octokit = makeOctokit();
    await createBranchIfNeeded({
      octokit: octokit as any,
      owner: 'owner',
      repo: 'repo',
      branchName: 'test-branch',
      baseBranch: '',
      createBranch: false,
    });
    expect(octokit.rest.git.createRef).not.toHaveBeenCalled();
  });

  it('create_branch가 true면 기본 브랜치 SHA로 브랜치를 생성한다', async () => {
    const octokit = makeOctokit();
    await createBranchIfNeeded({
      octokit: octokit as any,
      owner: 'owner',
      repo: 'repo',
      branchName: '20260519_#1_test',
      baseBranch: '',
      createBranch: true,
    });
    expect(octokit.rest.repos.get).toHaveBeenCalledWith({ owner: 'owner', repo: 'repo' });
    expect(octokit.rest.git.getRef).toHaveBeenCalledWith({
      owner: 'owner',
      repo: 'repo',
      ref: 'heads/main',
    });
    expect(octokit.rest.git.createRef).toHaveBeenCalledWith({
      owner: 'owner',
      repo: 'repo',
      ref: 'refs/heads/20260519_#1_test',
      sha: 'abc123',
    });
  });

  it('base_branch가 명시된 경우 해당 브랜치를 기준으로 사용한다', async () => {
    const octokit = makeOctokit();
    await createBranchIfNeeded({
      octokit: octokit as any,
      owner: 'owner',
      repo: 'repo',
      branchName: '20260519_#1_test',
      baseBranch: 'develop',
      createBranch: true,
    });
    expect(octokit.rest.repos.get).not.toHaveBeenCalled();
    expect(octokit.rest.git.getRef).toHaveBeenCalledWith({
      owner: 'owner',
      repo: 'repo',
      ref: 'heads/develop',
    });
  });

  it('브랜치가 이미 존재하면 (422) 에러 없이 스킵한다', async () => {
    const octokit = makeOctokit({
      rest: {
        repos: {
          get: jest.fn().mockResolvedValue({ data: { default_branch: 'main' } }),
        },
        git: {
          getRef: jest.fn().mockResolvedValue({ data: { object: { sha: 'abc123' } } }),
          createRef: jest.fn().mockRejectedValue(
            Object.assign(new Error('Reference already exists'), { status: 422 })
          ),
        },
      },
    });
    await expect(
      createBranchIfNeeded({
        octokit: octokit as any,
        owner: 'owner',
        repo: 'repo',
        branchName: '20260519_#1_test',
        baseBranch: '',
        createBranch: true,
      })
    ).resolves.not.toThrow();
  });

  it('422 외 에러는 그대로 throw한다', async () => {
    const octokit = makeOctokit({
      rest: {
        repos: {
          get: jest.fn().mockResolvedValue({ data: { default_branch: 'main' } }),
        },
        git: {
          getRef: jest.fn().mockResolvedValue({ data: { object: { sha: 'abc123' } } }),
          createRef: jest.fn().mockRejectedValue(
            Object.assign(new Error('서버 오류'), { status: 500 })
          ),
        },
      },
    });
    await expect(
      createBranchIfNeeded({
        octokit: octokit as any,
        owner: 'owner',
        repo: 'repo',
        branchName: '20260519_#1_test',
        baseBranch: '',
        createBranch: true,
      })
    ).rejects.toThrow('서버 오류');
  });
});
```

- [ ] **Step 2: 테스트 실행 → 실패 확인**

```bash
npm test -- tests/branch.test.ts
```

Expected: `Cannot find module '../src/branch'` 에러

- [ ] **Step 3: src/branch.ts 최소 구현 작성**

```typescript
// src/branch.ts
import { GitHub } from '@actions/github/lib/utils';
import { getOctokit } from '@actions/github';

type OctokitClient = ReturnType<typeof getOctokit>;

type CreateBranchOptions = {
  octokit: OctokitClient;
  owner: string;
  repo: string;
  branchName: string;
  baseBranch: string;
  createBranch: boolean;
};

export async function createBranchIfNeeded(options: CreateBranchOptions): Promise<void> {
  const { octokit, owner, repo, branchName, baseBranch, createBranch } = options;

  if (!createBranch) return;

  // base_branch가 비어있으면 저장소 기본 브랜치를 가져온다
  let base = baseBranch;
  if (!base) {
    const { data: repoData } = await octokit.rest.repos.get({ owner, repo });
    base = repoData.default_branch;
  }

  // 기준 브랜치의 최신 SHA 조회
  const { data: refData } = await octokit.rest.git.getRef({
    owner,
    repo,
    ref: `heads/${base}`,
  });
  const sha = refData.object.sha;

  // 브랜치 생성 (이미 존재하면 스킵)
  try {
    await octokit.rest.git.createRef({
      owner,
      repo,
      ref: `refs/heads/${branchName}`,
      sha,
    });
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && (e as { status?: number }).status === 422) {
      return;
    }
    throw e;
  }
}
```

- [ ] **Step 4: 테스트 실행 → 통과 확인**

```bash
npm test -- tests/branch.test.ts
```

Expected: 5/5 PASS

- [ ] **Step 5: 커밋**

```bash
git add src/branch.ts tests/branch.test.ts
git commit -m "feat: add createBranchIfNeeded for auto branch creation"
```

---

## Task 4: index.ts에 브랜치 생성 기능 연결

**Files:**
- Modify: `src/index.ts`
- Modify: `src/types.ts`

- [ ] **Step 1: types.ts에 RunInputs 타입 추가**

`src/types.ts` 하단에 추가:

```typescript
export type RunInputs = {
  token: string;
  commentMarker: string;
  branchPrefix: string;
  maxBranchLength: number;
  commitTemplate: string;
  createBranch: boolean;
  baseBranch: string;
};
```

- [ ] **Step 2: index.ts에서 create_branch / base_branch 입력 파싱 추가**

`index.ts`의 입력 파싱 블록(`tokenInput` 이후)에 아래 두 줄을 추가:

```typescript
const createBranchInput: string = core.getInput("create_branch", { required: false }).trim().toLowerCase();
const baseBranch: string = core.getInput("base_branch", { required: false }).trim();
const createBranch: boolean = createBranchInput === "true";
```

- [ ] **Step 3: index.ts에서 댓글 작성 이후 createBranchIfNeeded 호출 추가**

`core.setOutput("commitMessage", commitMessage);` 직전에 추가:

```typescript
import { createBranchIfNeeded } from "./branch";

// ... 기존 코드 ...

// 댓글 작성 이후
core.setOutput("branchName", branchName);

await createBranchIfNeeded({
  octokit,
  owner,
  repo,
  branchName,
  baseBranch,
  createBranch,
});

core.setOutput("commitMessage", commitMessage);
```

> `import` 구문은 파일 상단에 추가한다.

- [ ] **Step 4: 타입 체크 실행**

```bash
npm run build
```

Expected: 에러 없이 컴파일 성공

- [ ] **Step 5: 전체 테스트 실행**

```bash
npm test
```

Expected: 모든 테스트 PASS

- [ ] **Step 6: 커밋**

```bash
git add src/index.ts src/types.ts
git commit -m "feat: wire createBranchIfNeeded into main action run"
```

---

## Task 5: action.yml 입력 옵션 추가

**Files:**
- Modify: `action.yml`

- [ ] **Step 1: action.yml에 두 개 입력 옵션 추가**

기존 `commit_template` 입력 아래에 추가:

```yaml
create_branch:
  description: "이슈 댓글 작성 후 브랜치 자동 생성 여부 (true/false)"
  required: false
  default: "false"
base_branch:
  description: "브랜치 생성 기준 브랜치명 (비워두면 저장소 기본 브랜치 사용)"
  required: false
  default: ""
```

- [ ] **Step 2: 변경 내용 확인**

```bash
cat action.yml
```

Expected: `create_branch`, `base_branch` 입력이 정상적으로 포함됨

- [ ] **Step 3: 커밋**

```bash
git add action.yml
git commit -m "feat: add create_branch and base_branch inputs to action.yml"
```

---

## Task 6: README 문서 업데이트

**Files:**
- Modify: `README.md`

- [ ] **Step 1: 입력 옵션 테이블에 두 항목 추가**

README의 `## 입력 옵션` 테이블에 아래 두 행 추가:

```markdown
| `create_branch` | 이슈 댓글 작성 후 브랜치 자동 생성 여부 | `"false"` | ❌ |
| `base_branch` | 브랜치 생성 기준 브랜치명 (비워두면 저장소 기본 브랜치 사용) | `""` | ❌ |
```

- [ ] **Step 2: 사용법 예시에 create_branch 옵션 추가**

README의 workflow 예시에 아래 라인 추가:

```yaml
with:
  token: ${{ secrets.GITHUB_TOKEN }}
  branch_prefix: "feat/"
  max_branch_length: 100
  commit_template: "${issueTitle} : feat : {변경 사항에 대한 설명} ${issueUrl}"
  create_branch: "true"   # 추가: 브랜치 자동 생성
  # base_branch: "develop"  # 선택: 기본값은 저장소 기본 브랜치
```

- [ ] **Step 3: 특징 섹션에 브랜치 자동 생성 항목 추가**

`## 특징` 섹션의 기존 항목 마지막에 추가:

```markdown
- 🌿 **브랜치 자동 생성**: `create_branch: true` 설정 시 이슈 댓글 작성 후 브랜치를 자동으로 생성
```

- [ ] **Step 4: 커밋**

```bash
git add README.md
git commit -m "docs: document create_branch and base_branch options"
```

---

## Task 7: 빌드 및 dist 갱신

**Files:**
- Modify: `dist/index.js` (빌드 산출물)

- [ ] **Step 1: ncc 빌드 실행**

```bash
npm run package
```

Expected: `dist/index.js` 갱신, 에러 없음

- [ ] **Step 2: 전체 테스트 최종 확인**

```bash
npm test
```

Expected: 모든 테스트 PASS

- [ ] **Step 3: 최종 커밋**

```bash
git add dist/
git commit -m "build: package dist with auto branch creation feature"
```

---

## 검증 체크리스트

- [ ] `npm test` 전체 PASS
- [ ] `npm run build` 에러 없음
- [ ] `create_branch: "false"` (기본값) 시 브랜치 미생성 동작 확인 (테스트로 보장)
- [ ] `create_branch: "true"` + 브랜치 중복 시 에러 없이 스킵 동작 확인 (테스트로 보장)
- [ ] action.yml에 새 입력 옵션 반영 확인
- [ ] README 문서 업데이트 확인
