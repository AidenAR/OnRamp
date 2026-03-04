import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Sidebar from './components/layout/Sidebar';
import { ToastContainer, useToast } from './components/ui/Toast';
import InventoryPage from './pages/InventoryPage';
import LocationsPage from './pages/LocationsPage';
import PartsPage from './pages/PartsPage';
import TransactionsPage from './pages/TransactionsPage';

export default function App() {
  const { toasts } = useToast();

  return (
    <BrowserRouter>
      <div className="flex h-screen bg-gray-100">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-8">
          <Routes>
            <Route path="/" element={<InventoryPage />} />
            <Route path="/parts" element={<PartsPage />} />
            <Route path="/locations" element={<LocationsPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
          </Routes>
        </main>
      </div>
      <ToastContainer toasts={toasts} />
    </BrowserRouter>
  );
}
