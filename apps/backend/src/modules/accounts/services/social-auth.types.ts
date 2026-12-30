export type Provider = "google" | "facebook";

export interface VerifiedIdentity {
  provider: Provider;
  subject: string;
  email: string | null;
  displayName: string;
}
