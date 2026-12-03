import crypto from 'crypto';

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString('hex');
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInvitationCode(): { raw: string; hash: string; hint: string } {
  const randomSegment = (length: number): string => {
    const bytes = crypto.randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i++) {
      out += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
    }
    return out;
  };

  const raw = `GOSS-${randomSegment(4)}-${randomSegment(4)}`;
  const normalized = normalizeInvitationCode(raw);
  return {
    raw,
    hash: sha256(normalized),
    hint: `GOSS-••••-${raw.slice(-4)}`,
  };
}

export function normalizeInvitationCode(code: string): string {
  return code.trim().toUpperCase();
}

