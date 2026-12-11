import { lazy, Suspense, useEffect } from 'react';
import { useAppRoute } from './router';
import { useTheme } from './ui/theme';
import LandingPage from './ui/pages/LandingPage';

const EditorPage = lazy(() => import('./ui/pages/EditorPage'));

export default function App() {
  const route = useAppRoute();
  const { isDark } = useTheme();

  useEffect(() => {
    document.title =
      route === 'editor'
        ? 'Cardo — Éditeur Merise (MCD, MLD, SQL)'
        : 'Cardo — Modélise tes bases de données Merise (MCD, MLD, SQL)';
  }, [route]);

  if (route === 'editor') {
    return (
      <Suspense
        fallback={
          <div
            className={`flex h-screen w-screen items-center justify-center gap-3 text-sm font-medium ${
              isDark ? 'bg-[#0F1117] text-[#CBD5E1]' : 'bg-[#F8FAFC] text-[#475569]'
            }`}
          >
            <img src="/logo.png" alt="" className="h-6 w-6 object-contain" />
            <span>Chargement de l'éditeur…</span>
          </div>
        }
      >
        <EditorPage />
      </Suspense>
    );
  }

  return <LandingPage />;
}
