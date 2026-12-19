// @allow-long 671: Postgres actor, durable ownership, and transactional admission adapters share one policy boundary
import { file, type TemplateFile } from "../../shared.js";
import type { ProjectMode } from "../../../lib/addons.js";

export function postgresHarnessActorFile(mode: ProjectMode): TemplateFile {
  const base = mode === "monorepo" ? "packages/api/src/harness" : "src/server/harness";
  const authImport = mode === "monorepo" ? "@repo/auth/server" : "@/server/auth";
  const databaseImport = mode === "monorepo" ? "@repo/database" : "@/server/db";
  const schemaImport = mode === "monorepo" ? "@repo/database" : "@/server/db/schema/auth";
  return file(
    `${base}/actor.ts`,
    `import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { auth } from "${authImport}";
import { db } from "${databaseImport}";
import { members, sessions, teamMembers, teams, users } from "${schemaImport}";

export interface AuthenticatedHarnessActor {
  readonly authSessionId: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly organizationId: string | null;
  readonly role: string;
  readonly teamId: string | null;
  readonly userId: string;
}

function activeBan(banned: boolean | null, banExpires: Date | null, now: Date): boolean {
  return banned === true && (banExpires === null || banExpires > now);
}

export async function resolveAuthenticatedHarnessActor(
  headers: Headers,
): Promise<AuthenticatedHarnessActor | null> {
  const verified = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true, disableRefresh: true },
  });
  if (!verified?.session?.id || !verified.user?.id) return null;

  const now = new Date();
  const rows = await db
    .select({
      authSessionId: sessions.id,
      userId: users.id,
      email: users.email,
      emailVerified: users.emailVerified,
      role: users.role,
      banned: users.banned,
      banExpires: users.banExpires,
      organizationId: sessions.activeOrganizationId,
      teamId: sessions.activeTeamId,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.id, verified.session.id),
        eq(sessions.userId, verified.user.id),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);
  const actor = rows[0];
  if (!actor || activeBan(actor.banned, actor.banExpires, now)) return null;

  if (actor.organizationId !== null) {
    const membership = await db
      .select({ id: members.id })
      .from(members)
      .where(
        and(
          eq(members.organizationId, actor.organizationId),
          eq(members.userId, actor.userId),
        ),
      )
      .limit(1);
    if (!membership[0]) return null;
  }

  if (actor.teamId !== null) {
    if (actor.organizationId === null) return null;
    const membership = await db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .innerJoin(teams, eq(teams.id, teamMembers.teamId))
      .where(
        and(
          eq(teamMembers.teamId, actor.teamId),
          eq(teamMembers.userId, actor.userId),
          eq(teams.organizationId, actor.organizationId),
        ),
      )
      .limit(1);
    if (!membership[0]) return null;
  }

  return {
    authSessionId: actor.authSessionId,
    email: actor.email,
    emailVerified: actor.emailVerified === true && verified.user.emailVerified === true,
    organizationId: actor.organizationId,
    role: actor.role ?? "user",
    teamId: actor.teamId,
    userId: actor.userId,
  };
}
`,
  );
}

