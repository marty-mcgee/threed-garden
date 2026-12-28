import { PageHeadingText } from '@/components/layout/AppPageTitle';
import { TrafficMapDashboard } from '@/components/traffic/dashboard/TrafficMapDashboard';

export const metadata = {
  description: 'Traffic incidents and closures in California',
};

export default function TrafficPage() {
  return (
    <div>
      <div className="border-b border-foreground/15 px-[13px] pt-2 pb-[7px] [overflow-wrap:anywhere]">
        <h1 className="text-2xl font-bold"><PageHeadingText>Traffic Dashboard</PageHeadingText></h1>
        <p className="text-muted-foreground">
          Traffic incidents and closures in California
        </p>
      </div>

      <TrafficMapDashboard />
    </div>
  );
}
