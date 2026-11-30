// src/lib/githubApi.ts
// Shared GitHub REST API helpers — raw `fetch()` with a classic personal
// access token, no Octokit, no server-side OAuth flow. Used by both
// GitHubPanel.tsx (solo push) and GitHubTeamPanel.tsx (paired branch/PR/
// review workflow).

export async function ghFetch(path: string, token: string, method = 'GET', body?: any) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  // 204 No Content (e.g. collaborator-already-accepted check) has no body.
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(data?.message || `GitHub API error ${res.status}`);
  return data;
}

export function toBase64(str: string): string {
  // Handle Unicode content correctly
  return btoa(unescape(encodeURIComponent(str)));
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100) || 'my-project';
}
