import { supabase } from "~/utils/auth";
import { EmptyState } from "./ui";

export function ProfileRecovery({
  expired,
  retry,
}: {
  expired: boolean;
  retry: () => void;
}) {
  return expired ? (
    <EmptyState
      icon="lock"
      title="Please sign in again"
      copy="Your session could not be verified. Sign in again to access your orders."
      actionLabel="Go to sign in"
      onAction={() => void supabase.auth.signOut({ scope: "local" })}
    />
  ) : (
    <EmptyState
      icon="wifi-off"
      title="Waiting for your account"
      copy="We couldn’t check your profile. We’ll try again when you reconnect."
      actionLabel="Try again"
      onAction={retry}
    />
  );
}
