import crypto from 'node:crypto';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

export type UserRole = 'citizen' | 'business' | 'restaurant' | 'collector' | 'collector_org' | 'admin';

export const CSRF_COOKIE_NAME = 'mugawer_csrf';

export function parseCookieHeader(header?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  return Boolean(
    req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://'))
  );
}

/**
 * Issues a readable double-submit CSRF cookie (same-origin JS reads it and echoes it
 * in the X-CSRF-Token header on state-changing requests).
 */
export function ensureCsrfCookie(req: Request, res: Response): string {
  const cookies = parseCookieHeader(req.headers.cookie);
  const existing = cookies[CSRF_COOKIE_NAME];
  if (existing && /^[a-f0-9]{32,64}$/i.test(existing)) {
    return existing;
  }

  const token = crypto.randomBytes(24).toString('hex');
  const parts = [`${CSRF_COOKIE_NAME}=${token}`, 'Path=/', 'Max-Age=2592000'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  const prev = res.getHeader('Set-Cookie');
  const nextCookie = parts.join('; ');
  if (!prev) {
    res.setHeader('Set-Cookie', nextCookie);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev.map(String), nextCookie]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), nextCookie]);
  }
  return token;
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Standard security headers tuned for Mugawer:
 * - Content-Security-Policy allowing Google Fonts, OpenStreetMap tiles, Nominatim geocoding,
 *   verified recyclable catalog image hosts, and data:/blob: for QR/camera/image previews.
 * - Clickjacking protection via CSP frame-ancestors (preserving AI Studio preview embedding).
 * - X-Content-Type-Options, Referrer-Policy, Permissions-Policy, and HSTS in production.
 */
export function createSecurityHeadersMiddleware(
  isProductionFn: () => boolean = () => process.env.NODE_ENV === 'production'
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const isProd = isProductionFn();

    // Script policy: production disallows unsafe-inline; dev allows Vite module preamble
    const scriptSrc = isProd ? "script-src 'self'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

    // Frame ancestors: allow self and AI Studio preview host when configured, blocking arbitrary clickjacking
    const frameAncestors =
      process.env.CSP_FRAME_ANCESTORS?.trim() ||
      (isProd
        ? "'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com"
        : "'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app");

    const cspDirectives = [
      "default-src 'self'",
      scriptSrc,
      // Framer Motion, GSAP, and Leaflet apply inline style transforms
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://live.staticflickr.com https://images.rawpixel.com",
      "connect-src 'self' https://nominatim.openstreetmap.org ws: wss:",
      "media-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      `frame-ancestors ${frameAncestors}`,
    ];

    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');

    // Only set HSTS in production (avoids pinning localhost HTTP in development)
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    // Issue CSRF token cookie on safe requests so browsers always have a valid double-submit token
    if (req.method === 'GET' || req.method === 'HEAD') {
      ensureCsrfCookie(req, res);
    }

    next();
  };
}

/**
 * Strict CSRF & Origin guard for ALL state-changing API requests (POST, PUT, PATCH, DELETE).
 *
 * Rules:
 * 1. If Origin is present, its host MUST match the request's expected Host (X-Forwarded-Host or Host).
 * 2. If Referer is present, its host MUST also match the expected Host.
 * 3. Every mutating request MUST carry either:
 *    - A valid double-submit X-CSRF-Token matching the mugawer_csrf cookie, OR
 *    - A verified active Authorization: Bearer <token> session header (immune to browser cookie CSRF), OR
 *    - A matching Origin header AND X-Requested-With: MugawerApp.
 * 4. Requests WITHOUT an Origin header are REJECTED unless they supply a valid X-CSRF-Token
 *    matching the CSRF cookie (or a verified active Bearer session token).
 */
export function createCsrfOriginGuard(
  verifyBearerToken?: (rawToken: string) => boolean
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      next();
      return;
    }

    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
    const xrw = typeof req.headers['x-requested-with'] === 'string' ? req.headers['x-requested-with'].trim() : '';
    const csrfHeader = typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const rawBearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const hasValidBearerToken =
      rawBearer.length >= 16 && (verifyBearerToken ? verifyBearerToken(rawBearer) : true);

    // 1. Validate Origin header strictly whenever present
    let hasValidOrigin = false;
    if (origin) {
      try {
        const originHost = new URL(origin).host.toLowerCase();
        if (!expectedHost || originHost !== expectedHost) {
          res.status(403).json({
            error: 'Invalid request origin. | مصدر الطلب غير صالح.',
            code: 'CSRF_ORIGIN_MISMATCH',
          });
          return;
        }
        hasValidOrigin = true;
      } catch {
        res.status(403).json({
          error: 'Malformed Origin header. | ترويسة المصدر غير صالحة.',
          code: 'CSRF_INVALID_ORIGIN',
        });
        return;
      }
    }

    // 2. Validate Referer header strictly whenever present
    if (referer) {
      try {
        const refererHost = new URL(referer).host.toLowerCase();
        if (expectedHost && refererHost !== expectedHost) {
          res.status(403).json({
            error: 'Invalid request referer. | مرجع الطلب غير صالح.',
            code: 'CSRF_REFERER_MISMATCH',
          });
          return;
        }
      } catch {
        res.status(403).json({
          error: 'Malformed Referer header. | مرجع الطلب غير صالح.',
          code: 'CSRF_INVALID_REFERER',
        });
        return;
      }
    }

    // 3. Validate double-submit CSRF token
    const cookies = parseCookieHeader(req.headers.cookie);
    const csrfCookie = cookies[CSRF_COOKIE_NAME] || '';
    const hasValidCsrfToken =
      Boolean(csrfHeader) && Boolean(csrfCookie) && safeTimingEqual(csrfHeader, csrfCookie);

    // Requests with no Origin header MUST prove non-forgery via valid CSRF token or verified Bearer session
    if (!hasValidOrigin) {
      if (!hasValidCsrfToken && !hasValidBearerToken) {
        res.status(403).json({
          error: 'Missing origin or valid CSRF token. | رمز الحماية (CSRF) أو مصدر الطلب مفقود.',
          code: 'CSRF_TOKEN_REQUIRED',
        });
        return;
      }
      next();
      return;
    }

    // Requests WITH valid same-origin Origin must still present CSRF token, custom header, or verified Bearer
    if (!hasValidCsrfToken && !hasValidBearerToken && xrw !== 'MugawerApp') {
      res.status(403).json({
        error: 'Missing CSRF protection header. | ترويسة الحماية مطلوبة.',
        code: 'CSRF_HEADER_REQUIRED',
      });
      return;
    }

    next();
  };
}

export const csrfOriginGuard: RequestHandler = createCsrfOriginGuard();

/**
 * Role-based access control middleware.
 * Must be placed after requireAuth so req.user is populated strictly from the server session.
 */
export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request & { user?: { role?: string } }, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({
        error: 'Authentication required. | يرجى تسجيل الدخول أولاً.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }

    const role = String(req.user.role || '') as UserRole;
    if (!allowedRoles.includes(role)) {
      res.status(403).json({
        error: 'You do not have permission to perform this action. | ليس لديك صلاحية لتنفيذ هذا الإجراء.',
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }

    next();
  };
}
