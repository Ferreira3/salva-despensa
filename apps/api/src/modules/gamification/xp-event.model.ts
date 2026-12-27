import mongoose, { Schema, Types, type HydratedDocument } from 'mongoose';

export const XP_EVENT_TYPES = [
  'item_saved',
  'recipe_cooked',
  'streak_bonus',
  'badge_unlocked',
] as const;

export type XpEventType = (typeof XP_EVENT_TYPES)[number];

export interface IXpEvent {
  userId: Types.ObjectId;
  type: XpEventType;
  points: number;
  description: string;
  referenceId: string | null;
  createdAt: Date;
}

export type XpEventDocument = HydratedDocument<IXpEvent>;

const xpEventSchema = new Schema<IXpEvent>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: XP_EVENT_TYPES,
      required: true,
    },
    points: {
      type: Number,
      required: true,
      min: 0,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    referenceId: {
      type: String,
      default: null,
    },
  },
  {
    collection: 'xpEvents',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

xpEventSchema.index({ userId: 1, createdAt: -1 });
xpEventSchema.index({ userId: 1, type: 1, points: 1 });

export const XpEventModel: mongoose.Model<IXpEvent> =
  (mongoose.models.XpEvent as mongoose.Model<IXpEvent> | undefined) ??
  mongoose.model<IXpEvent>('XpEvent', xpEventSchema);
