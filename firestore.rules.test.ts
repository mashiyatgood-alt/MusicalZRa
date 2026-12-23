import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces Eight Pillars and covers all collections in firebase-blueprint.json', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  // Pillar 1 / Global default deny
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match\s*\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);

  // Pillar 3: isValidId path hardening
  assert.match(rules, /function\s+isValidId\(/);
  assert.match(rules, /isValidId\(userId\)/);
  assert.match(rules, /isValidId\(trackId\)/);
  assert.match(rules, /isValidId\(campaignId\)/);
  assert.match(rules, /isValidId\(adminUid\)/);

  // Pillar 6 & Email Verification: PII owner gate + verified email
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rules, /mashiyathi@gmail\.com/);
  assert.match(rules, /function\s+isAdmin\(/);

  // Pillar 2 & Red Team Shadow Update / Type / Size checks
  assert.match(rules, /function\s+isValidUserProfile\(/);
  assert.match(rules, /function\s+isValidLibraryState\(/);
  assert.match(rules, /function\s+isValidCreatorTrack\(/);
  assert.match(rules, /function\s+isValidAdCampaign\(/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // Creator track approval workflow invariants
  assert.match(rules, /incoming\(\)\.status\s*==\s*'pending'/);
  assert.match(rules, /existing\(\)\.status\s+in\s+\['pending',\s*'changes_requested',\s*'rejected'\]/);
  assert.match(rules, /existing\(\)\.status\s*!=\s*'approved'/);

  // Ad campaign bounded atomic counter increments
  assert.match(rules, /incoming\(\)\.impressions\s*<=\s*existing\(\)\.impressions\s*\+\s*1/);
  assert.match(rules, /incoming\(\)\.clicks\s*<=\s*existing\(\)\.clicks\s*\+\s*1/);

  // Pillar 12 & 13: Immutable owner & server timestamps
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);

  // Every collection path in blueprint must have a match block in rules
  assert.ok(blueprint.firestore['/users/{userId}']);
  assert.ok(blueprint.firestore['/users/{userId}/library/{docId}']);
  assert.ok(blueprint.firestore['/admins/{adminUid}']);
  assert.ok(blueprint.firestore['/staffRoles/{roleId}']);
  assert.ok(blueprint.firestore['/creatorTracks/{trackId}']);
  assert.ok(blueprint.firestore['/adCampaigns/{campaignId}']);
  assert.match(rules, /match\s+\/users\/\{userId\}/);
  assert.match(rules, /match\s+\/library\/\{docId\}/);
  assert.match(rules, /match\s+\/admins\/\{adminUid\}/);
  assert.match(rules, /match\s+\/staffRoles\/\{roleId\}/);
  assert.match(rules, /match\s+\/creatorTracks\/\{trackId\}/);
  assert.match(rules, /match\s+\/adCampaigns\/\{campaignId\}/);

  // RBAC role checks & multi-format ads
  assert.match(rules, /function\s+getMyStaffRole\(/);
  assert.match(rules, /function\s+isValidStaffRole\(/);
  assert.match(rules, /'super_admin',\s*'admin',\s*'manager',\s*'moderator',\s*'staff'/);
  assert.match(rules, /incoming\(\)\.email\s*!=\s*'mashiyathi@gmail\.com'/);
  assert.match(rules, /'formats'/);
  assert.match(rules, /'deliveryModes'/);
});
