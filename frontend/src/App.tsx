import { BrowserRouter, Route, Routes } from 'react-router';

import NavBar from './components/NavBar';
import Diagnosis from './pages/Diagnosis';
import Feedback from './pages/Feedback';
import Home from './pages/Home';
import Session from './pages/Session';

function App() {
  return (
    <BrowserRouter>
      <div className="flex h-dvh flex-col overflow-hidden">
        <NavBar />
        <main className="min-h-0 flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/session/:trainingSessionId" element={<Session />} />
            <Route path="/session/:trainingSessionId/diagnosis" element={<Diagnosis />} />
            <Route path="/session/:trainingSessionId/feedback" element={<Feedback />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
