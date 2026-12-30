import { AccountsServiceSocial } from "./accounts.service.social";
export { RequestMeta, SessionResponse } from "./accounts.service.types";

/** Stable public account-service facade. */
export class AccountsService extends AccountsServiceSocial {}
