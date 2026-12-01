// Reusable localStorage persistence layer for MP Online Center

export const STORAGE_KEYS = {
  PRODUCTS: 'voc_products',
  PURCHASES: 'voc_purchases',
  INVOICES: 'voc_invoices',
  STOCK_MOVEMENTS: 'voc_stock_movements',
  PAYMENTS: 'voc_payments',
  EXPENSES: 'voc_expenses',
  SETTINGS: 'voc_settings',
  INITIALIZED: 'voc_initialized',
};

export const DEFAULT_SETTINGS = {
  shopName: 'MP Online Center',
  tagline: 'Online Services, Xerox, Printouts & Stationery',
  phone: '+91 98765 43210',
  address: 'Main Road, Market Complex',
  invoicePrefix: 'VOC',
  currencySymbol: '₹',
  footerNote: 'Thank you for visiting MP Online Center!',
  allowZeroStockSale: false,
  geminiApiKey: '',
  geminiModel: 'gemini-4-hydrogen',
};

export const DEFAULT_PRODUCTS = [
  {
    id: 'prod-1',
    name: 'A4 Printout (B&W)',
    category: 'Printing & Xerox',
    sellingPrice: 5,
    purchasePrice: 1.5,
    stockQuantity: 500,
    minStockLevel: 100,
    barcode: '8901001',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-2',
    name: 'A4 Color Printout',
    category: 'Printing & Xerox',
    sellingPrice: 15,
    purchasePrice: 5,
    stockQuantity: 250,
    minStockLevel: 50,
    barcode: '8901002',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-3',
    name: 'Document Lamination (A4)',
    category: 'Online Services',
    sellingPrice: 30,
    purchasePrice: 8,
    stockQuantity: 80,
    minStockLevel: 20,
    barcode: '8901003',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-4',
    name: 'Spiral Binding',
    category: 'Online Services',
    sellingPrice: 40,
    purchasePrice: 12,
    stockQuantity: 45,
    minStockLevel: 15,
    barcode: '8901004',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-5',
    name: 'Passport Size Photo (8 Copies)',
    category: 'Photo & Scan',
    sellingPrice: 60,
    purchasePrice: 15,
    stockQuantity: 60,
    minStockLevel: 15,
    barcode: '8901005',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-6',
    name: 'A4 Paper Ream (500 Sheets)',
    category: 'Stationery',
    sellingPrice: 290,
    purchasePrice: 235,
    stockQuantity: 8,
    minStockLevel: 10,
    barcode: '8901006',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-7',
    name: 'Blue Gel Pen',
    category: 'Stationery',
    sellingPrice: 10,
    purchasePrice: 6,
    stockQuantity: 120,
    minStockLevel: 25,
    barcode: '8901007',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-8',
    name: 'Long Notebook (180 Pages)',
    category: 'Stationery',
    sellingPrice: 55,
    purchasePrice: 38,
    stockQuantity: 6,
    minStockLevel: 10,
    barcode: '8901008',
    updatedAt: new Date().toISOString(),
  },
];

/**
 * Save JSON-serializable data to localStorage under the given key.
 */
export function saveData(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error(`Failed to save data for key "${key}":`, error);
    return false;
  }
}

/**
 * Load and parse JSON data from localStorage, returning fallback if absent or invalid.
 */
export function loadData(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (error) {
    console.error(`Failed to load data for key "${key}":`, error);
    return fallback;
  }
}

/**
 * Update a single record by id in an array stored under key, or merge fields for an object store.
 */
export function updateData(key, id, updater) {
  const current = loadData(key, null);
  if (Array.isArray(current)) {
    const next = current.map((item) => {
      if (item.id !== id) return item;
      return typeof updater === 'function' ? updater(item) : { ...item, ...updater };
    });
    saveData(key, next);
    return next;
  }
  if (current && typeof current === 'object') {
    const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
    saveData(key, next);
    return next;
  }
  return current;
}

/**
 * Delete a single record by id from an array stored under key.
 */
export function deleteData(key, id) {
  const current = loadData(key, []);
  if (!Array.isArray(current)) return current;
  const next = current.filter((item) => item.id !== id);
  saveData(key, next);
  return next;
}

/**
 * Initialize default settings and starter catalog on the first run only.
 */
