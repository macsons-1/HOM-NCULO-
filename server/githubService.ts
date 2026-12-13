import fs from 'node:fs';
import path from 'node:path';
import type { GitHubRepoSummary, GitHubRobotRun } from '../src/types/homunculus.ts';

const GITHUB_API_BASE = 'https://api.github.com';
const SAFE_SLUG_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const SAFE_BRANCH_RE = /^[A-Za-z0-9._/-]{1,100}$/;

function assertValidSlug(value: string, label: string): string {
  const clean = value.trim();
  if (!SAFE_SLUG_RE.test(clean) || clean === '.' || clean === '..') {
    throw new Error(`${label} de GitHub inválido.`);
  }
  return clean;
}

function assertValidBranch(value: string): string {
  const clean = value.trim();
  if (!SAFE_BRANCH_RE.test(clean) || clean.includes('..')) {
    throw new Error('Nombre de rama inválido.');
  }
  return clean;
}

async function githubRequest<T>(
  token: string,
  endpointPath: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${GITHUB_API_BASE}${endpointPath}`;
  const resp = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'homunculo-sync-server',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if (resp.status === 204) {
    return {} as T;
  }

  const data = (await resp.json().catch(() => ({}))) as { message?: string };
  if (!resp.ok) {
    throw new Error(data.message || `Error de GitHub API (${resp.status})`);
  }
  return data as T;
}

export async function fetchGitHubUser(token: string): Promise<{
  login: string;
  avatarUrl: string;
  htmlUrl: string;
}> {
  const user = await githubRequest<{
    login: string;
    avatar_url: string;
    html_url: string;
  }>(token, '/user');
  return {
    login: user.login,
    avatarUrl: user.avatar_url,
    htmlUrl: user.html_url,
  };
}

export async function listGitHubRepos(token: string): Promise<GitHubRepoSummary[]> {
  const repos = await githubRequest<
    Array<{
      id: number;
      full_name: string;
      owner: { login: string };
      name: string;
      default_branch: string;
      private: boolean;
      html_url: string;
    }>
  >(token, '/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator');

  return repos.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    owner: r.owner.login,
    name: r.name,
    defaultBranch: r.default_branch || 'main',
    private: Boolean(r.private),
    htmlUrl: r.html_url,
  }));
}

function collectSafeProjectFiles(includeFullSource: boolean): string[] {
  const rootDir = path.resolve(process.cwd());
  const candidates = new Set<string>([
    'server.ts',
    'package.json',
    '.env.example',
    '.github/workflows/mejora-grafica.yml',
    'server/geminiService.ts',
    'server/oauthHelpers.ts',
    'server/githubService.ts',
    'server/authMiddleware.ts',
  ]);

  if (includeFullSource) {
    const walkDir = (relDir: string) => {
      const absDir = path.resolve(rootDir, relDir);
      if (!absDir.startsWith(rootDir + path.sep) || !fs.existsSync(absDir)) return;
      for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
        const relPath = path.posix.join(relDir, entry.name);
        if (entry.isDirectory()) {
          walkDir(relPath);
        } else if (
          entry.isFile() &&
          /\.(ts|tsx|css|json|html|svg)$/.test(entry.name) &&
          !entry.name.startsWith('.env')
        ) {
          candidates.add(relPath);
        }
      }
    };
    walkDir('src');
    walkDir('tests');
  }

  const validFiles: string[] = [];
  for (const rel of candidates) {
    const abs = path.resolve(rootDir, rel);
    if (!abs.startsWith(rootDir + path.sep)) continue;
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      validFiles.push(rel);
    }
  }
  return validFiles;
}

export async function syncWorkspaceToGitHubRepo(params: {
  token: string;
  owner: string;
  repo: string;
  branch?: string;
  commitMessage?: string;
  includeFullSource?: boolean;
}): Promise<{
  commitSha: string;
  commitUrl: string;
  filesSynced: number;
  branch: string;
}> {
  const owner = assertValidSlug(params.owner, 'Propietario');
  const repo = assertValidSlug(params.repo, 'Repositorio');
  const repoMeta = await githubRequest<{ default_branch: string }>(
    params.token,
    `/repos/${owner}/${repo}`
  );
  const branch = assertValidBranch(params.branch || repoMeta.default_branch || 'main');

  const refData = await githubRequest<{ object: { sha: string } }>(
    params.token,
    `/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`
  );
  const headCommitSha = refData.object.sha;

  const headCommit = await githubRequest<{ tree: { sha: string } }>(
    params.token,
    `/repos/${owner}/${repo}/git/commits/${headCommitSha}`
  );

  const rootDir = path.resolve(process.cwd());
  const relFiles = collectSafeProjectFiles(params.includeFullSource !== false);

  const treeItems: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }> = [];
  for (const relPath of relFiles) {
    const abs = path.resolve(rootDir, relPath);
    const content = fs.readFileSync(abs, 'utf8');
    const blob = await githubRequest<{ sha: string }>(
      params.token,
      `/repos/${owner}/${repo}/git/blobs`,
      {
        method: 'POST',
        body: JSON.stringify({ content, encoding: 'utf-8' }),
      }
    );
    treeItems.push({
      path: relPath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  const newTree = await githubRequest<{ sha: string }>(
    params.token,
    `/repos/${owner}/${repo}/git/trees`,
    {
      method: 'POST',
      body: JSON.stringify({
        base_tree: headCommit.tree.sha,
        tree: treeItems,
      }),
    }
  );

  const message =
    (params.commitMessage || '').trim().slice(0, 140) ||
    'Sync servidor HOMÚNCULO, defensas evolutivas y Robot Maestro Gráfico 3D';

  const newCommit = await githubRequest<{ sha: string; html_url: string }>(
    params.token,
    `/repos/${owner}/${repo}/git/commits`,
    {
      method: 'POST',
      body: JSON.stringify({
        message,
        tree: newTree.sha,
        parents: [headCommitSha],
      }),
    }
  );

  await githubRequest(
    params.token,
    `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ sha: newCommit.sha, force: false }),
    }
  );

  return {
    commitSha: newCommit.sha,
    commitUrl: newCommit.html_url,
    filesSynced: treeItems.length,
    branch,
  };
}

