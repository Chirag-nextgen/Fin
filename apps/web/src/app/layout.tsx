import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import './globals.css';
import { Providers } from './providers';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Fin — Paper Trading Platform',
  description:
    'Practice trading US stocks, Indian equities, crypto, forex and commodities with real-time prices and an AI market analyst.',
  keywords: ['paper trading', 'stock simulator', 'trading platform', 'learn trading'],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans bg-gray-950 text-gray-100 antialiased`}>
        <Providers>
          {children}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: '#1F2937',
                color: '#F9FAFB',
                border: '1px solid #374151',
                borderRadius: '12px',
                fontSize: '14px',
              },
              success: {
                iconTheme: { primary: '#00D4AA', secondary: '#030712' },
              },
              error: {
                iconTheme: { primary: '#FF4444', secondary: '#030712' },
              },
            }}
          />
        </Providers>
      </body>
    </html>
  );
}
