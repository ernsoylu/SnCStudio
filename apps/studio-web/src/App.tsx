import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import StudioRoom from './pages/StudioRoom';
import GuestJoin from './pages/GuestJoin';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/studio/:id" element={<StudioRoom />} />
        <Route path="/join/:token" element={<GuestJoin />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
