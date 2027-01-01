import type { AmalSession } from "@amal/ui";
import ArtisanLauncher from "./ArtisanLauncher";

type Props = {
  session: AmalSession | null;
  sponsored?: unknown[];
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
};

/** Compatibility entry for the existing shell; the artisan launcher owns the home experience. */
export default function CoreLauncher({ session, authLoading, authError, onAuthenticated, onNavigate }: Props) {
  return (
    <ArtisanLauncher
      session={session}
      authLoading={authLoading}
      authError={authError}
      onAuthenticated={onAuthenticated}
      onNavigate={onNavigate}
    />
  );
}
