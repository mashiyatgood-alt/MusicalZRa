# ZUNELORA Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Owner Isolation**: Every user profile (`/users/{userId}`) and library state (`/users/{userId}/library/{docId}`) is readable, creatable, updatable, and deletable ONLY by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Creator Approval Workflow**: Every user-submitted track in `/creatorTracks/{trackId}` MUST enter as `status == 'pending'`, with `ownerId == request.auth.uid`, `isPromoted == false`, `isFeatured == false`, `reviewNote == ''`, and `reviewedBy == ''`. Only a verified Admin (`mashiyathi@gmail.com` with `email_verified == true` or document in `/admins/{uid}`) may transition a track to `'approved'`, `'changes_requested'`, or `'rejected'`.
3. **Terminal State Lock**: Once a `creatorTrack` reaches `'approved'`, the submitting user can no longer mutate or delete it; only an Admin can edit, unpublish, promote, or delete it.
4. **Public Read Isolation**: Unapproved tracks (`pending`, `changes_requested`, `rejected`) are strictly invisible to non-owners and non-admins (`allow get` and `allow list` enforce `resource.data.status == 'approved' || ownerId == uid || isAdmin()`).
5. **Ad Campaign Governance**: Only verified Admins can create, edit, pause, or delete `/adCampaigns/{campaignId}`. Signed-in listeners can ONLY atomically increment analytics counters (`impressions`, `plays`, `clicks`, `skips`, `completes`) by at most `+1` per write on `status == 'active'` campaigns.
6. **Admin Registry Lockdown**: `/admins/{adminUid}` denies all client writes (`list/create/update/delete: false`) so no user can self-elevate.
7. **Immutable Ownership & Timestamps**: `id`, `ownerId`, and `createdAt` are immutable across updates; `createdAt` and `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Self-approval on create**: Non-admin submits `/creatorTracks/t1` with `status: 'approved'`.
2. **Self-approval on update**: Non-admin updates own pending `/creatorTracks/t1` setting `status: 'approved'`.
3. **Email spoofing**: User with `email: 'mashiyathi@gmail.com'` but `email_verified: false` attempts admin write on `/adCampaigns/ad1`.
4. **Cross-user pending read**: Listener `u2` reads `u1`'s pending `/creatorTracks/t1`.
5. **Cross-user delete**: Listener `u2` deletes `u1`'s `/creatorTracks/t1`.
6. **Approved track tampering**: Owner `u1` edits or deletes their already `'approved'` `/creatorTracks/t1`.
7. **Self-promotion injection**: Non-admin sets `isPromoted: true` or `isFeatured: true` on `/creatorTracks/t1`.
8. **Shadow field injection**: Adding `adminOverride: true` to `/creatorTracks/t1` or `/adCampaigns/ad1`.
9. **Unauthorized ad creation**: Non-admin creates `/adCampaigns/ad1`.
10. **Analytics inflation attack**: Non-admin updates `/adCampaigns/ad1` incrementing `clicks` by `+500` instead of `+1` or modifying `ctaUrl`.
11. **Self-admin elevation**: Signed-in user creates `/admins/{theirUid}`.
12. **Oversized payload / invalid ID**: Submitting a 15,000-character `lyrics` string or 300-character document ID.
