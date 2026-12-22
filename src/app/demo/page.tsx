import { ReviewGuardDashboard } from "@/components/ReviewGuardDashboard";
import { loadDashboardInitialData } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export default async function DemoPage() {
  const data = await loadDashboardInitialData();
  return <ReviewGuardDashboard {...data} />;
}
