import mongoose, { Schema, Types, type HydratedDocument } from 'mongoose';

export const PANTRY_UNITS = ['un', 'g', 'kg', 'ml', 'L'] as const;
export type PantryUnit = (typeof PANTRY_UNITS)[number];

export const PANTRY_STATUSES = ['active', 'consumed', 'expired', 'discarded'] as const;
export type PantryStatus = (typeof PANTRY_STATUSES)[number];

export const PANTRY_SOURCES = ['manual', 'open_food_facts'] as const;
export type PantrySource = (typeof PANTRY_SOURCES)[number];

export interface IPantryItem {
  userId: Types.ObjectId;
  name: string;
  category: string;
  quantity: number;
  unit: PantryUnit;
  expirationDate: Date;
  estimatedPrice: number;
  status: PantryStatus;
  source: PantrySource;
  externalCode: string | null;
  imageUrl: string | null;
  consumedAt: Date | null;
  discardedAt: Date | null;
  createdAt: Date;
}

export type PantryItemDocument = HydratedDocument<IPantryItem>;

const pantryItemSchema = new Schema<IPantryItem>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.1,
    },
    unit: {
      type: String,
      enum: PANTRY_UNITS,
      required: true,
    },
    expirationDate: {
      type: Date,
      required: true,
    },
    estimatedPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: PANTRY_STATUSES,
      default: 'active',
    },
    source: {
      type: String,
      enum: PANTRY_SOURCES,
      default: 'manual',
    },
    externalCode: {
      type: String,
      default: null,
    },
    imageUrl: {
      type: String,
      default: null,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    discardedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'pantryItems',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

pantryItemSchema.index({ userId: 1, status: 1, expirationDate: 1 });
pantryItemSchema.index({ userId: 1, status: 1, consumedAt: 1 });

export const PantryItemModel: mongoose.Model<IPantryItem> =
  (mongoose.models.PantryItem as mongoose.Model<IPantryItem> | undefined) ??
  mongoose.model<IPantryItem>('PantryItem', pantryItemSchema);
