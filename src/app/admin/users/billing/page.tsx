import { permanentRedirect } from 'next/navigation';

export default async function LegacyBillingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') query.append(key, value);
    else for (const entry of value ?? []) query.append(key, entry);
  }
  permanentRedirect(query.size ? '/admin/billing?' + query : '/admin/billing');
}
