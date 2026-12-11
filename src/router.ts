import { useEffect, useState, type MouseEvent } from 'react';

export type AppRoute = 'home' | 'start' | 'editor';

export function resolveRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/editor') return 'editor';
  if (normalized === '/start') return 'start';
  return 'home';
}

export function navigate(to: string, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  const targetUrl = new URL(to, window.location.origin);
  const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const targetHref = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;

  if (currentHref !== targetHref) {
    if (options?.replace) {
      window.history.replaceState({}, '', targetHref);
    } else {
      window.history.pushState({}, '', targetHref);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
  }

  if (!targetUrl.hash) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

export function handleSpaNavigation(e: MouseEvent<HTMLAnchorElement>, to: string): void {
  if (
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  ) {
    return;
  }
  e.preventDefault();
  navigate(to);
}

export function useAppRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window === 'undefined') return 'home';
    const params = new URLSearchParams(window.location.search);
    const current = resolveRoute(window.location.pathname);
    // Preserve legacy shared links like /?room=sae-xxx by forwarding seamlessly to /editor?room=sae-xxx
    if (current === 'home' && params.has('room')) {
      const nextUrl = `/editor${window.location.search}`;
      window.history.replaceState({}, '', nextUrl);
      return 'editor';
    }
    return current;
  });

  useEffect(() => {
    const syncRoute = () => {
      const params = new URLSearchParams(window.location.search);
      const next = resolveRoute(window.location.pathname);
      if (next === 'home' && params.has('room')) {
        window.history.replaceState({}, '', `/editor${window.location.search}`);
        setRoute('editor');
        return;
      }
      setRoute(next);
    };

    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  return route;
}
