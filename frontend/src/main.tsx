import { CssBaseline } from '@mui/material';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Check } from './child/Check';
import { Home } from './child/Home';
import { Make } from './child/Make';
import { Slides } from './child/Slides';
import { loadStore } from './lib/store';
import { Dashboard } from './parent/Dashboard';
import { ParentArea } from './parent/ParentArea';
import { Review } from './parent/Review';
import { Share } from './parent/Share';
import { PageSample } from './view/PageSample';
import { Show } from './view/Show';

void loadStore();

const root = document.getElementById('root');
if (!root) throw new Error('#root がありません');

createRoot(root).render(
  <StrictMode>
    <CssBaseline />
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/make/:id/:step" element={<Make />} />
        <Route path="/slides/:id" element={<Slides />} />
        <Route path="/check/:id" element={<Check />} />
        <Route path="/page/:id" element={<PageSample />} />
        <Route path="/show/:id" element={<Show />} />
        <Route path="/parent" element={<ParentArea />}>
          <Route index element={<Dashboard />} />
          <Route path="review/:id" element={<Review />} />
          <Route path="share/:id" element={<Share />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
