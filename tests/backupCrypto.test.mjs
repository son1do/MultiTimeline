import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptWorkspacePayload,
  ENCRYPTED_BACKUP_FORMAT,
  encryptWorkspacePayload,
} from '../electron/backupCrypto.ts';

test('encrypted backup round-trips with AES-256-GCM and rejects wrong password or tampering', () => {
  const sample = JSON.stringify({
    version: 1,
    theme: 'dark',
    accounts: [{ id: 'acct_1', name: 'Main' }],
    columns: [],
  });

  const encrypted = encryptWorkspacePayload(sample, 'my-secret-pass');
  const envelope = JSON.parse(encrypted);
  assert.equal(envelope.format, ENCRYPTED_BACKUP_FORMAT);
  assert.equal(envelope.cipher, 'aes-256-gcm');
  assert.deepEqual(envelope.kdfParams, { N: 16384, r: 8, p: 1 });
  assert.equal(encrypted.includes('acct_1'), false);

  const decrypted = decryptWorkspacePayload(encrypted, 'my-secret-pass');
  assert.equal(decrypted, sample);

  assert.throws(
    () => decryptWorkspacePayload(encrypted, 'wrong-password'),
    /パスワードが正しくないか/
  );

  const tampered = JSON.stringify({
    ...envelope,
    ciphertext: Buffer.from('tampered-bytes').toString('base64'),
  });
  assert.throws(
    () => decryptWorkspacePayload(tampered, 'my-secret-pass'),
    /パスワードが正しくないか/
  );

  assert.throws(
    () => encryptWorkspacePayload(sample, '123'),
    /4 文字以上/
  );
});
