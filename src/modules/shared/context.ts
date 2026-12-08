import type { PermissionKey } from "@/core/auth/permissions";

/** Who is performing a workflow. Services never read cookies; actions pass this in. */
export interface ServiceContext {
  userId: string | null;
  permissions: ReadonlySet<PermissionKey>;
}

export const can = (ctx: ServiceContext, p: PermissionKey) => ctx.permissions.has(p);
