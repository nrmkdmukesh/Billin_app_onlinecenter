import { useState, useMemo } from 'react';
import {
  BarChart3,
  TrendingUp,
  Eye,
  Trash2,
  Plus,
  Calendar,
  Receipt,
  IndianRupee,
} from 'lucide-react';
import { useStore } from '../context/useStore';
import {
  formatCurrency,
  formatDateTime,
  formatDateInputValue,
  isSameDay,
  roundMoney,
} from '../utils/billing';

export default function ReportsPage({ onViewInvoice }) {
  const {
    invoices,
    purchases,
    expenses,
    payments,
    settings,
    deleteInvoice,
    addExpense,
    deleteExpense,
    requestConfirm,
  } = useStore();
  const sym = settings.currencySymbol || '₹';

  const [reportTab, setReportTab] = useState('daily'); // 'daily' | 'pl'
  const [selectedDate, setSelectedDate] = useState(() => formatDateInputValue(new Date()));
  const [plScope, setPlScope] = useState('all'); // 'all' | 'month' | 'day'

  // Expense quick form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Shop Expense');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => formatDateInputValue(new Date()));

  // Daily report calculations
  const dailyData = useMemo(() => {
    const dayInvoices = invoices.filter((inv) => isSameDay(inv.createdAt, selectedDate));
    const dayPurchases = purchases.filter((pur) => isSameDay(pur.createdAt, selectedDate));
    const dayExpenses = expenses.filter((exp) => isSameDay(exp.createdAt, selectedDate));
    const dayPayments = payments.filter((pay) => isSameDay(pay.createdAt, selectedDate));

    const totalSales = roundMoney(dayInvoices.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0));
    const totalProfit = roundMoney(dayInvoices.reduce((s, i) => s + (Number(i.profit) || 0), 0));
    const totalPurchases = roundMoney(
      dayPurchases.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0)
    );
    const totalExpenses = roundMoney(
      dayExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
    );
    const netProfit = roundMoney(totalProfit - totalExpenses);
    const totalPending = roundMoney(
      dayInvoices.reduce((s, i) => s + (Number(i.balanceDue) || 0), 0)
    );

    const byMethod = { Cash: 0, UPI: 0, Card: 0, Other: 0 };
    for (const pay of dayPayments) {
      const m = byMethod[pay.method] !== undefined ? pay.method : 'Other';
      byMethod[m] = roundMoney(byMethod[m] + (Number(pay.amount) || 0));
    }

    return {
      dayInvoices,
      dayPurchases,
      dayExpenses,
      totalSales,
      totalProfit,
      totalPurchases,
      totalExpenses,
      netProfit,
      totalPending,
      byMethod,
    };
  }, [invoices, purchases, expenses, payments, selectedDate]);

  // Profit/Loss calculations
  const plData = useMemo(() => {
    const monthPrefix = selectedDate.slice(0, 7); // YYYY-MM
    const filterFn = (iso) => {
      if (plScope === 'all') return true;
      if (plScope === 'day') return isSameDay(iso, selectedDate);
      if (plScope === 'month') return formatDateInputValue(new Date(iso)).startsWith(monthPrefix);
      return true;
    };

    const scopedInvoices = invoices.filter((i) => filterFn(i.createdAt));
    const scopedPurchases = purchases.filter((p) => filterFn(p.createdAt));
    const scopedExpenses = expenses.filter((e) => filterFn(e.createdAt));

    const totalSales = roundMoney(
      scopedInvoices.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0)
    );
    const totalCogs = roundMoney(
      scopedInvoices.reduce((s, i) => s + (Number(i.totalCost) || 0), 0)
    );
    const grossProfit = roundMoney(totalSales - totalCogs);
    const totalPurchases = roundMoney(
      scopedPurchases.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0)
    );
    const totalExpenses = roundMoney(
      scopedExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
    );
    const netProfit = roundMoney(grossProfit - totalExpenses);
    const totalPending = roundMoney(
      scopedInvoices.reduce((s, i) => s + (Number(i.balanceDue) || 0), 0)
    );

    return {
      scopedInvoices,
      scopedExpenses,
      totalSales,
      totalCogs,
      grossProfit,
      totalPurchases,
      totalExpenses,
      netProfit,
      totalPending,
    };
  }, [invoices, purchases, expenses, plScope, selectedDate]);

  const handleAddExpense = (e) => {
    e.preventDefault();
    const created = addExpense({
      title: expTitle,
      category: expCategory,
      amount: Number(expAmount),
      date: expDate,
    });
    if (created) {
      setExpTitle('');
      setExpAmount('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Reports &amp; Analytics</h2>
          <p className="page-subtitle">Daily sales summary, invoices, expenses, and Profit/Loss</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className={`btn ${reportTab === 'daily' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setReportTab('daily')}
          >
            <Calendar size={16} />
            Daily Report
          </button>
          <button
            type="button"
            className={`btn ${reportTab === 'pl' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setReportTab('pl')}
          >
            <TrendingUp size={16} />
            Profit/Loss
          </button>
        </div>
      </div>

      {reportTab === 'daily' ? (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Select Date:
                </label>
                <input
                  type="date"
                  className="input"
                  style={{ width: 'auto' }}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setSelectedDate(formatDateInputValue(new Date()))}
                >
                  Today
                </button>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
                <span>
                  <strong>Cash:</strong> {formatCurrency(dailyData.byMethod.Cash, sym)}
                </span>
                <span>
                  <strong>UPI:</strong> {formatCurrency(dailyData.byMethod.UPI, sym)}
                </span>
                <span>
                  <strong>Card:</strong> {formatCurrency(dailyData.byMethod.Card, sym)}
                </span>
                <span>
                  <strong>Other:</strong> {formatCurrency(dailyData.byMethod.Other, sym)}
                </span>
              </div>
            </div>
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <div>
                <div className="stat-label">Total Sales</div>
                <div className="stat-value tabular-nums">{formatCurrency(dailyData.totalSales, sym)}</div>
                <div className="stat-meta">Pending: {formatCurrency(dailyData.totalPending, sym)}</div>
              </div>
              <div className="stat-icon blue">
                <IndianRupee size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Total Purchases</div>
                <div className="stat-value tabular-nums">
                  {formatCurrency(dailyData.totalPurchases, sym)}
                </div>
                <div className="stat-meta">{dailyData.dayPurchases.length} purchase entries</div>
              </div>
              <div className="stat-icon amber">
                <BarChart3 size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Gross Profit</div>
                <div className="stat-value tabular-nums" style={{ color: 'var(--success)' }}>
                  {formatCurrency(dailyData.totalProfit, sym)}
                </div>
                <div className="stat-meta">
                  Expenses: {formatCurrency(dailyData.totalExpenses, sym)}
                </div>
              </div>
              <div className="stat-icon green">
                <TrendingUp size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Net Profit / Loss</div>
                <div
                  className="stat-value tabular-nums"
                  style={{ color: dailyData.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}
                >
                  {formatCurrency(dailyData.netProfit, sym)}
                </div>
                <div className="stat-meta">After daily expenses</div>
              </div>
              <div className={`stat-icon ${dailyData.netProfit >= 0 ? 'green' : 'red'}`}>
                <TrendingUp size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Number of Invoices</div>
                <div className="stat-value tabular-nums">{dailyData.dayInvoices.length}</div>
                <div className="stat-meta">Bills generated on {selectedDate}</div>
              </div>
              <div className="stat-icon blue">
                <Receipt size={20} />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Invoices on {selectedDate}</h3>
            </div>
            {dailyData.dayInvoices.length === 0 ? (
              <div className="empty-state">No invoices found for {selectedDate}.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Customer</th>
                      <th>Payment</th>
                      <th className="text-right">Total</th>
                      <th className="text-right">Profit</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyData.dayInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <strong>{inv.invoiceNumber}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {formatDateTime(inv.createdAt)}
                          </div>
                        </td>
                        <td>{inv.customerName}</td>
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
                              Pending: {formatCurrency(inv.balanceDue, sym)}
                            </div>
                          )}
                        </td>
                        <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                          {formatCurrency(inv.grandTotal, sym)}
                        </td>
                        <td className="text-right tabular-nums" style={{ color: 'var(--success)' }}>
                          {formatCurrency(inv.profit, sym)}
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
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                requestConfirm({
                                  title: 'Delete Invoice',
                                  message: `Delete invoice ${inv.invoiceNumber}? Stock quantities will not be automatically reverted.`,
                                  confirmLabel: 'Delete',
                                  danger: true,
                                  onConfirm: () => deleteInvoice(inv.id),
                                })
                              }
                            >
                              <Trash2 size={14} />
                              Delete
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
        </>
      ) : (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${plScope === 'all' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setPlScope('all')}
                >
                  All Time
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${plScope === 'month' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setPlScope('month')}
                >
                  Month ({selectedDate.slice(0, 7)})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${plScope === 'day' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setPlScope('day')}
                >
                  Day ({selectedDate})
                </button>
              </div>
              <input
                type="date"
                className="input"
                style={{ width: 'auto' }}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
          </div>

          <div className="two-col-grid">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Profit &amp; Loss Statement</h3>
              </div>
              <div className="card-body tabular-nums" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                  <span>Total Sales Revenue ({plData.scopedInvoices.length} invoices)</span>
                  <strong>{formatCurrency(plData.totalSales, sym)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>Cost of Goods Sold (COGS)</span>
                  <span>- {formatCurrency(plData.totalCogs, sym)}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: '1px solid var(--border-color)',
                    paddingTop: 10,
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  <span>Gross Profit</span>
                  <span style={{ color: 'var(--success)' }}>{formatCurrency(plData.grossProfit, sym)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>Operating Expenses / Adjustments ({plData.scopedExpenses.length})</span>
                  <span>- {formatCurrency(plData.totalExpenses, sym)}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: '2px solid var(--text-primary)',
                    paddingTop: 12,
                    fontSize: 20,
                    fontWeight: 800,
                  }}
                >
                  <span>Net {plData.netProfit >= 0 ? 'Profit' : 'Loss'}</span>
                  <span style={{ color: plData.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                    {formatCurrency(plData.netProfit, sym)}
                  </span>
                </div>

                <div
                  style={{
                    marginTop: 8,
                    padding: 12,
                    background: 'var(--bg-subtle)',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13.5,
                  }}
                >
                  <span>Inventory Purchases Spend (Cashflow)</span>
                  <strong>{formatCurrency(plData.totalPurchases, sym)}</strong>
                </div>
                <div
                  style={{
                    padding: 12,
                    background: 'var(--bg-subtle)',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13.5,
                  }}
                >
                  <span>Pending Customer Balances</span>
                  <strong style={{ color: plData.totalPending > 0 ? 'var(--danger)' : 'inherit' }}>
                    {formatCurrency(plData.totalPending, sym)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Expenses &amp; Adjustments</h3>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <form
                  onSubmit={handleAddExpense}
                  style={{
                    background: 'var(--bg-subtle)',
                    padding: 12,
                    borderRadius: 8,
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label">Description *</label>
                      <input
                        type="text"
                        className="input"
                        value={expTitle}
                        onChange={(e) => setExpTitle(e.target.value)}
                        placeholder="e.g. Internet bill, toner, rent"
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Category</label>
                      <select
                        className="select"
                        value={expCategory}
                        onChange={(e) => setExpCategory(e.target.value)}
                      >
                        <option value="Shop Expense">Shop Expense</option>
                        <option value="Utilities">Utilities / Internet</option>
                        <option value="Maintenance">Maintenance</option>
                        <option value="Adjustment">Adjustment</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label">Amount ({sym}) *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        className="input"
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Date</label>
                      <input
                        type="date"
                        className="input"
                        value={expDate}
                        onChange={(e) => setExpDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary">
                    <Plus size={15} />
                    Save Expense
                  </button>
                </form>

                {plData.scopedExpenses.length === 0 ? (
                  <div className="empty-state">No expenses recorded in this period.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Expense</th>
                          <th className="text-right">Amount</th>
                          <th className="text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plData.scopedExpenses.map((exp) => (
                          <tr key={exp.id}>
                            <td>
                              <div style={{ fontWeight: 600 }}>{exp.title}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                {exp.category} • {formatDateTime(exp.createdAt)}
                              </div>
                            </td>
                            <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                              {formatCurrency(exp.amount, sym)}
                            </td>
                            <td className="text-right">
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'Delete Expense',
                                    message: `Delete expense "${exp.title}"?`,
                                    confirmLabel: 'Delete',
                                    danger: true,
                                    onConfirm: () => deleteExpense(exp.id),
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
        </>
      )}
    </div>
  );
}
