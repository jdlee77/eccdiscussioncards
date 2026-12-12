/* Hosting instructions: the agency's own web server, or free GitHub Pages. One source for every place
   they appear: the "How to host the website" window in Setup, HOW-TO-HOST.html inside the website zip,
   and HOW-TO-HOST.html in the repository (written by build.js).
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
    const zip = esc(opts.zip || "the website .zip file");
    return `
<p class="lead">Staff use the cards from a web link, on a computer, phone, or iPad. (iPads and phones can't run the app
from a downloaded file.) There are two ways to put it online. Pick the one that fits your agency.</p>

<table class="choose">
  <thead><tr><th></th><th>A. Your agency's web server</th><th>B. Free GitHub Pages</th></tr></thead>
  <tbody>
    <tr><th>Who sees it</th><td>Can stay on your internal network</td><td><strong>Public</strong>: anyone with the link</td></tr>
    <tr><th>Who does it</th><td>Your IT team (or whoever runs the server)</td><td>You, in a web browser</td></tr>
    <tr><th>Time</th><td>About 15 minutes for IT</td><td>About 10 minutes</td></tr>
    <tr><th>Cost</th><td>Uses a server you already have</td><td>Free</td></tr>
    <tr><th>Address</th><td><code>https://intranet.youragency.gov/ecc-cards/</code></td><td><code>https://your-name.github.io/ecc-cards/</code></td></tr>
  </tbody>
</table>

<div class="warn">
  <strong>Check your pop-up text first.</strong> A GitHub Pages site is public and can show up in search results.
  If your pop-up text includes anything you wouldn't post publicly (internal phone numbers, door codes, passwords,
  radio channel plans, staffing details), use option A and keep the site on your internal network.
</div>

<h3>Option A: your agency's own web server</h3>
<p><strong>1. Get the files.</strong> In Setup, on <strong>Save &amp; share</strong>, click <strong>Download website (.zip)</strong>.
Unzip <strong>${zip}</strong>: on Windows, right-click it and choose <em>Extract All</em>; on a Mac, double-click it.
You'll have these files:</p>
<ul class="files">${FILES.map(([f, d]) => `<li><code>${f}</code> &ndash; ${d}</li>`).join("")}</ul>
<p><strong>2. Send them to IT</strong> with this page, or follow the steps below if you manage the server yourself.</p>

<h4>For IT</h4>
<ol>
  <li>The site is static: plain HTML, a JSON manifest, and two PNG icons. No database, server code, or build step.
    It runs on any web server that serves files: IIS, Apache, nginx, a NAS, or an intranet portal that serves plain files.</li>
  <li>Make a folder for it, for example <code>ecc-cards</code> (on IIS, under <code>C:\\inetpub\\wwwroot\\</code>,
    or as its own site or virtual directory). Copy <strong>all</strong> the files into it, keeping their names.
    <code>index.html</code> must be the default document (it is by default on IIS, Apache, and nginx).</li>
  <li>Serve it over <strong>HTTPS</strong> if you can. It works over HTTP, but some browsers limit
    <em>Add to Home Screen</em> on plain HTTP.</li>
  <li><strong>MIME type:</strong> make sure <code>.webmanifest</code> is served as <code>application/manifest+json</code>.
    Older IIS and nginx versions don't know this extension: IIS returns 404 for it (add it under the site's
    <em>MIME Types</em>), nginx serves it as a download (add it to <code>mime.types</code>). The cards work either way;
    only the home-screen icon is affected.</li>
  <li><strong>Network access:</strong> the app needs nothing from the internet. If staff have internet access it loads the
    Libre Franklin font from Google Fonts; without it, it uses the system font. It sends no data anywhere.</li>
  <li>Open the address in a browser. The cards should appear with your agency name and logo. Send staff the link.</li>
</ol>
<p class="small">SharePoint, Teams, and OneDrive usually <em>download</em> HTML files instead of showing them, so they
generally won't work as a host unless your administrators allow it.</p>

<h3>Option B: free GitHub Pages</h3>
<p>GitHub is a free service for hosting code and websites. You need a free account; your username becomes part of
the address, so pick something like your agency's name (for example <code>lakeside911</code>).</p>

<h4>The easy way: Publish to GitHub Pages</h4>
<ol>
  <li><strong>Create a free account</strong> at <code>github.com/signup</code> (skip if you have one) and confirm your email address.</li>
  <li>Open your <strong>editable file</strong>, choose <strong>Setup</strong>, go to <strong>Save &amp; share</strong>,
    and click <strong>Publish to GitHub Pages</strong>.</li>
  <li>Click <strong>Open GitHub's token page</strong>. GitHub opens a <em>New personal access token</em> page with the
    <strong>repo</strong> box already ticked. Set <strong>Expiration</strong> to <strong>7 days</strong>, scroll to the
    bottom, and click <strong>Generate token</strong>.</li>
  <li>Copy the token (it starts with <code>ghp_</code>; GitHub shows it only once) and paste it into the
    <em>Access token</em> box.</li>
  <li>Check the <strong>site name</strong> (it becomes the end of the address), tick the box confirming the site is public,
    and click <strong>Publish</strong>.</li>
  <li>Wait for the checklist to finish (usually 1&ndash;2 minutes). Click <strong>Copy link</strong> and send it to staff.</li>
  <li><strong>Optional, recommended:</strong> delete the token when you're done. On GitHub, click your picture (top right)
    &rarr; <strong>Settings</strong> &rarr; <strong>Developer settings</strong> &rarr; <strong>Personal access tokens</strong>
    &rarr; <strong>Tokens (classic)</strong> &rarr; <strong>Delete</strong>. It also expires on its own after 7 days.</li>
</ol>
<p class="small">The token works like a password for your GitHub account. The app sends it only to GitHub, uses it once,
and doesn't save it. If your agency's network blocks GitHub, publish from another network or use the manual steps.</p>

<h4>By hand, without a token</h4>
<ol>
  <li><strong>Get the files:</strong> click <strong>Download website (.zip)</strong> and unzip <strong>${zip}</strong>
    (on Windows: right-click &rarr; <em>Extract All</em>; on a Mac or iPad: open it).</li>
  <li><strong>Create a repository</strong> (a folder for the site): on GitHub, click <strong>+</strong> (top right) &rarr;
    <strong>New repository</strong>. Name it, for example <code>ecc-cards</code>. Choose <strong>Public</strong>
    (free accounts need this for Pages). Click <strong>Create repository</strong>.</li>
  <li><strong>Upload the files:</strong> on the new repository's page, click <strong>uploading an existing file</strong>.
    Drag in all the files from the unzipped folder (the files, not the folder or the zip), or click
    <em>choose your files</em> and select them all. Click <strong>Commit changes</strong>.</li>
  <li><strong>Turn on the website:</strong> go to <strong>Settings &rarr; Pages</strong>. Under <em>Build and deployment</em>,
    set Source to <strong>Deploy from a branch</strong>, Branch to <strong>main</strong> and <strong>/ (root)</strong>,
    then click <strong>Save</strong>.</li>
  <li><strong>Wait a minute or two</strong> and refresh the Pages settings page. It shows your address, for example
    <code>https://lakeside911.github.io/ecc-cards/</code>. Open it to check, then send it to staff.</li>
</ol>
<p class="small">GitHub Pages limits: a site can be up to 1 GB (this one is under 1 MB) with about 100 GB of traffic a month,
far more than a discussion-card site uses.</p>

<h3>Updating the site later</h3>
<ol>
  <li>Open your <strong>editable file</strong>, choose <strong>Setup</strong>, make your changes, and save the editable file again.</li>
  <li>Then put the new version online the same way as before:
    <ul>
      <li><strong>Agency server:</strong> download a new website zip and have IT replace the old files with the new ones.</li>
      <li><strong>GitHub, easy way:</strong> click <strong>Publish to GitHub Pages</strong> again with the same site name
        (create a new token if the old one has expired or was deleted).</li>
      <li><strong>GitHub, by hand:</strong> download a new zip, then in your repository use <strong>Add file &rarr; Upload files</strong>;
        files with the same names are replaced.</li>
    </ul></li>
  <li>Changes show up within a few minutes. Staff may need to refresh the page.</li>
</ol>

<h3>For staff on iPads and phones</h3>
<p>Open the link in Safari (iPad, iPhone) or Chrome (Android), then tap <strong>Share &rarr; Add to Home Screen</strong>
(on Android: the &vellip; menu &rarr; <strong>Add to Home screen</strong>). It opens full screen like an app, with your
agency's icon. Cards staff write themselves are saved on their own device.</p>

<h3>If something doesn't look right</h3>
<ul>
  <li><strong>GitHub shows a 404 page:</strong> the site is still being set up. Wait two minutes and refresh.</li>
  <li><strong>The page shows code or plain text, with no card pictures:</strong> it's being opened as a file (for example
    in the iPad Files app), not from the web link. Open the link in a browser instead.</li>
  <li><strong>Staff see an old version:</strong> refresh the page. On an iPad home-screen app, close it and open it again.</li>
  <li><strong>The home-screen icon is blank:</strong> the server isn't serving <code>.webmanifest</code> files (see the MIME type note for IT).</li>
</ul>`;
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
  h4 { margin: 1.4rem 0 .3rem; font-size: 1.05rem; }
  .choose { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: .95rem; background: #fff; border-radius: 12px; overflow: hidden; }
  .choose th, .choose td { padding: .55rem .7rem; text-align: left; vertical-align: top; border-bottom: 1px solid #e6e6ee; }
  .choose thead th { background: ${brand}; color: #fff; }
  .choose tbody th { color: #555; font-weight: 600; white-space: nowrap; }
  @media (max-width: 560px) { .choose { font-size: .85rem; } .choose th, .choose td { padding: .45rem; } }
  @media print { body { background: #fff; } .warn { border-color: #999; } }
</style>
</head>
<body>
<main>
<header>
  <h1>How to host your ECC Discussion Cards website</h1>
  <p>${opts.name ? `Prepared for ${esc(opts.name)}` : "For agencies setting up the ECC Discussion Cards app"}</p>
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
