import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'SignMirror — Round-Trip QA for AI Sign Language Videos',
  description:
    'Detect high-confidence semantic drift in AI-generated ASL videos before publishing. Powered by Sign-Speak IRIS 5.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased bg-slate-50 text-slate-900">
        <a href="#main-content" className="skip-link">
          Skip to main workspace
        </a>
        {children}
      </body>
    </html>
  );
}
