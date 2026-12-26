// Development database, stored in .pgdata. Keep this running while you work.
import { join } from "node:path";
import { tmpdir } from "node:os";
import { migrate } from "./migrate";
import { startPostgres } from "./pg";
const dir = process.cwd().length > 120 ? join(tmpdir(), "ltdev") : join(process.cwd(), ".pgdata");
const db = await startPostgres(dir, 54329, "lootera");
await migrate(db.url);
console.log("Local database ready: " + db.url);
const stop = async () => { await db.stop(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
