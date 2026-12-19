import { file, type TemplateFile } from "./shared.js";

export function transactionalAccountDeletionContent(): string {
  return `import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { getCurrentAdapter, runWithTransaction } from "@better-auth/core/context";

type OrganizationMembershipRow = {
  id: string;
  organizationId: string;
  userId: string;
  role?: string | null;
};

function isRetainedRecordError(error: unknown): boolean {
  for (let depth = 0; depth < 5 && error && typeof error === "object"; depth++) {
    const code = Reflect.get(error, "code");
    if (code === "23001" || code === "23503") return true;
    error = Reflect.get(error, "cause");
  }
  return false;
}

export function transactionalAccountDeletion(): BetterAuthPlugin {
  return {
    id: "ghostinit-transactional-account-deletion",
    hooks: {
      before: [{
        matcher: (context) => context.path === "/delete-user" || context.path === "/delete-user/callback",
        handler: createAuthMiddleware(async (context) => {
          const adapter = context.context.adapter;
          const original = context.context.internalAdapter;
          /**
           * The member FK cascades from the user row, so deleting a final owner
           * would leave an organization with zero owners. Hand ownership to a
           * remaining member first, or refuse when nobody is left to own it.
           */
          async function preserveOrganizationOwnership(userId: string): Promise<void> {
            // Inside runWithTransaction the ALS holds the transaction-scoped
            // adapter; using the outer one would deadlock a single-connection
            // store such as PGlite.
            const transactional = await getCurrentAdapter(context.context.adapter);
            const memberships = (await transactional.findMany({
              model: "member",
              where: [{ field: "userId", value: userId }],
            })) as OrganizationMembershipRow[];
            for (const membership of memberships) {
              if (membership.role !== "owner") continue;
              const organizationId = membership.organizationId;
              const peers = (await transactional.findMany({
                model: "member",
                where: [{ field: "organizationId", value: organizationId }],
              })) as OrganizationMembershipRow[];
              const remaining = peers.filter((peer) => peer.id !== membership.id);
              if (remaining.some((peer) => peer.role === "owner")) continue;
              if (remaining.length === 0) {
                throw new APIError("CONFLICT", {
                  code: "ACCOUNT_DELETION_LAST_OWNER",
                  message: "Transfer ownership or delete the organization before deleting its final owner account.",
                });
              }
              const successor =
                remaining.find((peer) => peer.role === "admin") ??
                remaining.find((peer) => peer.role === "member") ??
                remaining[0];
              const promoted = await transactional.update({
                model: "member",
                where: [
                  { field: "id", value: successor.id },
                  { field: "role", value: successor.role ?? "member" },
                ],
                update: { role: "owner" },
              });
              const owners = await transactional.count({
                model: "member",
                where: [
                  { field: "organizationId", value: organizationId },
                  { field: "role", value: "owner" },
                ],
              });
              if (!promoted && owners <= 1) {
                throw new APIError("CONFLICT", {
                  code: "ACCOUNT_DELETION_LAST_OWNER",
                  message: "Organization ownership changed concurrently and could not be transferred safely.",
                });
              }
            }
          }
          // The inner context is a request-local copy, never the shared auth instance.
          return {
            context: {
              context: {
                ...context.context,
                internalAdapter: {
                  ...original,
                  async deleteUser(userId: string): Promise<void> {
                    try {
                      // The ownership transfer and the SDK deletion (credentials,
                      // sessions, then the retained user row) share one transaction.
                      await runWithTransaction(adapter, async () => {
                        await preserveOrganizationOwnership(userId);
                        await original.deleteUser(userId);
                      });
                    } catch (error) {
                      if (isRetainedRecordError(error)) {
                        throw new APIError("CONFLICT", {
                          code: "ACCOUNT_DELETION_RESTRICTED",
                          message: "This account is referenced by retained records and cannot be deleted.",
                        });
                      }
                      throw error;
                    }
                  },
                },
              },
            },
          };
        }),
      }],
    },
  };
}
`;
}

export function transactionalAccountDeletionFile(root: string): TemplateFile {
  return file(`${root}/account-deletion.ts`, transactionalAccountDeletionContent());
}
