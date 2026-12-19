import './globals.css';
import { Figtree } from 'next/font/google';
const font = Figtree({ subsets: ['latin'], variable: '--font-sans' });
export const metadata = { title: 'CTS — Client & Team Tracking' };
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={font.variable}>
      <head><script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.cts_theme==='dark')document.documentElement.classList.add('dark')}catch(e){}" }} /></head>
      <body>{children}</body>
    </html>
  );
}
