import type { PGlite } from "@electric-sql/pglite";
export function initializeDemo(
  db: PGlite,
  schema: string,
  rpc: string,
): Promise<{
  db: PGlite;
  call: (phone: string, p: Record<string, unknown>) => Promise<unknown>;
}>;
