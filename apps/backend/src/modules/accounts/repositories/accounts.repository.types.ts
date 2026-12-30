export interface AccountRow {
  id: string;
  phone: string | null;
  display_name: string;
  status: "pending_verification" | "active" | "suspended";
  phone_verified_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface CredentialRow {
  user_id: string;
  password_hash: string;
}

export interface VerificationRow {
  id: string;
  user_id: string;
  phone: string;
  token_hash: string;
  attempts: number;
  expires_at: number;
  consumed_at: number | null;
  locked_until: number | null;
}

export interface SessionInput {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: number;
  createdAt: number;
  ip: string;
  userAgent: string | null;
}

export interface SessionRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  expires_at: number;
  revoked_at: number | null;
}

async function retrySqliteBusy<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/SQLITE_BUSY|database is locked/i.test(message) || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 25 * (2 ** attempt)));
    }
  }
}

export async function retrySqliteBusy<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/SQLITE_BUSY|database is locked/i.test(message) || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 25 * (2 ** attempt)));
    }
  }
}
