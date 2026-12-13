/**
 * The whole environment a Factory Droid process gets: its API key, plus what is needed to
 * find and start the droid binary (PATH, HOME for the SDK's binary store). Built from
 * scratch, never by deleting from process.env, so a new secret in .env.local (Vercel OIDC
 * token, GitHub token, ...) can't reach the agent by accident.
 */
export const FACTORY_ENV_KEYS = ['FACTORY_API_KEY', 'PATH', 'HOME'] as const;

export function factoryEnv(parent: Record<string, string | undefined>): Record<string, string> {
  const key = parent.FACTORY_API_KEY?.trim();
  if (!key) throw new Error('FACTORY_API_KEY is not set');
  const env: Record<string, string> = { FACTORY_API_KEY: key };
  for (const k of ['PATH', 'HOME'] as const) {
    const v = parent[k];
    if (v) env[k] = v;
  }
  return env;
}
