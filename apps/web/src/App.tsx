import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './routes/Home';
import Prepare from './routes/Prepare';
import Shock from './routes/Shock';
import Packet from './routes/Packet';
import Coordinator from './routes/Coordinator';
import Settings from './routes/Settings';
import DemoProof from './routes/DemoProof';

export default function App(): JSX.Element {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/prepare" element={<Prepare />} />
        <Route path="/shock" element={<Shock />} />
        <Route path="/packet" element={<Packet />} />
        <Route path="/coordinator" element={<Coordinator />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/demo" element={<DemoProof />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
