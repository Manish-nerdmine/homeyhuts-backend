import { createHash } from 'crypto';

/**
 * SHA-256 hashing utility for Meta CAPI PII compliance.
 *
 * Meta requirements:
 *   1. Lowercase the value
 *   2. Trim whitespace
 *   3. Hash with SHA-256
 *   4. Output as lowercase hex digest (64 characters)
 *
 * CRITICAL: If a value is already a 64-character hex string (SHA-256 hash),
 * do NOT double-hash it. The frontend MAY pre-hash some fields.
 *
 * Reference: https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters
 */
export class HashUtil {
  /** Regex to detect a SHA-256 hex digest (64 lowercase hex chars) */
  private static readonly SHA256_REGEX = /^[a-f0-9]{64}$/;

  /**
   * Hash a value with SHA-256, unless it's already hashed.
   *
   * @param value - Raw string or pre-hashed SHA-256
   * @param type  - Field type (used for special handling, e.g., 'email')
   * @returns SHA-256 hex digest
   */
  static hashIfNeeded(value: string, type?: string): string {
    if (!value) return '';

    // Already a SHA-256 hash — don't double-hash
    if (this.SHA256_REGEX.test(value)) return value;

    let normalized = value.toLowerCase().trim();

    // Email-specific: remove dots from local part (Gmail normalization)
    // NOTE: Meta does NOT require this, but it improves match rate
    if (type === 'email' && normalized.includes('@')) {
      const [local, domain] = normalized.split('@');
      // Only normalize Gmail addresses
      if (domain === 'gmail.com' || domain === 'googlemail.com') {
        normalized = local.replace(/\./g, '') + '@' + domain;
      }
    }

    return createHash('sha256').update(normalized).digest('hex');
  }

  /**
   * Hash phone number for Meta CAPI.
   *
   * Meta expects:
   *   - Digits only (no +, spaces, dashes, parentheses)
   *   - Must include country code (e.g., 919876543210 for India)
   *   - Then SHA-256 hashed
   *
   * @param phone - Raw phone string (e.g., "+91 98765 43210" or "919876543210")
   * @returns SHA-256 hex digest of digits-only phone
   */
  static hashPhone(phone: string): string {
    if (!phone) return '';

    // Already hashed
    if (this.SHA256_REGEX.test(phone)) return phone;

    // Strip everything except digits
    const digitsOnly = phone.replace(/\D/g, '');
    if (!digitsOnly) return '';

    // Ensure country code — if 10 digits, prepend 91 (India)
    const withCountryCode =
      digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;

    return createHash('sha256').update(withCountryCode).digest('hex');
  }
}
