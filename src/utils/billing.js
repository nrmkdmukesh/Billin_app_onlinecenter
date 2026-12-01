// Pure calculation and inventory helper functions

export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Generate a unique invoice number in the format PREFIX-YYYYMMDD-NNN.
 */
export function generateInvoiceNumber(existingInvoices = [], prefix = 'VOC', date = new Date()) {
  const cleanPrefix = (prefix || 'VOC').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'VOC';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const dateStamp = `${y}${m}${d}`;
  const dayPrefix = `${cleanPrefix}-${dateStamp}-`;

  let maxSeq = 0;
  const used = new Set();

  for (const inv of existingInvoices) {
    if (!inv?.invoiceNumber) continue;
    used.add(inv.invoiceNumber);
    if (inv.invoiceNumber.startsWith(dayPrefix)) {
      const suffix = inv.invoiceNumber.slice(dayPrefix.length);
      const parsed = parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${dayPrefix}${String(nextSeq).padStart(3, '0')}`;
  while (used.has(candidate)) {
    nextSeq += 1;
    candidate = `${dayPrefix}${String(nextSeq).padStart(3, '0')}`;
  }
  return candidate;
}

/**
 * Calculate cart/invoice totals including discount.
 * discount: { type: 'amount' | 'percent', value: number }
 */
export function calculateTotals(items = [], discount = { type: 'amount', value: 0 }) {
  let subtotal = 0;
  let totalQty = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.sellingPrice) || 0);
    subtotal += qty * price;
    totalQty += qty;
  }

  subtotal = roundMoney(subtotal);

  const rawDiscount = Math.max(0, Number(discount?.value) || 0);
  let discountAmount =
    discount?.type === 'percent' ? roundMoney((subtotal * Math.min(rawDiscount, 100)) / 100) : roundMoney(rawDiscount);

  if (discountAmount > subtotal) {
    discountAmount = subtotal;
  }

  const grandTotal = roundMoney(Math.max(0, subtotal - discountAmount));

  return {
    subtotal,
    discountAmount,
    grandTotal,
    totalItems: items.length,
    totalQty,
  };
}

/**
 * Calculate revenue, cost of goods sold, and profit for a set of line items after discount.
 */
export function calculateProfit(items = [], discountAmount = 0) {
  let grossRevenue = 0;
  let cost = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const sell = Math.max(0, Number(item.sellingPrice) || 0);
    const buy = Math.max(0, Number(item.purchasePrice) || 0);
    grossRevenue += qty * sell;
    cost += qty * buy;
  }

  const revenue = roundMoney(Math.max(0, grossRevenue - Math.max(0, Number(discountAmount) || 0)));
  cost = roundMoney(cost);
  const profit = roundMoney(revenue - cost);
  const marginPercent = revenue > 0 ? roundMoney((profit / revenue) * 100) : 0;

  return {
    grossRevenue: roundMoney(grossRevenue),
    revenue,
    cost,
    profit,
    marginPercent,
  };
}

/**
 * Compute paid, pending balance, change to return, and payment status.
 */
export function calculatePaymentSummary(grandTotal, paidAmount) {
  const total = roundMoney(Math.max(0, Number(grandTotal) || 0));
  const paid = roundMoney(Math.max(0, Number(paidAmount) || 0));
  const balanceDue = roundMoney(Math.max(0, total - paid));
  const changeAmount = roundMoney(Math.max(0, paid - total));
  const appliedPaid = roundMoney(Math.min(total, paid));

  let status = 'Paid';
  if (total > 0 && appliedPaid === 0) {
    status = 'Pending';
  } else if (balanceDue > 0) {
    status = 'Partial';
  }

  return {
    total,
    paid,
    appliedPaid,
    balanceDue,
    changeAmount,
    status,
  };
}

/**
 * Apply stock delta adjustments to products and create stock movement records.
 * adjustments: [{ productId, delta, unitCost?, note? }]
 */
export function updateStock(products = [], adjustments = [], movementMeta = {}) {
  const now = movementMeta.createdAt || new Date().toISOString();
  const type = movementMeta.type || 'Adjustment';
  const reference = movementMeta.reference || '';
  const defaultNote = movementMeta.note || '';

  const deltaById = new Map();
  for (const adj of adjustments) {
    if (!adj?.productId) continue;
    const prev = deltaById.get(adj.productId) || { delta: 0, note: adj.note, purchasePrice: adj.purchasePrice };
    deltaById.set(adj.productId, {
      delta: prev.delta + (Number(adj.delta) || 0),
      note: adj.note || prev.note,
      purchasePrice: adj.purchasePrice !== undefined ? adj.purchasePrice : prev.purchasePrice,
    });
  }

  const movements = [];
  const updatedProducts = products.map((product) => {
    const entry = deltaById.get(product.id);
    if (!entry || entry.delta === 0) return product;

    const previousStock = Number(product.stockQuantity) || 0;
    const newStock = Math.max(0, roundMoney(previousStock + entry.delta));

    movements.push({
      id: createId('stk'),
      productId: product.id,
      productName: product.name,
      barcode: product.barcode || '',
      type,
      quantityChange: entry.delta,
      previousStock,
      newStock,
      reference,
      note: entry.note || defaultNote,
      createdAt: now,
    });

    return {
      ...product,
      stockQuantity: newStock,
      ...(entry.purchasePrice !== undefined ? { purchasePrice: Number(entry.purchasePrice) } : {}),
      updatedAt: now,
    };
  });

  return { updatedProducts, movements };
}

export function formatCurrency(value, symbol = '₹') {
  const num = Number(value) || 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  return `${sign}${symbol}${abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateInputValue(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSameDay(isoString, yyyyMmDd) {
  if (!isoString || !yyyyMmDd) return false;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return false;
  return formatDateInputValue(d) === yyyyMmDd;
}
