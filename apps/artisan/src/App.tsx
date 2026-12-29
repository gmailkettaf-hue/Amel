import { useArtisanDashboard } from "./useArtisanDashboard";
import ArtisanDashboardView from "./screens/ArtisanDashboardView";

const coreEnvironment = (import.meta as ImportMeta & { env?: { VITE_CORE_APP_URL?: string; DEV?: boolean } }).env ?? {};
const coreAppUrl = coreEnvironment.VITE_CORE_APP_URL?.trim() || (coreEnvironment.DEV ? `${window.location.protocol}//${window.location.host}/` : "https://amal-core.pages.dev/");

export default function App() {
  const dashboard = useArtisanDashboard();
  return <ArtisanDashboardView dashboard={dashboard} coreAppUrl={coreAppUrl} />;
}
