import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requirePermission } from "@/core/auth/session";
import type { PermissionKey } from "@/core/auth/permissions";
import { withTransaction, type Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import type { ServiceContext } from "@/modules/shared/context";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; code: string; message: string; fields?: string[] };

/**
 * Runs a service inside one serializable transaction on behalf of the signed-in user.
 * Business-rule errors come back as a result (shown in the form); anything else is logged
 * and reported as a generic failure so internals never reach the browser.
 */
export async function runService<T>(
  permission: PermissionKey,
  fn: (tx: Tx, ctx: ServiceContext) => Promise<T>,
  revalidate: string[] = [],
): Promise<ActionResult<T>> {
  try {
    const user = await requirePermission(permission);
    const ctx: ServiceContext = { userId: user.id, permissions: user.permissions };
    const data = await withTransaction((tx) => fn(tx, ctx));
    for (const p of revalidate) revalidatePath(p, "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, code: e.code, message: e.message };
    if (e instanceof ZodError) {
      const fields = [...new Set(e.issues.map((i) => i.path.join(".")))];
      return { ok: false, code: "VALIDATION", message: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), fields };
    }
    if (e && typeof e === "object" && "digest" in e) throw e; // redirects / notFound
    console.error(e);
    return { ok: false, code: "UNEXPECTED", message: "Unexpected error" };
  }
}

/** Plain JSON-safe value (Decimals and Dates become strings). */
export const plain = <T>(v: T) => JSON.parse(JSON.stringify(v)) as T;
