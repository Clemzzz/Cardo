import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Layers,
  LayoutDashboard,
  Monitor,
  Moon,
  Network,
  Share2,
  Sun,
} from 'lucide-react';
import { handleSpaNavigation } from '../../router';
import { useTheme } from '../theme';
import { EditorPreview } from '../components/EditorPreview';

const GITHUB_URL = 'https://github.com/Clemzzz/Cardo';
// TODO: Remplacer par l'URL du portfolio quand il sera prêt
const PORTFOLIO_URL = '#';

interface FeatureItem {
  title: string;
  description: string;
  icon: typeof Network;
}

const FEATURES: FeatureItem[] = [
  {
    title: 'MCD visuel',
    description: 'Entités, associations, héritage, contraintes et commentaires.',
    icon: Network,
  },
  {
    title: 'MLD et SQL automatiques',
    description: 'Génération en un clic vers PostgreSQL, MySQL, SQLite, Oracle ou SQL Server.',
    icon: Database,
  },
  {
    title: 'Cohérence Merise',
    description: 'Vérification en direct des erreurs et avertissements du modèle.',
    icon: CheckCircle2,
  },
  {
    title: 'Tous les modèles',
    description: 'Dictionnaire de données, MCC, MCT et MOT réunis au même endroit.',
    icon: Layers,
  },
  {
    title: 'Auto-layout',
    description: 'Organisation automatique et lisible du schéma en un clic.',
    icon: LayoutDashboard,
  },
  {
    title: 'Export et partage',
    description: 'Exporte en SQL, PNG, SVG, JSON ou Win’Design et partage en temps réel.',
    icon: Share2,
  },
  {
    title: 'Mode sombre',
    description: 'Bascule instantanément entre thème clair et thème sombre.',
    icon: Moon,
  },
];

const STEPS = [
  {
    number: '1',
    title: 'Dessine ton MCD',
    description: 'Place tes entités, attributs, associations et cardinalités directement sur le canevas.',
  },
  {
    number: '2',
    title: 'Génère le MLD',
    description: 'Cardo traduit automatiquement ton schéma en tables relationnelles et clés étrangères.',
  },
  {
    number: '3',
    title: 'Exporte ton SQL',
    description: 'Récupère un script DDL propre, prêt à exécuter dans le SGBD de ton choix.',
  },
];

function RevealOnScroll({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-visible={visible ? 'true' : 'false'} className={`cardo-reveal ${className}`}>
      {children}
    </div>
  );
}

