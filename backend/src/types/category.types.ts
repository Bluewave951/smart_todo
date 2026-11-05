/** Row shape returned by SQL Server (snake_case, matches dbo.categories). */
export interface CategoryRow {
  id: number;
  name: string;
  color: string | null;
  created_at: Date;
  updated_at: Date;
}

/** Category shape exposed by the API (camelCase). */
export interface Category {
  id: number;
  name: string;
  color: string | null; // "#RRGGBB" (upper-case)
  createdAt: string; // ISO 8601 UTC
  updatedAt: string; // ISO 8601 UTC
}

/** Validated body of POST /api/categories and PUT /api/categories/:id (full replace). */
export interface CategoryInput {
  name: string;
  color: string | null; // omitted / null -> null
}
