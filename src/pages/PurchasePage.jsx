import { useState, useMemo } from 'react';
import { Plus, Trash2, ShoppingBag, Save } from 'lucide-react';
import { useStore } from '../context/useStore';
import { formatCurrency, formatDateTime, roundMoney } from '../utils/billing';

export default function PurchasePage() {
  const { products, purchases, settings, addPurchase, deletePurchase, requestConfirm, showToast } =
    useStore();
  const sym = settings.currencySymbol || '₹';

  const [supplierName, setSupplierName] = useState('');
  const [note, setNote] = useState('');
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState(
    products[0] ? String(products[0].purchasePrice) : ''
  );
  const [stagedItems, setStagedItems] = useState([]);

  const handleProductChange = (prodId) => {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setUnitPrice(String(prod.purchasePrice));
    }
  };

  const handleAddItem = (e) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) {
      showToast('Select a valid product.', 'error');
      return;
    }
    const quantity = Math.max(1, Math.floor(Number(qty) || 0));
    const purchasePrice = roundMoney(Math.max(0, Number(unitPrice) || 0));

    setStagedItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id
            ? { ...i, quantity: i.quantity + quantity, purchasePrice }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          quantity,
          purchasePrice,
        },
      ];
    });
    setQty('1');
  };

  const handleResetForm = () => {
    setSupplierName('');
    setNote('');
    setStagedItems([]);
    setQty('1');
  };

  const stagedTotal = useMemo(
    () => stagedItems.reduce((sum, i) => sum + i.quantity * i.purchasePrice, 0),
    [stagedItems]
  );

  const handleSavePurchase = () => {
    const created = addPurchase({
      supplierName,
      note,
      items: stagedItems,
    });
    if (created) {
      handleResetForm();
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Purchase Entry</h2>
          <p className="page-subtitle">
            Record stock purchases from suppliers and automatically update inventory
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={handleResetForm}>
            <Plus size={16} />
            + New Purchase
          </button>
        </div>
      </div>

      <div className="two-col-grid">
        {/* Left: New Purchase Form */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ShoppingBag size={17} />
              New Purchase Bill
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleResetForm}
              disabled={stagedItems.length === 0 && !supplierName && !note}
            >
              Clear
            </button>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Supplier Name</label>
                <input
                  type="text"
                  className="input"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. Sri Balaji Wholesale"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Reference / Note</label>
                <input
                  type="text"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Bill no. or remarks"
                />
              </div>
            </div>

            <form
              onSubmit={handleAddItem}
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                borderRadius: 10,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div className="form-grid">
                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                  <label className="form-label">Select Product</label>
                  <select
                    className="select"
                    value={selectedProductId}
                    onChange={(e) => handleProductChange(e.target.value)}
                  >
                    {products.length === 0 && <option value="">No products available</option>}
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stock: {p.stockQuantity})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Purchase Qty</label>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Purchase Price ({sym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-outline" disabled={products.length === 0}>
                  <Plus size={15} />
                  Add Purchased Item
                </button>
              </div>
            </form>

            {stagedItems.length === 0 ? (
              <div className="empty-state" style={{ border: '1px dashed var(--border-strong)', borderRadius: 10 }}>
                Add items above to record this purchase.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="text-center">Qty</th>
                      <th className="text-right">Price</th>
                      <th className="text-right">Line Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {stagedItems.map((item) => (
                      <tr key={item.productId}>
                        <td style={{ fontWeight: 600 }}>{item.productName}</td>
                        <td className="text-center tabular-nums">+{item.quantity}</td>
                        <td className="text-right tabular-nums">
                          {formatCurrency(item.purchasePrice, sym)}
                        </td>
                        <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                          {formatCurrency(item.quantity * item.purchasePrice, sym)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              setStagedItems((prev) =>
                                prev.filter((i) => i.productId !== item.productId)
                              )
                            }
                          >
                            <Trash2 size={14} color="#dc2626" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTop: '1px solid var(--border-color)',
                paddingTop: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total Purchase Cost</div>
                <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800 }}>
                  {formatCurrency(stagedTotal, sym)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-success btn-lg"
                disabled={stagedItems.length === 0}
                onClick={handleSavePurchase}
              >
                <Save size={17} />
                Save
              </button>
            </div>
          </div>
        </div>

        {/* Right: Purchase History */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Purchase History ({purchases.length})</h3>
          </div>
          {purchases.length === 0 ? (
            <div className="empty-state">No purchases recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Purchase #</th>
                    <th>Supplier &amp; Items</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((pur) => (
                    <tr key={pur.id}>
                      <td>
                        <strong>{pur.purchaseNumber}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {formatDateTime(pur.createdAt)}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{pur.supplierName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {pur.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                        </div>
                      </td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                        {formatCurrency(pur.totalAmount, sym)}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() =>
                            requestConfirm({
                              title: 'Delete Purchase Record',
                              message: `Delete purchase ${pur.purchaseNumber}? Existing product stock levels will remain unchanged.`,
                              confirmLabel: 'Delete',
                              danger: true,
                              onConfirm: () => deletePurchase(pur.id),
                            })
                          }
                        >
                          <Trash2 size={14} />
                          Delete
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
