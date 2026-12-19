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
const JWT_AUDIENCE = "hospital-app";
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
export function signAccessToken(userId: number, sessionId: number): string {
  return jwt.sign({ sid: sessionId }, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: String(userId),
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

interface AccessSession {
  userId: number;
  sessionId: number;
}

function verifyAccessToken(token: string): AccessSession {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      typeof payload === "object" &&
      typeof payload.sub === "string" &&
      typeof payload.exp === "number" &&
      typeof payload.sid === "number"
    ) {
      const userId = Number(payload.sub);
      const sessionId = payload.sid;
      const validId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2147483647;
      if (validId(userId) && validId(sessionId)) return { userId, sessionId };
    }
  } catch {
    // The same 401 covers every token verification failure.
  }
  throw new UnauthorizedError("Invalid or expired access token");
}

export async function authenticateAccessToken(token: string): Promise<number> {
  const { userId, sessionId } = verifyAccessToken(token);
  const session = await prisma.refreshSession.findFirst({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { active: true },
    },
    select: { id: true },
  });
  if (!session) throw new UnauthorizedError("Session has ended. Sign in again.");
  return userId;
}

// Refresh tokens are 32 random bytes, too many to guess, so a fast SHA-256 is enough
// (bcrypt is for human passwords). Only the hash is stored: a leaked table cannot be replayed.
function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function issueTokens(db: Db, userId: number, familyId?: string): Promise<TokenPair> {
  const refreshToken = (await randomBytesAsync(32)).toString("base64url");
  const session = await db.refreshSession.create({
    data: {
      userId,
      familyId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
    select: { id: true },
  });
  return {
    tokenType: "Bearer",
    accessToken: signAccessToken(userId, session.id),
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
  };
}

async function assertHasActiveMembership(db: Db, userId: number): Promise<void> {
  const memberships = await db.membership.count({ where: { userId, active: true } });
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
  return prisma.$transaction(async (tx) => {
    await lockAccount(tx, user.id);
    const current = await tx.user.findUnique({ where: { id: user.id }, select: { active: true } });
    if (!current?.active) throw new UnauthorizedError("Invalid email or password");
    await assertHasActiveMembership(tx, user.id);
    await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return issueTokens(tx, user.id);
  });
}

// Serialize login, refresh, and logout for the same account. Logout can then revoke
// a session family even when a refresh just replaced its token.
export async function lockAccount(tx: Db, userId: number): Promise<void> {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
}

export async function refreshTokens(input: RefreshTokenInput): Promise<TokenPair> {
  const tokenHash = hashRefreshToken(input.refreshToken);
  const owner = await prisma.refreshSession.findUnique({
    where: { tokenHash },
    select: { userId: true },
  });
  if (!owner) throw new UnauthorizedError("Invalid refresh token");

  const result = await prisma.$transaction(async (tx) => {
    await lockAccount(tx, owner.userId);
    const session = await tx.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: { select: { active: true } } },
    });
    const now = new Date();
    if (!session || session.expiresAt <= now || !session.user.active) return null;
    if (session.rotatedAt) {
      const liveFamily = await tx.refreshSession.findFirst({
        where: {
          userId: session.userId,
          familyId: session.familyId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (liveFamily) {
        await tx.refreshSession.updateMany({
          where: { userId: session.userId, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      return null;
    }
    if (session.revokedAt) return null;
    await assertHasActiveMembership(tx, session.userId);
    await tx.refreshSession.update({
      where: { id: session.id },
      data: { rotatedAt: now, revokedAt: now },
    });
    return issueTokens(tx, session.userId, session.familyId);
  });
  // Throw after the transaction commits so rejections do not undo revocations.
  if (!result) throw new UnauthorizedError("Invalid or expired refresh token");
  return result;
}

export async function logout(input: RefreshTokenInput): Promise<void> {
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: hashRefreshToken(input.refreshToken) },
    select: { userId: true, familyId: true },
  });
  if (!session) return;
  await prisma.$transaction(async (tx) => {
    await lockAccount(tx, session.userId);
    await tx.refreshSession.updateMany({
      where: { userId: session.userId, familyId: session.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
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
                select: {
                  key: true,
                  permissions: { select: { permission: { select: { key: true } } } },
                },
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

export async function grantedPermissions(
  actorUserId: number,
  hospitalId: number,
  db: Db = prisma,
): Promise<Set<string>> {
  const roles = await db.membershipRole.findMany({
    where: {
      hospitalId,
      membership: { userId: actorUserId, active: true, user: { active: true } },
      role: { active: true },
    },
    select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
  });
  return new Set(roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)));
}

export async function requireDelegablePermissions(
  actorUserId: number,
  hospitalId: number,
  keys: readonly string[],
  db: Db = prisma,
): Promise<void> {
  if (keys.length === 0) return;
  const granted = await grantedPermissions(actorUserId, hospitalId, db);
  if (keys.some((key) => !granted.has(key))) {
    throw new ForbiddenError("You can only manage permissions you hold in this hospital");
  }
}

// Scoped to the caller's active membership and the permission granted by an active role.
export async function hasPermission(
  userId: number,
  hospitalId: number,
  permission: PermissionKey,
  db: Db = prisma,
): Promise<boolean> {
  const grants = await db.membershipRole.count({
    where: {
      hospitalId,
      membership: { userId, active: true, user: { active: true } },
      role: { active: true, permissions: { some: { permission: { key: permission } } } },
    },
  });
  return grants > 0;
}

// Serialize changes to a hospital's access grants and recheck the caller inside the transaction.
export async function lockHospitalAccess(
  db: Db,
  hospitalId: number,
  actorUserId: number,
  permission: PermissionKey,
): Promise<void> {
  await db.$queryRaw`SELECT id FROM hospitals WHERE id = ${hospitalId} FOR UPDATE`;
  if (!(await hasPermission(actorUserId, hospitalId, permission, db))) throw new ForbiddenError();
}
