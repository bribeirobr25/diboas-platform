import { can, type Env } from '@/lib/capabilities';

/**
 * Practice V20 (register `5.1165`): the accepted HTML version of Practice, served as one static
 * page from `public/practice-v20/`. The React screens stay in the code as the way back.
 *
 * On whenever the app is public (founder, 2026-12-23). `PRACTICE_V20=off` plus a redeploy brings
 * the React screens back. Not in the capability registry on purpose: that table holds opt-ins,
 * and this is an off switch, like `SANDBOX_GEO_ENABLED`. It needs `publicAccess`, so closing the
 * app still closes it: the password gate lives in the React layout, which V20 does not pass.
 */
export function isPracticeV20On(env: Env = process.env): boolean {
  return can('publicAccess', env) && env.PRACTICE_V20?.trim().toLowerCase() !== 'off';
}

export const PRACTICE_V20_DIR = '/practice-v20';

/** The program file, named by its own content hash. */
export function isPracticeV20Program(pathname: string): boolean {
  return /^\/practice-v20\/app\.[0-9a-f]{16}\.js$/.test(pathname);
}

/** The website's calculators (`packages/practice-tools`), loaded when somebody opens one. */
export const PRACTICE_V20_TOOLS = `${PRACTICE_V20_DIR}/tools.js`;
