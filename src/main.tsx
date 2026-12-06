import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { LayerProvider } from '@astryxdesign/core/Layer';
import { themes, defaultThemeSlug } from './astryx-themes';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={themes[defaultThemeSlug]}>
      <LayerProvider>
        <App />
      </LayerProvider>
    </Theme>
  </StrictMode>,
);
