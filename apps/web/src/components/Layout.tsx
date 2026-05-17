import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import NavBar from './NavBar';

export default function Layout({ children }: { children: ReactNode }): JSX.Element {
  const location = useLocation();
  const maxWidth =
    location.pathname === '/' || location.pathname === '/demo' ? 'max-w-6xl' : 'max-w-3xl';

  return (
    <div className="min-h-full flex flex-col">
      <NavBar />
      <main className={`flex-1 mx-auto w-full ${maxWidth} px-4 py-6`}>{children}</main>
      <footer className="px-4 py-4 text-xs text-white/60 text-center">
        72Saat — offline earthquake copilot (Phase 1)
      </footer>
    </div>
  );
}
