import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

export default function Layout({ mqttConnected }) {
  return (
    <div className="app-layout">
      <Sidebar mqttConnected={mqttConnected} />
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
