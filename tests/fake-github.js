// A small in-memory stand-in for the parts of the GitHub REST API that js/ghpublish.js uses.
// fake.handle(method, url, headers, bodyText) -> { status, body, headers }
function fakeGitHub({ token = "ghp_good", login = "lakeside911", scopes = "repo", existing = {}, pagesPost = 201, buildAfter = 1 } = {}) {
  const repos = { ...existing };         // name -> { private, default_branch, files: {}, commits: [] , pages }
  const blobs = {};
  let n = 0;
  const sha = () => (++n).toString(16).padStart(40, "0");
  const calls = [];
  function handle(method, url, headers, bodyText) {
    const path = url.replace("https://api.github.com", "");
    calls.push(`${method} ${path}`);
    const auth = headers.authorization || headers.Authorization;
    if (auth !== `Bearer ${token}`) return { status: 401, body: { message: "Bad credentials" } };
    const body = bodyText ? JSON.parse(bodyText) : null;
    const hdr = scopes == null ? {} : { "x-oauth-scopes": scopes };
    let m;
    if (method === "GET" && path === "/user") return { status: 200, body: { login }, headers: hdr };
    if (method === "POST" && path === "/user/repos") {
      if (repos[body.name]) return { status: 422, body: { message: "name already exists on this account" } };
      const first = sha();
      repos[body.name] = { name: body.name, private: !!body.private, default_branch: "main", head: first, trees: { [first]: { "README.md": "readme" } }, pages: null, builds: 0, desc: body.description };
      return { status: 201, body: { name: body.name, private: !!body.private, default_branch: "main" } };
    }
    if ((m = path.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/))) {
      const [, owner, name, rest = ""] = m;
      const r = repos[name];
      if (owner !== login || !r) return { status: 404, body: { message: "Not Found" } };
      if (method === "GET" && rest === "") return { status: 200, body: { name, private: r.private, default_branch: r.default_branch } };
      if (method === "GET" && rest === `/git/ref/heads/${r.default_branch}`) return { status: 200, body: { object: { sha: r.head } } };
      if (method === "GET" && rest.startsWith("/git/commits/")) return { status: 200, body: { tree: { sha: "t" + rest.split("/").pop() } } };
      if (method === "POST" && rest === "/git/blobs") { const s = sha(); blobs[s] = Buffer.from(body.content, "base64"); return { status: 201, body: { sha: s } }; }
      if (method === "POST" && rest === "/git/trees") {
        const base = { ...(r.trees[body.base_tree.slice(1)] || {}) };
        for (const t of body.tree) base[t.path] = blobs[t.sha];
        const s = sha(); r.trees[s] = base; return { status: 201, body: { sha: s } };
      }
      if (method === "POST" && rest === "/git/commits") { const s = sha(); r.trees[s] = r.trees[body.tree]; r.pending = s; r.message = body.message; return { status: 201, body: { sha: s } }; }
      if (method === "PATCH" && rest === `/git/refs/heads/${r.default_branch}`) { r.head = body.sha; r.files = r.trees[body.sha]; r.builds = 0; return { status: 200, body: {} }; }
      if (method === "GET" && rest === "/pages") return r.pages ? { status: 200, body: r.pages } : { status: 404, body: { message: "Not Found" } };
      if (method === "POST" && rest === "/pages") {
        if (pagesPost !== 201) return { status: pagesPost, body: { message: "Resource not accessible by personal access token" } };
        r.pages = { html_url: `https://${login}.github.io/${name}/`, source: body.source }; return { status: 201, body: r.pages };
      }
      if (method === "GET" && rest === "/pages/builds/latest") {
        if (!r.pages) return { status: 404, body: { message: "Not Found" } };
        r.builds++;
        return { status: 200, body: { status: r.builds > buildAfter ? "built" : "building", commit: r.head } };
      }
    }
    return { status: 404, body: { message: `fake: no route ${method} ${path}` } };
  }
  // fetch-compatible wrapper for Node tests
  const fetch = async (url, opts = {}) => {
    const res = handle(opts.method || "GET", url, opts.headers || {}, opts.body);
    const h = new Map(Object.entries(res.headers || {}));
    return { ok: res.status < 300, status: res.status, headers: { get: (k) => (h.has(k) ? h.get(k) : null) }, json: async () => res.body };
  };
  return { handle, fetch, repos, calls };
}
module.exports = { fakeGitHub };
