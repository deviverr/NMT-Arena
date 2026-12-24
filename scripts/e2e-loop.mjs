// End-to-end check of the core loop against a LOCAL stack: sign up, consent, start a test, submit
// the result, get XP and coins, show up on the leaderboard, and the server-side anti-cheat rules.
//
//   SITE=http://localhost:3110 SUPABASE_URL=http://localhost:8110 \
//   ANON_KEY=... SERVICE_ROLE_KEY=... node scripts/e2e-loop.mjs
//
// Creates throwaway users (deleted at the end). Refuses to run against anything but localhost.
const { SITE = "http://localhost:3110", SUPABASE_URL = "http://localhost:8110", ANON_KEY, SERVICE_ROLE_KEY } = process.env;
for (const url of [SITE, SUPABASE_URL]) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error(`local stack only, got ${url}`);
}
if (!ANON_KEY || !SERVICE_ROLE_KEY) throw new Error("set ANON_KEY and SERVICE_ROLE_KEY of the local stack");

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  -> ${JSON.stringify(detail)}`}`);
}

async function http(url, { method = "GET", token, body, headers = {} } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual"
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 200);
  }
  return { status: response.status, body: json };
}
const api = (path, options) => http(`${SITE}${path}`, options);
const db = (path, options = {}) =>
  http(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    token: SERVICE_ROLE_KEY,
    headers: { apikey: SERVICE_ROLE_KEY, prefer: "return=representation", ...options.headers }
  });

const run = Date.now().toString(36);
const users = [];
async function signUp(label) {
  const username = `e2e_${label}_${run}`;
  const { status, body } = await http(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: ANON_KEY },
    body: { email: `${username}@example.test`, password: `Pw-${run}-${label}!`, data: { username } }
  });
  if (status !== 200 || !body?.access_token) throw new Error(`signup failed: ${status} ${JSON.stringify(body)}`);
  const user = { id: body.user.id, username, token: body.access_token };
  users.push(user);
  return user;
}

const TEST_URL = "https://zno.osvita.ua/mathematics/846/";
const QUESTIONS = 22;
const signals = (over = {}) => ({
  answer_events: Array.from({ length: QUESTIONS }, (_, i) => ({ at: 20_000 + i * 41_000 + (i % 5) * 1_300, question: i + 1 })),
  ...over
});
async function start(user, url = TEST_URL) {
  return api("/api/attempts/start", {
    method: "POST",
    token: user.token,
    body: { test_url: url, question_count: QUESTIONS, title: "E2E", browser: "chrome" }
  });
}
/** The server uses its own clock, so move the attempt start into the past instead of waiting. */
const backdate = (attemptId, seconds) =>
  db(`test_attempts?id=eq.${attemptId}`, {
    method: "PATCH",
    body: { started_at: new Date(Date.now() - seconds * 1000).toISOString() }
  });
const submit = (user, attemptId, over = {}) =>
  api("/api/sessions", {
    method: "POST",
    token: user.token,
    body: { attempt_id: attemptId, score: 18, total_questions: QUESTIONS, subject_slug: "math", signals: signals(), ...over }
  });
const profile = async (user) => (await db(`profiles?id=eq.${user.id}&select=total_xp,coin_balance,tests_completed,current_streak`)).body[0];

