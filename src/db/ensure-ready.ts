import { type DatabaseContext, getDbContext } from "./index";
import { seedDatabase } from "./seed";

let readyPromise: Promise<DatabaseContext> | null = null;
let readyHandle: DatabaseContext | null = null;

export async function ensureDatabaseReady(
  explicitCtx?: DatabaseContext,
): Promise<DatabaseContext> {
  if (explicitCtx) {
    await seedDatabase(explicitCtx);
    return explicitCtx;
  }

  const currentCtx = getDbContext();
  if (readyPromise && readyHandle === currentCtx) {
    return readyPromise;
  }

  readyHandle = currentCtx;
  readyPromise = seedDatabase(currentCtx)
    .then(() => currentCtx)
    .catch((err) => {
      readyPromise = null;
      readyHandle = null;
      throw err;
    });

  return readyPromise;
}

export function resetReadyState(): void {
  readyPromise = null;
  readyHandle = null;
}
