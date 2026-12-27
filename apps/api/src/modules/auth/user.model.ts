import mongoose, { Schema, type HydratedDocument } from 'mongoose';

export interface UserBadge {
  code: string;
  unlockedAt: Date;
}

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  xp: number;
  level: number;
  streakDays: number;
  lastActivityDate: string | null;
  totalSavedEstimate: number;
  badges: UserBadge[];
  createdAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const userBadgeSchema = new Schema<UserBadge>(
  {
    code: { type: String, required: true },
    unlockedAt: { type: Date, required: true },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    xp: {
      type: Number,
      default: 0,
      min: 0,
    },
    level: {
      type: Number,
      default: 1,
      min: 1,
    },
    streakDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActivityDate: {
      type: String,
      default: null,
    },
    totalSavedEstimate: {
      type: Number,
      default: 0,
      min: 0,
    },
    badges: {
      type: [userBadgeSchema],
      default: [],
    },
  },
  {
    collection: 'users',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export const UserModel: mongoose.Model<IUser> =
  (mongoose.models.User as mongoose.Model<IUser> | undefined) ??
  mongoose.model<IUser>('User', userSchema);
