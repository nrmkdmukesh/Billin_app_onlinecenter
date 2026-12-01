import { useState, useMemo } from 'react';
import { ArrowDownCircle, ArrowUpCircle, AlertTriangle, Boxes, History } from 'lucide-react';
import { useStore } from '../context/useStore';
import { formatDateTime } from '../utils/billing';

export default function StockPage() {
  const { products, stockMovements, adjustStock } = useStore();

  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [stockFilter, setStockFilter] = useState('all');

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQuantity <= p.minStockLevel),
    [products]
  );

  const displayedProducts = useMemo(
    () => (stockFilter === 'low' ? lowStockProducts : products),
    [stockFilter, lowStockProducts, products]
  );

  const totalUnits = useMemo(
    () => products.reduce((sum, p) => sum + (Number(p.stockQuantity) || 0), 0),
    [products]
  );

  const handleAdjust = (direction) => {
    const ok = adjustStock({
      productId: selectedProductId,
      direction,
      quantity: Number(quantity),
      note,
    });
    if (ok) {
      setQuantity('1');
      setNote('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Stock Management</h2>
          <p className="page-subtitle">
            Monitor inventory levels, record Stock In / Stock Out, and audit stock movements
          </p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div>
            <div className="stat-label">Total Products</div>
            <div className="stat-value tabular-nums">{products.length}</div>
          </div>
          <div className="stat-icon blue">
            <Boxes size={20} />
          </div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Total Stock Units</div>
            <div className="stat-value tabular-nums">{totalUnits}</div>
          </div>
          <div className="stat-icon green">
            <ArrowDownCircle size={20} />
          </div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Low-Stock Alerts</div>
            <div
              className="stat-value tabular-nums"
              style={{ color: lowStockProducts.length > 0 ? 'var(--danger)' : 'var(--success)' }}
            >
              {lowStockProducts.length}
            </div>
          </div>
          <div className={`stat-icon ${lowStockProducts.length > 0 ? 'red' : 'green'}`}>
            <AlertTriangle size={20} />
          </div>
        </div>
      </div>

      {lowStockProducts.length > 0 && (
        <div className="alert-banner warning" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} />
          <span>
            Low Stock Alert: {lowStockProducts.map((p) => `${p.name} (${p.stockQuantity})`).join(', ')}
          </span>
        </div>
      )}

      <div className="two-col-grid">
        {/* Manual Stock In / Out + Current Levels */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Quick Stock Adjustment</h3>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Select Product</label>
                  <select
                    className="select"
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                  >
                    {products.length === 0 && <option value="">No products available</option>}
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Current: {p.stockQuantity})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Reason / Note (Optional)</label>
                <input
                  type="text"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Damaged sheets, office use, or manual restock"
                />
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-success btn-lg"
                  style={{ flex: 1 }}
                  disabled={products.length === 0}
                  onClick={() => handleAdjust('in')}
                >
                  <ArrowDownCircle size={18} />
                  Stock In
                </button>
                <button
                  type="button"
                  className="btn btn-warning btn-lg"
                  style={{ flex: 1 }}
                  disabled={products.length === 0}
                  onClick={() => handleAdjust('out')}
                >
                  <ArrowUpCircle size={18} />
                  Stock Out
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Current Stock Levels</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${stockFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setStockFilter('all')}
                >
                  All ({products.length})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${stockFilter === 'low' ? 'btn-danger' : 'btn-outline'}`}
                  onClick={() => setStockFilter('low')}
                >
                  Low Stock ({lowStockProducts.length})
                </button>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-center">Current</th>
                    <th className="text-center">Min</th>
                    <th className="text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedProducts.map((p) => {
                    const isLow = p.stockQuantity <= p.minStockLevel;
                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {p.category}
                          </div>
                        </td>
                        <td className="text-center tabular-nums" style={{ fontWeight: 700 }}>
                          {p.stockQuantity}
                        </td>
                        <td className="text-center tabular-nums">{p.minStockLevel}</td>
                        <td className="text-right">
                          <span
                            className={`badge ${
                              p.stockQuantity === 0
                                ? 'badge-danger'
                                : isLow
                                ? 'badge-warning'
                                : 'badge-success'
                            }`}
                          >
                            {p.stockQuantity === 0 ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Stock History */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <History size={17} />
              Stock History ({stockMovements.length})
            </h3>
          </div>
          {stockMovements.length === 0 ? (
            <div className="empty-state">
              No stock movements recorded yet. Purchases, sales, and adjustments appear here.
            </div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 620, overflowY: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Date &amp; Product</th>
                    <th>Type</th>
                    <th className="text-center">Change</th>
                    <th className="text-center">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {stockMovements.map((mov) => {
                    const isPositive = mov.quantityChange > 0;
                    return (
                      <tr key={mov.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{mov.productName}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {formatDateTime(mov.createdAt)}
                            {mov.reference ? ` • ${mov.reference}` : ''}
                          </div>
                          {mov.note && (
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                              {mov.note}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              mov.type === 'Purchase' || mov.type === 'Stock In'
                                ? 'badge-success'
                                : 'badge-warning'
                            }`}
                          >
                            {mov.type}
                          </span>
                        </td>
                        <td
                          className="text-center tabular-nums"
                          style={{
                            fontWeight: 700,
                            color: isPositive ? 'var(--success)' : 'var(--danger)',
                          }}
                        >
                          {isPositive ? `+${mov.quantityChange}` : mov.quantityChange}
                        </td>
                        <td className="text-center tabular-nums">
                          {mov.previousStock} → <strong>{mov.newStock}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
