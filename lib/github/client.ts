export class GitHubApiError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

function getGitHubApiBaseUrl(): string {
  const baseUrl = process.env.GITHUB_API_BASE_URL?.trim();
  if (!baseUrl) {
    throw new GitHubApiError(
      503,
      "GITHUB_API_BASE_URL environment variable is not configured.",
    );
  }
  return baseUrl.replace(/\/+$/, "");
}

async function githubFetch<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const baseUrl = getGitHubApiBaseUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `GitHub API returned HTTP ${response.status}.`;
    try {
      const errorJson = (await response.json()) as { message?: string };
      if (errorJson.message) {
        message = `GitHub API: ${errorJson.message}`;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new GitHubApiError(response.status === 401 || response.status === 403 || response.status === 404 ? 400 : 502, message);
  }

  return (await response.json()) as T;
}

interface GitHubRepoResponse {
  full_name: string;
  default_branch: string;
  permissions?: {
    push?: boolean;
  };
}

/**
 * Verifies that the token can access the target GitHub repository.
 */
export async function verifyRepoAccess(
  token: string,
  owner: string,
  repo: string,
): Promise<{ fullName: string; defaultBranch: string }> {
  const data = await githubFetch<GitHubRepoResponse>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    token,
  );

  if (data.permissions && data.permissions.push === false) {
    throw new GitHubApiError(
      400,
      "GitHub token does not have push permission to this repository.",
    );
  }

  return {
    fullName: data.full_name,
    defaultBranch: data.default_branch,
  };
}

export interface CreateFixPullRequestInput {
  token: string;
  owner: string;
  repo: string;
  baseBranch: string;
  branchName: string;
  filePath: string;
  newContent: string;
  title: string;
  body: string;
}

interface GitRefResponse {
  object: {
    sha: string;
  };
}

interface GitContentResponse {
  sha?: string;
}

interface GitHubPrResponse {
  html_url: string;
  number: number;
}

export function validateRepoFilePath(filePath: string): string {
  const normalized = filePath.trim().replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("\0") ||
    normalized.includes("\\") ||
    normalized.split("/").some((seg) => seg === "" || seg === "." || seg === "..")
  ) {
    throw new GitHubApiError(
      400,
      `Invalid target repository file path: "${filePath}".`,
    );
  }
  return normalized;
}

/**
 * Creates a branch from baseBranch, commits updated file content, and opens a GitHub PR.
 */
export async function createFixPullRequest(
  input: CreateFixPullRequestInput,
): Promise<{ prUrl: string; prNumber: number; branchName: string }> {
  const ownerEnc = encodeURIComponent(input.owner);
  const repoEnc = encodeURIComponent(input.repo);
  const normalizedPath = validateRepoFilePath(input.filePath);

  const baseRef = await githubFetch<GitRefResponse>(
    `/repos/${ownerEnc}/${repoEnc}/git/ref/heads/${encodeURIComponent(input.baseBranch)}`,
    input.token,
  );

  try {
    await githubFetch<GitRefResponse>(
      `/repos/${ownerEnc}/${repoEnc}/git/refs`,
      input.token,
      {
        method: "POST",
        body: JSON.stringify({
          ref: `refs/heads/${input.branchName}`,
          sha: baseRef.object.sha,
        }),
      },
    );
  } catch (err: unknown) {
    if (err instanceof GitHubApiError && err.status === 422) {
      throw new GitHubApiError(
        409,
        `Branch "${input.branchName}" already exists on ${input.owner}/${input.repo}.`,
      );
    }
    throw err;
  }

  const encodedFilePath = normalizedPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  let existingFileSha: string | undefined;
  try {
    const fileInfo = await githubFetch<GitContentResponse>(
      `/repos/${ownerEnc}/${repoEnc}/contents/${encodedFilePath}?ref=${encodeURIComponent(input.branchName)}`,
      input.token,
    );
    existingFileSha = fileInfo.sha;
  } catch {
    // File may be new on this branch; proceed without sha
  }

  await githubFetch<unknown>(
    `/repos/${ownerEnc}/${repoEnc}/contents/${encodedFilePath}`,
    input.token,
    {
      method: "PUT",
      body: JSON.stringify({
        message: input.title,
        content: Buffer.from(input.newContent, "utf8").toString("base64"),
        branch: input.branchName,
        ...(existingFileSha ? { sha: existingFileSha } : {}),
      }),
    },
  );

  const pr = await githubFetch<GitHubPrResponse>(
    `/repos/${ownerEnc}/${repoEnc}/pulls`,
    input.token,
    {
      method: "POST",
      body: JSON.stringify({
        title: input.title,
        body: input.body,
        head: input.branchName,
        base: input.baseBranch,
      }),
    },
  );

  return {
    prUrl: pr.html_url,
    prNumber: pr.number,
    branchName: input.branchName,
  };
}
