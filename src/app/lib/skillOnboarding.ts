const pendingKey = (email: string) =>
  'knoxite:skill-onboarding-pending:v1:' + encodeURIComponent(email.trim().toLowerCase());
const completedKey = (id: string) => 'knoxite:skill-onboarding:v1:' + encodeURIComponent(id);
const completedThisPage = new Set<string>();

export function queueSkillOnboarding(email: string) {
  try { localStorage.setItem(pendingKey(email), "true"); } catch { /* Onboarding is optional. */ }
}

export function needsSkillOnboarding(user: { id: string; email: string }) {
  if (!user.email || completedThisPage.has(user.id)) return false;
  try {
    return localStorage.getItem(pendingKey(user.email)) === "true" &&
      localStorage.getItem(completedKey(user.id)) !== "true";
  } catch {
    return false;
  }
}

export function finishSkillOnboarding(user: { id: string; email: string }) {
  completedThisPage.add(user.id);
  try {
    localStorage.setItem(completedKey(user.id), "true");
    localStorage.removeItem(pendingKey(user.email));
  } catch { /* In-memory completion prevents a redirect loop. */ }
}
