import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Shell } from '@/components/layout/Shell';
import Home from '@/pages/Home';

const Learn = lazy(() => import('@/pages/Learn'));
const LearnTopic = lazy(() => import('@/pages/LearnTopic'));
const Cases = lazy(() => import('@/pages/Cases'));
const CasePage = lazy(() => import('@/pages/CasePage'));
const Practice = lazy(() => import('@/pages/Practice'));
const Flashcards = lazy(() => import('@/pages/Flashcards'));
const Formulas = lazy(() => import('@/pages/Formulas'));
const Sources = lazy(() => import('@/pages/Sources'));
const NotFound = lazy(() => import('@/pages/NotFound'));

const OLD: [string, string][] = [
  ['/stats', '/learn/tests'], ['/biostatistics', '/learn/tests'], ['/study-design', '/learn/design'], ['/epidemiology', '/learn/measures'],
  ['/ethics', '/learn/consent'], ['/hipaa', '/learn/privacy'], ['/safety', '/learn/safety'], ['/quality', '/learn/safety'],
  ['/public-health', '/learn/outbreaks'], ['/assessment', '/practice'], ['/glossary', '/flashcards'], ['/settings', '/sources'],
];

export default function App() {
  return (
    <BrowserRouter>
      <Shell>
        <Suspense fallback={<div className="py-20 text-center text-muted-foreground">Loading…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/learn/:id" element={<LearnTopic />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/cases/:id" element={<CasePage />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/flashcards" element={<Flashcards />} />
            <Route path="/formulas" element={<Formulas />} />
            <Route path="/sources" element={<Sources />} />
            {/* links from the first version of the app */}
            {OLD.flatMap(([from, to]) => [
              <Route key={from} path={from} element={<Navigate to={to} replace />} />,
              <Route key={from + '/*'} path={from + '/*'} element={<Navigate to={to} replace />} />,
            ])}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </Shell>
    </BrowserRouter>
  );
}
