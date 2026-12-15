import * as crypto from 'node:crypto';

export const ENCRYPTED_BACKUP_FORMAT = 'multitimeline-encrypted-v1';

const DEFAULT_SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  kdf: 'scrypt';
  kdfParams?: ScryptParams;
  cipher: 'aes-256-gcm';
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

export function encryptWorkspacePayload(
  plaintextJson: string,
  password: string
): string {
  const trimmed = password.trim();
  if (trimmed.length < 4) {
    throw new Error('パスワードは 4 文字以上で入力してください');
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(trimmed, salt, 32, DEFAULT_SCRYPT_PARAMS);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintextJson, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  const envelope: EncryptedBackupEnvelope = {
    format: ENCRYPTED_BACKUP_FORMAT,
    kdf: 'scrypt',
    kdfParams: { ...DEFAULT_SCRYPT_PARAMS },
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
  return JSON.stringify(envelope, null, 2);
}

export function decryptWorkspacePayload(
  rawEnvelope: string,
  password: string
): string {
  const trimmed = password.trim();
  if (!trimmed) {
    throw new Error('復号パスワードを入力してください');
  }
  let parsed: Partial<EncryptedBackupEnvelope>;
  try {
    parsed = JSON.parse(rawEnvelope) as Partial<EncryptedBackupEnvelope>;
  } catch {
    throw new Error('暗号化バックアップの形式が正しくありません');
  }
  if (
    parsed.format !== ENCRYPTED_BACKUP_FORMAT ||
    parsed.cipher !== 'aes-256-gcm' ||
    typeof parsed.salt !== 'string' ||
    typeof parsed.iv !== 'string' ||
    typeof parsed.tag !== 'string' ||
    typeof parsed.ciphertext !== 'string'
  ) {
    throw new Error('MultiTimeline 暗号化バックアップファイルではありません');
  }
  const rawKdf = parsed.kdfParams;
  const isPowerOfTwo = (n: number): boolean =>
    Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
  const MAX_SCRYPT_MEMORY_BYTES = 128 * 1024 * 1024;
  const kdfParams: ScryptParams =
    rawKdf &&
    typeof rawKdf.N === 'number' &&
    typeof rawKdf.r === 'number' &&
    typeof rawKdf.p === 'number' &&
    isPowerOfTwo(rawKdf.N) &&
    rawKdf.N >= 1024 &&
    rawKdf.N <= 131072 &&
    Number.isInteger(rawKdf.r) &&
    rawKdf.r >= 1 &&
    rawKdf.r <= 16 &&
    Number.isInteger(rawKdf.p) &&
    rawKdf.p >= 1 &&
    rawKdf.p <= 16 &&
    128 * rawKdf.N * rawKdf.r <= MAX_SCRYPT_MEMORY_BYTES
      ? { N: rawKdf.N, r: rawKdf.r, p: rawKdf.p }
      : DEFAULT_SCRYPT_PARAMS;
  try {
    const salt = Buffer.from(parsed.salt, 'base64');
    const iv = Buffer.from(parsed.iv, 'base64');
    const tag = Buffer.from(parsed.tag, 'base64');
    const ciphertext = Buffer.from(parsed.ciphertext, 'base64');
    const maxmem = Math.max(
      32 * 1024 * 1024,
      128 * kdfParams.N * kdfParams.r + 1024 * 1024
    );
    const key = crypto.scryptSync(trimmed, salt, 32, { ...kdfParams, maxmem });
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    throw new Error('パスワードが正しくないか、ファイルが破損しています');
  }
}
