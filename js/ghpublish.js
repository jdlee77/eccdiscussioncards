/* Publishes the staff website to GitHub Pages straight from the browser, using a
   personal access token the user pastes in. No server of ours is involved: every call
   goes from this page to api.github.com. The token is never stored.

   GHPublish.check({ token, repo })           -> { login, exists, isPrivate }
   GHPublish.publish({ token, repo, files, onStep, description })
       files: [{ path, bytes: Uint8Array }]
       onStep(step, state, detail): step is auth | repo | upload | pages | live,
                                    state is active | done | error
       -> { url, owner, repo, created, built } */
(function () {
  "use strict";

  const API = "https://api.github.com";
  const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function b64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // Friendly text for what went wrong
  function explain(e) {
    if (e.friendly) return e.friendly;
    if (e.status === 401) return "GitHub didn't accept that token. Check that you copied all of it and that it hasn't expired.";
    if (e.status === 403 && /rate limit/i.test(e.message)) return "GitHub is limiting requests right now. Wait a few minutes and try again.";
    if (e.status === 403 || e.status === 404) return "The token doesn't have permission for this. Create a new token with the \"repo\" box ticked (see step 1).";
    if (e.status === 422) return `GitHub said: ${e.message}`;
    if (e.name === "TypeError") return "Couldn't reach GitHub. Check your internet connection. Some agency networks block GitHub; try another network.";
    return e.message || "Something went wrong talking to GitHub.";
  }

  function client(token, fetchFn = fetch) {
    return async function api(method, path, body) {
      const r = await fetchFn(API + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      let data = null;
      if (r.status !== 204) { try { data = await r.json(); } catch { data = null; } }
      if (!r.ok) {
        const e = new Error((data && data.message) || `GitHub error ${r.status}`);
        e.status = r.status;
        e.data = data;
        throw e;
      }
      return { data, scopes: r.headers.get("x-oauth-scopes") };
    };
  }

  async function whoami(api) {
    const { data, scopes } = await api("GET", "/user");
    // Classic tokens list their scopes; fine-grained tokens don't (null).
    if (scopes != null && !/(^|,\s*)(repo|public_repo)(\s*,|$)/.test(scopes)) {
      const e = new Error("missing scope");
      e.friendly = "This token can't create repositories. Create a new token with the \"repo\" box ticked (see step 1).";
      throw e;
    }
    return data.login;
  }

  async function getRepo(api, owner, repo) {
    try { return (await api("GET", `/repos/${owner}/${repo}`)).data; }
    catch (e) { if (e.status === 404) return null; throw e; }
  }

  async function check({ token, repo, fetch: f }) {
    if (!REPO_RE.test(repo || "")) throw Object.assign(new Error("bad name"), { friendly: "Use only letters, numbers, dashes, dots, and underscores for the site name." });
    const api = client(token, f);
    try {
      const login = await whoami(api);
      const r = await getRepo(api, login, repo);
      return { login, exists: !!r, isPrivate: !!(r && r.private) };
    } catch (e) { e.friendly = explain(e); throw e; }
  }

  async function publish({ token, repo, files, onStep = () => {}, description = "ECC Discussion Cards", message = "Publish ECC Discussion Cards", fetch: f, pollMs = 4000, maxWaitMs = 180000 }) {
    const api = client(token, f);
    let step = "auth";
    try {
      onStep("auth", "active");
      const owner = await whoami(api);
      onStep("auth", "done", owner);

      step = "repo";
      onStep("repo", "active");
      let info = await getRepo(api, owner, repo);
      const created = !info;
      if (!info) {
        info = (await api("POST", "/user/repos", {
          name: repo, description, private: false, auto_init: true,
          has_issues: false, has_projects: false, has_wiki: false,
        })).data;
      }
      if (info.private) throw Object.assign(new Error("private"), { friendly: `"${repo}" is a private repository. Free GitHub Pages needs a public one: pick a different site name.` });
      const branch = info.default_branch || "main";
      onStep("repo", "done", `${owner}/${repo}`);

      step = "upload";
      onStep("upload", "active");
      // A brand-new repository can take a moment before its first commit is readable.
      let ref;
      for (let i = 0; ; i++) {
        try { ref = (await api("GET", `/repos/${owner}/${repo}/git/ref/heads/${branch}`)).data; break; }
        catch (e) { if (i >= 6 || (e.status !== 404 && e.status !== 409)) throw e; await sleep(1500); }
      }
      const parent = ref.object.sha;
      const baseTree = (await api("GET", `/repos/${owner}/${repo}/git/commits/${parent}`)).data.tree.sha;
      const tree = [];
      for (const file of files) {
        const blob = (await api("POST", `/repos/${owner}/${repo}/git/blobs`, { content: b64(file.bytes), encoding: "base64" })).data;
        tree.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const newTree = (await api("POST", `/repos/${owner}/${repo}/git/trees`, { base_tree: baseTree, tree })).data;
      const commit = (await api("POST", `/repos/${owner}/${repo}/git/commits`, { message, tree: newTree.sha, parents: [parent] })).data;
      await api("PATCH", `/repos/${owner}/${repo}/git/refs/heads/${branch}`, { sha: commit.sha });
      onStep("upload", "done", `${files.length} files`);

      step = "pages";
      onStep("pages", "active");
      let pages = null;
      try { pages = (await api("GET", `/repos/${owner}/${repo}/pages`)).data; }
      catch (e) { if (e.status !== 404) throw e; }
      if (!pages) {
        try {
          pages = (await api("POST", `/repos/${owner}/${repo}/pages`, { source: { branch, path: "/" } })).data;
        } catch (e) {
          if (e.status !== 409) throw Object.assign(e, { friendly: `Your files are uploaded, but GitHub wouldn't turn on Pages (${e.message}). Finish by hand: on github.com open ${owner}/${repo} → Settings → Pages, choose "Deploy from a branch", ${branch}, / (root), and Save.` });
          pages = (await api("GET", `/repos/${owner}/${repo}/pages`)).data;
        }
      }
      const url = (pages && pages.html_url) || `https://${owner}.github.io/${repo}/`;
      onStep("pages", "done", url);

      step = "live";
      onStep("live", "active");
      let built = false;
      const until = Date.now() + maxWaitMs;
      while (Date.now() < until) {
        await sleep(pollMs);
        try {
          const b = (await api("GET", `/repos/${owner}/${repo}/pages/builds/latest`)).data;
          if (b && b.status === "built" && (!b.commit || b.commit === commit.sha)) { built = true; break; }
          if (b && b.status === "errored") break;
        } catch (e) { if (e.status !== 404) break; }
      }
      onStep("live", "done", built ? "live" : "building");
      return { url, owner, repo, created, built };
    } catch (e) {
      e.friendly = explain(e);
      onStep(step, "error", e.friendly);
      throw e;
    }
  }

  const api = { check, publish, explain, b64, REPO_RE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.GHPublish = api;
})();
