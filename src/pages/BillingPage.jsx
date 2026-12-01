import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  Barcode,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  CheckCircle2,
  Tag,
  Printer,
  Eye,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  Loader2,
} from 'lucide-react';
import {
  calculateTotals,
  calculatePaymentSummary,
  formatCurrency,
  formatDateTime,
} from '../utils/billing';
import { useStore } from '../context/useStore';
import {
  fileToGeminiPart,
  parseQuickBillWithGemini,
  resolveGeminiConfig,
} from '../utils/gemini';

const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Other'];

export default function BillingPage({ onViewInvoice }) {
  const { products, invoices, settings, completeSale, showToast } = useStore();
  const sym = settings.currencySymbol || '₹';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [barcodeInput, setBarcodeInput] = useState('');

  const [cart, setCart] = useState([]);
  const [discountType, setDiscountType] = useState('amount');
  const [discountInput, setDiscountInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState({ type: 'amount', value: 0 });

  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paidInput, setPaidInput] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [lastCompletedInvoiceId, setLastCompletedInvoiceId] = useState(null);

  // AI Quick Bill state
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiFile, setAiFile] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFeedback, setAiFeedback] = useState(null);
  const aiFileInputRef = useRef(null);

  const searchRef = useRef(null);
  const barcodeRef = useRef(null);
  const geminiConfig = resolveGeminiConfig(settings);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category || 'General'));
    return ['All', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = selectedCategory === 'All' || (p.category || 'General') === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const totals = useMemo(() => calculateTotals(cart, appliedDiscount), [cart, appliedDiscount]);

  const effectivePaidInput = paidTouched
    ? paidInput
    : totals.grandTotal > 0
    ? String(totals.grandTotal)
    : '';

  const paymentSummary = useMemo(
    () =>
      calculatePaymentSummary(
        totals.grandTotal,
        effectivePaidInput === '' ? 0 : Number(effectivePaidInput)
      ),
    [totals.grandTotal, effectivePaidInput]
  );

  const addProductToCart = useCallback(
    (product) => {
      if (!product) return;
      const existing = cart.find((c) => c.productId === product.id);
      const nextQty = (existing?.quantity || 0) + 1;

      if (!settings.allowZeroStockSale && nextQty > product.stockQuantity) {
        showToast(
          `Only ${product.stockQuantity} "${product.name}" available in stock.`,
          'error'
        );
        return;
      }

      setCart((prev) => {
        if (existing) {
          return prev.map((c) =>
            c.productId === product.id ? { ...c, quantity: c.quantity + 1 } : c
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            category: product.category,
            barcode: product.barcode,
            sellingPrice: product.sellingPrice,
            purchasePrice: product.purchasePrice,
            maxStock: product.stockQuantity,
            quantity: 1,
          },
        ];
      });
    },
    [cart, settings.allowZeroStockSale, showToast]
  );

  const handleBarcodeSubmit = (e) => {
    e?.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) {
      barcodeRef.current?.focus();
      return;
    }

    const match = products.find((p) => (p.barcode || '').trim().toLowerCase() === code);
    if (!match) {
      showToast(`No product found with barcode "${barcodeInput.trim()}".`, 'error');
      setBarcodeInput('');
      barcodeRef.current?.focus();
      return;
    }

    addProductToCart(match);
    showToast(`Scanned: ${match.name}`, 'info');
    setBarcodeInput('');
    barcodeRef.current?.focus();
  };

  // Global keyboard shortcuts for fast POS billing + USB barcode scanner capture
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = 0;

    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        barcodeRef.current?.focus();
        return;
      }

      const tag = document.activeElement?.tagName;
      const isTypingInField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (isTypingInField) return;

      const now = Date.now();
      if (now - lastKeyTime > 80) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter' && buffer.length >= 3) {
        e.preventDefault();
        const scanned = buffer;
        buffer = '';
        const match = products.find(
          (p) => (p.barcode || '').trim().toLowerCase() === scanned.toLowerCase()
        );
        if (match) {
          addProductToCart(match);
          showToast(`Scanned: ${match.name}`, 'info');
        } else {
          showToast(`Barcode "${scanned}" not found.`, 'error');
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [products, addProductToCart, showToast]);

  const updateCartQty = (productId, newQty) => {
    const qty = Math.floor(Number(newQty));
    if (!Number.isFinite(qty) || qty <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    const prod = products.find((p) => p.id === productId);
    if (prod && !settings.allowZeroStockSale && qty > prod.stockQuantity) {
      showToast(`Only ${prod.stockQuantity} "${prod.name}" in stock.`, 'error');
      return;
    }
    setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, quantity: qty } : c)));
  };

  const handleApplyDiscount = (e) => {
    e?.preventDefault();
    const val = Math.max(0, Number(discountInput) || 0);
    setAppliedDiscount({ type: discountType, value: val });
    showToast(val > 0 ? 'Discount applied to bill.' : 'Discount cleared.', 'info');
  };

  const handleClearBill = () => {
    setCart([]);
    setDiscountInput('');
    setAppliedDiscount({ type: 'amount', value: 0 });
    setPaidInput('');
    setPaidTouched(false);
    setCustomerName('');
    setCustomerPhone('');
    setPaymentMethod('Cash');
  };

  const handleCompleteSale = () => {
    const paidNum = effectivePaidInput === '' ? 0 : Number(effectivePaidInput);
    const created = completeSale({
      items: cart,
      discount: appliedDiscount,
      paymentMethod,
      paidAmount: paidNum,
      customerName,
      customerPhone,
    });

    if (created) {
      setLastCompletedInvoiceId(created.id);
      handleClearBill();
      onViewInvoice(created.id);
    }
  };

  const handleAiQuickBill = async (e) => {
    e.preventDefault();
    if (!aiPrompt.trim() && !aiFile) {
      showToast('Enter an order description or attach an order image/PDF.', 'error');
      return;
    }
    if (!geminiConfig.isConfigured) {
      setAiFeedback({
        type: 'error',
        message: 'Gemini API key is not configured. Open Settings -> Gemini AI to add your key.',
      });
      return;
    }

    setAiLoading(true);
    setAiFeedback(null);
    try {
      const filePart = aiFile ? await fileToGeminiPart(aiFile) : null;
      const result = await parseQuickBillWithGemini({
        apiKey: geminiConfig.apiKey,
        model: geminiConfig.model,
        promptText: aiPrompt.trim(),
        filePart,
        products,
      });

      const warnings = [];
      let addedCount = 0;

      setCart((prev) => {
        const next = [...prev];
        for (const entry of result.items || []) {
          const prod = products.find((p) => p.id === entry.productId);
          if (!prod) continue;
          const reqQty = Math.max(1, Math.floor(Number(entry.quantity) || 1));
          const existingIdx = next.findIndex((c) => c.productId === prod.id);
          const currentQty = existingIdx >= 0 ? next[existingIdx].quantity : 0;

          let finalQty = currentQty + reqQty;
          if (!settings.allowZeroStockSale && finalQty > prod.stockQuantity) {
            finalQty = Math.max(currentQty, Math.floor(prod.stockQuantity));
            warnings.push(
              `Capped "${prod.name}" at available stock (${prod.stockQuantity}).`
            );
          }
          const delta = finalQty - currentQty;
          if (delta <= 0) {
            if (!settings.allowZeroStockSale) {
              warnings.push(`"${prod.name}" is out of stock.`);
            }
            continue;
          }

          addedCount += delta;
          if (existingIdx >= 0) {
            next[existingIdx] = { ...next[existingIdx], quantity: finalQty };
          } else {
            next.push({
              productId: prod.id,
              name: prod.name,
              category: prod.category,
              barcode: prod.barcode,
              sellingPrice: prod.sellingPrice,
              purchasePrice: prod.purchasePrice,
              maxStock: prod.stockQuantity,
              quantity: finalQty,
            });
          }
        }
        return next;
      });

      if (result.customerName && !customerName.trim()) {
        setCustomerName(result.customerName.trim());
      }
      if (result.customerPhone && !customerPhone.trim()) {
        setCustomerPhone(result.customerPhone.trim());
      }
      if (Number(result.discountValue) > 0) {
        const dType = result.discountType === 'percent' ? 'percent' : 'amount';
        setDiscountType(dType);
        setDiscountInput(String(result.discountValue));
        setAppliedDiscount({ type: dType, value: Number(result.discountValue) });
      }

      const unmatched = result.unmatchedItems || [];
      if (warnings.length > 0 || unmatched.length > 0 || addedCount === 0) {
        setAiFeedback({
          type: addedCount > 0 ? 'warning' : 'error',
          message: result.summary || 'Processed order.',
          unmatched,
          warnings,
        });
        if (addedCount > 0) {
          showToast(`Added ${addedCount} unit(s) to cart with notes.`, 'info');
        }
      } else {
        showToast(result.summary || `Added ${addedCount} unit(s) to cart via Gemini AI.`);
        setAiModalOpen(false);
        setAiPrompt('');
        setAiFile(null);
      }
    } catch (err) {
      setAiFeedback({ type: 'error', message: err.message });
    } finally {
      setAiLoading(false);
    }
  };

  const recentBills = invoices.slice(0, 5);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Sales &amp; Billing</h2>
          <p className="page-subtitle">
            Shortcuts: <strong>F2</strong> Search • <strong>F4</strong> Scan Barcode • USB scanner auto-detect enabled
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setAiFeedback(null);
              setAiModalOpen(true);
            }}
          >
            <Sparkles size={16} color="var(--primary)" />
            AI Quick Bill
          </button>
          <button type="button" className="btn btn-outline" onClick={() => barcodeRef.current?.focus()}>
            <Barcode size={16} />
            Scan Barcode
          </button>
          <button type="button" className="btn btn-primary" onClick={handleClearBill}>
            <RotateCcw size={16} />
            + New Bill
          </button>
        </div>
      </div>

      {lastCompletedInvoiceId && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            background: 'var(--success-soft)',
            borderColor: '#a7f3d0',
          }}
        >
          <div style={{ fontWeight: 700, color: '#065f46' }}>
            Last bill completed! Ready for next customer.
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => onViewInvoice(lastCompletedInvoiceId)}
            >
              <Eye size={14} />
              View Invoice
            </button>
            <button
              type="button"
              className="btn btn-sm btn-success"
              onClick={() => onViewInvoice(lastCompletedInvoiceId)}
            >
              <Printer size={14} />
              Print Bill
            </button>
          </div>
        </div>
      )}

      <div className="billing-layout">
        {/* Left Column: Barcode + Product Catalog */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <form onSubmit={handleBarcodeSubmit} style={{ display: 'flex', gap: 8 }}>
                <div className="input-with-icon" style={{ flex: 1 }}>
                  <Barcode size={17} className="input-icon-left" />
                  <input
                    ref={barcodeRef}
                    type="text"
                    className="input"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan or enter barcode and press Enter (e.g. 8901001)..."
                    autoFocus
                  />
                </div>
                <button type="submit" className="btn btn-primary">
                  <Barcode size={16} />
                  Scan Barcode
                </button>
              </form>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <div className="input-with-icon" style={{ flex: '1 1 220px' }}>
                  <Search size={16} className="input-icon-left" />
                  <input
                    ref={searchRef}
                    type="text"
                    className="input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search product by name, category, or code (F2)..."
                  />
                </div>
                <select
                  className="select"
                  style={{ width: 'auto', minWidth: 160 }}
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="empty-state">No matching products found.</div>
              ) : (
                <div className="product-picker-grid">
                  {filteredProducts.map((product) => {
                    const outOfStock = !settings.allowZeroStockSale && product.stockQuantity <= 0;
                    const inCartQty = cart.find((c) => c.productId === product.id)?.quantity || 0;
                    return (
                      <div
                        key={product.id}
                        className={`product-tile ${outOfStock ? 'out-of-stock' : ''}`}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{product.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {product.category}
                            {product.barcode ? ` • ${product.barcode}` : ''}
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginTop: 4,
                          }}
                        >
                          <span className="tabular-nums" style={{ fontWeight: 800, fontSize: 15 }}>
                            {formatCurrency(product.sellingPrice, sym)}
                          </span>
                          <span
                            className={`badge ${
                              product.stockQuantity <= product.minStockLevel
                                ? 'badge-warning'
                                : 'badge-neutral'
                            }`}
                          >
                            Qty: {product.stockQuantity}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%' }}
                          disabled={outOfStock}
                          onClick={() => addProductToCart(product)}
                        >
                          <Plus size={14} />
                          Add to Cart {inCartQty > 0 ? `(${inCartQty})` : ''}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recent Bills */}
          {recentBills.length > 0 && (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Recent Bills</h3>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Customer</th>
                      <th className="text-right">Total</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentBills.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <strong>{inv.invoiceNumber}</strong>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {formatDateTime(inv.createdAt)}
                          </div>
                        </td>
                        <td>{inv.customerName}</td>
                        <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                          {formatCurrency(inv.grandTotal, sym)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => onViewInvoice(inv.id)}
                          >
                            <Eye size={13} />
                            View Invoice
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Current Cart & Payment */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ShoppingCart size={17} />
              Current Bill ({totals.totalQty} items)
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleClearBill}
              disabled={cart.length === 0 && !customerName && !discountInput}
            >
              Clear
            </button>
          </div>

          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Customer Name (Optional)</label>
                <input
                  type="text"
                  className="input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in Customer"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Phone (Optional)</label>
                <input
                  type="tel"
                  className="input"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Mobile number"
                />
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="empty-state" style={{ border: '1px dashed var(--border-strong)', borderRadius: 10 }}>
                Cart is empty. Scan a barcode or click <strong>Add to Cart</strong> on any product.
              </div>
            ) : (
              <div className="table-wrap" style={{ maxHeight: 270, overflowY: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="text-center">Qty</th>
                      <th className="text-right">Amount</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => (
                      <tr key={item.productId}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {formatCurrency(item.sellingPrice, sym)} each
                          </div>
                        </td>
                        <td className="text-center">
                          <div className="qty-control">
                            <button
                              type="button"
                              className="qty-btn"
                              onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                              aria-label="Decrease quantity"
                            >
                              <Minus size={13} />
                            </button>
                            <input
                              type="number"
                              min="1"
                              className="qty-input tabular-nums"
                              value={item.quantity}
                              onChange={(e) => updateCartQty(item.productId, e.target.value)}
                            />
                            <button
                              type="button"
                              className="qty-btn"
                              onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                              aria-label="Increase quantity"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        </td>
                        <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                          {formatCurrency(item.quantity * item.sellingPrice, sym)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => updateCartQty(item.productId, 0)}
                            aria-label="Remove item"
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

            {/* Discount Bar */}
            <form
              onSubmit={handleApplyDiscount}
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'flex-end',
                background: 'var(--bg-subtle)',
                padding: 10,
                borderRadius: 8,
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ width: 95 }}>
                <label className="form-label">Discount</label>
                <select
                  className="select"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value)}
                >
                  <option value="amount">{sym} Flat</option>
                  <option value="percent">% Off</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label className="form-label">Value</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                />
              </div>
              <button type="submit" className="btn btn-outline">
                <Tag size={15} />
                Apply Discount
              </button>
            </form>

            {/* Totals Summary */}
            <div
              className="tabular-nums"
              style={{
                borderTop: '1px solid var(--border-color)',
                paddingTop: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Subtotal</span>
                <span>{formatCurrency(totals.subtotal, sym)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                <span>Discount</span>
                <span>- {formatCurrency(totals.discountAmount, sym)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 20,
                  fontWeight: 800,
                  paddingTop: 6,
                  borderTop: '1px dashed var(--border-strong)',
                }}
              >
                <span>Grand Total</span>
                <span>{formatCurrency(totals.grandTotal, sym)}</span>
              </div>
            </div>

            {/* Payment Tracking */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="form-label">Payment Method</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    className={`btn btn-sm ${paymentMethod === method ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setPaymentMethod(method)}
                  >
                    {method}
                  </button>
                ))}
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="form-label">Paid Amount ({sym})</label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontSize: 11.5 }}
                    onClick={() => {
                      setPaidTouched(false);
                      setPaidInput(totals.grandTotal > 0 ? String(totals.grandTotal) : '0');
                    }}
                  >
                    Exact Amount
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input tabular-nums"
                  style={{ fontSize: 16, fontWeight: 700 }}
                  value={effectivePaidInput}
                  onChange={(e) => {
                    setPaidTouched(true);
                    setPaidInput(e.target.value);
                  }}
                  placeholder="0.00"
                />
              </div>

              {totals.grandTotal > 0 && (
                <div
                  className="tabular-nums"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '9px 12px',
                    borderRadius: 8,
                    fontWeight: 700,
                    background:
                      paymentSummary.balanceDue > 0
                        ? 'var(--danger-soft)'
                        : paymentSummary.changeAmount > 0
                        ? 'var(--success-soft)'
                        : 'var(--bg-subtle)',
                    color:
                      paymentSummary.balanceDue > 0
                        ? 'var(--danger)'
                        : paymentSummary.changeAmount > 0
                        ? 'var(--success)'
                        : 'var(--text-primary)',
                  }}
                >
                  {paymentSummary.balanceDue > 0 ? (
                    <>
                      <span>Pending / Balance Due</span>
                      <span>{formatCurrency(paymentSummary.balanceDue, sym)}</span>
                    </>
                  ) : (
                    <>
                      <span>Change to Return</span>
                      <span>{formatCurrency(paymentSummary.changeAmount, sym)}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-outline btn-lg"
                onClick={handleClearBill}
                disabled={cart.length === 0}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn btn-success btn-lg"
                style={{ flex: 1 }}
                disabled={cart.length === 0}
                onClick={handleCompleteSale}
              >
                <CheckCircle2 size={18} />
                Complete Sale
              </button>
            </div>
          </div>
        </div>
      </div>

      {aiModalOpen && (
        <div className="modal-backdrop" onClick={() => !aiLoading && setAiModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--primary)" />
                AI Quick Bill (Gemini)
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => !aiLoading && setAiModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAiQuickBill}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Paste a WhatsApp/text order or upload a handwritten slip photo. Gemini will match
                  items against your live catalog and fill the POS cart automatically.
                </div>

                {!geminiConfig.isConfigured && (
                  <div className="alert-banner warning">
                    Add your Gemini API key in <strong>Settings &rarr; Gemini AI</strong> to enable
                    AI Quick Bill.
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Customer Order / Message</label>
                  <textarea
                    rows={3}
                    className="textarea"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="e.g. 20 A4 B&W printout, 2 spiral binding, 3 blue gel pen for Ramesh 9876543210, 10% discount"
                    disabled={aiLoading}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Or Attach Handwritten List / Slip (Image or PDF)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => aiFileInputRef.current?.click()}
                      disabled={aiLoading}
                    >
                      <Upload size={14} />
                      {aiFile ? 'Change File' : 'Upload Image / PDF'}
                    </button>
                    {aiFile && (
                      <span className="badge badge-blue" style={{ gap: 6 }}>
                        {aiFile.name}
                        <button
                          type="button"
                          onClick={() => setAiFile(null)}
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
                      ref={aiFileInputRef}
                      type="file"
                      accept="image/*,application/pdf,.pdf"
                      style={{ display: 'none' }}
                      onChange={(e) => setAiFile(e.target.files?.[0] || null)}
                    />
                  </div>
                </div>

                {aiFeedback && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      fontSize: 13,
                      background:
                        aiFeedback.type === 'error'
                          ? 'var(--danger-soft)'
                          : 'var(--warning-soft)',
                      color: aiFeedback.type === 'error' ? '#991b1b' : '#92400e',
                      border: `1px solid ${
                        aiFeedback.type === 'error' ? '#fecaca' : '#fde68a'
                      }`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ fontWeight: 700 }}>{aiFeedback.message}</div>
                    {aiFeedback.warnings?.map((w, idx) => (
                      <div key={idx}>• {w}</div>
                    ))}
                    {aiFeedback.unmatched?.length > 0 && (
                      <div>
                        • Not found in catalog: {aiFeedback.unmatched.join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setAiModalOpen(false)}
                  disabled={aiLoading}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={aiLoading}>
                  {aiLoading ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                  {aiLoading ? 'Parsing Order...' : 'Fill Cart with AI'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
