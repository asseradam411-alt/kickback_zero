import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  signLocalSessionToken,
  validateUsernameAndPassword,
  verifyLocalSessionToken,
  verifyPassword,
} from './auth-crypto';

test('scrypt password hashing verifies matching password and rejects wrong password', async () => {
  const hash = await hashPassword('recoil_pilot_99');
  assert.ok(hash.includes(':'));
  assert.equal(await verifyPassword('recoil_pilot_99', hash), true);
  assert.equal(await verifyPassword('wrong_pass', hash), false);
});

test('HMAC session token signs and verifies payload and rejects tampered tokens', () => {
  const token = signLocalSessionToken('local:abc-123', 'pixel_ace');
  const verified = verifyLocalSessionToken(token);
  assert.ok(verified);
  assert.equal(verified.uid, 'local:abc-123');
  assert.equal(verified.username, 'pixel_ace');

  const tampered = token.slice(0, -3) + 'zzz';
  assert.equal(verifyLocalSessionToken(tampered), null);
});

test('username and password validator enforces constraints cleanly', () => {
  assert.equal(validateUsernameAndPassword('ab', '123456').ok, false);
  assert.equal(validateUsernameAndPassword('bad name!', '123456').ok, false);
  assert.equal(validateUsernameAndPassword('valid_user', '123').ok, false);
  const ok = validateUsernameAndPassword('  Pilot_01 ', 'secret123');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.username, 'pilot_01');
  }
});
