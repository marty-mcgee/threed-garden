import { permanentRedirect } from 'next/navigation';

export default function LegacyWalkthroughsPage() {
  permanentRedirect('/admin/projects/walkthroughs');
}
