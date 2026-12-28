// app/layout.tsx
import type { Metadata } from "next";
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { Providers } from "./providers";
import "./globals.css";
import { inter } from "./fonts";
import AppPageTitle from '@/components/layout/AppPageTitle';
import { readMetaTags } from '@/libraries/services/settings/meta-tags';
import { appTitlePrefix, defaultMetaTags } from '@/libraries/config/meta-tags';
import { publicDiscoveryMetadata } from '@/libraries/config/public-discovery';
// import { NowPlayingBar } from '@/components/multimedia/NowPlayingBar';

const readPageMetaTags = cache(async () => {
  try { return await readMetaTags(); }
  catch {
    // Optional metadata must not make the App unavailable during a Settings outage.
    console.warn('App meta tags unavailable; using established metadata defaults.');
    return defaultMetaTags();
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  return publicDiscoveryMetadata(await readPageMetaTags(), requestHeaders.get('x-threed-page-path') ?? '/');
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const storedTheme = (await cookies()).get('threed-theme')?.value;
  const settings = await readPageMetaTags();
  const initialTheme = storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system'
    ? storedTheme
    : 'dark';
  // A server cannot inspect the browser's color-scheme media query. System
  // therefore begins from the App's dark default and synchronizes on mount.
  const initialResolvedTheme = initialTheme === 'light' ? 'light' : 'dark';

  return (
    <html
      lang="en"
      className={`${inter.variable} ${initialResolvedTheme}`}
      suppressHydrationWarning
    >
      <body>
        <AppPageTitle
          titlePrefix={appTitlePrefix(settings)}
          appIcon={settings.enabled ? settings.appIcon : undefined}
          headerName={settings.enabled ? settings.headerName : undefined}
          pages={settings.enabled ? settings.pages : undefined}
        >
          <Providers initialTheme={initialTheme} initialResolvedTheme={initialResolvedTheme}>
            {children}

            {/* Global player - always visible */}
            {/* <NowPlayingBar /> */}
          </Providers>
        </AppPageTitle>
      </body>
    </html>
  );
}
