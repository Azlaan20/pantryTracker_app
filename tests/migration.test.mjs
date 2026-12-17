import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { migrate } = createRequire(import.meta.url)("../scripts/migrate.cjs");
test("backup, skip orphan, reapply, rollback and refuse modified copies", async () => {
  const root =
    "projects/inventory-management-59738/databases/(default)/documents/";
  const docs = new Map();
  for (const uid of ["owner", "orphan"]) {
    const name = root + "inventory/" + uid;
    docs.set(name, {
      name,
      fields: { userId: { stringValue: uid }, quantity: { integerValue: "3" } },
      updateTime: "v1",
    });
  }
  const client = {
    get: async (path) => ({
      body: {
        documents: [...docs.values()].filter(
          (d) =>
            d.name.slice(0, d.name.lastIndexOf("/")) ===
            path.slice(4).split("?")[0],
        ),
      },
    }),
    post: async (_, body) => {
      for (const w of body.writes) {
        if (w.update) {
          assert(!docs.has(w.update.name));
          docs.set(w.update.name, { ...w.update, updateTime: "v2" });
        } else {
          assert.equal(
            w.currentDocument.updateTime,
            docs.get(w.delete).updateTime,
          );
          docs.delete(w.delete);
        }
      }
    },
  };
  const run = (mode) => migrate(mode, client, async (uid) => uid === "owner");
  await assert.rejects(run("apply"));
  for (const mode of ["backup", "backup", "apply", "apply", "verify"])
    await run(mode);
  assert.equal(docs.size, 6);
  await run("rollback");
  assert.equal(docs.size, 4);
  await run("apply");
  docs.get(root + "users/owner/inventory/owner").updateTime = "edited";
  await assert.rejects(run("rollback"));
  assert.equal(docs.size, 6);
});
