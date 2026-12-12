// node tests/ghpublish.test.js : publish flow against a fake GitHub API
const assert = require("assert");
const GH = require("../js/ghpublish.js");
const { fakeGitHub } = require("./fake-github.js");

const enc = new TextEncoder();
const files = [
  { path: "index.html", bytes: enc.encode("<!DOCTYPE html><title>Lakeside · ünï</title>") },
  { path: "icon-180.png", bytes: new Uint8Array([137, 80, 78, 71, 0, 255]) },
];
const fast = { pollMs: 1, maxWaitMs: 200 };

(async () => {
  // new repository: created, files uploaded in one commit, Pages turned on, waits for build
  let gh = fakeGitHub();
  const steps = [];
  const res = await GH.publish({ token: "ghp_good", repo: "lakeside-ecc-cards", files, fetch: gh.fetch, onStep: (s, st) => steps.push(`${s}:${st}`), ...fast });
  assert.deepStrictEqual(res, { url: "https://lakeside911.github.io/lakeside-ecc-cards/", owner: "lakeside911", repo: "lakeside-ecc-cards", created: true, built: true });
  const r = gh.repos["lakeside-ecc-cards"];
  assert.strictEqual(r.private, false);
  assert.strictEqual(r.files["index.html"].toString("utf8"), "<!DOCTYPE html><title>Lakeside · ünï</title>");
  assert.deepStrictEqual([...r.files["icon-180.png"]], [137, 80, 78, 71, 0, 255]);
  assert.ok(r.files["README.md"], "keeps the README");
  assert.deepStrictEqual(r.pages.source, { branch: "main", path: "/" });
  assert.deepStrictEqual(steps, ["auth:active", "auth:done", "repo:active", "repo:done", "upload:active", "upload:done", "pages:active", "pages:done", "live:active", "live:done"]);

  // publish again: same repo updated, not re-created; Pages left alone
  const again = await GH.publish({ token: "ghp_good", repo: "lakeside-ecc-cards", files: [{ path: "index.html", bytes: enc.encode("v2") }], fetch: gh.fetch, ...fast });
  assert.strictEqual(again.created, false);
  assert.strictEqual(r.files["index.html"].toString(), "v2");
  assert.ok(r.files["icon-180.png"], "other files kept");
  assert.strictEqual(gh.calls.filter((c) => c === "POST /user/repos").length, 1);
  assert.strictEqual(gh.calls.filter((c) => c === "POST /repos/lakeside911/lakeside-ecc-cards/pages").length, 1, "Pages turned on only once");

  // check(): reports existing repos
  assert.deepStrictEqual(await GH.check({ token: "ghp_good", repo: "lakeside-ecc-cards", fetch: gh.fetch }), { login: "lakeside911", exists: true, isPrivate: false });
  assert.deepStrictEqual(await GH.check({ token: "ghp_good", repo: "new-one", fetch: gh.fetch }), { login: "lakeside911", exists: false, isPrivate: false });

  // errors come back as plain-language messages
  const fails = async (p, re) => { try { await p; assert.fail("should fail"); } catch (e) { assert.match(e.friendly, re); } };
  await fails(GH.check({ token: "ghp_bad", repo: "x", fetch: gh.fetch }), /didn't accept that token/);
  await fails(GH.check({ token: "ghp_good", repo: "bad name!", fetch: gh.fetch }), /letters, numbers/);
  await fails(GH.check({ token: "ghp_good", repo: "x", fetch: fakeGitHub({ scopes: "read:user" }).fetch }), /can't create repositories/);
  assert.ok(await GH.check({ token: "ghp_good", repo: "x", fetch: fakeGitHub({ scopes: null }).fetch }), "fine-grained tokens (no scope header) pass");
  gh = fakeGitHub({ existing: { secret: { private: true, default_branch: "main" } } });
  await fails(GH.publish({ token: "ghp_good", repo: "secret", files, fetch: gh.fetch, ...fast }), /private repository/);
  gh = fakeGitHub({ pagesPost: 403 });
  const errSteps = [];
  await fails(GH.publish({ token: "ghp_good", repo: "site", files, fetch: gh.fetch, onStep: (s, st) => errSteps.push(`${s}:${st}`), ...fast }), /Settings → Pages/);
  assert.strictEqual(errSteps.at(-1), "pages:error");
  assert.ok(gh.repos.site.files["index.html"], "files still uploaded when Pages can't be turned on");
  await fails(GH.publish({ token: "ghp_good", repo: "x", files, fetch: async () => { throw new TypeError("Failed to fetch"); }, ...fast }), /Couldn't reach GitHub/);

  // build still running when the wait ends
  gh = fakeGitHub({ buildAfter: 1e9 });
  const slow = await GH.publish({ token: "ghp_good", repo: "slow", files, fetch: gh.fetch, pollMs: 1, maxWaitMs: 30 });
  assert.strictEqual(slow.built, false);

  console.log("all ghpublish tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
