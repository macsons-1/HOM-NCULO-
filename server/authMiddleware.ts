import type { NextFunction, Request, Response } from 'express';

export interface LocalSessionRequest extends Request {
  localUid?: string;
  localUsername?: string;
}

const SAFE_UID_PATTERN = /^[a-zA-Z0-9_-]{3,80}$/;
const SAFE_USERNAME_PATTERN = /^[a-zA-Z0-9._-]{2,48}$/;

/**
 * Validates that the request carries a well-formed local device session header.
 * Persistence and authentication reside 100% locally on the user's device;
 * this middleware keeps the server-side Gemini proxy clean without Firebase.
 */
export function verifyLocalSession(
  req: LocalSessionRequest,
  res: Response,
  next: NextFunction
): void {
  const rawUid = req.header('x-homunculus-uid')?.trim() || '';
  const rawUsername = req.header('x-homunculus-username')?.trim() || '';

  if (!rawUid || !SAFE_UID_PATTERN.test(rawUid)) {
    res.status(401).json({
      error: 'Inicia sesión localmente en el dispositivo para utilizar los servicios de análisis.',
    });
    return;
  }

  req.localUid = rawUid;
  req.localUsername = SAFE_USERNAME_PATTERN.test(rawUsername) ? rawUsername : 'explorador';
  next();
}
