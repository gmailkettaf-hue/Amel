import { useCustomerDashboard } from "./useCustomerDashboard";
import CustomerDashboardView from "./screens/CustomerDashboardView";

const coreEnvironment = (import.meta as ImportMeta & { env?: { VITE_CORE_APP_URL?: string; DEV?: boolean } }).env ?? {};
const coreAppUrl = coreEnvironment.VITE_CORE_APP_URL?.trim() || (coreEnvironment.DEV ? `${window.location.protocol}//${window.location.host}/` : "https://amal-core.pages.dev/");

export default function App() {
  const dashboard = useCustomerDashboard();
  return <CustomerDashboardView dashboard={dashboard} coreAppUrl={coreAppUrl} />;
}
