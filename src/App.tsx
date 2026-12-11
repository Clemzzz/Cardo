import { lazy, Suspense, useEffect } from 'react';
import { hasSavedProjects } from './core/projectLibrary';
import { navigate, useAppRoute } from './router';
import { useTheme } from './ui/theme';
import LandingPage from './ui/pages/LandingPage';

const EditorPage = lazy(() => import('./ui/pages/EditorPage'));
const StartPage = lazy(() => import('./ui/pages/StartPage'));

export default function App() {
  const route = useAppRoute();
  const { isDark } = useTheme();
  const shouldRedirectStart = route === 'start' && !hasSavedProjects();

  useEffect(() => {
    if (shouldRedirectStart) {
      navigate('/editor?new=1', { replace: true });
    }
  }, [shouldRedirectStart]);

  useEffect(() => {
    if (route === 'editor') {
      document.title = 'Cardo — Éditeur Merise (MCD, MLD, SQL)';
    } else if (route === 'start') {
      document.title = 'Cardo — Démarrer un projet Merise';
    } else {
      document.title = 'Cardo — Modélise tes bases de données Merise (MCD, MLD, SQL)';
    }
  }, [route]);

  const fallback = (
    <div
      className={`flex h-screen w-screen items-center justify-center gap-3 text-sm font-medium ${
        isDark ? 'bg-[#0F1117] text-[#CBD5E1]' : 'bg-[#F8FAFC] text-[#475569]'
      }`}
    >
      <img src="/logo.png" alt="" className="h-6 w-6 object-contain" />
      <span>Chargement…</span>
    </div>
  );

  if (route === 'editor') {
    return (
      <Suspense fallback={fallback}>
        <EditorPage />
      </Suspense>
    );
  }

  if (route === 'start') {
    if (shouldRedirectStart) return null;
    return (
      <Suspense fallback={fallback}>
        <StartPage />
      </Suspense>
    );
  }

  return <LandingPage />;
}
