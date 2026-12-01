import { useState } from 'react';
import { StoreProvider } from './context/StoreContext';
import Layout from './components/Layout';
import ToastContainer from './components/ToastContainer';
import ConfirmModal from './components/ConfirmModal';
import InvoiceModal from './components/InvoiceModal';
import DashboardPage from './pages/DashboardPage';
import BillingPage from './pages/BillingPage';
import ProductsPage from './pages/ProductsPage';
import PurchasePage from './pages/PurchasePage';
import StockPage from './pages/StockPage';
import ReportsPage from './pages/ReportsPage';
import AssistantPage from './pages/AssistantPage';
import SettingsPage from './pages/SettingsPage';

function AppShell() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeInvoiceId, setActiveInvoiceId] = useState(null);

  const renderPage = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActiveTab} onViewInvoice={setActiveInvoiceId} />;
      case 'billing':
        return <BillingPage onViewInvoice={setActiveInvoiceId} />;
      case 'products':
        return <ProductsPage />;
      case 'purchase':
        return <PurchasePage />;
      case 'stock':
        return <StockPage />;
      case 'reports':
        return <ReportsPage onViewInvoice={setActiveInvoiceId} />;
      case 'assistant':
        return <AssistantPage onNavigate={setActiveTab} />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActiveTab} onViewInvoice={setActiveInvoiceId} />;
    }
  };

  return (
    <>
      <Layout activeTab={activeTab} onNavigate={setActiveTab}>
        {renderPage()}
      </Layout>

      {activeInvoiceId && (
        <InvoiceModal invoiceId={activeInvoiceId} onClose={() => setActiveInvoiceId(null)} />
      )}
      <ConfirmModal />
      <ToastContainer />
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
