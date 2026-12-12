/* Hosting instructions for the website (.zip) export. One source for both places they appear:
   the "How to host it" window in Setup, and HOW-TO-HOST.html inside the zip.
   Plain HTML with no scripts, so it also reads fine in a file preview (like the iPad Files app). */
(function () {
  "use strict";

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const FILES = [
    ["index.html", "the app itself (your branding and pop-up text are built in)"],
    ["manifest.webmanifest", "lets phones and iPads add it to the home screen like an app"],
    ["icon-180.png, icon-512.png", "home screen icons"],
    ["HOW-TO-HOST.html", "these instructions (safe to upload too, or leave it out)"],
  ];

  // Instruction body. opts: { name: agency name, zip: zip file name }
  function content(opts = {}) {
    const zip = esc(opts.zip || "the .zip file");
    return `
<p class="lead">Your website is a handful of plain files. There is no database and no server code,
so almost any web server can host it. Once it's online, staff open a link: on a computer, a phone, or an iPad.</p>

<h3>What's in the zip</h3>
<ul class="files">${FILES.map(([f, d]) => `<li><code>${f}</code> &ndash; ${d}</li>`).join("")}</ul>
<p>First, unzip <strong>${zip}</strong>. On Windows, right-click it and choose <em>Extract All</em>.
On a Mac or iPad, open it (tap it in the Files app) and it unzips into a folder.</p>

<div class="warn">
  <strong>Before you choose:</strong> anyone with the link can see the site, and free GitHub Pages sites are public
  and can show up in search results. If your pop-up text has anything you wouldn't post publicly (internal phone
  numbers, door codes, passwords, radio channel plans), host it on your agency's internal server (option A) instead.
</div>

<h3>Option A: your agency's own web server</h3>
<p>Give the unzipped files to your IT team, or do this yourself if you manage the server:</p>
<ol>
  <li>Make a folder on the web server, for example <code>ecc-cards</code>.</li>
  <li>Copy <strong>all</strong> the files from the zip into that folder (the files, not the zip itself).</li>
  <li>Open the folder's address in a browser, for example <code>https://intranet.youragency.gov/ecc-cards/</code>.
    The cards should appear. Share that link with staff.</li>
</ol>
<p class="small">Notes for IT: any static web server works (IIS, Apache, nginx, a NAS, an intranet portal that serves
plain files). HTTPS is recommended. On IIS, add a MIME type for <code>.webmanifest</code>
(<code>application/manifest+json</code>) or the home-screen icon won't load; the app works either way.
SharePoint, Teams, and OneDrive usually <em>download</em> HTML files instead of showing them, so they generally won't work as hosts.</p>

<h3>Option B: free GitHub Pages (about 10 minutes)</h3>
<p><strong>Easiest:</strong> in Setup, on <strong>Save &amp; share</strong>, choose <strong>Publish to GitHub Pages</strong>.
You paste in a GitHub access token and it does steps 2&ndash;5 below for you. To do it by hand instead:</p>
<ol>
  <li><strong>Create a free account</strong> at <code>github.com/signup</code>. Your username becomes part of the
    address, so pick something like your agency's name: <code>lakeside911.github.io</code>.</li>
  <li><strong>Create a repository</strong> (a folder for the site): click <strong>+</strong> (top right) &rarr;
    <strong>New repository</strong>. Name it, for example <code>ecc-cards</code>. Choose <strong>Public</strong>
    (free accounts need this for Pages). Click <strong>Create repository</strong>.</li>
  <li><strong>Upload the files:</strong> on the new repository's page, click <strong>uploading an existing file</strong>
    (or <strong>Add file &rarr; Upload files</strong>). Drag in all the files from the unzipped folder, or click
    <em>choose your files</em> and select them all. Click <strong>Commit changes</strong>.</li>
  <li><strong>Turn on the website:</strong> go to <strong>Settings &rarr; Pages</strong>. Under <em>Build and deployment</em>,
    set Source to <strong>Deploy from a branch</strong>, Branch to <strong>main</strong> and <strong>/ (root)</strong>,
    then click <strong>Save</strong>.</li>
  <li><strong>Wait a minute or two</strong>, then refresh the Pages settings page. It shows your address, for example
    <code>https://lakeside911.github.io/ecc-cards/</code>. Open it to check, then share it with staff.</li>
</ol>

<h3>Option C: other free drag-and-drop hosts</h3>
<p>These take the zip (or the unzipped folder) in a browser, with no software to install. Free plans and limits change,
so check each site's current terms. The same privacy warning applies: these sites are public.</p>
<ul>
  <li><strong>Netlify Drop</strong> (<code>app.netlify.com/drop</code>): drag the unzipped folder onto the page and it's live
    in seconds. Sign up for a free account to <em>claim</em> the site, or it's deleted after a short time.
    To update it later, drag the new folder onto the site's <em>Deploys</em> page.</li>
  <li><strong>Cloudflare Pages</strong> (<code>dash.cloudflare.com</code>): with a free account, go to
    <em>Workers &amp; Pages &rarr; Create &rarr; Pages &rarr; Drag and drop your files</em>, name the project, and drop the zip.
    The address is <code>your-project.pages.dev</code>. Upload a new zip there to update it.</li>
</ul>

<h3>Updating the site later</h3>
<ol>
  <li>Open your <strong>editable file</strong>, choose <strong>Setup</strong>, and make your changes.</li>
  <li>On <strong>Save &amp; share</strong>, save the editable file again, then download a new website zip.</li>
  <li>Upload the new files to the same place, replacing the old ones. On GitHub, use <strong>Add file &rarr; Upload files</strong>
    again; files with the same names are replaced. Changes show up within a few minutes (staff may need to refresh).</li>
</ol>

<h3>For staff on iPads and phones</h3>
<p>Open the link in Safari (or Chrome on Android), then tap <strong>Share &rarr; Add to Home Screen</strong>.
It opens full screen like an app. Cards staff write themselves are saved on their own device.</p>`;
  }

  // A complete, standalone page (HOW-TO-HOST.html in the zip)
  function page(opts = {}) {
    const title = `${opts.name ? `${esc(opts.name)}: ` : ""}How to host your ECC Discussion Cards website`;
    const brand = /^#[0-9a-f]{6}$/i.test(opts.color || "") ? opts.color : "#000066";
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { margin: 0; background: #f3f3f7; color: #1d1d29; font: 17px/1.55 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
  header { border-left: 6px solid ${brand}; padding: .25rem 0 .25rem 1rem; margin-bottom: 1.5rem; }
  h1 { margin: 0; font-size: 1.7rem; line-height: 1.2; color: ${brand}; }
  header p { margin: .3rem 0 0; color: #555; }
  h3 { margin: 2rem 0 .5rem; font-size: 1.2rem; color: ${brand}; }
  ol, ul { padding-left: 1.4rem; } li { margin: .4rem 0; }
  code { background: #e6e6ef; padding: .05em .35em; border-radius: 5px; font-size: .92em; word-break: break-word; }
  .lead { font-size: 1.08rem; }
  .warn { background: #fff4dc; border: 1px solid #f0c96a; border-radius: 12px; padding: .8rem 1rem; margin: 1.25rem 0; }
  .small { font-size: .92rem; color: #4a4a5a; }
  .files { list-style: none; padding: 0; } .files li { margin: .25rem 0; }
</style>
</head>
<body>
<main>
<header>
  <h1>How to host your ECC Discussion Cards website</h1>
  <p>${opts.name ? `Prepared for ${esc(opts.name)}` : "ECC Discussion Cards"}</p>
</header>
${content(opts)}
</main>
</body>
</html>
`;
  }

  const api = { content, page };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.Hosting = api;
})();
