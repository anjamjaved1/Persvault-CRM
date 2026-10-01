import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import './workspace.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Persvault - Your personal vault',
  description: 'Your personal vault. Organize your accounts, credentials, websites, and business details in one encrypted workspace.',
  manifest: '/manifest.webmanifest',
  icons: {icon:{url:'/persvault-favicon.webp',type:'image/webp'},shortcut:'/persvault-favicon.webp',apple:'/icons/apple-touch-icon.png'},
  appleWebApp: {capable:true,title:'Persvault',statusBarStyle:'default'},
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
