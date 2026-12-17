// Run from a trusted administrator machine with firebase-tools 16.0.0.
const lib = process.env.FIREBASE_TOOLS_LIB;
const project = "inventory-management-59738";
const mode = process.argv[2] || "plan";
const assert = require("node:assert/strict");
async function main() {
  const auth = require(lib + "/auth");
  const { requireAuth } = require(lib + "/requireAuth");
  assert(["plan", "backup", "apply", "rollback", "verify"].includes(mode));
  assert(!process.env.FIREBASE_TOKEN);
  const options = { project };
  auth.setActiveAccount(options, auth.getProjectDefaultAccount(process.cwd()));
  assert(await requireAuth(options, true));
  const client = new (require(lib + "/apiv2").Client)({
    urlPrefix: "https://firestore.googleapis.com",
  });
  return migrate(mode, client, async (uid) => {
    const result = await new (require(lib + "/apiv2").Client)({
      urlPrefix: "https://identitytoolkit.googleapis.com",
    }).post("/v1/projects/" + project + "/accounts:lookup", { localId: [uid] });
    return !!result.body.users?.some((u) => u.localId === uid);
  });
}
module.exports = { migrate };
async function migrate(mode, client, exists) {
  const root = "projects/" + project + "/databases/(default)/documents";
  const list = async (collection) => {
    const result = (
      await client.get("/v1/" + root + "/" + collection + "?pageSize=500")
    ).body;
    assert(!result.nextPageToken);
    return new Map(
      (result.documents || []).map((d) => [d.name.split("/").pop(), d]),
    );
  };
  const source = await list("inventory"),
    backup = await list("pantryBackups"),
    markers = await list("pantryMigration");
  const writes = [];
  const create = (name, fields) =>
    writes.push({
      update: { name, fields },
      currentDocument: { exists: false },
    });
  const remove = (d) =>
    writes.push({
      delete: d.name,
      currentDocument: { updateTime: d.updateTime },
    });
  let verified = 0,
    quarantined = 0;
  const { normalize } = await import("../inventory.mjs");
  for (const [id, d] of source) {
    const uid = d.fields.userId?.stringValue;
    const quantity = d.fields.quantity;
    assert(/^[a-zA-Z0-9_-]{1,128}$/.test(uid || ""));
    assert(normalize(id) === id);
    assert(
      Number(quantity.integerValue) > 0 &&
        Number(quantity.integerValue) <= 999999,
    );

    const fields = {
      ...d.fields,
      sourceVersion: { timestampValue: d.updateTime },
    };
    if (backup.has(id))
      assert(
        require("node:util").isDeepStrictEqual(backup.get(id).fields, fields),
      );
    else if (mode === "backup") create(root + "/pantryBackups/" + id, fields);
    else assert(mode === "plan");
    if (!markers.has(id) && !(await exists(uid))) {
      quarantined++;
      continue;
    }
    const collection = "users/" + uid + "/inventory";
    const dest = (await list(collection)).get(id);
    const marker = markers.get(id);
    if (mode === "apply" && !marker) {
      assert(!dest);
      create(root + "/" + collection + "/" + id, { quantity });
      create(root + "/pantryMigration/" + id, fields);
    }
    if (mode === "verify" || (mode === "rollback" && marker)) {
      assert(
        marker &&
          dest &&
          dest.updateTime === marker.updateTime &&
          dest.fields.quantity.integerValue === quantity.integerValue,
      );
      verified++;
      if (mode === "rollback") {
        remove(dest);
        remove(marker);
      }
    }
  }
  assert(writes.length <= 500);
  if (writes.length) await client.post("/v1/" + root + ":commit", { writes });
  console.log({
    mode,
    source: source.size,
    previousBackups: backup.size,
    previousMarkers: markers.size,
    writes: writes.length,
    verified,
    quarantined,
  });
}
if (require.main === module)
  main().catch((e) => {
    console.error(
      "Migration stopped",
      e.status || e.code || e.name,
      e.stack?.match(/migrate.cjs:\d+/)?.[0],
    );
    process.exitCode = 1;
  });
