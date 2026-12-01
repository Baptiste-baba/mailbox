import { MAIL_FRAME_PATH, MAIL_FRAME_POLICY } from '@mailbox/shared';
import type { NextFunction, Request, Response } from 'express';

// Everything comes from the app itself: no inline script or style, no remote image (tracking
// pixels included), and no other site may embed the app in a frame.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// The page a mail is shown in, which only the app may show in a frame: a page cannot say so itself.
const MAIL_FRAME_PAGE_POLICY = `${MAIL_FRAME_POLICY}; frame-ancestors 'self'`;

const SECURITY_HEADERS = {
  // A link opened from a mail must not tell the site it leads to where it was clicked.
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

export function setSecurityHeaders(request: Request, response: Response, next: NextFunction): void {
  response.set({
    ...SECURITY_HEADERS,
    'Content-Security-Policy':
      request.path === MAIL_FRAME_PATH ? MAIL_FRAME_PAGE_POLICY : CONTENT_SECURITY_POLICY,
  });
  next();
}
