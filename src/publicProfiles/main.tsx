import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './profiles.css';

const CompanyProfile = lazy(() => import('./CompanyProfile'));
const FounderCard = lazy(() => import('./FounderCard'));
const isFounder = window.location.pathname.split('/')[1] === 'founder';

createRoot(document.getElementById('root')!).render(
  <StrictMode><Suspense fallback={<p className="page-loading" role="status">Loading business profile…</p>}>
    {isFounder ? <FounderCard /> : <CompanyProfile />}
  </Suspense></StrictMode>,
);
