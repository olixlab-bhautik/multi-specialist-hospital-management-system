import { createHash, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { ForbiddenError, UnauthorizedError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import type { PermissionKey } from "../roles/role.defaults.js";
import type { LoginInput, RefreshTokenInput } from "./auth.schema.js";

type Db = Prisma.TransactionClient;

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const JWT_ISSUER = "hospital-api";
// Checked when the email is unknown, so a wrong email takes as long as a wrong password
// and response times do not reveal which emails are registered.
const DUMMY_PASSWORD_HASH = "$2b$10$OstPWyqEyHgj0y62S9j6feHl2azpRQH4FsgkuDPXF40vHwM5hTnp2";

// promisify turns the callback version into one that returns a Promise; the bytes are made off the main thread.
const randomBytesAsync = promisify(randomBytes);

export interface TokenPair {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

// HS256 is one HMAC over a few bytes (microseconds), so the synchronous jwt.sign/verify do not
// hold up the event loop the way bcrypt would.
export function signAccessToken(userId: number): string {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: String(userId),
    issuer: JWT_ISSUER,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string): number {
  try {
    // Pinning the algorithm stops a forged token from choosing its own (e.g. "none").
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"], issuer: JWT_ISSUER });
    const userId = typeof payload === "object" ? Number(payload.sub) : Number.NaN;
    if (Number.isInteger(userId) && userId > 0) {
      return userId;
    }
  } catch {
    // Falls through to the 401 below: bad signature, expired, wrong issuer or malformed.
  }
  throw new UnauthorizedError("Invalid or expired access token");
}

// Refresh tokens are 32 random bytes, too many to guess, so a fast SHA-256 is enough
// (bcrypt is for human passwords). Only the hash is stored: a leaked table cannot be replayed.
function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function issueTokens(db: Db, userId: number): Promise<TokenPair> {
  const refreshToken = (await randomBytesAsync(32)).toString("base64url");
  await db.refreshSession.create({
    data: {
      userId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });
  return {
    tokenType: "Bearer",
    accessToken: signAccessToken(userId),
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
  };
}

async function assertHasActiveMembership(userId: number): Promise<void> {
  const memberships = await prisma.membership.count({ where: { userId, active: true } });
  if (memberships === 0) {
    throw new ForbiddenError("This account has no active hospital membership");
  }
}

export async function login(input: LoginInput): Promise<TokenPair> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, passwordHash: true, active: true },
  });
  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!user || !passwordMatches || !user.active) {
    // One message for every case, so callers cannot probe which emails exist.
    throw new UnauthorizedError("Invalid email or password");
  }
  await assertHasActiveMembership(user.id);

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return issueTokens(prisma, user.id);
}

// Rotation: every refresh revokes the old token and returns a new pair.
export async function refreshTokens(input: RefreshTokenInput): Promise<TokenPair> {
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: hashRefreshToken(input.refreshToken) },
    select: { id: true, userId: true, expiresAt: true, revokedAt: true, user: { select: { active: true } } },
  });
  if (!session) {
    throw new UnauthorizedError("Invalid refresh token");
  }
  if (session.revokedAt) {
    // A rotated token came back: it may have been stolen, so end every session of this user.
    await prisma.refreshSession.updateMany({
      where: { userId: session.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new UnauthorizedError("Refresh token was already used; log in again");
  }
  if (session.expiresAt <= new Date() || !session.user.active) {
    throw new UnauthorizedError("Refresh token expired; log in again");
  }
  await assertHasActiveMembership(session.userId);

  return prisma.$transaction(async (tx) => {
    // Conditional update: of two parallel refreshes with the same token, only one sees count = 1.
    const { count } = await tx.refreshSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      throw new UnauthorizedError("Invalid refresh token");
    }
    return issueTokens(tx, session.userId);
  });
}

// Always succeeds, so logout cannot be used to test whether a token exists.
export async function logout(input: RefreshTokenInput): Promise<void> {
  await prisma.refreshSession.updateMany({
    where: { tokenHash: hashRefreshToken(input.refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export interface MeDto {
  id: number;
  email: string;
  fullName: string;
  lastLoginAt: Date | null;
  memberships: {
    hospital: { id: number; name: string; code: string };
    roles: string[];
    permissions: string[];
  }[];
}

export async function getMe(userId: number): Promise<MeDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      lastLoginAt: true,
      active: true,
      memberships: {
        where: { active: true },
        orderBy: { hospitalId: "asc" },
        select: {
          hospital: { select: { id: true, name: true, code: true } },
          roles: {
            where: { role: { active: true } },
            select: {
              role: {
                select: { key: true, permissions: { select: { permission: { select: { key: true } } } } },
              },
            },
          },
        },
      },
    },
  });
  if (!user || !user.active) {
    throw new UnauthorizedError("Account not found or inactive");
  }

  const { active: _active, memberships, ...profile } = user;
  return {
    ...profile,
    memberships: memberships.map((membership) => {
      const roles = membership.roles.map((membershipRole) => membershipRole.role);
      // A Set drops permissions that two roles share.
      const permissions = new Set(
        roles.flatMap((role) => role.permissions.map((rolePermission) => rolePermission.permission.key)),
      );
      return {
        hospital: membership.hospital,
        roles: roles.map((role) => role.key).sort(),
        permissions: [...permissions].sort(),
      };
    }),
  };
}

// True when an active role of the user's active membership in this hospital grants the permission.
export async function hasPermission(
  userId: number,
  hospitalId: number,
  permission: PermissionKey,
): Promise<boolean> {
  const grants = await prisma.membershipRole.count({
    where: {
      hospitalId,
      membership: { userId, active: true, user: { active: true } },
      role: { active: true, permissions: { some: { permission: { key: permission } } } },
    },
  });
  return grants > 0;
}
