import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useMqtt } from './hooks/useMqtt';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import AlertsPage from './pages/AlertsPage';
import LabelsPage from './pages/LabelsPage';

export default function App() {
  const { connected } = useMqtt();

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout mqttConnected={connected} />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/labels" element={<LabelsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
