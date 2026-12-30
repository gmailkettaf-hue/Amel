import { useArtisanDashboard } from "./useArtisanDashboard";
import ArtisanDashboardView from "./screens/ArtisanDashboardView";
import { getCoreAppUrl } from "@amal/ui";

const coreAppUrl = getCoreAppUrl();

export default function App() {
  const dashboard = useArtisanDashboard();
  return <ArtisanDashboardView dashboard={dashboard} coreAppUrl={coreAppUrl} />;
}
