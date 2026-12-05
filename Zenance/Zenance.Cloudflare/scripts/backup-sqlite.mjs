import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { DatabaseSync, backup } from "node:sqlite";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = dirname(fileURLToPath(import.meta.url));
const webDirectory = resolve(projectDirectory, "..", "..", "Zenance.Web");
const sourcePath = resolve(webDirectory, "zenance.db");
const backupDirectory = resolve(webDirectory, "backups");
const verificationPath = process.argv[2] === "--verify" ? process.argv[3] : undefined;

async function sha256(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

function inspectDatabase(path) {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    const integrity = database.prepare("PRAGMA integrity_check").get()?.integrity_check;
    if (integrity !== "ok") throw new Error(`SQLite integrity check failed for ${path}.`);

    const foreignKeyViolations = database.prepare("PRAGMA foreign_key_check").all();
    if (foreignKeyViolations.length > 0) {
      throw new Error(`SQLite foreign-key check found ${foreignKeyViolations.length} violation(s) in ${path}.`);
    }

    const tables = database.prepare(`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
      ORDER BY name`).all().map(row => row.name);
    const tableCounts = Object.fromEntries(tables.map(table => {
      const escapedName = table.replaceAll('"', '""');
      const count = database.prepare(`SELECT COUNT(*) AS count FROM "${escapedName}"`).get().count;
      return [table, count];
    }));

    return { integrity, foreignKeyViolations: 0, tableCounts };
  } finally {
    database.close();
  }
}

async function verify(path) {
  if (!path) throw new Error("Usage: node scripts/backup-sqlite.mjs --verify <backup-path>");
  const absolutePath = resolve(path);
  const details = inspectDatabase(absolutePath);
  console.log(JSON.stringify({ path: absolutePath, sha256: await sha256(absolutePath), ...details }, null, 2));
}

async function createBackup() {
  const sourceInfo = await stat(sourcePath);
  if (!sourceInfo.isFile()) throw new Error(`SQLite database not found: ${sourcePath}`);
  await mkdir(backupDirectory, { recursive: true });

  const timestamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  const backupPath = join(backupDirectory, `zenance-${timestamp}.db.backup`);
  if (isAbsolute(backupPath) && backupPath === sourcePath) throw new Error("Refusing to overwrite the source database.");

  const source = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    await backup(source, backupPath);
  } finally {
    source.close();
  }

  const details = inspectDatabase(backupPath);
  console.log(JSON.stringify({ path: backupPath, sha256: await sha256(backupPath), ...details }, null, 2));
}

if (process.argv[2] === "--verify") {
  await verify(verificationPath);
} else {
  await createBackup();
}