export function postgresHarnessOwnershipAdapterFile(mode: ProjectMode): TemplateFile {
  const base = mode === "monorepo" ? "packages/api/src/harness" : "src/server/harness";
  const databaseImport = mode === "monorepo" ? "@repo/database" : "@/server/db";
  const schemaImport = mode === "monorepo" ? "@repo/database" : "@/server/db/schema/harness";
  const serviceImport =
    mode === "monorepo" ? "@repo/services/harness" : "@/server/services/harness";
  return file(
    `${base}/ownership-adapter.ts`,
    `import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "${databaseImport}";
import { harnessAgentSessions } from "${schemaImport}";
import { members, sessions, teamMembers, teams, users } from "${
      mode === "monorepo" ? "@repo/database" : "@/server/db/schema/auth"
    }";
import {
  sameAgentSessionOwner,
  type AgentSessionActor,
  type AgentSessionOwnershipPort,
} from "${serviceImport}";

async function actorIsAuthoritative(actor: AgentSessionActor): Promise<boolean> {
  const now = new Date();
  const active = await db
    .select({
      banned: users.banned,
      banExpires: users.banExpires,
      organizationId: sessions.activeOrganizationId,
      teamId: sessions.activeTeamId,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.id, actor.authSessionId),
        eq(sessions.userId, actor.userId),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);
  const value = active[0];
  if (
    !value ||
    (value.banned === true && (value.banExpires === null || value.banExpires > now)) ||
    value.organizationId !== actor.organizationId ||
    value.teamId !== actor.teamId
  ) {
    return false;
  }
  if (actor.organizationId === null) return actor.teamId === null;
  const membership = await db
    .select({ id: members.id })
    .from(members)
    .where(
      and(
        eq(members.organizationId, actor.organizationId),
        eq(members.userId, actor.userId),
      ),
    )
    .limit(1);
  if (!membership[0]) return false;
  if (actor.teamId === null) return true;
  const teamMembership = await db
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(
      and(
        eq(teamMembers.teamId, actor.teamId),
        eq(teamMembers.userId, actor.userId),
        eq(teams.organizationId, actor.organizationId),
      ),
    )
    .limit(1);
  return teamMembership[0] !== undefined;
}

export const agentSessionOwnershipPort: AgentSessionOwnershipPort = {
  async claim(input) {
    if (!(await actorIsAuthoritative(input.actor))) return "conflict";
    const inserted = await db
      .insert(harnessAgentSessions)
      .values({
        harnessSessionId: input.harnessSessionId,
        userId: input.actor.userId,
        organizationId: input.actor.organizationId,
        teamId: input.actor.teamId,
        createdByAuthSessionId: input.actor.authSessionId,
        createdAt: input.createdAt,
      })
      .onConflictDoNothing({ target: harnessAgentSessions.harnessSessionId })
      .returning({ harnessSessionId: harnessAgentSessions.harnessSessionId });
    if (inserted[0]) return "created";
    const existing = await db
      .select({
        userId: harnessAgentSessions.userId,
        organizationId: harnessAgentSessions.organizationId,
        teamId: harnessAgentSessions.teamId,
        retiredAt: harnessAgentSessions.retiredAt,
      })
      .from(harnessAgentSessions)
      .where(eq(harnessAgentSessions.harnessSessionId, input.harnessSessionId))
      .limit(1);
    const record = existing[0];
    return record && record.retiredAt === null && sameAgentSessionOwner(record, input.actor)
      ? "existing"
      : "conflict";
  },

  async authorize(input) {
    if (!(await actorIsAuthoritative(input.actor))) return false;
    const rows = await db
      .select({
        userId: harnessAgentSessions.userId,
        organizationId: harnessAgentSessions.organizationId,
        teamId: harnessAgentSessions.teamId,
        retiredAt: harnessAgentSessions.retiredAt,
      })
      .from(harnessAgentSessions)
      .where(eq(harnessAgentSessions.harnessSessionId, input.harnessSessionId))
      .limit(1);
    const record = rows[0];
    return record !== undefined && record.retiredAt === null && sameAgentSessionOwner(record, input.actor);
  },

  async retire(input) {
    if (!(await agentSessionOwnershipPort.authorize(input))) return false;
    const updated = await db
      .update(harnessAgentSessions)
      .set({ retiredAt: input.retiredAt })
      .where(
        and(
          eq(harnessAgentSessions.harnessSessionId, input.harnessSessionId),
          isNull(harnessAgentSessions.retiredAt),
        ),
      )
      .returning({ harnessSessionId: harnessAgentSessions.harnessSessionId });
    return updated[0] !== undefined;
  },
};
`,
  );
}

