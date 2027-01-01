import mongoose, { Schema, type HydratedDocument } from 'mongoose';

export interface CachedRecipeItem {
  externalId: string;
  title: string;
  thumbnail: string;
  sourceUrl: string | null;
}

export interface IRecipeCache {
  ingredientKey: string;
  recipes: CachedRecipeItem[];
  cachedAt: Date;
}

export type RecipeCacheDocument = HydratedDocument<IRecipeCache>;

const cachedRecipeItemSchema = new Schema<CachedRecipeItem>(
  {
    externalId: { type: String, required: true },
    title: { type: String, required: true },
    thumbnail: { type: String, required: true },
    sourceUrl: { type: String, default: null },
  },
  { _id: false },
);

const recipeCacheSchema = new Schema<IRecipeCache>(
  {
    ingredientKey: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    recipes: {
      type: [cachedRecipeItemSchema],
      default: [],
    },
    cachedAt: {
      type: Date,
      default: Date.now,
      // Índice TTL de 24 horas (86400 segundos) conforme ARCHITECTURE.md
      expires: 86400,
    },
  },
  {
    collection: 'recipeCache',
  },
);

export const RecipeCacheModel: mongoose.Model<IRecipeCache> =
  (mongoose.models.RecipeCache as mongoose.Model<IRecipeCache> | undefined) ??
  mongoose.model<IRecipeCache>('RecipeCache', recipeCacheSchema);
