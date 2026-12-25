import { readFileSync } from "node:fs";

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

const TERMS_VERSION = readFileSync(new URL("../packages/shared/src/schemas.ts", import.meta.url), "utf8").match(/TERMS_VERSION = "([^"]+)"/)[1];
const run = Date.now().toString(36);
const users = [];
const consent = (user, username) =>
  api("/api/profile/consent", {
    method: "POST",
    token: user.token,
    headers: { origin: SITE },
    body: { terms_version: TERMS_VERSION, birth_year: 2008, parental_consent: false, username }
  });
async function signUp(label, { data, accept = true } = {}) {
  const username = `e2e_${label}_${run}`;
  const { status, body } = await http(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: ANON_KEY },
    body: { email: `${username}@example.test`, password: `Pw-${run}-${label}!`, data: data ?? { username } }
  });
  if (status !== 200 || !body?.access_token) throw new Error(`signup failed: ${status} ${JSON.stringify(body)}`);
  const user = { id: body.user.id, username, token: body.access_token };
  users.push(user);
  if (accept) await consent(user);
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
  const alice = await signUp("alice", { accept: false });
  const early = await start(alice);
  check("nothing is recorded before the rules are accepted", early.status === 403, early);
  check("rules accepted", (await consent(alice)).status === 200);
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
  // A streamed "not found" page answers 200 and repeats the address, so the status alone proves nothing.
  const shows = (page, text, value) => page.status === 200 && !text.includes("NEXT_HTTP_ERROR_FALLBACK") && text.includes(value);
  const board = await api("/api/leaderboard?limit=100");
  check("student is on the leaderboard", board.status === 200 && board.body.rows.some((r) => r.username === alice.username), board.body?.rows?.length);
  for (const path of ["/leaderboard", "/leaderboard/math", `/profile/${alice.username}`]) {
    const page = await fetch(`${SITE}${path}`);
    check(`${path.replace(alice.username, "<user>")} shows the student`, shows(page, await page.text(), alice.username), page.status);
  }

  // ---- school, college, city, region: same group only -----------------------------------------------
  const place = { school: `School-${run}`, college: `College-${run}`, city: `City-${run}`, region: `Region-${run}` };
  await db(`profiles?id=eq.${alice.id}`, { method: "PATCH", body: place });
  const leaks = (text) => Object.values(place).some((value) => text.includes(value));
  const guestDb = (path) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: ANON_KEY } });
  for (const column of Object.keys(place)) {
    const read = await guestDb(`profiles?select=${column}`);
    const filtered = await guestDb(`profiles?select=id&${column}=eq.${place[column]}`);
    const joined = await guestDb(`test_sessions?select=id,profiles(${column})`);
    check(`guest cannot read, filter by or join profiles.${column}`, [read, filtered, joined].every((r) => r.status === 401), [read.status, filtered.status, joined.status]);
  }
  const guestBoard = await (await guestDb("leaderboard_global?select=*&limit=1000")).text();
  check("guest leaderboard has the student without school and city", guestBoard.includes(alice.username) && !leaks(guestBoard));
  const byCity = await guestDb(`leaderboard_global?select=username&city=ilike.*${place.city}*`);
  check("guest finds nobody by city", byCity.status === 200 && (await byCity.text()) === "[]", byCity.status);
  const byRegion = await guestDb(`leaderboard_global?select=username&region=eq.${place.region}`);
  check("guest finds nobody by region", byRegion.status === 200 && (await byRegion.text()) === "[]", byRegion.status);
  for (const path of [
    "/", "/leaderboard", "/leaderboard/math", `/profile/${alice.username}`, "/groups", "/friends", "/duels", "/stats", "/sitemap.xml",
    "/api/leaderboard?limit=100", "/api/live-summary", "/api/me", "/api/profile/export", "/api/extension/dashboard", `/api/og/${alice.username}`
  ]) {
    const page = await fetch(`${SITE}${path}`);
    const text = (await page.text()) + (await (await fetch(`${SITE}${path}`, { headers: { rsc: "1" } })).text());
    check(`guest sees no school or city on ${path.replace(alice.username, "<user>")}`, page.status < 500 && !leaks(text), page.status);
  }
  const as = (user, path) => http(`${SUPABASE_URL}/rest/v1/${path}`, { token: user.token, headers: { apikey: ANON_KEY } });
  const leaksHidden = (value) => Object.values(place).some((v) => JSON.stringify(value).includes(v));
  const page = async (user, path, headers = {}) => {
    const response = await fetch(`${SITE}${path}`, { headers: { authorization: `Bearer ${user.token}`, ...headers } });
    return { response, text: await response.text() };
  };
  /** Everything a signed-in user can ask for about alice, except the address of the request itself. */
  const collects = async (user) => {
    const found = [];
    for (const column of Object.keys(place)) {
      for (const path of [`profiles?select=${column}`, `profiles?select=id&${column}=eq.${place[column]}`, `profiles?select=id&order=${column}`, `test_sessions?select=id,profiles(${column})`, `group_members?select=user_id,profiles(${column})`]) {
        if ((await as(user, path)).status !== 403) found.push(path);
      }
      const filtered = await as(user, `profile_places?select=id&${column}=eq.${place[column]}`);
      if (JSON.stringify(filtered.body) !== "[]") found.push(`profile_places by ${column}`);
      if (JSON.stringify((await as(user, `leaderboard_global?select=id&${column === "college" ? "school" : column}=eq.${place[column]}`)).body) !== "[]") found.push(`leaderboard by ${column}`);
    }
    for (const path of ["profile_places?select=*", "leaderboard_global?select=*&limit=1000", "rpc/get_my_profile"]) if (leaksHidden((await as(user, path)).body)) found.push(path);
    for (const path of [`/profile/${alice.username}`, "/leaderboard", "/leaderboard/math", "/groups", `/groups/${groupId}`, "/friends", "/duels", "/stats", "/api/leaderboard?limit=100", "/api/me", "/api/extension/dashboard", "/api/profile/export"]) {
      for (const headers of [{}, { rsc: "1" }]) {
        const { response, text } = await page(user, path, headers);
        const opened = response.status === 200 && !text.includes("NEXT_HTTP_ERROR_FALLBACK");
        if (!opened && !(path === "/api/profile/export" && response.status === 429)) found.push(`${path} did not open: ${response.status}`);
        if (leaksHidden(text)) found.push(path);
      }
    }
    return found;
  };
  const group = await api("/api/groups", { method: "POST", token: alice.token, body: { name: `E2E ${run}`, group_type: "school_class", privacy: "public", join_mode: "approval" } });
  const groupId = group.body.id;
  check("student creates a group", group.status === 200 && Boolean(groupId && group.body.invite_code), group);
  const own = await as(alice, "profile_places?select=school,college,city,region");
  check("own school and city are there", JSON.stringify(own.body) === JSON.stringify([place]), own);
  const mine = await page(alice, `/profile/${alice.username}`);
  check("own profile page shows them", shows(mine.response, mine.text, place.school) && mine.text.includes(place.city), mine.response.status);
  const exported = await page(alice, "/api/profile/export");
  check("own export has them", exported.response.status === 200 && Object.values(place).every((v) => exported.text.includes(v)), exported.response.status);
  const edited = await api("/api/profile", { method: "PATCH", token: alice.token, headers: { origin: SITE }, body: { college: place.college } });
  check("own profile can be edited", edited.status === 200, edited);
  const byRegionUser = await api(`/api/leaderboard?scope=region&region=${place.region}`, { token: mallory.token });
  check("the leaderboard has no region filter", byRegionUser.status === 400, byRegionUser);

  const stranger = await collects(mallory);
  check("a stranger gets no school, college, city or region anywhere", stranger.length === 0, stranger);
  const asked = await api("/api/groups/join", { method: "POST", token: mallory.token, body: { invite_code: group.body.invite_code } });
  const waiting = await collects(mallory);
  check("nor does a pupil whose join request is pending", asked.body.pending === true && waiting.length === 0, { asked, waiting });
  const request = (await as(alice, `group_join_requests?select=id&group_id=eq.${groupId}`)).body[0];
  const accepted = await api("/api/groups/requests", { method: "PATCH", token: alice.token, body: { request_id: request?.id, action: "accept" } });
  const mate = await as(mallory, `profile_places?select=school,college,city,region&id=eq.${alice.id}`);
  check("a member of the same group does", accepted.status === 200 && JSON.stringify(mate.body) === JSON.stringify([place]), { accepted, mate });
  const matePage = await page(mallory, `/profile/${alice.username}`);
  check("also on the profile page", shows(matePage.response, matePage.text, place.school) && matePage.text.includes(place.city), matePage.response.status);
  await api(`/api/groups/${groupId}/leave`, { method: "POST", token: mallory.token });
  const former = await collects(mallory);
  check("a former member no longer does", former.length === 0, former);

  // ---- coming back to a group -----------------------------------------------------------------------
  const act = (user, method, path, body = {}) => api(`/api/groups${path}`, { method, token: user.token, body });
  const isMember = async (user, id = groupId) => (await db(`group_members?select=user_id&group_id=eq.${id}&user_id=eq.${user.id}`)).body.length === 1;
  const codeOf = async (id = groupId) => (await db(`groups?select=invite_code&id=eq.${id}`)).body[0].invite_code;
  const answer = (action) => act(alice, "PATCH", "/requests", { request_id: request.id, action });
  check("an old request cannot bring a pupil back", (await answer("accept")).status === 409 && !(await isMember(mallory)));
  const askAgain = () => act(mallory, "POST", "/join", { invite_code: group.body.invite_code });
  check("the pupil can ask again", (await askAgain()).body.pending === true);
  check("the own request is on the groups page", (await page(mallory, "/groups")).text.includes("Мої заявки"));
  check("somebody else cannot withdraw it", (await act(alice, "DELETE", "/requests", { request_id: request.id })).status === 409);
  check("the pupil can", (await act(mallory, "DELETE", "/requests", { request_id: request.id })).status === 200 && !(await page(mallory, "/groups")).text.includes("Мої заявки"));
  check("and then it cannot be accepted", (await answer("accept")).status === 409 && !(await isMember(mallory)));
  await askAgain();
  const both = await Promise.all([answer("accept"), act(mallory, "DELETE", "/requests", { request_id: request.id })]);
  check("accepting and withdrawing at once: one wins", both.map((r) => r.status).sort().join() === "200,409" && (await isMember(mallory)) === (both[0].status === 200), both);
  if (both[0].status !== 200) { await askAgain(); await answer("accept"); }

  const ownerPage = (await page(alice, `/groups/${groupId}`)).text;
  const memberPage = (await page(mallory, `/groups/${groupId}`)).text;
  check("only the owner has the buttons", ["Новий код", "Вилучити"].every((t) => ownerPage.includes(t) && !memberPage.includes(t)) && memberPage.includes(group.body.invite_code));
  check("a member cannot change the code or remove anybody",
    (await act(mallory, "POST", `/${groupId}/code`)).status === 403 && (await act(mallory, "DELETE", `/${groupId}/members`, { user_id: alice.id })).status === 404 && (await isMember(alice)) && (await codeOf()) === group.body.invite_code);
  const renewed = await act(alice, "POST", `/${groupId}/code`);
  check("the owner gets a new code", renewed.status === 200 && renewed.body.invite_code === (await codeOf()) && renewed.body.invite_code !== group.body.invite_code, renewed);
  const removed = await act(alice, "DELETE", `/${groupId}/members`, { user_id: mallory.id });
  check("a removal changes the code again", removed.status === 200 && !(await isMember(mallory)) && (await codeOf()) !== renewed.body.invite_code, removed);
  check("old codes find nothing", (await askAgain()).status === 404 && (await act(mallory, "POST", "/join", { invite_code: renewed.body.invite_code })).status === 404);
  const gone = await collects(mallory);
  check("a removed member sees none of it", gone.length === 0, gone);

  const judy = await signUp("judy");
  const open = await act(alice, "POST", "", { name: `E2E open ${run}`, privacy: "public", join_mode: "invite_code" });
  const openJoin = await act(judy, "POST", "/join", { invite_code: open.body.invite_code });
  check("by code, at once still works", openJoin.status === 200 && !openJoin.body.pending && (await isMember(judy, open.body.id)), openJoin);
  await act(alice, "DELETE", `/${open.body.id}/members`, { user_id: judy.id });
  const back = await act(judy, "POST", "/join", { invite_code: await codeOf(open.body.id) });
  check("but a removed member has to ask", back.body.pending === true && !(await isMember(judy, open.body.id)), back);
  const plain = await act(alice, "POST", "", { name: `E2E plain ${run}` });
  check("a new group asks the owner by default", (await db(`groups?select=join_mode&id=eq.${plain.body.id}`)).body[0]?.join_mode === "approval", plain);

  // ---- sign-up without school and region; an older client still sends them ----------------------------
  const olga = await signUp("olga", { data: { username: `e2e_olga_${run}`, school: `Old-${run}`, region: `Oldregion-${run}` } });
  const [stored0] = (await db(`profiles?select=school,region&id=eq.${olga.id}`)).body;
  const account = await http(`${SUPABASE_URL}/auth/v1/user`, { token: olga.token, headers: { apikey: ANON_KEY } });
  check("an older client can still sign up", stored0.school === `Old-${run}` && stored0.region === `Oldregion-${run}`, stored0);
  check("the account itself keeps no copy", account.status === 200 && account.body.user_metadata?.username === olga.username && !JSON.stringify(account.body).includes(`Old-${run}`) && !JSON.stringify(account.body).includes("Oldregion"), account);

  // ---- anti-cheat --------------------------------------------------------------------------
  const resent = await submit(alice, first.body.attempt_id, { score: QUESTIONS });
  check(
    "sending the same attempt again returns the saved result",
    resent.status === 200 && resent.body.already === true && resent.body.xp_earned === result.body.xp_earned && resent.body.coins_earned === result.body.coins_earned,
    resent
  );
  const afterResend = await profile(alice);
  check("and changes nothing", JSON.stringify(afterResend) === JSON.stringify(after), afterResend);
  // ---- server stopped halfway --------------------------------------------------------------------
  const patch = (path, body) => db(path, { method: "PATCH", body });
  await patch(`test_attempts?id=eq.${first.body.attempt_id}`, { session_id: null });
  check("a stored result is found even without the link", (await submit(alice, first.body.attempt_id)).body.already === true);
  const ivan = await signUp("ivan");
  const cut = await start(ivan);
  await patch(`test_attempts?id=eq.${cut.body.attempt_id}`, { started_at: new Date(Date.now() - 20 * 60_000).toISOString(), consumed_at: new Date().toISOString() });
  check("a result being processed answers 503, so clients keep it", (await submit(ivan, cut.body.attempt_id)).status === 503);
  await patch(`test_attempts?id=eq.${cut.body.attempt_id}`, { consumed_at: new Date(Date.now() - 5 * 60_000).toISOString() });
  const rescued = await submit(ivan, cut.body.attempt_id);
  check("an abandoned attempt can be sent again", rescued.status === 200 && rescued.body.xp_earned > 0, rescued);
  const [stored] = (await db(`test_sessions?attempt_id=eq.${cut.body.attempt_id}&select=id,integrity`)).body;
  check("the session is marked as fully applied", stored?.integrity?.applied === true, stored);
  await patch(`test_sessions?id=eq.${stored.id}`, { integrity: { ...stored.integrity, applied: false }, xp_earned: 0 });
  await db(`xp_events?session_id=eq.${stored.id}`, { method: "DELETE" });
  const finished = await submit(ivan, cut.body.attempt_id);
  check("a result stored without XP gets its XP on retry", finished.status === 200 && finished.body.xp_earned > 0, finished);
  check("and only once", (await submit(ivan, cut.body.attempt_id)).body.new_total_xp === finished.body.new_total_xp);

  const repeat = await start(alice);
  await backdate(repeat.body.attempt_id, 20 * 60);
  const [raceA, raceB] = await Promise.all([submit(alice, repeat.body.attempt_id), submit(alice, repeat.body.attempt_id)]);
  check("parallel double submit counts once", [raceA, raceB].filter((r) => r.status === 200 && !r.body.already).length === 1 && (await profile(alice)).tests_completed === 2, [raceA, raceB]);
  const repeated = raceA.body.already ? raceB : raceA;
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
  const beta = await api("/api/sessions", { method: "POST", token: mallory.token, body: { score: 20, total_questions: 22, time_spent_seconds: 1500, session_hash: "x".repeat(64) } });
  check("old extension without an attempt gets no XP and is asked to update", beta.status === 426, beta);
  const cheated = await profile(mallory);
  check("cheater has no XP or coins", cheated.total_xp === 0 && cheated.coin_balance === 0, cheated);
  const boardAfter = await api("/api/leaderboard?limit=100");
  check("cheater is not on the leaderboard", !boardAfter.body.rows.some((r) => r.username === mallory.username));

  // ---- many tests opened at once ----------------------------------------------------------------
  const trent = await signUp("trent");
  const opened = [];
  for (let i = 0; i < 6; i++) opened.push((await start(trent, `https://zno.osvita.ua/mathematics/${900 + i}/`)).body.attempt_id);
  for (const id of opened) await backdate(id, 20 * 60);
  const parallel = await Promise.all(opened.map((id) => submit(trent, id)));
  const counted = parallel.filter((r) => r.body.xp_earned > 0).length;
  check("six tests in the same 20 minutes do not all count", parallel.every((r) => r.status === 200) && counted >= 1 && counted <= 3, parallel.map((r) => r.body));
  check("and nobody is punished for it", parallel.every((r) => r.body.integrity.sanction_until === null));

  // ---- one student cannot change a test for others ------------------------------------------------
  const spam = await api("/api/attempts/start", { method: "POST", token: mallory.token, body: { test_url: "https://zno.osvita.ua/mathematics/950/", question_count: 5, title: "SPAM", browser: "chrome" } });
  const registry = await db("tests?key=eq.mathematics/950&select=title,question_count");
  check("a client cannot name a test or set its question count", spam.status === 200 && registry.body[0]?.title === null && registry.body[0]?.question_count === null, registry.body);
  const fair = await start(trent, "https://zno.osvita.ua/mathematics/950/");
  await backdate(fair.body.attempt_id, 60 * 60);
  const fairResult = await submit(trent, fair.body.attempt_id);
  check("the next student gets the full score", fairResult.status === 200, fairResult);

  // ---- account without a chosen name ----------------------------------------------------------------
  const google = await signUp("google", { data: {}, accept: false });
  const auto = (await db(`profiles?id=eq.${google.id}&select=username,display_name`)).body[0];
  check("the e-mail name stays private", /^user_[0-9a-f]{8}$/.test(auto.username) && auto.display_name === auto.username, auto);
  check("a taken name is refused", (await consent(google, alice.username.toUpperCase())).status === 409);
  const chosen = await consent(google, google.username);
  check("a name can be chosen once", chosen.status === 200 && (await db(`profiles?id=eq.${google.id}&select=username`)).body[0].username === google.username, chosen);
  await consent(google, `e2e_other_${run}`);
  check("and not changed later", (await db(`profiles?id=eq.${google.id}&select=username`)).body[0].username === google.username);
  check("bad leaderboard query is a 400", (await api("/api/leaderboard?limit=9999")).status === 400);

  // ---- direct database access with a user token ----------------------------------------------
  const direct = (path, options) =>
    http(`${SUPABASE_URL}/rest/v1/${path}`, { ...options, token: mallory.token, headers: { apikey: ANON_KEY, prefer: "return=representation" } });
  const denied = (r) => r.status === 401 || r.status === 403 || r.status === 404;
  check("cannot write own XP", denied(await direct(`profiles?id=eq.${mallory.id}`, { method: "PATCH", body: { total_xp: 99999 } })));
  check("cannot insert a session", denied(await direct("test_sessions", { method: "POST", body: { user_id: mallory.id, score: 1, total_questions: 1 } })));
  check("cannot call award_xp", denied(await direct("rpc/award_xp", { method: "POST", body: { p_user_id: mallory.id, p_amount: 500, p_reason: "test_complete" } })));
  const spied = await direct(`test_attempts?user_id=eq.${alice.id}`);
  check("cannot read invite codes or contacts", denied(await direct("groups?select=invite_code")) && denied(await direct("profiles?select=telegram_handle")));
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
