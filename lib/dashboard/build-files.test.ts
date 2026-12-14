import { describe, expect, it } from 'vitest';
import { allowed, buildOf, segBranch, branchSeg, tryUrl, typeOf } from './build-files';

const result =
  'Built the first version: 7 files in builds/build-mxmk8our/ on sf/msg_dccaccfc-6557-4fd1-aaa3-3ddb24379908_1 @ e72e570. Tests passed in a Vercel Sandbox: 9 passed, 0 failed.';

describe('build files', () => {
  it('reads the folder and branch out of a build result', () => {
    expect(buildOf(result)).toEqual({ dir: 'builds/build-mxmk8our/', branch: 'sf/msg_dccaccfc-6557-4fd1-aaa3-3ddb24379908_1' });
    expect(buildOf('Researched the market')).toBeNull();
  });

  it('builds a try url that round-trips the branch', () => {
    const b = buildOf(result)!;
    expect(tryUrl(b)).toBe('/try/sf~msg_dccaccfc-6557-4fd1-aaa3-3ddb24379908_1/builds/build-mxmk8our/index.html');
    expect(segBranch(branchSeg(b.branch))).toBe(b.branch);
  });

  it('serves only build folders on agent branches', () => {
    expect(allowed('sf/msg_1', 'builds/x/index.html')).toBe(true);
    expect(allowed('main', 'builds/x/index.html')).toBe(false);
    expect(allowed('sf/msg_1', '.env.local')).toBe(false);
    expect(allowed('sf/msg_1', 'builds/x/../../.env')).toBe(false);
  });

  it('knows the content type', () => {
    expect(typeOf('a/index.html')).toContain('text/html');
    expect(typeOf('a/app.js')).toContain('javascript');
  });
});
