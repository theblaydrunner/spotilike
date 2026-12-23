import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPasscode, verifyPasscode } from './authLock.js';

test('scrypt passcode hashing and verification work securely', () => {
  const hash = hashPasscode('homelab-secret-2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPasscode('homelab-secret-2026', hash), true);
  assert.equal(verifyPasscode('wrong-passcode', hash), false);
});
