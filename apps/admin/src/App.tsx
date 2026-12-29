import { useAdminDashboard } from "./useAdminDashboard";
import AdminDashboardView from "./screens/AdminDashboardView";

const coreEnvironment = (import.meta as ImportMeta & { env?: { VITE_CORE_APP_URL?: string; DEV?: boolean } }).env ?? {};
const coreAppUrl = coreEnvironment.VITE_CORE_APP_URL?.trim() || (coreEnvironment.DEV ? `${window.location.protocol}//${window.location.host}/` : "https://amal-core.pages.dev/");

export default function App() {
  const dashboard = useAdminDashboard();
  return <AdminDashboardView dashboard={dashboard} coreAppUrl={coreAppUrl} />;
}
