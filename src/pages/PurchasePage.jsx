import { useState, useMemo, useRef } from 'react';
import { Plus, Trash2, ShoppingBag, Save, Sparkles, Upload, X, Loader2 } from 'lucide-react';
import { useStore } from '../context/useStore';
import { formatCurrency, formatDateTime, roundMoney } from '../utils/billing';
import {
  fileToGeminiPart,
  resolveGeminiConfig,
  scanPurchaseBillWithGemini,
} from '../utils/gemini';

export default function PurchasePage() {
  const {
    products,
    purchases,
    settings,
    addPurchase,
    addProduct,
    deletePurchase,
    requestConfirm,
    showToast,
  } = useStore();
  const sym = settings.currencySymbol || '₹';
  const geminiConfig = resolveGeminiConfig(settings);

  const [supplierName, setSupplierName] = useState('');
  const [note, setNote] = useState('');
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState(
    products[0] ? String(products[0].purchasePrice) : ''
  );
  const [stagedItems, setStagedItems] = useState([]);

  // AI Bill Scanner state
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanFile, setScanFile] = useState(null);
  const [scanNotes, setScanNotes] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [scanFeedback, setScanFeedback] = useState(null);
  const scanFileRef = useRef(null);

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

  const mergeStagedItem = (prod, quantity, purchasePrice) => {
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
  };

  const handleScanBill = async (e) => {
    e.preventDefault();
    if (!scanFile) {
      showToast('Please select a supplier bill image or PDF.', 'error');
      return;
    }
    if (!geminiConfig.isConfigured) {
      setScanFeedback({
        type: 'error',
        message: 'Gemini API key is not configured. Open Settings -> Gemini AI to add your key.',
        unmatchedItems: [],
      });
      return;
    }

    setScanLoading(true);
    setScanFeedback(null);
    try {
      const filePart = await fileToGeminiPart(scanFile);
      const result = await scanPurchaseBillWithGemini({
        apiKey: geminiConfig.apiKey,
        model: geminiConfig.model,
        filePart,
        notes: scanNotes.trim(),
        products,
      });

      if (result.supplierName && !supplierName.trim()) {
        setSupplierName(result.supplierName.trim());
      }
      if (result.billReference && !note.trim()) {
        setNote(result.billReference.trim());
      }

      let matchedCount = 0;
      const extraUnmatched = [];

      for (const item of result.items || []) {
        const prod = products.find((p) => p.id === item.productId);
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        const price = roundMoney(Math.max(0, Number(item.purchasePrice) || 0));
        if (prod) {
          mergeStagedItem(prod, qty, price || prod.purchasePrice);
          matchedCount += 1;
        } else if (item.rawName) {
          extraUnmatched.push({ name: item.rawName, quantity: qty, purchasePrice: price });
        }
      }

      const unmatched = [...(result.unmatchedItems || []), ...extraUnmatched];
      if (unmatched.length > 0 || matchedCount === 0) {
        setScanFeedback({
          type: matchedCount > 0 ? 'warning' : 'error',
          message:
            result.summary ||
            `Matched ${matchedCount} product(s). ${unmatched.length} item(s) were not found in your catalog.`,
          unmatchedItems: unmatched,
        });
        if (matchedCount > 0) {
          showToast(`Staged ${matchedCount} item(s) from supplier bill.`, 'info');
        }
      } else {
        showToast(result.summary || `Scanned ${matchedCount} item(s) from supplier bill.`);
        setScanModalOpen(false);
        setScanFile(null);
        setScanNotes('');
      }
    } catch (err) {
      setScanFeedback({ type: 'error', message: err.message, unmatchedItems: [] });
    } finally {
      setScanLoading(false);
    }
  };

  const handleCreateAndStageUnmatched = (item, idx) => {
    const unitCost = roundMoney(Math.max(0, Number(item.purchasePrice) || 0));
    const suggestedSell = roundMoney(unitCost > 0 ? unitCost * 1.25 : 0);
    const created = addProduct({
      name: item.name,
      category: 'General',
      purchasePrice: unitCost,
      sellingPrice: suggestedSell,
      stockQuantity: 0,
      minStockLevel: 5,
    });
    if (created) {
      mergeStagedItem(created, Math.max(1, Math.floor(Number(item.quantity) || 1)), unitCost);
      setScanFeedback((prev) =>
        prev
          ? {
              ...prev,
              unmatchedItems: prev.unmatchedItems.filter((_, i) => i !== idx),
            }
          : null
      );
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
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setScanFeedback(null);
              setScanModalOpen(true);
            }}
          >
            <Sparkles size={16} color="var(--primary)" />
            Scan Supplier Bill (AI)
          </button>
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

      {scanModalOpen && (
        <div className="modal-backdrop" onClick={() => !scanLoading && setScanModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--primary)" />
                AI Supplier Bill Scanner (Gemini)
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => !scanLoading && setScanModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleScanBill}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Upload a photo or PDF of a wholesale supplier bill. Gemini will extract the
                  supplier name, bill reference, quantities, and purchase prices into this draft.
                </div>

                {!geminiConfig.isConfigured && (
                  <div className="alert-banner warning">
                    Add your Gemini API key in <strong>Settings &rarr; Gemini AI</strong> to enable
                    bill scanning.
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Supplier Invoice / Receipt (Image or PDF)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => scanFileRef.current?.click()}
                      disabled={scanLoading}
                    >
                      <Upload size={15} />
                      {scanFile ? 'Change File' : 'Choose Image or PDF'}
                    </button>
                    {scanFile && (
                      <span className="badge badge-blue" style={{ gap: 6 }}>
                        {scanFile.name}
                        <button
                          type="button"
                          onClick={() => setScanFile(null)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'inherit',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                          }}
                          aria-label="Remove file"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    )}
                    <input
                      ref={scanFileRef}
                      type="file"
                      accept="image/*,application/pdf,.pdf"
                      style={{ display: 'none' }}
                      onChange={(e) => setScanFile(e.target.files?.[0] || null)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Optional Context / Hints</label>
                  <input
                    type="text"
                    className="input"
                    value={scanNotes}
                    onChange={(e) => setScanNotes(e.target.value)}
                    placeholder="e.g. Prices exclude GST, or pack of 10"
                    disabled={scanLoading}
                  />
                </div>

                {scanFeedback && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      fontSize: 13,
                      background:
                        scanFeedback.type === 'error'
                          ? 'var(--danger-soft)'
                          : 'var(--warning-soft)',
                      color: scanFeedback.type === 'error' ? '#991b1b' : '#92400e',
                      border: `1px solid ${
                        scanFeedback.type === 'error' ? '#fecaca' : '#fde68a'
                      }`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ fontWeight: 700 }}>{scanFeedback.message}</div>
                    {scanFeedback.unmatchedItems?.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ fontWeight: 600 }}>Unmatched Items:</div>
                        {scanFeedback.unmatchedItems.map((u, idx) => (
                          <div
                            key={`${u.name}-${idx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              background: 'rgba(255,255,255,0.7)',
                              padding: '6px 8px',
                              borderRadius: 6,
                            }}
                          >
                            <span>
                              {u.name} — Qty {u.quantity} @ {formatCurrency(u.purchasePrice, sym)}
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => handleCreateAndStageUnmatched(u, idx)}
                            >
                              <Plus size={13} />
                              Add Product &amp; Stage
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setScanModalOpen(false)}
                  disabled={scanLoading}
                >
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={scanLoading || !scanFile}>
                  {scanLoading ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                  {scanLoading ? 'Scanning Bill...' : 'Extract & Fill Purchase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