try {
  const alice = await signUp("alice");
  const mallory = await signUp("mallory");

  // ---- honest student ----------------------------------------------------------------------
  const me = await api("/api/me", { token: alice.token });
  check("profile exists right after sign-up", me.status === 200 && me.body.username === alice.username && me.body.total_xp === 0, me);
  check("no token is rejected", (await api("/api/attempts/start", { method: "POST", body: { test_url: TEST_URL } })).status === 401);

  const first = await start(alice);
  check("attempt starts", first.status === 200 && first.body.test_key === "mathematics/846", first);
  const again = await start(alice);
  check("reloading the test keeps the same attempt", again.body.attempt_id === first.body.attempt_id, again);

  await backdate(first.body.attempt_id, 20 * 60);
  const result = await submit(alice, first.body.attempt_id);
  check("honest result accepted as clean", result.status === 200 && result.body.integrity?.status === "clean", result);
  check("XP and coins awarded", result.body.xp_earned > 0 && result.body.coins_earned > 0, result.body);
  const after = await profile(alice);
  check(
    "profile holds the same totals as the response",
    after.total_xp === result.body.new_total_xp && after.coin_balance === result.body.new_coin_balance && after.tests_completed === 1 && after.current_streak === 1,
    { after, body: result.body }
  );
  const board = await api("/api/leaderboard?limit=100");
  check("student is on the leaderboard", board.status === 200 && board.body.rows.some((r) => r.username === alice.username), board.body?.rows?.length);
  for (const path of ["/leaderboard", "/leaderboard/math", `/profile/${alice.username}`]) {
    const page = await fetch(`${SITE}${path}`);
    check(`${path.replace(alice.username, "<user>")} shows the student`, page.status === 200 && (await page.text()).includes(alice.username), page.status);
  }

  // ---- anti-cheat --------------------------------------------------------------------------
  check("same attempt cannot be submitted twice", (await submit(alice, first.body.attempt_id)).status === 409);
  const repeat = await start(alice);
  await backdate(repeat.body.attempt_id, 20 * 60);
  const [raceA, raceB] = await Promise.all([submit(alice, repeat.body.attempt_id), submit(alice, repeat.body.attempt_id)]);
  check("parallel double submit counts once", [raceA.status, raceB.status].sort().join() === "200,409", [raceA.status, raceB.status]);
  const repeated = raceA.status === 200 ? raceA : raceB;
  check("repeating the same test gives less XP", repeated.body.xp_earned < result.body.xp_earned, repeated.body);

  const foreign = await start(alice, "https://zno.osvita.ua/mathematics/847/");
  check("someone else's attempt is rejected", (await submit(mallory, foreign.body.attempt_id)).status === 404);
  check("score above total is rejected", (await submit(alice, foreign.body.attempt_id, { score: 23 })).status === 400);
  check("non-zno address is rejected", (await start(mallory, "https://example.com/mathematics/846/")).status === 400);

  const fast = await start(mallory);
  const instant = await submit(mallory, fast.body.attempt_id, { score: QUESTIONS, signals: signals({ answer_events: [] }) });
  check("instant perfect result gets no XP", instant.status === 200 && instant.body.integrity.status === "voided" && instant.body.xp_earned === 0, instant);
  const ai = await start(mallory, "https://zno.osvita.ua/mathematics/848/");
  await backdate(ai.body.attempt_id, 20 * 60);
  const aiResult = await submit(mallory, ai.body.attempt_id, { signals: signals({ fair_play: true, ai_tab_switches: 3, ai_tab_ms: 60_000 }) });
  check("AI tab use voids the session and sanctions", aiResult.body.integrity?.status === "voided" && !!aiResult.body.integrity.sanction_until, aiResult);
  const stale = await start(mallory, "https://zno.osvita.ua/mathematics/849/");
  await backdate(stale.body.attempt_id, 7 * 3600);
  check("attempt older than 6 hours is rejected", (await submit(mallory, stale.body.attempt_id)).status === 410);
  const cheated = await profile(mallory);
  check("cheater has no XP or coins", cheated.total_xp === 0 && cheated.coin_balance === 0, cheated);
  const boardAfter = await api("/api/leaderboard?limit=100");
  check("cheater is not on the leaderboard", !boardAfter.body.rows.some((r) => r.username === mallory.username));

  // ---- direct database access with a user token ----------------------------------------------
  const direct = (path, options) =>
    http(`${SUPABASE_URL}/rest/v1/${path}`, { ...options, token: mallory.token, headers: { apikey: ANON_KEY, prefer: "return=representation" } });
  const denied = (r) => r.status === 401 || r.status === 403 || r.status === 404;
  check("cannot write own XP", denied(await direct(`profiles?id=eq.${mallory.id}`, { method: "PATCH", body: { total_xp: 99999 } })));
  check("cannot insert a session", denied(await direct("test_sessions", { method: "POST", body: { user_id: mallory.id, score: 1, total_questions: 1 } })));
  check("cannot call award_xp", denied(await direct("rpc/award_xp", { method: "POST", body: { p_user_id: mallory.id, p_amount: 500, p_reason: "test_complete" } })));
  const spied = await direct(`test_attempts?user_id=eq.${alice.id}`);
  check("cannot read another student's attempts", denied(spied) || (Array.isArray(spied.body) && spied.body.length === 0), spied);
} finally {
  for (const user of users) {
    await http(`${SUPABASE_URL}/auth/v1/admin/users/${user.id}`, { method: "DELETE", token: SERVICE_ROLE_KEY, headers: { apikey: SERVICE_ROLE_KEY } });
  }
  const left = await db(`profiles?username=like.e2e_*_${run}&select=id`);
  check("test users removed", Array.isArray(left.body) && left.body.length === 0, left.body);
}
console.log(failed ? `e2e-loop: ${failed} FAILED` : "e2e-loop: all checks passed");
process.exit(failed ? 1 : 0);
