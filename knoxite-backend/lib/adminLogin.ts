export const namedAdministrators = {
  "justine@knoxite.admin": "Justine",
  "niel@knoxite.admin": "Niel",
  "chadwick@knoxite.admin": "Chadwick",
  "ashton@knoxite.admin": "Ashton",
} as const;

export function isAdminLoginId(value: string): value is keyof typeof namedAdministrators {
  return Object.hasOwn(namedAdministrators, value);
}

export const isAdminAlias = (value: string) => value.toLowerCase().endsWith("@knoxite.admin");

export function isInternalAdministrator(account: { role: string; email: string }) {
  return account.role === "ADMIN" && isAdminLoginId(account.email);
}
