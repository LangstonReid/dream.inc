// Configure the existing Vercel connection; never deploys/publishes.
import { ReplitConnectors } from '@replit/connectors-sdk';
const connectors = new ReplitConnectors();
let teamId;
async function api(path, method = 'GET', body) {
  const scopedPath = teamId && path.includes('/projects') ? `${path}${path.includes('?') ? '&' : '?'}teamId=${encodeURIComponent(teamId)}` : path;
  const response = await connectors.proxy('vercel', scopedPath, {
    method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Vercel configuration request failed (${response.status}, ${data.error?.code ?? 'UNKNOWN'})`);
  return data;
}
const name = 'dream-community-platform';
const identity = await api('/v2/user');
teamId = identity.user?.defaultTeamId;
const found = await api(`/v10/projects?search=${name}&limit=20`);
let project = found.projects.find(p => p.name === name);
const config = {
  framework: null,
  buildCommand: 'pnpm --filter @workspace/dream run build',
  installCommand: 'pnpm install --frozen-lockfile',
  outputDirectory: 'artifacts/dream/dist/public',
};
if (!project) project = await api('/v11/projects', 'POST', { name, ...config });
project = await api(`/v9/projects/${project.id}`, 'PATCH', { ...config, nodeVersion: '22.x' });
const vars = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'].map(key => {
  const value = process.env[key];
  if (!value) throw new Error(`Missing ${key}`);
  return { key, value, type: 'encrypted', target: ['production', 'preview', 'development'] };
});
await api(`/v10/projects/${project.id}/env?upsert=true`, 'POST', vars);
// Do not return environment variable values or deployment URLs: nothing was published.
process.stdout.write(JSON.stringify({ projectId: project.id, name: project.name, configured: true, published: false }) + '\n');
