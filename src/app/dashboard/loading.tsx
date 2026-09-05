import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";

export default function DashboardLoading() {
  return (
    <AthleteSurfaceState
      kind="loading"
      title="Loading"
      body="Getting this page ready. Your profile and saved recruiting work are unchanged."
    />
  );
}
