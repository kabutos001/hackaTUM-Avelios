import { BrowserRouter, Route, Routes } from 'react-router';

import Diagnosis from './pages/Diagnosis';
import Feedback from './pages/Feedback';
import Home from './pages/Home';
import Session from './pages/Session';

function App() {
  return (
    <BrowserRouter>
      {/* Each page renders its own TopBar, then a <main> that fills the rest. */}
      <div className="flex h-dvh flex-col overflow-hidden">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/session/:trainingSessionId" element={<Session />} />
          <Route path="/session/:trainingSessionId/diagnosis" element={<Diagnosis />} />
          <Route path="/session/:trainingSessionId/feedback" element={<Feedback />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