export function initializeStorage() {
  const alreadyInit = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
  if (!alreadyInit) {
    if (localStorage.getItem(STORAGE_KEYS.PRODUCTS) === null) {
      saveData(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
    }
    if (localStorage.getItem(STORAGE_KEYS.PURCHASES) === null) {
      saveData(STORAGE_KEYS.PURCHASES, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.INVOICES) === null) {
      saveData(STORAGE_KEYS.INVOICES, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.STOCK_MOVEMENTS) === null) {
      saveData(STORAGE_KEYS.STOCK_MOVEMENTS, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.PAYMENTS) === null) {
      saveData(STORAGE_KEYS.PAYMENTS, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.EXPENSES) === null) {
      saveData(STORAGE_KEYS.EXPENSES, []);
    }
    if (localStorage.getItem(STORAGE_KEYS.SETTINGS) === null) {
      saveData(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    }
    localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
  }

  const rawSettings = loadData(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  const migratedSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    ...(rawSettings?.shopName === 'Vihashini Online Center'
      ? { shopName: DEFAULT_SETTINGS.shopName }
      : {}),
    ...(rawSettings?.footerNote === 'Thank you for visiting Vihashini Online Center!'
      ? { footerNote: DEFAULT_SETTINGS.footerNote }
      : {}),
  };
  if (
    rawSettings?.shopName === 'Vihashini Online Center' ||
    rawSettings?.footerNote === 'Thank you for visiting Vihashini Online Center!'
  ) {
    saveData(STORAGE_KEYS.SETTINGS, migratedSettings);
  }

  return {
    products: loadData(STORAGE_KEYS.PRODUCTS, []),
    purchases: loadData(STORAGE_KEYS.PURCHASES, []),
    invoices: loadData(STORAGE_KEYS.INVOICES, []),
    stockMovements: loadData(STORAGE_KEYS.STOCK_MOVEMENTS, []),
    payments: loadData(STORAGE_KEYS.PAYMENTS, []),
    expenses: loadData(STORAGE_KEYS.EXPENSES, []),
    settings: migratedSettings,
  };
}

/**
 * Export every application dataset into a single JSON backup payload.
 */
export function exportAllData() {
  return {
    app: 'MP Online Center',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    data: {
      products: loadData(STORAGE_KEYS.PRODUCTS, []),
      purchases: loadData(STORAGE_KEYS.PURCHASES, []),
      invoices: loadData(STORAGE_KEYS.INVOICES, []),
      stockMovements: loadData(STORAGE_KEYS.STOCK_MOVEMENTS, []),
      payments: loadData(STORAGE_KEYS.PAYMENTS, []),
      expenses: loadData(STORAGE_KEYS.EXPENSES, []),
      settings: { ...DEFAULT_SETTINGS, ...loadData(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS) },
    },
  };
}

/**
 * Validate and restore an exported JSON backup payload into localStorage.
 */
export function importAllData(payload) {
  const source = payload?.data ?? payload;
  if (!source || typeof source !== 'object' || !Array.isArray(source.products)) {
    throw new Error('Invalid backup file format. Expected products array.');
  }

  const normalized = {
    products: Array.isArray(source.products) ? source.products : [],
    purchases: Array.isArray(source.purchases) ? source.purchases : [],
    invoices: Array.isArray(source.invoices) ? source.invoices : [],
    stockMovements: Array.isArray(source.stockMovements) ? source.stockMovements : [],
    payments: Array.isArray(source.payments) ? source.payments : [],
    expenses: Array.isArray(source.expenses) ? source.expenses : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(source.settings && typeof source.settings === 'object' ? source.settings : {}),
    },
  };

  saveData(STORAGE_KEYS.PRODUCTS, normalized.products);
  saveData(STORAGE_KEYS.PURCHASES, normalized.purchases);
  saveData(STORAGE_KEYS.INVOICES, normalized.invoices);
  saveData(STORAGE_KEYS.STOCK_MOVEMENTS, normalized.stockMovements);
  saveData(STORAGE_KEYS.PAYMENTS, normalized.payments);
  saveData(STORAGE_KEYS.EXPENSES, normalized.expenses);
  saveData(STORAGE_KEYS.SETTINGS, normalized.settings);
  localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');

  return normalized;
}
