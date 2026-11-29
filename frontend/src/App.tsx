import { BrowserRouter, Route, Routes } from 'react-router';

// import TtsPlayground from './components/TtsPlayground';
import Diagnosis from './pages/Diagnosis';
import Feedback from './pages/Feedback';
import Home from './pages/Home';
import Session from './pages/Session';

function App() {
  return (
    <BrowserRouter>
      {/* Each page renders its own TopBar, then a <main> that fills the rest. The
          padding keeps both clear of the notch and the home indicator. */}
      <div className="flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/session/:trainingSessionId" element={<Session />} />
          <Route path="/session/:trainingSessionId/diagnosis" element={<Diagnosis />} />
          <Route path="/session/:trainingSessionId/feedback" element={<Feedback />} />
        </Routes>
      </div>
      {/* Hidden: a corner panel to try ElevenLabs audio tags by hand. To bring it
          back, uncomment this and the import above. */}
      {/* {import.meta.env.DEV && <TtsPlayground />} */}
    </BrowserRouter>
  );
}

export default App;
