/** True when the roles include platform administration (admin or super_admin). */
export function isAdminRole(roles: readonly string[]): boolean {
  return roles.includes("admin") || roles.includes("super_admin");
}
