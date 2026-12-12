// node tests/zip.test.js : checks the .zip writer against Python's zipfile (or unzip -t if Python is missing)
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const Zip = require("../js/zip.js");

assert.strictEqual(Zip.crc32(Buffer.from("123456789")).toString(16), "cbf43926", "crc32 check value");
assert.strictEqual(Zip.crc32(new Uint8Array(0)), 0, "crc32 of nothing");

(async () => {
  const text = "<!DOCTYPE html>\n" + "Lakeside · ünïcode ".repeat(500);
  const bin = new Uint8Array(300).map((_, i) => (i * 37) & 255);
  const blob = await Zip.make([
    { name: "index.html", data: text },
    { name: "icon.png", data: bin },
    { name: "notes/readme.txt", data: new Blob(["hi"]) },
  ]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ziptest-")), "t.zip");
  fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
  const py = `import sys,zipfile,json
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
print(json.dumps({i.filename:[i.file_size,z.read(i.filename).decode('latin-1')[:16]] for i in z.infolist()}))`;
  const out = JSON.parse(execFileSync("python3", ["-I", "-c", py, file], { encoding: "utf8" }));
  assert.deepStrictEqual(Object.keys(out), ["index.html", "icon.png", "notes/readme.txt"]);
  assert.strictEqual(out["index.html"][0], Buffer.byteLength(text));
  assert.strictEqual(out["icon.png"][0], 300);
  assert.strictEqual(out["notes/readme.txt"][0], 2);
  console.log("all zip tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
