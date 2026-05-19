"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createBranchIfNeeded = createBranchIfNeeded;
async function createBranchIfNeeded(options) {
    const { octokit, owner, repo, branchName, baseBranch, createBranch } = options;
    if (!createBranch)
        return;
    // baseBranch가 명시되지 않은 경우 저장소 기본 브랜치를 사용
    let base = baseBranch;
    if (!base) {
        const { data: repoData } = await octokit.rest.repos.get({ owner, repo });
        base = repoData.default_branch;
    }
    const { data: refData } = await octokit.rest.git.getRef({
        owner,
        repo,
        ref: `heads/${base}`,
    });
    const sha = refData.object.sha;
    try {
        await octokit.rest.git.createRef({
            owner,
            repo,
            ref: `refs/heads/${branchName}`,
            sha,
        });
    }
    catch (e) {
        // 이미 존재하는 브랜치면 스킵, 그 외 에러는 그대로 전파
        if (typeof e === 'object' && e !== null && e.status === 422) {
            return;
        }
        throw e;
    }
}
//# sourceMappingURL=branch.js.map