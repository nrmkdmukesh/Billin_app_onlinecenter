import { useState } from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import { useStore } from '../context/useStore';
import { formatCurrency, formatDateTime } from '../utils/billing';

export default function InvoiceModal({ invoiceId, onClose }) {
  const { invoices, settings, recordPendingPayment } = useStore();
  const invoice = invoices.find((inv) => inv.id === invoiceId);

  const [collectAmount, setCollectAmount] = useState(invoice ? String(invoice.balanceDue || '') : '');
  const [collectMethod, setCollectMethod] = useState('Cash');

  if (!invoice) return null;

  const sym = settings.currencySymbol || '₹';

  const handlePrint = () => {
    window.print();
  };

  const handleCollectBalance = (e) => {
    e.preventDefault();
    const ok = recordPendingPayment(invoice.id, {
      amount: Number(collectAmount),
      method: collectMethod,
    });
    if (ok) {
      setCollectAmount('');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header no-print">
          <h3 className="modal-title">Invoice Preview — {invoice.invoiceNumber}</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
              <Printer size={15} />
              Print Bill
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div id="printable-invoice" className="invoice-sheet">
            <div className="invoice-top">
              <div>
                <h2 className="invoice-shop-name">{settings.shopName || 'Vihashini Online Center'}</h2>
                <div style={{ fontSize: 12.5, color: '#475569', marginTop: 3 }}>
                  {settings.tagline}
                </div>
                <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                  {settings.address} {settings.phone ? `• Ph: ${settings.phone}` : ''}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                  Tax / Cash Bill
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{invoice.invoiceNumber}</div>
                <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                  {formatDateTime(invoice.createdAt)}
                </div>
              </div>
            </div>

            <div className="invoice-meta-grid">
              <div>
                <div style={{ color: '#64748b', fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase' }}>
                  Billed To
                </div>
                <div style={{ fontWeight: 700, marginTop: 2 }}>{invoice.customerName || 'Walk-in Customer'}</div>
                {invoice.customerPhone && (
                  <div style={{ color: '#475569', fontSize: 12.5 }}>Phone: {invoice.customerPhone}</div>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#64748b', fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase' }}>
                  Payment Info
                </div>
                <div style={{ fontWeight: 700, marginTop: 2 }}>
                  Method: {invoice.paymentMethod} ({invoice.paymentStatus})
                </div>
                {invoice.note && <div style={{ color: '#475569', fontSize: 12 }}>Note: {invoice.note}</div>}
              </div>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Item Description</th>
                    <th className="text-right">Price</th>
                    <th className="text-center">Qty</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        {item.barcode && (
                          <div style={{ fontSize: 11, color: '#64748b' }}>Code: {item.barcode}</div>
                        )}
                      </td>
                      <td className="text-right tabular-nums">{formatCurrency(item.sellingPrice, sym)}</td>
                      <td className="text-center tabular-nums">{item.quantity}</td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 600 }}>
                        {formatCurrency(item.lineTotal, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="invoice-summary-box tabular-nums">
              <div className="invoice-summary-row">
                <span>Subtotal</span>
                <span>{formatCurrency(invoice.subtotal, sym)}</span>
              </div>
              {invoice.discountAmount > 0 && (
                <div className="invoice-summary-row" style={{ color: '#059669' }}>
                  <span>
                    Discount{' '}
                    {invoice.discountType === 'percent' ? `(${invoice.discountValue}%)` : ''}
                  </span>
                  <span>- {formatCurrency(invoice.discountAmount, sym)}</span>
                </div>
              )}
              <div className="invoice-summary-row grand">
                <span>Grand Total</span>
                <span>{formatCurrency(invoice.grandTotal, sym)}</span>
              </div>
              <div className="invoice-summary-row">
                <span>Paid Amount</span>
                <span>{formatCurrency(invoice.paidAmount, sym)}</span>
              </div>
              {invoice.changeAmount > 0 && (
                <div className="invoice-summary-row" style={{ color: '#059669' }}>
                  <span>Change Returned</span>
                  <span>{formatCurrency(invoice.changeAmount, sym)}</span>
                </div>
              )}
              {invoice.balanceDue > 0 && (
                <div className="invoice-summary-row" style={{ color: '#dc2626', fontWeight: 700 }}>
                  <span>Pending Balance</span>
                  <span>{formatCurrency(invoice.balanceDue, sym)}</span>
                </div>
              )}
            </div>

            <div
              style={{
                borderTop: '1px dashed #cbd5e1',
                marginTop: 20,
                paddingTop: 10,
                textAlign: 'center',
                fontSize: 12,
                color: '#475569',
              }}
            >
              {settings.footerNote || 'Thank you for visiting Vihashini Online Center!'}
            </div>
          </div>

          {invoice.balanceDue > 0 && (
            <form
              onSubmit={handleCollectBalance}
              className="no-print"
              style={{
                marginTop: 16,
                padding: 14,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                gap: 10,
              }}
            >
              <div style={{ flex: '1 1 180px' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#991b1b', marginBottom: 4 }}>
                  Collect Pending Balance ({formatCurrency(invoice.balanceDue, sym)})
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={invoice.balanceDue}
                  className="input"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  placeholder="Amount received"
                  required
                />
              </div>
              <div style={{ width: 130 }}>
                <label className="form-label">Method</label>
                <select
                  className="select"
                  value={collectMethod}
                  onChange={(e) => setCollectMethod(e.target.value)}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <button type="submit" className="btn btn-success">
                <CheckCircle2 size={16} />
                Update Payment
              </button>
            </form>
          )}
        </div>

        <div className="modal-footer no-print">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            <Printer size={16} />
            Print Bill
          </button>
        </div>
      </div>
    </div>
  );
}
