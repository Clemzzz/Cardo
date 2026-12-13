import { lazy, Suspense, useEffect } from 'react';
import { useAppRoute } from './router';
import { useTheme } from './ui/theme';
import StartPage from './ui/pages/StartPage';

const EditorPage = lazy(() => import('./ui/pages/EditorPage'));

export default function App() {
  const route = useAppRoute();
  const { isDark } = useTheme();

  useEffect(() => {
    document.title = 'Cardo';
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

  return <StartPage />;
}
