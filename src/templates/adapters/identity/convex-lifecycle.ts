/**
 * Convex identity user-deletion lifecycle.
 *
 * The identity tables are composed after the root database renderer, so the
 * Better Auth user trigger imports this module only when the renderer declares
 * the identity capability. The rules mirror the Postgres blueprint foreign
 * keys: retained audit evidence and sent invitations restrict deletion,
 * accepted invitation links are cleared, owned sessions and memberships
 * cascade, and organizations with an explicit lifecycle are transferred or
 * removed when they would be orphaned.
 */
export function convexIdentityLifecycleContent(): string {
  return `import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

function restricted(reason: string): never {
  throw new ConvexError({
    code: "ACCOUNT_DELETION_RESTRICTED",
    message: "This account is referenced by retained " + reason + " and cannot be deleted",
  });
}

async function deleteOrganizationGraph(
  ctx: MutationCtx,
  organizationId: Id<"identityOrganizations">,
): Promise<void> {
  const deletedTeamIds = new Set<Id<"identityTeams">>();
  const teams = await ctx.db
    .query("identityTeams")
    .withIndex("by_organization", (query) => query.eq("organizationId", organizationId))
    .collect();
  for (const team of teams) {
    deletedTeamIds.add(team._id);
    const teamMembers = await ctx.db
      .query("identityTeamMemberships")
      .withIndex("by_team_user", (query) => query.eq("teamId", team._id))
      .collect();
    for (const member of teamMembers) await ctx.db.delete(member._id);
    await ctx.db.delete(team._id);
  }
  const invitations = await ctx.db
    .query("identityInvitations")
    .withIndex("by_organization_status", (query) => query.eq("organizationId", organizationId))
    .collect();
  for (const invitation of invitations) await ctx.db.delete(invitation._id);
  const memberships = await ctx.db
    .query("identityMemberships")
    .withIndex("by_organization_user", (query) => query.eq("organizationId", organizationId))
    .collect();
  for (const membership of memberships) {
    const sessions = await ctx.db
      .query("identitySessions")
      .withIndex("by_user_created", (query) => query.eq("userId", membership.userId))
      .collect();
    for (const session of sessions) {
      const activeTeamDeleted =
        session.activeTeamId !== undefined && deletedTeamIds.has(session.activeTeamId);
      if (session.activeOrganizationId === organizationId || activeTeamDeleted) {
        await ctx.db.patch(session._id, {
          activeOrganizationId:
            session.activeOrganizationId === organizationId
              ? undefined
              : session.activeOrganizationId,
          activeTeamId: activeTeamDeleted ? undefined : session.activeTeamId,
          updatedAt: Date.now(),
        });
      }
    }
    await ctx.db.delete(membership._id);
  }
  const audits = await ctx.db
    .query("identityAuditEvents")
    .withIndex("by_organization_occurred", (query) => query.eq("organizationId", organizationId))
    .collect();
  for (const audit of audits) await ctx.db.patch(audit._id, { organizationId: undefined });
  await ctx.db.delete(organizationId);
}

/** Called by the Better Auth user onDelete trigger before the mapping is deleted. */
export async function purgeIdentityUserData(
  ctx: MutationCtx,
  userId: Id<"users">,
): Promise<void> {
  const retainedAudit = await ctx.db
    .query("identityAuditEvents")
    .withIndex("by_actor_occurred", (query) => query.eq("actorId", userId))
    .first();
  if (retainedAudit) restricted("identity audit records");
  const sentInvitation = await ctx.db
    .query("identityInvitations")
    .withIndex("by_inviter", (query) => query.eq("inviterUserId", userId))
    .first();
  if (sentInvitation) restricted("organization invitations");

  const acceptedInvitations = await ctx.db
    .query("identityInvitations")
    .withIndex("by_accepted_by", (query) => query.eq("acceptedByUserId", userId))
    .collect();
  for (const invitation of acceptedInvitations) {
    await ctx.db.patch(invitation._id, { acceptedByUserId: undefined });
  }

  const teamMemberships = await ctx.db
    .query("identityTeamMemberships")
    .withIndex("by_user_team", (query) => query.eq("userId", userId))
    .collect();
  for (const membership of teamMemberships) await ctx.db.delete(membership._id);
  const memberships = await ctx.db
    .query("identityMemberships")
    .withIndex("by_user_organization", (query) => query.eq("userId", userId))
    .collect();
  const membershipIds = new Set(memberships.map((membership) => membership._id));
  const invitations = await ctx.db.query("identityInvitations").collect();
  for (const invitation of invitations) {
    if (
      invitation.acceptedMembershipId !== undefined &&
      membershipIds.has(invitation.acceptedMembershipId)
    ) {
      await ctx.db.patch(invitation._id, { acceptedMembershipId: undefined });
    }
  }
  for (const membership of memberships) await ctx.db.delete(membership._id);
  const sessions = await ctx.db
    .query("identitySessions")
    .withIndex("by_user_created", (query) => query.eq("userId", userId))
    .collect();
  for (const session of sessions) await ctx.db.delete(session._id);

  // Organizations have an explicit lifecycle: hand creator ownership to a
  // remaining member, or delete the organization graph when it is orphaned.
  const organizations = await ctx.db
    .query("identityOrganizations")
    .withIndex("by_creator", (query) => query.eq("createdByUserId", userId))
    .collect();
  for (const organization of organizations) {
    const remaining = await ctx.db
      .query("identityMemberships")
      .withIndex("by_organization_user", (query) => query.eq("organizationId", organization._id))
      .collect();
    const successor =
      remaining.find((membership) => membership.role === "owner") ??
      remaining.find((membership) => membership.role === "admin") ??
      remaining[0];
    if (successor) {
      await ctx.db.patch(organization._id, {
        createdByUserId: successor.userId,
        updatedAt: Date.now(),
      });
      continue;
    }
    await deleteOrganizationGraph(ctx, organization._id);
  }
}
`;
}
