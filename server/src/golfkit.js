/**
 * GolfKit (by Grassy) — golf course data, tee sets, hole maps, GPS yardages,
 * wind and live tee times. Docs: https://api.golfkit.dev/llms.txt
 *
 * Every tool is one REST call: POST /v1/tools/<tool> with the tool's arguments
 * as JSON. Calls are billed per success from a prepaid balance, so this module
 * stays server-side: the key must never reach the browser.
 *
 * Licence terms matter here. Most results are licensed for real-time display
 * to the requesting user only: do not store them in Postgres or cache them past
 * that user's session (24h). Course and job ids may be stored. Map images,
 * OpenStreetMap geometry, lidar elevation and wind each carry an attribution
 * (in the result's `terms`) that must be shown wherever the data is shown.
 */

const BASE_URL = process.env.GOLFKIT_BASE_URL || 'https://api.golfkit.dev';
const TIMEOUT_MS = 20_000;

export class GolfKitError extends Error {
  constructor(status, error = {}) {
    super(error.message || `GolfKit request failed (${status})`);
    this.name = 'GolfKitError';
    this.status = status;
    this.code = error.code; // e.g. insufficient_credits, rate_limited, wrong_hole
    this.charged = error.charged ?? false;
    this.retryAfterSeconds = error.retryAfterSeconds;
    this.details = error;
  }
}

export const golfkitConfigured = () => Boolean(process.env.GOLFKIT_API_KEY);

/**
 * Call one GolfKit tool. Resolves to the tool's result fields (including
 * `terms`); billing is on the non-enumerable `usage` property. Throws
 * GolfKitError on any non-2xx answer.
 */
export async function callTool(tool, args = {}) {
  const key = process.env.GOLFKIT_API_KEY;
  if (!key) throw new GolfKitError(503, { code: 'not_configured', message: 'GOLFKIT_API_KEY is not set' });

  const res = await fetch(`${BASE_URL}/v1/tools/${encodeURIComponent(tool)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new GolfKitError(res.status, body.error);

  const data = body.data ?? body;
  Object.defineProperty(data, 'usage', { value: body.usage, enumerable: false });
  return data;
}

// Thin named wrappers for the tools Cutline is most likely to use.
export const searchCourses = (args) => callTool('search_courses', args);
export const getCourse = (args) => callTool('get_course', args);
export const listTees = (args) => callTool('list_tees', args);
export const getTeeScorecard = (args) => callTool('get_tee_scorecard', args);
export const getTeeRating = (args) => callTool('get_tee_rating', args);
export const getCourseHandicap = (args) => callTool('get_course_handicap', args);
export const getGreenDistances = (args) => callTool('get_green_distances', args);
export const getHoleMap = (args) => callTool('get_hole_map', args);
export const getHoleWind = (args) => callTool('get_hole_wind', args);
export const searchTeeTimes = (args) => callTool('search_tee_times', args);
export const getBalance = () => callTool('get_balance');
