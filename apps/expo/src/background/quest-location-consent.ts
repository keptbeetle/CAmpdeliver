/** A missing value retains legacy best-effort alerts, never ongoing tracking. */
export const questLocationConsentKey = (userId: string) =>
  `campdeliver.quest-location-consent.v1.${userId}`;
