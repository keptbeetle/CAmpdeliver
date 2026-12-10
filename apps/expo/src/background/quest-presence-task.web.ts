export const hasQuestLocationConsent = (_userId: string) =>
  Promise.resolve(false);
export const setQuestLocationConsent = (_userId: string, _enabled: boolean) =>
  Promise.resolve();
export const syncQuestPresence = (_userId: string, _enabled: boolean) =>
  Promise.resolve(false);
export const reconcileQuestPresenceIdentity = (_userId: string | null) =>
  Promise.resolve();
