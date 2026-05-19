import { getOctokit } from '@actions/github';
import { createBranchIfNeeded } from '../src/branch';

// OctokitClient 타입 참조용 (실제 인스턴스 생성 없이 타입만 사용)
type OctokitClient = ReturnType<typeof getOctokit>;

type MockOctokit = {
  rest: {
    repos: { get: jest.Mock };
    git: {
      getRef: jest.Mock;
      createRef: jest.Mock;
    };
  };
};

const makeOctokit = (overrides?: {
  repos?: { get?: jest.Mock };
  git?: { getRef?: jest.Mock; createRef?: jest.Mock };
}): MockOctokit => ({
  rest: {
    repos: {
      get: overrides?.repos?.get ?? jest.fn().mockResolvedValue({ data: { default_branch: 'main' } }),
    },
    git: {
      getRef: overrides?.git?.getRef ?? jest.fn().mockResolvedValue({ data: { object: { sha: 'abc123' } } }),
      createRef: overrides?.git?.createRef ?? jest.fn().mockResolvedValue({}),
    },
  },
});

describe('createBranchIfNeeded', () => {
  it('createBranch가 false면 아무것도 하지 않는다', async () => {
    const octokit = makeOctokit();
    await createBranchIfNeeded({
      octokit: octokit as unknown as OctokitClient,
      owner: 'owner',
      repo: 'repo',
      branchName: 'test-branch',
      baseBranch: '',
      createBranch: false,
    });
    expect(octokit.rest.repos.get).not.toHaveBeenCalled();
    expect(octokit.rest.git.getRef).not.toHaveBeenCalled();
    expect(octokit.rest.git.createRef).not.toHaveBeenCalled();
  });

  it('createBranch가 true면 기본 브랜치 SHA로 브랜치를 생성한다', async () => {
    const octokit = makeOctokit();
    await createBranchIfNeeded({
      octokit: octokit as unknown as OctokitClient,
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

  it('baseBranch가 명시된 경우 repos.get을 호출하지 않는다', async () => {
    const octokit = makeOctokit();
    await createBranchIfNeeded({
      octokit: octokit as unknown as OctokitClient,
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

  it('브랜치가 이미 존재하면 (status 422) 에러 없이 스킵한다', async () => {
    const alreadyExistsError = Object.assign(new Error('Reference already exists'), { status: 422 });
    const octokit = makeOctokit({
      git: {
        createRef: jest.fn().mockRejectedValue(alreadyExistsError),
      },
    });
    await expect(
      createBranchIfNeeded({
        octokit: octokit as unknown as OctokitClient,
        owner: 'owner',
        repo: 'repo',
        branchName: '20260519_#1_test',
        baseBranch: '',
        createBranch: true,
      })
    ).resolves.toBeUndefined();
  });

  it('422 외 에러는 그대로 throw한다', async () => {
    const serverError = Object.assign(new Error('서버 오류'), { status: 500 });
    const octokit = makeOctokit({
      git: {
        createRef: jest.fn().mockRejectedValue(serverError),
      },
    });
    await expect(
      createBranchIfNeeded({
        octokit: octokit as unknown as OctokitClient,
        owner: 'owner',
        repo: 'repo',
        branchName: '20260519_#1_test',
        baseBranch: '',
        createBranch: true,
      })
    ).rejects.toThrow('서버 오류');
  });

  it('getRef 실패 시 에러를 그대로 throw한다', async () => {
    const octokit = makeOctokit({
      git: {
        getRef: jest.fn().mockRejectedValue(Object.assign(new Error('브랜치 없음'), { status: 404 })),
      },
    });
    await expect(
      createBranchIfNeeded({
        octokit: octokit as unknown as OctokitClient,
        owner: 'owner',
        repo: 'repo',
        branchName: '20260519_#1_test',
        baseBranch: 'nonexistent',
        createBranch: true,
      })
    ).rejects.toThrow('브랜치 없음');
  });
});
