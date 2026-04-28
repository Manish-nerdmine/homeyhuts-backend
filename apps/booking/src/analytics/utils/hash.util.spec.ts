import { HashUtil } from './hash.util';
import { createHash } from 'crypto';

describe('HashUtil', () => {
  describe('hashIfNeeded', () => {
    it('should SHA-256 hash a lowercase trimmed value', () => {
      const hash = HashUtil.hashIfNeeded('Test@Example.com', 'email');
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should produce the same hash regardless of casing', () => {
      const hash1 = HashUtil.hashIfNeeded('Test@Example.com', 'email');
      const hash2 = HashUtil.hashIfNeeded('test@example.com', 'email');
      expect(hash1).toBe(hash2);
    });

    it('should NOT double-hash an already-hashed value', () => {
      const preHashed = 'a'.repeat(64);
      expect(HashUtil.hashIfNeeded(preHashed)).toBe(preHashed);
    });

    it('should return empty string for empty input', () => {
      expect(HashUtil.hashIfNeeded('')).toBe('');
    });

    it('should normalize Gmail addresses by removing dots', () => {
      const hash1 = HashUtil.hashIfNeeded('john.doe@gmail.com', 'email');
      const hash2 = HashUtil.hashIfNeeded('johndoe@gmail.com', 'email');
      expect(hash1).toBe(hash2);
    });

    it('should NOT normalize non-Gmail addresses', () => {
      const hash1 = HashUtil.hashIfNeeded('john.doe@yahoo.com', 'email');
      const expected = createHash('sha256')
        .update('john.doe@yahoo.com')
        .digest('hex');
      expect(hash1).toBe(expected);
    });

    it('should trim whitespace before hashing', () => {
      const hash1 = HashUtil.hashIfNeeded('  test  ');
      const hash2 = HashUtil.hashIfNeeded('test');
      expect(hash1).toBe(hash2);
    });
  });

  describe('hashPhone', () => {
    it('should strip non-digits and hash', () => {
      const hash1 = HashUtil.hashPhone('+91 98765 43210');
      const hash2 = HashUtil.hashPhone('919876543210');
      expect(hash1).toBe(hash2);
    });

    it('should prepend 91 for 10-digit Indian numbers', () => {
      const hash1 = HashUtil.hashPhone('9876543210');
      const hash2 = HashUtil.hashPhone('919876543210');
      expect(hash1).toBe(hash2);
    });

    it('should NOT double-hash an already-hashed value', () => {
      const preHashed = 'b'.repeat(64);
      expect(HashUtil.hashPhone(preHashed)).toBe(preHashed);
    });

    it('should return empty string for empty input', () => {
      expect(HashUtil.hashPhone('')).toBe('');
    });

    it('should return empty string for non-digit input', () => {
      expect(HashUtil.hashPhone('+++---')).toBe('');
    });
  });
});
