// Dedicated localhost document entry: localOnly prevents Auth, DB, payment and notification calls.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SimpleDocumentMaker } from './components/SimpleDocumentMaker';
import './index.css';

createRoot(document.getElementById('root')!).render(<main className="min-h-screen bg-slate-100 p-4 sm:p-8"><SimpleDocumentMaker /></main>);
