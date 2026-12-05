import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-plus-jakarta',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-dm-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: 'Puget Sound Career Radar',
  description:
    'Greater Seattle & Puget Sound early-career technology job discovery, transit-corridor qualification, durable two-hour cadence, and high-thinking market analysis.',
  openGraph: {
    title: 'Puget Sound Career Radar',
    description:
      'Greater Seattle & Puget Sound early-career technology job discovery, transit-corridor qualification, durable two-hour cadence, and high-thinking market analysis.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Puget Sound Career Radar',
    description:
      'Greater Seattle & Puget Sound early-career technology job discovery, transit-corridor qualification, durable two-hour cadence, and high-thinking market analysis.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