export function postgresHarnessAdmissionAdapterFile(
  mode: ProjectMode,
  hasBilling: boolean,
  hasManualBilling = false,
): TemplateFile {
  const base = mode === "monorepo" ? "packages/api/src/harness" : "src/server/harness";
  const databaseImport = mode === "monorepo" ? "@repo/database" : "@/server/db";
  const schemaImport = mode === "monorepo" ? "@repo/database" : "@/server/db/schema/harness";
  const serviceImport =
    mode === "monorepo" ? "@repo/services/harness" : "@/server/services/harness";
  const billingImport = mode === "monorepo" ? "@repo/billing" : "@/server/db/schema/billing";
  const billingImportLine = hasBilling ? `import { subscriptions } from "${billingImport}";\n` : "";
  const databaseImportLine =
    hasManualBilling && mode === "monorepo"
      ? 'import { db, manualCreditLedger } from "@repo/database";'
      : `import { db } from "${databaseImport}";`;
  const manualLedgerImportLine =
    hasManualBilling && mode === "single"
      ? 'import { manualCreditLedger } from "@/server/db/schema/manual-payments";\n'
      : "";
  const drizzleImportLine = hasBilling
    ? 'import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";'
    : 'import { and, eq, gt, gte, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";';
  const applicationPolicyLine = hasBilling
    ? ""
    : "// With no billing capability, the application sponsors verified users within the same durable admission limits.\nconst APPLICATION_SPONSORED_HARNESS_ACCESS = true;\n";
  const plan = hasBilling ? "pro" : "sponsored";
  // A manual top-up is a paid entitlement too: approved payments are the only
  // entries in the append-only credit ledger, so a positive balance grants access.
  const manualWalletCheck = hasManualBilling
    ? `      const [manualWallet] = await transaction
        .select({ amount: sql<string>\`coalesce(sum(\${manualCreditLedger.amountMinor}), 0)::text\` })
        .from(manualCreditLedger)
        .where(eq(manualCreditLedger.ownerId, input.actor.userId))
        .limit(1);
      const manualEntitled = BigInt(manualWallet?.amount ?? "0") > 0n;
`
    : "";
  const entitlementCheck = hasBilling
    ? `      const entitled = await transaction
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(
          and(
            eq(subscriptions.userId, input.actor.userId),
            sql\`\${subscriptions.metadata}->>'planId' = 'pro'\`,
            or(
              and(
                eq(subscriptions.status, "active"),
                or(isNull(subscriptions.currentPeriodEnd), gt(subscriptions.currentPeriodEnd, now)),
              ),
              and(
                inArray(subscriptions.status, ["trialing", "on_trial"]),
                or(isNull(subscriptions.trialEnd), gt(subscriptions.trialEnd, now)),
              ),
            ),
          ),
        )
        .limit(1);
${manualWalletCheck}      if (!entitled[0]${hasManualBilling ? " && !manualEntitled" : ""}) {
        return { ok: false as const, code: "HARNESS_ENTITLEMENT_REQUIRED" as const };
      }`
    : `      if (!APPLICATION_SPONSORED_HARNESS_ACCESS) {
        return { ok: false as const, code: "HARNESS_ENTITLEMENT_UNSUPPORTED" as const };
      }`;
  const admissionImports = `  HARNESS_ADMISSION_LEASE_MS,
  HARNESS_MAX_CONCURRENT_OPERATIONS,
  HARNESS_MAX_OPERATIONS_PER_WINDOW,
  HARNESS_OPERATION_RATE_WINDOW_MS,
  isTerminalHarnessRuntimeEvent,
  type AgentAdmissionPort,
  type AgentRuntimeAdmissionPort,`;
  const admit = `  async admit(input) {
    if (!input.actor.emailVerified) {
      return { ok: false as const, code: "HARNESS_ENTITLEMENT_REQUIRED" as const };
    }
    const now = input.requestedAt;
    if (!Number.isFinite(now.getTime())) throw new Error("Harness admission timestamp is invalid");
    const rateWindowMs = HARNESS_OPERATION_RATE_WINDOW_MS;
    const operationLimit = HARNESS_MAX_OPERATIONS_PER_WINDOW;
    const windowStartedAt = new Date(now.getTime() - rateWindowMs);
    const leaseExpiresAt = new Date(now.getTime() + HARNESS_ADMISSION_LEASE_MS);
    return await db.transaction(async (transaction) => {
      // Serialize admission for one user across every application process.
      await transaction.execute(
        sql\`select pg_advisory_xact_lock(hashtextextended(\${"harness:" + input.actor.userId}, 0))\`,
      );
${entitlementCheck}

      await transaction
        .delete(harnessAgentAdmissions)
        .where(
          and(
            eq(harnessAgentAdmissions.userId, input.actor.userId),
            lt(harnessAgentAdmissions.expiresAt, windowStartedAt),
            isNull(harnessAgentAdmissions.harnessSessionId),
          ),
        );
      await transaction
        .delete(harnessAgentAdmissions)
        .where(
          and(
            eq(harnessAgentAdmissions.userId, input.actor.userId),
            lt(
              harnessAgentAdmissions.expiresAt,
              new Date(now.getTime() - HARNESS_ADMISSION_RETENTION_MS),
            ),
          ),
        );
      const recent = await transaction
        .select({ id: harnessAgentAdmissions.id })
        .from(harnessAgentAdmissions)
        .where(
          and(
            eq(harnessAgentAdmissions.userId, input.actor.userId),
            gte(harnessAgentAdmissions.createdAt, windowStartedAt),
          ),
        )
        .limit(operationLimit);
      if (recent.length >= operationLimit) {
        return {
          ok: false as const,
          code: "HARNESS_RATE_LIMITED" as const,
          retryAfterSeconds: Math.ceil(rateWindowMs / 1_000),
        };
      }
      const active = await transaction
        .select({ expiresAt: harnessAgentAdmissions.expiresAt })
        .from(harnessAgentAdmissions)
        .where(
          and(
            eq(harnessAgentAdmissions.userId, input.actor.userId),
            isNull(harnessAgentAdmissions.releasedAt),
            or(
              gt(harnessAgentAdmissions.expiresAt, now),
              isNotNull(harnessAgentAdmissions.harnessSessionId),
            ),
          ),
        )
        .limit(HARNESS_MAX_CONCURRENT_OPERATIONS);
      if (active.length >= HARNESS_MAX_CONCURRENT_OPERATIONS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil(((active[0]?.expiresAt.getTime() ?? leaseExpiresAt.getTime()) - now.getTime()) / 1_000),
        );
        return { ok: false as const, code: "HARNESS_CONCURRENCY_LIMIT" as const, retryAfterSeconds };
      }
      const leaseId = randomUUID();
      await transaction.insert(harnessAgentAdmissions).values({
        id: leaseId,
        userId: input.actor.userId,
        organizationId: input.actor.organizationId,
        teamId: input.actor.teamId,
        harnessSessionId: input.harnessSessionId,
        operation: input.operation,
        plan: ${JSON.stringify(plan)},
        createdAt: now,
        expiresAt: leaseExpiresAt,
      });
      return { ok: true as const, leaseId, plan: ${JSON.stringify(plan)} as const };
    });
  },`;
  return file(
    `${base}/admission-adapter.ts`,
    `import "server-only";
import { randomUUID } from "node:crypto";
${drizzleImportLine}
${databaseImportLine}
${manualLedgerImportLine}import {
  harnessAgentAdmissions,
  harnessAgentRuntimeEvents,
  harnessAgentRuntimeSessions,
} from "${schemaImport}";
${billingImportLine}import {
${admissionImports}
} from "${serviceImport}";

${applicationPolicyLine}// Released and long-expired leases are history, not capacity. Keep a durable
// audit window, then prune inside it so admission storage stays bounded.
const HARNESS_ADMISSION_RETENTION_MS = 30 * 24 * 60 * 60_000;
export const agentAdmissionPort = {
${admit}

  async bindSession(input) {
    const [bound] = await db
      .update(harnessAgentAdmissions)
      .set({ harnessSessionId: input.harnessSessionId })
      .where(
        and(
          eq(harnessAgentAdmissions.id, input.leaseId),
          eq(harnessAgentAdmissions.userId, input.actor.userId),
          or(
            isNull(harnessAgentAdmissions.harnessSessionId),
            eq(harnessAgentAdmissions.harnessSessionId, input.harnessSessionId),
          ),
        ),
      )
      .returning({ id: harnessAgentAdmissions.id });
    if (!bound) throw new Error("Harness admission lease could not be bound to its session");
  },

  async listExpiredBoundSessions(input) {
    if (!Number.isFinite(input.inspectedAt.getTime())) {
      throw new Error("Harness admission inspection timestamp is invalid");
    }
    // Leases are owned by the user, not by the organization that happened to be
    // active when they were admitted. Counting in admit() is user-scoped, so
    // discovery must be too; otherwise switching active organization orphans an
    // old lease that can never be reconciled or touched.
    const rows = await db
      .select({
        harnessSessionId: harnessAgentAdmissions.harnessSessionId,
        leaseId: harnessAgentAdmissions.id,
      })
      .from(harnessAgentAdmissions)
      .where(
        and(
          eq(harnessAgentAdmissions.userId, input.actor.userId),
          isNotNull(harnessAgentAdmissions.harnessSessionId),
          isNull(harnessAgentAdmissions.releasedAt),
          lte(harnessAgentAdmissions.expiresAt, input.inspectedAt),
        ),
      )
      .limit(100);
    return rows.flatMap((row) =>
      row.harnessSessionId === null
        ? []
        : [{ harnessSessionId: row.harnessSessionId, leaseId: row.leaseId }],
    );
  },

  async touchSession(input) {
    if (!Number.isFinite(input.touchedAt.getTime())) return;
    await db
      .update(harnessAgentAdmissions)
      .set({ expiresAt: new Date(input.touchedAt.getTime() + HARNESS_ADMISSION_LEASE_MS) })
      .where(
        and(
          eq(harnessAgentAdmissions.userId, input.actor.userId),
          eq(harnessAgentAdmissions.harnessSessionId, input.harnessSessionId),
          isNull(harnessAgentAdmissions.releasedAt),
        ),
      );
  },

  async release(input) {
    await db
      .update(harnessAgentAdmissions)
      .set({ releasedAt: input.releasedAt })
      .where(
        and(
          eq(harnessAgentAdmissions.id, input.leaseId),
          eq(harnessAgentAdmissions.userId, input.actor.userId),
          isNull(harnessAgentAdmissions.releasedAt),
        ),
      );
  },

  async releaseSession(input) {
    const released = await db
      .update(harnessAgentAdmissions)
      .set({ releasedAt: input.releasedAt })
      .where(
        and(
          eq(harnessAgentAdmissions.userId, input.actor.userId),
          eq(harnessAgentAdmissions.harnessSessionId, input.harnessSessionId),
          isNull(harnessAgentAdmissions.releasedAt),
          input.leaseId === undefined
            ? undefined
            : eq(harnessAgentAdmissions.id, input.leaseId),
        ),
      )
      .returning({ id: harnessAgentAdmissions.id });
    return released.length > 0;
  },

  async recordRuntimeEvent(input) {
    if (
      !Number.isFinite(input.eventAt.getTime()) ||
      !Number.isFinite(input.receivedAt.getTime())
    ) {
      throw new Error("Harness runtime event timestamp is invalid");
    }
    await db.transaction(async (transaction) => {
      await transaction.execute(
        sql\`select pg_advisory_xact_lock(hashtextextended(\${"harness-session:" + input.harnessSessionId}, 0))\`,
      );
      const [recorded] = await transaction
        .insert(harnessAgentRuntimeEvents)
        .values({
          eventAt: input.eventAt,
          eventId: input.eventId,
          eventType: input.eventType,
          harnessSessionId: input.harnessSessionId,
          receivedAt: input.receivedAt,
        })
        .onConflictDoNothing({ target: harnessAgentRuntimeEvents.eventId })
        .returning({ eventId: harnessAgentRuntimeEvents.eventId });
      // A replay can arrive after newer events. A last-event comparison is not
      // sufficient, and event timestamps are not a total order across Harness
      // workers. The append-only event-id table is the durable replay fence.
      if (!recorded) return;
      // The fence is append-only within the retention window; older rows are
      // pruned per session so the event log cannot grow without bound. Signed
      // callbacks are freshness-bound, so a pruned id is not replayable without
      // the HMAC secret.
      await transaction
        .delete(harnessAgentRuntimeEvents)
        .where(
          and(
            eq(harnessAgentRuntimeEvents.harnessSessionId, input.harnessSessionId),
            lt(
              harnessAgentRuntimeEvents.receivedAt,
              new Date(input.receivedAt.getTime() - HARNESS_ADMISSION_RETENTION_MS),
            ),
          ),
        );
      const [runtimeState] = await transaction
        .select({
          lastEventAt: harnessAgentRuntimeSessions.lastEventAt,
          lastEventId: harnessAgentRuntimeSessions.lastEventId,
        })
        .from(harnessAgentRuntimeSessions)
        .where(eq(harnessAgentRuntimeSessions.harnessSessionId, input.harnessSessionId))
        .limit(1);
      if (runtimeState) {
        await transaction
          .update(harnessAgentRuntimeSessions)
          .set({
            lastEventAt: input.eventAt,
            lastEventId: input.eventId,
            updatedAt: input.receivedAt,
          })
          .where(eq(harnessAgentRuntimeSessions.harnessSessionId, input.harnessSessionId));
      } else {
        await transaction.insert(harnessAgentRuntimeSessions).values({
          harnessSessionId: input.harnessSessionId,
          lastEventAt: input.eventAt,
          lastEventId: input.eventId,
          updatedAt: input.receivedAt,
        });
      }

      let exactLeaseIsActive = false;
      if (input.leaseId !== undefined) {
        const [bound] = await transaction
          .update(harnessAgentAdmissions)
          .set({ harnessSessionId: input.harnessSessionId })
          .where(
            and(
              eq(harnessAgentAdmissions.id, input.leaseId),
              or(
                isNull(harnessAgentAdmissions.harnessSessionId),
                eq(harnessAgentAdmissions.harnessSessionId, input.harnessSessionId),
              ),
            ),
          )
          .returning({ id: harnessAgentAdmissions.id });
        if (!bound) throw new Error("Harness runtime event lease binding conflicted");
        const [exactLease] = await transaction
          .select({ releasedAt: harnessAgentAdmissions.releasedAt })
          .from(harnessAgentAdmissions)
          .where(eq(harnessAgentAdmissions.id, input.leaseId))
          .limit(1);
        exactLeaseIsActive = exactLease?.releasedAt === null;
        // Never let a stale explicit lease selector fall back to every active
        // lease for the session. The signed callback may be replayed after a
        // later operation has acquired its own lease.
        if (!exactLeaseIsActive) return;
      }

      const compactLifecycleEvent =
        input.eventType === "compaction.requested" ||
        input.eventType === "compaction.completed";
      const terminalEvent = isTerminalHarnessRuntimeEvent(input.eventType);
      if (input.leaseId === undefined && !compactLifecycleEvent && !terminalEvent) return;
      const eligible = and(
        eq(harnessAgentAdmissions.harnessSessionId, input.harnessSessionId),
        isNull(harnessAgentAdmissions.releasedAt),
        input.leaseId !== undefined
          ? eq(harnessAgentAdmissions.id, input.leaseId)
          : and(
              eq(harnessAgentAdmissions.operation, "compact"),
              terminalEvent ? isNotNull(harnessAgentAdmissions.lastRuntimeEventId) : undefined,
            ),
      );
      if (terminalEvent) {
        await transaction
          .update(harnessAgentAdmissions)
          .set({
            lastRuntimeEventAt: input.eventAt,
            lastRuntimeEventId: input.eventId,
            releasedAt: input.receivedAt,
          })
          .where(eligible);
        return;
      }

      await transaction
        .update(harnessAgentAdmissions)
        .set({
          expiresAt: new Date(input.receivedAt.getTime() + HARNESS_ADMISSION_LEASE_MS),
          lastRuntimeEventAt: input.eventAt,
          lastRuntimeEventId: input.eventId,
        })
        .where(
          eligible,
        );
    });
  },
} satisfies AgentAdmissionPort & AgentRuntimeAdmissionPort;
`,
  );
}
