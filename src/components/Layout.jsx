import { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Receipt,
  Package,
  ShoppingBag,
  Boxes,
  BarChart3,
  Settings,
  Clock,
  Menu,
  X,
  PlusCircle,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../context/useStore';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'billing', label: 'Billing', icon: Receipt },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'purchase', label: 'Purchase', icon: ShoppingBag },
  { id: 'stock', label: 'Stock', icon: Boxes },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'assistant', label: 'AI Copilot', icon: Sparkles },
];

export default function Layout({ activeTab, onNavigate, children }) {
  const { products, settings } = useStore();
  const [now, setNow] = useState(() => new Date());
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const lowStockCount = products.filter(
    (p) => (Number(p.stockQuantity) || 0) <= (Number(p.minStockLevel) || 0)
  ).length;

  const formattedClock = now.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const handleSelect = (id) => {
    onNavigate(id);
    setSidebarOpen(false);
  };

  return (
    <div className="app-shell">
      <header className="top-header no-print">
        <div className="header-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle navigation menu"
          >
            {sidebarOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <div className="brand-mark">
            <div className="brand-icon" aria-hidden="true">
              V
            </div>
            <div style={{ minWidth: 0 }}>
              <h1 className="brand-title">{settings.shopName || 'Vihashini Online Center'}</h1>
              <p className="brand-subtitle">{settings.tagline || 'Billing & Inventory'}</p>
            </div>
          </div>
        </div>

        <div className="header-right">
          <div className="clock-pill tabular-nums" title="Current Date & Time">
            <Clock size={14} />
            <span>{formattedClock}</span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'dashboard' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => handleSelect('dashboard')}
          >
            <LayoutDashboard size={15} />
            Dashboard
          </button>
          <button
            type="button"
            className="btn btn-sm btn-success"
            onClick={() => handleSelect('billing')}
          >
            <PlusCircle size={15} />
            + New Bill
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'settings' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => handleSelect('settings')}
          >
            <Settings size={15} />
            Settings
          </button>
        </div>
      </header>

      <div className="app-body">
        {sidebarOpen && (
          <div className="sidebar-overlay no-print" onClick={() => setSidebarOpen(false)} />
        )}

        <aside className={`sidebar no-print ${sidebarOpen ? 'open' : ''}`}>
          <nav className="sidebar-nav" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const showLowBadge = (item.id === 'stock' || item.id === 'products') && lowStockCount > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelect(item.id)}
                >
                  <span className="nav-item-main">
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </span>
                  {showLowBadge && (
                    <span className="nav-badge" title={`${lowStockCount} low-stock products`}>
                      {lowStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <button
              type="button"
              className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => handleSelect('settings')}
            >
              <span className="nav-item-main">
                <Settings size={18} />
                <span>Settings & Backup</span>
              </span>
            </button>
            <div className="sidebar-tip">
              Data stored locally in your browser. Use <strong>Export Data</strong> in Settings for backups.
            </div>
          </div>
        </aside>

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
