import { NextRequest, NextResponse } from 'next/server';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from './firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

export interface AuthenticatedContext {
  ok: true;
  token: DecodedIdToken;
  user: {
    id: number;
    uid: string;
    email: string;
    displayName: string | null;
  };
}

export interface UnauthenticatedContext {
  ok: false;
  response: NextResponse;
}

export type AuthCheckResult = AuthenticatedContext | UnauthenticatedContext;

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function requireApiAuth(req: NextRequest): Promise<AuthCheckResult> {
  const authHeader = req.headers.get('authorization');
  let rawToken: string | null = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice('Bearer '.length).trim();
  } else {
    const queryToken = req.nextUrl.searchParams.get('access_token');
    if (queryToken && req.method === 'GET' && req.nextUrl.pathname.endsWith('/events')) {
      rawToken = queryToken.trim();
    }
  }

  if (!rawToken) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized: Sign in with Google to access workspace data.' },
        { status: 401 },
      ),
    };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(rawToken);
  } catch (err) {
    console.error('Firebase ID token verification failed:', err);
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized: Session token is invalid or expired.' },
        { status: 401 },
      ),
    };
  }

  const email = decoded.email || `${decoded.uid}@user.local`;
  const user = await getOrCreateUser(decoded.uid, email, decoded.name ?? null);
  return {
    ok: true,
    token: decoded,
    user: {
      id: user.id,
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
    },
  };
}
