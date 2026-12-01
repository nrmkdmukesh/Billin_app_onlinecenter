import { useState, useCallback, useEffect } from 'react';
import { StoreContext } from './useStore';
import {
  STORAGE_KEYS,
  DEFAULT_SETTINGS,
  DEFAULT_PRODUCTS,
  saveData,
  loadData,
  initializeStorage,
  exportAllData,
  importAllData,
} from '../utils/storage';
import {
  createId,
  roundMoney,
  generateInvoiceNumber,
  calculateTotals,
  calculateProfit,
  calculatePaymentSummary,
  updateStock,
} from '../utils/billing';

const STORAGE_PREFIX = 'voc_';

export function StoreProvider({ children }) {
  const [initial] = useState(() => initializeStorage());

  const [products, setProducts] = useState(initial.products);
  const [purchases, setPurchases] = useState(initial.purchases);
  const [invoices, setInvoices] = useState(initial.invoices);
  const [stockMovements, setStockMovements] = useState(initial.stockMovements);
  const [payments, setPayments] = useState(initial.payments);
  const [expenses, setExpenses] = useState(initial.expenses);
  const [settings, setSettings] = useState(initial.settings);

  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    const id = createId('toast');
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestConfirm = useCallback(({ title, message, confirmLabel = 'Delete', danger = true, onConfirm }) => {
    setConfirmState({ title, message, confirmLabel, danger, onConfirm });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  // Sync changes across tabs if user opens two tabs
  useEffect(() => {
    const onStorage = (e) => {
      if (!e.key || !e.key.startsWith(STORAGE_PREFIX)) return;
      setProducts(loadData(STORAGE_KEYS.PRODUCTS, []));
      setPurchases(loadData(STORAGE_KEYS.PURCHASES, []));
      setInvoices(loadData(STORAGE_KEYS.INVOICES, []));
      setStockMovements(loadData(STORAGE_KEYS.STOCK_MOVEMENTS, []));
      setPayments(loadData(STORAGE_KEYS.PAYMENTS, []));
      setExpenses(loadData(STORAGE_KEYS.EXPENSES, []));
      setSettings({ ...DEFAULT_SETTINGS, ...loadData(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS) });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // --- PRODUCTS ---
  const addProduct = useCallback(
    (data) => {
      const name = (data.name || '').trim();
      const barcode = (data.barcode || '').trim();
      if (!name) {
        showToast('Product name is required.', 'error');
        return null;
      }
      if (barcode && products.some((p) => (p.barcode || '').trim().toLowerCase() === barcode.toLowerCase())) {
        showToast(`Barcode "${barcode}" already belongs to another product.`, 'error');
        return null;
      }

      const now = new Date().toISOString();
      const stockQty = Math.max(0, Number(data.stockQuantity) || 0);
      const newProduct = {
        id: createId('prod'),
        name,
        category: (data.category || 'General').trim() || 'General',
        sellingPrice: roundMoney(Math.max(0, Number(data.sellingPrice) || 0)),
        purchasePrice: roundMoney(Math.max(0, Number(data.purchasePrice) || 0)),
        stockQuantity: stockQty,
        minStockLevel: Math.max(0, Number(data.minStockLevel) || 0),
        barcode,
        createdAt: now,
        updatedAt: now,
      };

      const nextProducts = [newProduct, ...products];
      setProducts(nextProducts);
      saveData(STORAGE_KEYS.PRODUCTS, nextProducts);

      if (stockQty > 0) {
        const movement = {
          id: createId('stk'),
          productId: newProduct.id,
          productName: newProduct.name,
          barcode: newProduct.barcode,
          type: 'Stock In',
          quantityChange: stockQty,
          previousStock: 0,
          newStock: stockQty,
          reference: 'Initial Stock',
          note: 'Opening stock on product creation',
          createdAt: now,
        };
        const nextMovements = [movement, ...stockMovements];
        setStockMovements(nextMovements);
        saveData(STORAGE_KEYS.STOCK_MOVEMENTS, nextMovements);
      }

      showToast(`Added "${newProduct.name}" successfully.`);
      return newProduct;
    },
    [products, stockMovements, showToast]
  );

  const updateProduct = useCallback(
    (id, data) => {
      const existing = products.find((p) => p.id === id);
      if (!existing) return false;

      const name = (data.name || '').trim();
      const barcode = (data.barcode || '').trim();
      if (!name) {
        showToast('Product name is required.', 'error');
        return false;
      }
      if (
        barcode &&
        products.some((p) => p.id !== id && (p.barcode || '').trim().toLowerCase() === barcode.toLowerCase())
      ) {
        showToast(`Barcode "${barcode}" already belongs to another product.`, 'error');
        return false;
      }

      const now = new Date().toISOString();
      const newStockQty = Math.max(0, Number(data.stockQuantity) || 0);
      const stockDiff = roundMoney(newStockQty - (Number(existing.stockQuantity) || 0));

      const updated = {
        ...existing,
        name,
        category: (data.category || 'General').trim() || 'General',
        sellingPrice: roundMoney(Math.max(0, Number(data.sellingPrice) || 0)),
        purchasePrice: roundMoney(Math.max(0, Number(data.purchasePrice) || 0)),
        stockQuantity: newStockQty,
        minStockLevel: Math.max(0, Number(data.minStockLevel) || 0),
        barcode,
        updatedAt: now,
      };

      const nextProducts = products.map((p) => (p.id === id ? updated : p));
      setProducts(nextProducts);
      saveData(STORAGE_KEYS.PRODUCTS, nextProducts);

      if (stockDiff !== 0) {
        const movement = {
          id: createId('stk'),
          productId: updated.id,
          productName: updated.name,
          barcode: updated.barcode,
          type: stockDiff > 0 ? 'Stock In' : 'Stock Out',
          quantityChange: stockDiff,
          previousStock: Number(existing.stockQuantity) || 0,
          newStock: newStockQty,
          reference: 'Product Edit',
          note: 'Stock adjusted while editing product',
          createdAt: now,
        };
        const nextMovements = [movement, ...stockMovements];
        setStockMovements(nextMovements);
        saveData(STORAGE_KEYS.STOCK_MOVEMENTS, nextMovements);
      }

      showToast(`Updated "${updated.name}".`);
      return true;
    },
    [products, stockMovements, showToast]
  );

  const deleteProduct = useCallback(
    (id) => {
      const target = products.find((p) => p.id === id);
      const nextProducts = products.filter((p) => p.id !== id);
      setProducts(nextProducts);
      saveData(STORAGE_KEYS.PRODUCTS, nextProducts);
      showToast(`Deleted "${target?.name || 'product'}".`, 'info');
    },
    [products, showToast]
  );

  // --- STOCK ADJUSTMENTS ---
  const adjustStock = useCallback(
    ({ productId, direction, quantity, note }) => {
      const qty = Number(quantity);
      if (!productId || !Number.isFinite(qty) || qty <= 0) {
        showToast('Enter a valid positive quantity.', 'error');
        return false;
      }

      const product = products.find((p) => p.id === productId);
      if (!product) {
        showToast('Selected product not found.', 'error');
        return false;
      }

      if (direction === 'out' && qty > product.stockQuantity) {
        showToast(`Cannot Stock Out ${qty}. Only ${product.stockQuantity} in stock.`, 'error');
        return false;
      }

      const delta = direction === 'in' ? qty : -qty;
      const type = direction === 'in' ? 'Stock In' : 'Stock Out';
      const { updatedProducts, movements } = updateStock(
        products,
        [{ productId, delta, note: (note || '').trim() || `Manual ${type}` }],
        { type, reference: 'Manual Entry' }
      );

      setProducts(updatedProducts);
      saveData(STORAGE_KEYS.PRODUCTS, updatedProducts);

      const nextMovements = [...movements, ...stockMovements];
      setStockMovements(nextMovements);
      saveData(STORAGE_KEYS.STOCK_MOVEMENTS, nextMovements);

      showToast(`${type}: ${qty} × ${product.name}`);
      return true;
    },
    [products, stockMovements, showToast]
  );

  // --- PURCHASES ---
  const addPurchase = useCallback(
    ({ supplierName, note, items }) => {
      if (!Array.isArray(items) || items.length === 0) {
        showToast('Add at least one item to the purchase.', 'error');
        return null;
      }

      const now = new Date();
      const iso = now.toISOString();
      const purchaseNumber = generateInvoiceNumber(
        purchases.map((p) => ({ invoiceNumber: p.purchaseNumber })),
        'PUR',
        now
      );

      const enrichedItems = items.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const qty = Math.max(1, Number(item.quantity) || 0);
        const unitCost = roundMoney(Math.max(0, Number(item.purchasePrice) || 0));
        return {
          productId: item.productId,
          productName: prod?.name || item.productName || 'Unknown',
          barcode: prod?.barcode || '',
          quantity: qty,
          purchasePrice: unitCost,
          lineTotal: roundMoney(qty * unitCost),
        };
      });

      const totalAmount = roundMoney(enrichedItems.reduce((sum, i) => sum + i.lineTotal, 0));

      const adjustments = enrichedItems.map((i) => ({
        productId: i.productId,
        delta: i.quantity,
        purchasePrice: i.purchasePrice,
        note: `Purchased from ${supplierName?.trim() || 'Supplier'}`,
      }));

      const { updatedProducts, movements } = updateStock(products, adjustments, {
        type: 'Purchase',
        reference: purchaseNumber,
        createdAt: iso,
      });

      const newPurchase = {
        id: createId('pur'),
        purchaseNumber,
        supplierName: (supplierName || '').trim() || 'Walk-in Supplier',
        note: (note || '').trim(),
        items: enrichedItems,
        totalAmount,
        createdAt: iso,
      };

      const nextPurchases = [newPurchase, ...purchases];
      const nextMovements = [...movements, ...stockMovements];

      setProducts(updatedProducts);
      setPurchases(nextPurchases);
      setStockMovements(nextMovements);

      saveData(STORAGE_KEYS.PRODUCTS, updatedProducts);
      saveData(STORAGE_KEYS.PURCHASES, nextPurchases);
      saveData(STORAGE_KEYS.STOCK_MOVEMENTS, nextMovements);

      showToast(`Purchase ${purchaseNumber} saved & stock updated.`);
      return newPurchase;
    },
    [products, purchases, stockMovements, showToast]
  );

  const deletePurchase = useCallback(
    (id) => {
      const nextPurchases = purchases.filter((p) => p.id !== id);
      setPurchases(nextPurchases);
      saveData(STORAGE_KEYS.PURCHASES, nextPurchases);
      showToast('Purchase record deleted.', 'info');
    },
    [purchases, showToast]
  );

  // --- SALES / BILLING ---
  const completeSale = useCallback(
    ({ items, discount, paymentMethod, paidAmount, customerName, customerPhone, note }) => {
      if (!Array.isArray(items) || items.length === 0) {
        showToast('Cart is empty. Add products before completing sale.', 'error');
        return null;
      }

      // Verify stock levels unless zero-stock sales are allowed
      if (!settings.allowZeroStockSale) {
        for (const item of items) {
          const prod = products.find((p) => p.id === item.productId);
          if (!prod) {
            showToast(`Product "${item.name}" is no longer in inventory.`, 'error');
            return null;
          }
          if (item.quantity > prod.stockQuantity) {
            showToast(
              `Insufficient stock for "${prod.name}". Available: ${prod.stockQuantity}, Requested: ${item.quantity}.`,
              'error'
            );
            return null;
          }
        }
      }

      const now = new Date();
      const iso = now.toISOString();
      const invoiceNumber = generateInvoiceNumber(invoices, settings.invoicePrefix, now);

      const lineItems = items.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const qty = Math.max(1, Number(item.quantity) || 1);
        const sell = roundMoney(Math.max(0, Number(item.sellingPrice) || 0));
        const buy = roundMoney(Math.max(0, Number(prod?.purchasePrice ?? item.purchasePrice) || 0));
        return {
          productId: item.productId,
          name: prod?.name || item.name,
          category: prod?.category || item.category || 'General',
          barcode: prod?.barcode || item.barcode || '',
          quantity: qty,
          sellingPrice: sell,
          purchasePrice: buy,
          lineTotal: roundMoney(qty * sell),
        };
      });

      const totals = calculateTotals(lineItems, discount);
      const profitStats = calculateProfit(lineItems, totals.discountAmount);
      const paymentStats = calculatePaymentSummary(totals.grandTotal, paidAmount);

      const newInvoice = {
        id: createId('inv'),
        invoiceNumber,
        customerName: (customerName || '').trim() || 'Walk-in Customer',
        customerPhone: (customerPhone || '').trim(),
        note: (note || '').trim(),
        items: lineItems,
        subtotal: totals.subtotal,
        discountType: discount?.type || 'amount',
        discountValue: Number(discount?.value) || 0,
        discountAmount: totals.discountAmount,
        grandTotal: totals.grandTotal,
        totalCost: profitStats.cost,
        profit: profitStats.profit,
        paymentMethod: paymentMethod || 'Cash',
        amountTendered: paymentStats.paid,
        paidAmount: paymentStats.appliedPaid,
        balanceDue: paymentStats.balanceDue,
        changeAmount: paymentStats.changeAmount,
        paymentStatus: paymentStats.status,
        createdAt: iso,
      };

      const adjustments = lineItems.map((i) => ({
        productId: i.productId,
        delta: -i.quantity,
        note: `Sold on ${invoiceNumber}`,
      }));

      const { updatedProducts, movements } = updateStock(products, adjustments, {
        type: 'Sale',
        reference: invoiceNumber,
        createdAt: iso,
      });

      const newPayment = {
        id: createId('pay'),
        invoiceId: newInvoice.id,
        invoiceNumber,
        method: newInvoice.paymentMethod,
        amount: paymentStats.appliedPaid,
        tendered: paymentStats.paid,
        changeAmount: paymentStats.changeAmount,
        balanceDue: paymentStats.balanceDue,
        status: paymentStats.status,
        createdAt: iso,
      };

      const nextInvoices = [newInvoice, ...invoices];
      const nextMovements = [...movements, ...stockMovements];
      const nextPayments = [newPayment, ...payments];

      setProducts(updatedProducts);
      setInvoices(nextInvoices);
      setStockMovements(nextMovements);
      setPayments(nextPayments);

      saveData(STORAGE_KEYS.PRODUCTS, updatedProducts);
      saveData(STORAGE_KEYS.INVOICES, nextInvoices);
      saveData(STORAGE_KEYS.STOCK_MOVEMENTS, nextMovements);
      saveData(STORAGE_KEYS.PAYMENTS, nextPayments);

      showToast(`Invoice ${invoiceNumber} completed!`);
      return newInvoice;
    },
    [products, invoices, stockMovements, payments, settings, showToast]
  );

  const recordPendingPayment = useCallback(
    (invoiceId, { amount, method }) => {
      const target = invoices.find((inv) => inv.id === invoiceId);
      if (!target) return false;

      const payVal = roundMoney(Math.max(0, Number(amount) || 0));
      if (payVal <= 0) {
        showToast('Enter a valid payment amount.', 'error');
        return false;
      }

      const applied = Math.min(target.balanceDue, payVal);
      const newPaid = roundMoney(target.paidAmount + applied);
      const newBalance = roundMoney(Math.max(0, target.grandTotal - newPaid));
      const newStatus = newBalance === 0 ? 'Paid' : 'Partial';
      const now = new Date().toISOString();

      const nextInvoices = invoices.map((inv) =>
        inv.id === invoiceId
          ? {
              ...inv,
              paidAmount: newPaid,
              balanceDue: newBalance,
              paymentStatus: newStatus,
            }
          : inv
      );

      const newPayment = {
        id: createId('pay'),
        invoiceId: target.id,
        invoiceNumber: target.invoiceNumber,
        method: method || 'Cash',
        amount: applied,
        tendered: payVal,
        changeAmount: roundMoney(Math.max(0, payVal - target.balanceDue)),
        balanceDue: newBalance,
        status: newStatus,
        createdAt: now,
      };

      const nextPayments = [newPayment, ...payments];

      setInvoices(nextInvoices);
      setPayments(nextPayments);
      saveData(STORAGE_KEYS.INVOICES, nextInvoices);
      saveData(STORAGE_KEYS.PAYMENTS, nextPayments);

      showToast(`Payment recorded for ${target.invoiceNumber}.`);
      return true;
    },
    [invoices, payments, showToast]
  );

  const deleteInvoice = useCallback(
    (invoiceId) => {
      const target = invoices.find((inv) => inv.id === invoiceId);
      const nextInvoices = invoices.filter((inv) => inv.id !== invoiceId);
      const nextPayments = payments.filter((p) => p.invoiceId !== invoiceId);
      setInvoices(nextInvoices);
      setPayments(nextPayments);
      saveData(STORAGE_KEYS.INVOICES, nextInvoices);
      saveData(STORAGE_KEYS.PAYMENTS, nextPayments);
      showToast(`Deleted invoice ${target?.invoiceNumber || ''}.`, 'info');
    },
    [invoices, payments, showToast]
  );

  // --- EXPENSES ---
  const addExpense = useCallback(
    ({ title, category, amount, note, date }) => {
      const cleanTitle = (title || '').trim();
      const val = roundMoney(Math.max(0, Number(amount) || 0));
      if (!cleanTitle || val <= 0) {
        showToast('Provide an expense description and positive amount.', 'error');
        return null;
      }
      const createdAt = date ? new Date(`${date}T12:00:00`).toISOString() : new Date().toISOString();
      const item = {
        id: createId('exp'),
        title: cleanTitle,
        category: (category || 'Shop Expense').trim(),
        amount: val,
        note: (note || '').trim(),
        createdAt,
      };
      const nextExpenses = [item, ...expenses];
      setExpenses(nextExpenses);
      saveData(STORAGE_KEYS.EXPENSES, nextExpenses);
      showToast(`Expense "${cleanTitle}" recorded.`);
      return item;
    },
    [expenses, showToast]
  );

  const deleteExpense = useCallback(
    (id) => {
      const nextExpenses = expenses.filter((e) => e.id !== id);
      setExpenses(nextExpenses);
      saveData(STORAGE_KEYS.EXPENSES, nextExpenses);
      showToast('Expense deleted.', 'info');
    },
    [expenses, showToast]
  );

  // --- SETTINGS & BACKUP ---
  const updateSettings = useCallback(
    (newSettings) => {
      const merged = { ...DEFAULT_SETTINGS, ...settings, ...newSettings };
      setSettings(merged);
      saveData(STORAGE_KEYS.SETTINGS, merged);
      showToast('Settings saved.');
      return merged;
    },
    [settings, showToast]
  );

  const exportBackup = useCallback(() => {
    const payload = exportAllData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `vihashini-online-center-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exported successfully.');
  }, [showToast]);

  const importBackup = useCallback(
    (jsonText) => {
      try {
        const parsed = JSON.parse(jsonText);
        const restored = importAllData(parsed);
        setProducts(restored.products);
        setPurchases(restored.purchases);
        setInvoices(restored.invoices);
        setStockMovements(restored.stockMovements);
        setPayments(restored.payments);
        setExpenses(restored.expenses);
        setSettings(restored.settings);
        showToast('Data imported and restored successfully.');
        return true;
      } catch (err) {
        showToast(err.message || 'Failed to import JSON backup.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const resetAllData = useCallback(
    (seedSamples = true) => {
      const nextProducts = seedSamples ? DEFAULT_PRODUCTS : [];
      setProducts(nextProducts);
      setPurchases([]);
      setInvoices([]);
      setStockMovements([]);
      setPayments([]);
      setExpenses([]);
      setSettings(DEFAULT_SETTINGS);

      saveData(STORAGE_KEYS.PRODUCTS, nextProducts);
      saveData(STORAGE_KEYS.PURCHASES, []);
      saveData(STORAGE_KEYS.INVOICES, []);
      saveData(STORAGE_KEYS.STOCK_MOVEMENTS, []);
      saveData(STORAGE_KEYS.PAYMENTS, []);
      saveData(STORAGE_KEYS.EXPENSES, []);
      saveData(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');

      showToast(seedSamples ? 'Reset to sample starter catalog.' : 'All billing data cleared.', 'info');
    },
    [showToast]
  );

  return (
    <StoreContext.Provider
      value={{
        products,
        purchases,
        invoices,
        stockMovements,
        payments,
        expenses,
        settings,
        toasts,
        confirmState,
        showToast,
        dismissToast,
        requestConfirm,
        closeConfirm,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        addPurchase,
        deletePurchase,
        completeSale,
        recordPendingPayment,
        deleteInvoice,
        addExpense,
        deleteExpense,
        updateSettings,
        exportBackup,
        importBackup,
        resetAllData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}
