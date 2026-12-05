import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/lexend';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '../styles/tokens.css';
import './landing.css';
import { Landing } from './Landing';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
