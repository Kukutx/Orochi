import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/app/providers';
import { PRODUCT_NAME } from '@/lib/config';
import '@/styles/globals.css';

export const metadata: Metadata = {
  // 页面都是客户端组件，各页的标签页标题由 useDocumentTitle 在客户端设置；这里是默认值和服务端页面（例如 404）用的模板。
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  description: 'Work together with a team of AI agents: chat, tasks, approvals and automation.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

/** The language is chosen in the browser (see Providers), which also sets `lang`: the prerendered pages hold no text. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html data-theme='vercel' suppressHydrationWarning>
      <body className='min-h-svh antialiased'>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
