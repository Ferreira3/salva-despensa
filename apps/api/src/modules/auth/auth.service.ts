import bcrypt from 'bcryptjs';
import { AppError } from '../../lib/errors.js';
import { signAccessToken } from '../../lib/jwt.js';
import type { LoginBody, RegisterBody } from './auth.schemas.js';
import { UserModel, type UserDocument } from './user.model.js';

const SALT_ROUNDS = 10;

export interface UserBadgeDTO {
  code: string;
  unlockedAt: string;
}

export interface UserPublicDTO {
  _id: string;
  name: string;
  email: string;
  xp: number;
  level: number;
  streakDays: number;
  lastActivityDate: string | null;
  totalSavedEstimate: number;
  badges: UserBadgeDTO[];
  createdAt: string;
}

export interface AuthResult {
  user: UserPublicDTO;
  token: string;
}

export function toUserPublicDTO(user: UserDocument): UserPublicDTO {
  return {
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    xp: user.xp,
    level: user.level,
    streakDays: user.streakDays,
    lastActivityDate: user.lastActivityDate,
    totalSavedEstimate: user.totalSavedEstimate,
    badges: user.badges.map((badge) => ({
      code: badge.code,
      unlockedAt: badge.unlockedAt.toISOString(),
    })),
    createdAt: user.createdAt.toISOString(),
  };
}

export const authService = {
  async register(input: RegisterBody): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const existingUser = await UserModel.findOne({ email: normalizedEmail }).lean();
    if (existingUser) {
      throw AppError.conflict('E-mail já cadastrado.');
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

    const user = await UserModel.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      xp: 0,
      level: 1,
      streakDays: 0,
      lastActivityDate: null,
      totalSavedEstimate: 0,
      badges: [],
    });

    const token = signAccessToken({
      sub: user._id.toString(),
      email: user.email,
    });

    return {
      user: toUserPublicDTO(user),
      token,
    };
  },

  async login(input: LoginBody): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const user = await UserModel.findOne({ email: normalizedEmail });
    if (!user) {
      throw AppError.unauthorized('Credenciais inválidas.');
    }

    const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw AppError.unauthorized('Credenciais inválidas.');
    }

    const token = signAccessToken({
      sub: user._id.toString(),
      email: user.email,
    });

    return {
      user: toUserPublicDTO(user),
      token,
    };
  },

  async getMe(userId: string): Promise<{ user: UserPublicDTO }> {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw AppError.unauthorized('Usuário não encontrado.');
    }

    return {
      user: toUserPublicDTO(user),
    };
  },
};
