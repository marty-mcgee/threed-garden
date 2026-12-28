// app/admin/traffic/bay-area-511/page.tsx
'use client';

import { PageHeadingText } from '@/components/layout/AppPageTitle';
import { TrafficBayArea511CRUD } from '@/components/admin/traffic/bay-area-511/TrafficBayArea511CRUD';
import { Radio } from 'lucide-react';

export default function TrafficBayArea511Page() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b pb-4">
        <Radio className="w-6 h-6 text-cyan-500" />
        <div>
          <h1 className="text-2xl font-bold"><PageHeadingText>Bay Area 511</PageHeadingText></h1>
          <p className="text-sm text-muted-foreground">
            Manage 511 traffic events
          </p>
        </div>
      </div>
      <TrafficBayArea511CRUD />
    </div>
  );
}