import crypto from 'node:crypto';

/** Token del enlace de restablecimiento y el hash que se guarda en su lugar. */
export interface TokenRestablecimiento {
  /** Valor aleatorio que viaja en el enlace del correo; nunca se guarda ni se registra. */
  token: string;
  /** SHA-256 del token en hexadecimal: lo único que se guarda. */
  hash: string;
}

/** Calcula el hash que se guarda de un token (SHA-256 en hexadecimal, 64 caracteres). */
export function hashearToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Genera un token aleatorio de 32 bytes en base64url (43 caracteres) y su hash. Con 256 bits de entropía no
 * hace falta un hash lento: el hash solo evita que quien lea la tabla pueda armar enlaces.
 */
export function generarTokenRestablecimiento(): TokenRestablecimiento {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashearToken(token) };
}