export default function LandingPage() {
  const { isDark, toggleTheme } = useTheme();
  const currentYear = new Date().getFullYear();

  const focusRing =
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ' +
    (isDark ? 'focus-visible:ring-offset-[#0F1117]' : 'focus-visible:ring-offset-[#F8FAFC]');

  const primaryBtnCls = `inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-white font-medium hover:bg-[#1D4ED8] transition cursor-pointer ${focusRing}`;

  const secondaryBtnCls = `inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition cursor-pointer ${
    isDark
      ? 'border-[#3F3F46] bg-[#18181B] text-[#E2E8F0] hover:bg-[#27272A]'
      : 'border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F8FAFC]'
  } ${focusRing}`;

  const iconBtnCls = `p-2 rounded-lg transition cursor-pointer ${
    isDark
      ? 'text-[#94A3B8] hover:bg-white/10 hover:text-white'
      : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
  } ${focusRing}`;

  const cardCls = `rounded-xl border transition-colors ${
    isDark
      ? 'bg-[#18181B] border-[#27272A] hover:border-[#3F3F46]'
      : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
  }`;

  const mutedText = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';

  return (
    <div
      className={`min-h-screen cardo-dot-grid flex flex-col ${
        isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
      }`}
    >
      {/* Skip link for keyboard navigation */}
      <a
        href="#contenu-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium text-white"
      >
        Aller au contenu principal
      </a>

      {/* Sticky Navigation Bar */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isDark
            ? 'bg-[#18181B]/90 border-[#27272A]'
            : 'bg-white/90 border-[#E2E8F0]'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => handleSpaNavigation(e, '/')}
            className={`flex items-center gap-2.5 rounded-lg py-1 font-semibold tracking-tight text-[15px] shrink-0 ${focusRing}`}
          >
            <img src="/logo.png" alt="Logo Cardo" className="h-7 w-7 object-contain shrink-0" />
            <span>Cardo</span>
          </a>

          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-6">
            <a
              href="#fonctionnalites"
              className={`text-[13px] font-medium transition rounded-md px-1 py-0.5 ${
                isDark
                  ? 'text-[#CBD5E1] hover:text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              } ${focusRing}`}
            >
              Fonctionnalités
            </a>
            <a
              href="#exemple"
              className={`text-[13px] font-medium transition rounded-md px-1 py-0.5 ${
                isDark
                  ? 'text-[#CBD5E1] hover:text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              } ${focusRing}`}
            >
              Exemple
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className={iconBtnCls}
            >
              {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>

            <a
              href="/editor"
              onClick={(e) => handleSpaNavigation(e, '/editor')}
              className={`${primaryBtnCls} px-3.5 py-1.5 text-[13px]`}
            >
              Ouvrir l'éditeur
            </a>
          </div>
        </div>
      </header>

      <main id="contenu-principal" className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 pt-14 sm:pt-20 pb-10 sm:pb-14 text-center">
          <div className="flex justify-center mb-5">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium ${
                isDark
                  ? 'bg-[#18181B] border-[#27272A] text-[#CBD5E1]'
                  : 'bg-white border-[#E2E8F0] text-[#334155]'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
              Gratuit • Sans inscription
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] max-w-3xl mx-auto">
            Modélise tes bases de données, sans prise de tête
          </h1>

          <p className={`mt-5 text-[15px] sm:text-lg leading-relaxed max-w-2xl mx-auto ${mutedText}`}>
            Dessine ton MCD, génère le MLD et le SQL automatiquement, avec une vérification de cohérence Merise en direct.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="/editor"
              onClick={(e) => handleSpaNavigation(e, '/editor')}
              className={`${primaryBtnCls} w-full sm:w-auto px-5 py-2.5 text-[14px]`}
            >
              <span>Ouvrir l'éditeur</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>

            <a
              href="/editor?example=commandes"
              onClick={(e) => handleSpaNavigation(e, '/editor?example=commandes')}
              className={`${secondaryBtnCls} w-full sm:w-auto px-5 py-2.5 text-[14px]`}
            >
              Voir un exemple
            </a>
          </div>

          <p
            className={`mt-4 flex md:hidden items-center justify-center gap-1.5 text-xs ${
              isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'
            }`}
          >
            <Monitor className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>L'éditeur est plus confortable sur ordinateur.</span>
          </p>
        </section>

        {/* Product Preview Section */}
        <section id="exemple" aria-label="Aperçu de l'éditeur Cardo" className="mx-auto max-w-6xl px-4 sm:px-6 pb-16 sm:pb-24 scroll-mt-20">
          <RevealOnScroll>
            <EditorPreview isDark={isDark} />
          </RevealOnScroll>
        </section>

        {/* Features Section */}
        <section
          id="fonctionnalites"
          aria-labelledby="titre-fonctionnalites"
          className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 scroll-mt-16"
        >
          <RevealOnScroll>
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <h2 id="titre-fonctionnalites" className="text-2xl sm:text-3xl font-bold tracking-tight">
                Pensé pour la méthode Merise
              </h2>
              <p className={`mt-2.5 text-[15px] leading-relaxed ${mutedText}`}>
                L'essentiel d'un studio de modélisation moderne, directement dans ton navigateur.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-4">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className={`${cardCls} w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc(25%-0.75rem)] p-5 flex flex-col gap-3`}
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                        isDark
                          ? 'bg-[#2563EB]/20 text-[#60A5FA]'
                          : 'bg-[#EFF6FF] text-[#2563EB]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-[15px] font-semibold tracking-tight">{feature.title}</h3>
                      <p className={`mt-1 text-[13.5px] leading-relaxed ${mutedText}`}>
                        {feature.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </RevealOnScroll>
        </section>

        {/* How It Works Section */}
        <section aria-labelledby="titre-etapes" className="mx-auto max-w-5xl px-4 sm:px-6 py-14 sm:py-20">
          <RevealOnScroll>
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <h2 id="titre-etapes" className="text-2xl sm:text-3xl font-bold tracking-tight">
                Comment ça marche
              </h2>
              <p className={`mt-2.5 text-[15px] leading-relaxed ${mutedText}`}>
                Du schéma conceptuel au script SQL en trois étapes.
              </p>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {STEPS.map((step, index) => (
                <li key={step.number} className="relative flex">
                  <div className={`${cardCls} p-6 flex-1 flex flex-col gap-3`}>
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-[13px] font-semibold ${
                          isDark
                            ? 'bg-[#2563EB]/20 text-[#60A5FA]'
                            : 'bg-[#EFF6FF] text-[#2563EB]'
                        }`}
                      >
                        {step.number}
                      </span>
                      {index < STEPS.length - 1 && (
                        <ArrowRight
                          className={`hidden md:block h-4 w-4 ${
                            isDark ? 'text-[#52525B]' : 'text-[#CBD5E1]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <h3 className="text-[16px] font-semibold tracking-tight">{step.title}</h3>
                    <p className={`text-[13.5px] leading-relaxed ${mutedText}`}>{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </RevealOnScroll>
        </section>

        {/* Final Call To Action */}
        <section aria-labelledby="titre-cta" className="mx-auto max-w-4xl px-4 sm:px-6 pt-8 pb-20 sm:pb-24">
          <RevealOnScroll>
            <div
              className={`rounded-xl border px-6 py-10 sm:px-10 sm:py-12 text-center ${
                isDark
                  ? 'bg-[#18181B] border-[#27272A]'
                  : 'bg-white border-[#E2E8F0]'
              }`}
            >
              <h2 id="titre-cta" className="text-2xl sm:text-3xl font-bold tracking-tight">
                Prêt à modéliser ?
              </h2>
              <p className={`mt-2.5 text-[15px] max-w-lg mx-auto ${mutedText}`}>
                Lance l'éditeur directement dans ton navigateur, gratuitement et sans inscription.
              </p>
              <div className="mt-6 flex justify-center">
                <a
                  href="/editor"
                  onClick={(e) => handleSpaNavigation(e, '/editor')}
                  className={`${primaryBtnCls} px-5 py-2.5 text-[14px]`}
                >
                  <span>Ouvrir l'éditeur</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
              <p
                className={`mt-3.5 flex md:hidden items-center justify-center gap-1.5 text-xs ${
                  isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>L'éditeur est plus confortable sur ordinateur.</span>
              </p>
            </div>
          </RevealOnScroll>
        </section>
      </main>

      {/* Footer */}
      <footer
        className={`border-t ${
          isDark
            ? 'bg-[#18181B] border-[#27272A] text-[#94A3B8]'
            : 'bg-white border-[#E2E8F0] text-[#64748B]'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 py-6 text-[13px]">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Logo Cardo" className="h-6 w-6 object-contain shrink-0" />
            <span className={`font-semibold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>Cardo</span>
            <span aria-hidden="true">·</span>
            <span>Créé par Clément</span>
          </div>

          <div className="flex items-center gap-5">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className={`transition rounded px-1 py-0.5 ${
                isDark ? 'hover:text-white' : 'hover:text-[#0F172A]'
              } ${focusRing}`}
            >
              GitHub
            </a>
            <a
              href={PORTFOLIO_URL}
              target={PORTFOLIO_URL.startsWith('http') ? '_blank' : undefined}
              rel={PORTFOLIO_URL.startsWith('http') ? 'noreferrer' : undefined}
              onClick={PORTFOLIO_URL === '#' ? (e) => e.preventDefault() : undefined}
              className={`transition rounded px-1 py-0.5 ${
                isDark ? 'hover:text-white' : 'hover:text-[#0F172A]'
              } ${focusRing}`}
            >
              Portfolio
            </a>
            <span>© {currentYear}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
