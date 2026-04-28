import crypto from 'crypto';

const algorithm = 'aes-256-cbc';
const key = 'yazCHIxvwsDrI4Qp81aUq8cKjW3kPAYN';

const iv = crypto.randomBytes(16);

export async function encrypt(text: string) {
  const cipher = crypto.createCipheriv(algorithm, Buffer.from(key), iv);
  let encrypted = cipher.update(text, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  return { iv: iv.toString('hex'), data: encrypted };
}

export async function decrypt(encryptedData: string, inputIV: string) {
  const decipher = crypto.createDecipheriv(
    algorithm,
    Buffer.from(key),
    Buffer.from(inputIV, 'hex'),
  );
  let decrypted = decipher.update(encryptedData, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');
  return decrypted;
}
