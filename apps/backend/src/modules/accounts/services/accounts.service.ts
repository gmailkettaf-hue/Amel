import { AccountsServiceSocial } from "./accounts.service.social";
export type { RequestMeta, SessionResponse } from "./accounts.service.types";

/** Stable public account-service facade. */
export class AccountsService extends AccountsServiceSocial {}
