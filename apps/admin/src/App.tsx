import { useAdminDashboard } from "./useAdminDashboard";
import AdminDashboardView from "./screens/AdminDashboardView";
import { getCoreAppUrl } from "@amal/ui";

const coreAppUrl = getCoreAppUrl();

export default function App() {
  const dashboard = useAdminDashboard();
  return <AdminDashboardView dashboard={dashboard} coreAppUrl={coreAppUrl} />;
}
