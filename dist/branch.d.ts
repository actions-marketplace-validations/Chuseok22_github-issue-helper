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
export declare function createBranchIfNeeded(options: CreateBranchOptions): Promise<void>;
export {};
