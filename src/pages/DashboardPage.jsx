import { useState } from 'react';
import {
  IndianRupee,
  TrendingUp,
  Package,
  AlertTriangle,
  Receipt,
  PlusCircle,
  Eye,
  ArrowUpRight,
} from 'lucide-react';
import { useStore } from '../context/useStore';
import { formatCurrency, formatDateTime, formatDateInputValue, isSameDay } from '../utils/billing';

export default function DashboardPage({ onNavigate, onViewInvoice }) {
  const { products, invoices, settings } = useStore();
  const sym = settings.currencySymbol || '₹';
  const [today] = useState(() => formatDateInputValue());

  const todayInvoices = invoices.filter((inv) => isSameDay(inv.createdAt, today));
  const todaySales = todayInvoices.reduce((sum, inv) => sum + (Number(inv.grandTotal) || 0), 0);
  const todayProfit = todayInvoices.reduce((sum, inv) => sum + (Number(inv.profit) || 0), 0);

  const lowStockProducts = products.filter(
    (p) => (Number(p.stockQuantity) || 0) <= (Number(p.minStockLevel) || 0)
  );

  const recentInvoices = invoices.slice(0, 8);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Dashboard</h2>
          <p className="page-subtitle">
            Today&apos;s snapshot for {settings.shopName || 'Vihashini Online Center'}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => onNavigate('billing')}>
            <PlusCircle size={18} />
            + New Bill
          </button>
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('products')}>
            + Add Product
          </button>
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('purchase')}>
            + New Purchase
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div>
            <div className="stat-label">Today&apos;s Sales</div>
            <div className="stat-value tabular-nums">{formatCurrency(todaySales, sym)}</div>
            <div className="stat-meta">{todayInvoices.length} bills today</div>
          </div>
          <div className="stat-icon blue">
            <IndianRupee size={20} />
          </div>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Today&apos;s Profit</div>
            <div className="stat-value tabular-nums" style={{ color: 'var(--success)' }}>
              {formatCurrency(todayProfit, sym)}
            </div>
            <div className="stat-meta">Gross margin on today&apos;s sales</div>
          </div>
          <div className="stat-icon green">
            <TrendingUp size={20} />
          </div>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Total Products</div>
            <div className="stat-value tabular-nums">{products.length}</div>
            <div className="stat-meta">Active items in catalog</div>
          </div>
          <div className="stat-icon blue">
            <Package size={20} />
          </div>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Low-Stock Products</div>
            <div
              className="stat-value tabular-nums"
              style={{ color: lowStockProducts.length > 0 ? 'var(--danger)' : 'var(--success)' }}
            >
              {lowStockProducts.length}
            </div>
            <div className="stat-meta">
              {lowStockProducts.length > 0 ? 'Needs restocking' : 'All stock healthy'}
            </div>
          </div>
          <div className={`stat-icon ${lowStockProducts.length > 0 ? 'red' : 'green'}`}>
            <AlertTriangle size={20} />
          </div>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Today&apos;s Invoices</div>
            <div className="stat-value tabular-nums">{todayInvoices.length}</div>
            <div className="stat-meta">All-time: {invoices.length}</div>
          </div>
          <div className="stat-icon amber">
            <Receipt size={20} />
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Receipt size={17} />
              Recent Transactions
            </h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('reports')}>
              Daily Report
              <ArrowUpRight size={14} />
            </button>
          </div>
          {recentInvoices.length === 0 ? (
            <div className="empty-state">
              No sales recorded yet. Click <strong>+ New Bill</strong> to create your first invoice.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Customer</th>
                    <th>Payment</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recentInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{inv.invoiceNumber}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {formatDateTime(inv.createdAt)}
                        </div>
                      </td>
                      <td>
                        <div>{inv.customerName}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {inv.items.length} item(s)
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            inv.paymentStatus === 'Paid'
                              ? 'badge-success'
                              : inv.paymentStatus === 'Partial'
                              ? 'badge-warning'
                              : 'badge-danger'
                          }`}
                        >
                          {inv.paymentMethod} • {inv.paymentStatus}
                        </span>
                        {inv.balanceDue > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--danger)', marginTop: 2 }}>
                            Due: {formatCurrency(inv.balanceDue, sym)}
                          </div>
                        )}
                      </td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                        {formatCurrency(inv.grandTotal, sym)}
                      </td>
                      <td className="text-right">
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => onViewInvoice(inv.id)}
                          >
                            <Eye size={14} />
                            View Invoice
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <AlertTriangle size={17} color="#d97706" />
              Low-Stock Alerts
            </h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('stock')}>
              Manage Stock
              <ArrowUpRight size={14} />
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <div className="empty-state">
              All products are above their minimum stock level.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-center">In Stock</th>
                    <th className="text-center">Min</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockProducts.map((prod) => (
                    <tr key={prod.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{prod.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {prod.category} {prod.barcode ? `• ${prod.barcode}` : ''}
                        </div>
                      </td>
                      <td className="text-center tabular-nums">
                        <span
                          className={`badge ${
                            prod.stockQuantity === 0 ? 'badge-danger' : 'badge-warning'
                          }`}
                        >
                          {prod.stockQuantity}
                        </span>
                      </td>
                      <td className="text-center tabular-nums">{prod.minStockLevel}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => onNavigate('purchase')}
                        >
                          + New Purchase
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
