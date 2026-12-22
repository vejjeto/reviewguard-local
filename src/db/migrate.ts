import { getDbContext } from "./index";

async function main() {
  const ctx = getDbContext();
  ctx.sqlite.prepare("SELECT 1").get();
  console.info("[reviewguard-local] db:migrate complete");
}

main().catch((err) => {
  console.error("[reviewguard-local] db:migrate failed:", err);
  process.exit(1);
});
