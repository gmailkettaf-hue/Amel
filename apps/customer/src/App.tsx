import { useCustomerDashboard } from "./useCustomerDashboard";
import CustomerDashboardView from "./screens/CustomerDashboardView";
import { getCoreAppUrl } from "@amal/ui";

const coreAppUrl = getCoreAppUrl();

export default function App() {
  const dashboard = useCustomerDashboard();
  return <CustomerDashboardView dashboard={dashboard} coreAppUrl={coreAppUrl} />;
}
