import { AccountsSocialRepository } from "./accounts.repository.social";

export type {
  AccountRow,
  CredentialRow,
  VerificationRow,
  SessionInput,
  SessionRow,
} from "./accounts.repository.types";

/** Stable public repository facade; implementation is split by responsibility. */
export class AccountsRepository extends AccountsSocialRepository {}
