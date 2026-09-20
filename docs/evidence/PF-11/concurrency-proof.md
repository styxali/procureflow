# PF-11 Concurrent Acceptance Race & Protection Proof

## Overview

When multiple concurrent requests attempt to accept the same invitation token simultaneously, PostgreSQL row-level locking ensures that only one request can claim the invitation, while the racing request is rejected with HTTP 404 without duplicating memberships.

## Implementation Details

1. **Row-Level Serialization:**
   - Both transactions execute `SELECT ... FROM organization_invitations WHERE token_hash = $1 FOR UPDATE`.
   - The first transaction to acquire the row lock proceeds to evaluate whether `accepted_at IS NULL`.
   - The second transaction blocks at the database row lock until the first transaction completes (commits or rolls back).
   - Once the first transaction commits:
     - The second transaction acquires the row lock.
     - The second transaction reads the committed row state: `accepted_at` is now non-null.
     - The check `acceptedAt !== null` fails immediately, throwing `InvitationNotFoundError`.
     - Transaction rolls back, creating zero duplicate memberships.

2. **Automated Verification:**
   - Tested in `apps/api/test/organization-invitations.e2e-spec.ts` (test 10):
     ```typescript
     const [res1, res2] = await Promise.all([
       request(app.getHttpServer())
         .post("/v1/organization-invitations/accept")
         .set("Authorization", `Bearer ${carolAccessToken}`)
         .send({ token: carolTokenSecret }),
       request(app.getHttpServer())
         .post("/v1/organization-invitations/accept")
         .set("Authorization", `Bearer ${carolAccessToken}`)
         .send({ token: carolTokenSecret }),
     ]);

     const statuses = [res1.status, res2.status].sort();
     expect(statuses).toEqual([201, 404]);

     // Verify exactly one membership was created
     const memberships = await adminPrisma.prisma.organizationMembership.findMany({
       where: { organizationId: orgAId, userId: carolUserId },
     });
     expect(memberships.length).toBe(1);

     // Verify invitation was accepted exactly once
     const acceptedInvites = await adminPrisma.prisma.organizationInvitation.findMany({
       where: { id: carolInviteId, acceptedAt: { not: null } },
     });
     expect(acceptedInvites.length).toBe(1);
     ```
   - Result: Exactly one winner receives HTTP 201, the concurrent loser receives HTTP 404. Total memberships created: 1.