export async function triggerGraphicRobotWorkflow(params: {
  token: string;
  owner: string;
  repo: string;
  ref?: string;
  instruccionGeneral: string;
  modelo?: 'gemini-2.5-flash' | 'gemini-2.5-pro';
  mundo?: boolean;
  piel?: boolean;
  homunculo?: boolean;
  panel?: boolean;
}): Promise<{ dispatched: boolean; workflowUrl: string }> {
  const owner = assertValidSlug(params.owner, 'Propietario');
  const repo = assertValidSlug(params.repo, 'Repositorio');
  const repoMeta = await githubRequest<{ default_branch: string; html_url: string }>(
    params.token,
    `/repos/${owner}/${repo}`
  );
  const ref = assertValidBranch(params.ref || repoMeta.default_branch || 'main');

  await githubRequest(
    params.token,
    `/repos/${owner}/${repo}/actions/workflows/mejora-grafica.yml/dispatches`,
    {
      method: 'POST',
      body: JSON.stringify({
        ref,
        inputs: {
          instruccion_general:
            params.instruccionGeneral.trim().slice(0, 500) ||
            'Eleva el realismo visual al máximo: iluminación volumétrica cinematográfica, reflejos PBR orgánicos y movimientos vivos fluidos.',
          modelo: params.modelo === 'gemini-2.5-pro' ? 'gemini-2.5-pro' : 'gemini-2.5-flash',
          mundo: String(params.mundo !== false),
          piel: String(params.piel !== false),
          homunculo: String(params.homunculo !== false),
          panel: String(params.panel !== false),
        },
      }),
    }
  );

  return {
    dispatched: true,
    workflowUrl: `${repoMeta.html_url}/actions/workflows/mejora-grafica.yml`,
  };
}

export async function fetchGraphicRobotStatus(params: {
  token: string;
  owner: string;
  repo: string;
}): Promise<{
  runs: GitHubRobotRun[];
  openRobotPrs: Array<{ number: number; title: string; htmlUrl: string; branch: string }>;
}> {
  const owner = assertValidSlug(params.owner, 'Propietario');
  const repo = assertValidSlug(params.repo, 'Repositorio');

  const [runsResp, prsResp] = await Promise.all([
    githubRequest<{
      workflow_runs?: Array<{
        id: number;
        status: string;
        conclusion: string | null;
        html_url: string;
        created_at: string;
        head_branch: string;
      }>;
    }>(
      params.token,
      `/repos/${owner}/${repo}/actions/workflows/mejora-grafica.yml/runs?per_page=5`
    ).catch(() => ({ workflow_runs: [] })),
    githubRequest<
      Array<{
        number: number;
        title: string;
        html_url: string;
        head: { ref: string };
      }>
    >(params.token, `/repos/${owner}/${repo}/pulls?state=open&per_page=10`).catch(() => []),
  ]);

  const runs: GitHubRobotRun[] = (runsResp.workflow_runs || []).map((r) => ({
    id: r.id,
    status: r.status,
    conclusion: r.conclusion,
    htmlUrl: r.html_url,
    createdAt: r.created_at,
    headBranch: r.head_branch,
  }));

  const openRobotPrs = (prsResp || [])
    .filter((pr) => pr.head?.ref?.startsWith('bot/maestro-3d-'))
    .map((pr) => ({
      number: pr.number,
      title: pr.title,
      htmlUrl: pr.html_url,
      branch: pr.head.ref,
    }));

  return { runs, openRobotPrs };
}
