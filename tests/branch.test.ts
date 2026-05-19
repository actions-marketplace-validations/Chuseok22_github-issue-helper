import { createBranchIfNeeded } from '../src/branch';

const makeOctokit = (overrides?: {
  repos?: { get?: jest.Mock };
  git?: { getRef?: jest.Mock; createRef?: jest.Mock };
}) => ({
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
      octokit: octokit as any,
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

  it('baseBranch가 명시된 경우 repos.get을 호출하지 않는다', async () => {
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

  it('브랜치가 이미 존재하면 (status 422) 에러 없이 스킵한다', async () => {
    const alreadyExistsError = Object.assign(new Error('Reference already exists'), { status: 422 });
    const octokit = makeOctokit({
      git: {
        createRef: jest.fn().mockRejectedValue(alreadyExistsError),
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
    const serverError = Object.assign(new Error('서버 오류'), { status: 500 });
    const octokit = makeOctokit({
      git: {
        createRef: jest.fn().mockRejectedValue(serverError),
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
