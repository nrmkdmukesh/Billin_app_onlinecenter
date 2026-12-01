import { GoogleGenAI } from '@google/genai';
import { formatCurrency, formatDateInputValue, isSameDay, roundMoney } from './billing';

export const GEMINI_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Fast, balanced performance for multimodal & billing tasks (Recommended)',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    description: 'Efficient frontier reasoning for deeper business analysis',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Fastest, lowest-cost model for high-throughput parsing',
  },
];

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

/**
 * Resolve Gemini API key and model from Settings or Vite env.
 */
export function resolveGeminiConfig(settings) {
  const settingsKey = (settings?.geminiApiKey || '').trim();
  const envKey = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
  const apiKey = settingsKey || envKey;
  const model = settings?.geminiModel || DEFAULT_GEMINI_MODEL;

  return {
    apiKey,
    model,
    source: settingsKey ? 'settings' : envKey ? 'env' : 'none',
    isConfigured: Boolean(apiKey),
  };
}

function createClient(apiKey) {
  if (!apiKey) {
    throw new Error('Gemini API key is not configured. Add your key in Settings -> Gemini AI.');
  }
  return new GoogleGenAI({ apiKey });
}

/**
 * Convert an uploaded browser File (image or PDF) into a Gemini Interactions API Content part.
 */
export async function fileToGeminiPart(file) {
  if (!file) return null;

  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('File is larger than 10 MB. Please upload a smaller image or PDF.');
  }

  const mime = file.type || '';
  const isImage = mime.startsWith('image/');
  const isPdf = mime === 'application/pdf';

  if (!isImage && !isPdf) {
    throw new Error('Unsupported file type. Upload a PNG, JPG, WEBP image or a PDF document.');
  }

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });

  return {
    type: isPdf ? 'document' : 'image',
    data: base64,
    mime_type: mime,
  };
}

function parseJsonResponse(text) {
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  const trimmed = text.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

function formatGeminiError(err) {
  const msg = err?.message || String(err || 'Unknown Gemini API error');
  if (/API_KEY_INVALID|API key not valid|401|403/i.test(msg)) {
    return 'Invalid or unauthorized Gemini API key. Check your key in Settings -> Gemini AI.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return 'Gemini API rate limit or quota exceeded. Please wait a moment and try again.';
  }
  return msg;
}

/**
 * Parse a natural-language order or uploaded order photo into POS cart items using Structured Output.
 */
export async function parseQuickBillWithGemini({ apiKey, model, promptText, filePart, products }) {
  const ai = createClient(apiKey);

  const catalog = products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category || 'General',
    sellingPrice: p.sellingPrice,
    stockQuantity: p.stockQuantity,
    barcode: p.barcode || '',
  }));

  const textInstruction = [
    'Match the customer order to products from the store catalog below.',
    'Only use productId values that exist in the catalog.',
    'If an item cannot be matched to any catalog product, put its description in unmatchedItems.',
    'Extract customerName, customerPhone, and optional discount (amount or percent) only if explicitly mentioned.',
    '',
    `Store Catalog JSON:\n${JSON.stringify(catalog)}`,
    promptText ? `\nCustomer Order Text:\n${promptText}` : '\nExtract the order items from the attached image/document.',
  ].join('\n');

  const inputParts = [{ type: 'text', text: textInstruction }];
  if (filePart) {
    inputParts.push(filePart);
  }

  try {
    const interaction = await ai.interactions.create({
      model: model || DEFAULT_GEMINI_MODEL,
      system_instruction:
        'You are a POS billing assistant. Accurately map messy customer requests or handwritten lists to exact catalog product IDs and integer quantities.',
      input: inputParts,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            customerName: { type: 'string' },
            customerPhone: { type: 'string' },
            discountType: { type: 'string', enum: ['amount', 'percent'] },
            discountValue: { type: 'number' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  productId: { type: 'string' },
                  quantity: { type: 'number' },
                  matchedReason: { type: 'string' },
                },
                required: ['productId', 'quantity'],
              },
            },
            unmatchedItems: {
              type: 'array',
              items: { type: 'string' },
            },
            summary: { type: 'string' },
          },
          required: ['items', 'unmatchedItems', 'summary'],
        },
      },
    });

    return parseJsonResponse(interaction.output_text);
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

/**
 * Extract supplier name, invoice reference, and purchased line items from an uploaded bill image or PDF.
 */
export async function scanPurchaseBillWithGemini({ apiKey, model, filePart, notes, products }) {
  const ai = createClient(apiKey);
  if (!filePart) {
    throw new Error('Please upload an image or PDF of the supplier bill first.');
  }

  const catalog = products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category || 'General',
    currentPurchasePrice: p.purchasePrice,
    barcode: p.barcode || '',
  }));

  const textInstruction = [
    'Read this supplier purchase bill/invoice and extract:',
    '1. supplierName and billReference (invoice/bill number & date if visible).',
    '2. Each purchased line item: match to the closest catalog productId if it corresponds to an existing product, otherwise leave productId empty and include it in unmatchedItems.',
    '3. Unit purchasePrice (cost per unit, not line total) and integer quantity.',
    '',
    `Store Catalog JSON:\n${JSON.stringify(catalog)}`,
    notes ? `\nExtra user notes: ${notes}` : '',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: model || DEFAULT_GEMINI_MODEL,
      system_instruction:
        'You are an inventory purchase-entry assistant. Extract supplier bill details precisely with unit prices and quantities.',
      input: [{ type: 'text', text: textInstruction }, filePart],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            supplierName: { type: 'string' },
            billReference: { type: 'string' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  productId: { type: 'string' },
                  rawName: { type: 'string' },
                  quantity: { type: 'number' },
                  purchasePrice: { type: 'number' },
                },
                required: ['productId', 'rawName', 'quantity', 'purchasePrice'],
              },
            },
            unmatchedItems: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  quantity: { type: 'number' },
                  purchasePrice: { type: 'number' },
                },
                required: ['name', 'quantity', 'purchasePrice'],
              },
            },
            summary: { type: 'string' },
          },
          required: ['supplierName', 'billReference', 'items', 'unmatchedItems', 'summary'],
        },
      },
    });

    return parseJsonResponse(interaction.output_text);
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

/**
 * Build a compact, live summary of the store's state to ground the AI Business Assistant.
 */
export function buildStoreSnapshot({ products, invoices, purchases, expenses, settings }) {
  const sym = settings?.currencySymbol || '₹';
  const today = formatDateInputValue(new Date());
  const monthPrefix = today.slice(0, 7);

  const todayInvoices = invoices.filter((i) => isSameDay(i.createdAt, today));
  const monthInvoices = invoices.filter((i) =>
    formatDateInputValue(new Date(i.createdAt)).startsWith(monthPrefix)
  );
  const monthExpenses = expenses.filter((e) =>
    formatDateInputValue(new Date(e.createdAt)).startsWith(monthPrefix)
  );

  const sumField = (list, field) =>
    roundMoney(list.reduce((acc, item) => acc + (Number(item[field]) || 0), 0));

  const lowStockProducts = products
    .filter((p) => (Number(p.stockQuantity) || 0) <= (Number(p.minStockLevel) || 0))
    .map((p) => ({
      name: p.name,
      category: p.category,
      stock: p.stockQuantity,
      minLevel: p.minStockLevel,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
    }));

  const pendingInvoices = invoices
    .filter((i) => (Number(i.balanceDue) || 0) > 0)
    .slice(0, 20)
    .map((i) => ({
      invoiceNumber: i.invoiceNumber,
      customerName: i.customerName,
      customerPhone: i.customerPhone,
      grandTotal: i.grandTotal,
      balanceDue: i.balanceDue,
      date: i.createdAt,
    }));

  const productSalesMap = new Map();
  for (const inv of invoices) {
    for (const item of inv.items || []) {
      const prev = productSalesMap.get(item.name) || { qty: 0, revenue: 0 };
      productSalesMap.set(item.name, {
        qty: prev.qty + (Number(item.quantity) || 0),
        revenue: roundMoney(prev.revenue + (Number(item.lineTotal) || 0)),
      });
    }
  }
  const topProducts = Array.from(productSalesMap.entries())
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  return {
    shopName: settings?.shopName || 'Vihashini Online Center',
    currencySymbol: sym,
    todayDate: today,
    counts: {
      products: products.length,
      totalInvoices: invoices.length,
      totalPurchases: purchases.length,
      totalExpenses: expenses.length,
    },
    todaySummary: {
      bills: todayInvoices.length,
      sales: formatCurrency(sumField(todayInvoices, 'grandTotal'), sym),
      grossProfit: formatCurrency(sumField(todayInvoices, 'profit'), sym),
      pendingDues: formatCurrency(sumField(todayInvoices, 'balanceDue'), sym),
    },
    monthSummary: {
      bills: monthInvoices.length,
      sales: formatCurrency(sumField(monthInvoices, 'grandTotal'), sym),
      grossProfit: formatCurrency(sumField(monthInvoices, 'profit'), sym),
      expenses: formatCurrency(sumField(monthExpenses, 'amount'), sym),
      netProfitEstimate: formatCurrency(
        sumField(monthInvoices, 'profit') - sumField(monthExpenses, 'amount'),
        sym
      ),
    },
    lowStockProducts,
    pendingInvoices,
    topProducts,
    catalogOverview: products.slice(0, 40).map((p) => ({
      name: p.name,
      category: p.category,
      sell: p.sellingPrice,
      buy: p.purchasePrice,
      stock: p.stockQuantity,
    })),
    recentExpenses: expenses.slice(0, 10).map((e) => ({
      title: e.title,
      category: e.category,
      amount: e.amount,
      date: e.createdAt,
    })),
  };
}

/**
 * Stream a multi-turn business assistant response using Interactions API (streaming + previous_interaction_id).
 */
export async function streamBusinessAssistant({
  apiKey,
  model,
  prompt,
  previousInteractionId,
  storeSnapshot,
  onDelta,
  signal,
}) {
  const ai = createClient(apiKey);

  const systemInstruction = [
    `You are the AI Business Copilot for "${storeSnapshot.shopName}".`,
    'Answer concisely using only the provided live store snapshot data when quoting numbers, stock, invoices, or customers.',
    `Use "${storeSnapshot.currencySymbol}" for currency amounts.`,
    'When drafting WhatsApp/SMS payment reminders or restock plans, make them ready to copy and practical.',
    'If a figure is 0 or no records exist yet, state that clearly instead of guessing.',
    '',
    `Live Store Snapshot (${storeSnapshot.todayDate}):\n${JSON.stringify(storeSnapshot)}`,
  ].join('\n');

  try {
    const stream = await ai.interactions.create({
      model: model || DEFAULT_GEMINI_MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      previous_interaction_id: previousInteractionId || undefined,
      stream: true,
    });

    let fullText = '';
    let interactionId = previousInteractionId || null;
    let totalTokens = null;

    for await (const event of stream) {
      if (signal?.aborted) {
        break;
      }
      if (event.event_type === 'interaction.created' && event.interaction?.id) {
        interactionId = event.interaction.id;
      } else if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
        const chunk = event.delta.text || '';
        fullText += chunk;
        onDelta?.(chunk, fullText);
      } else if (event.event_type === 'interaction.completed') {
        if (event.interaction?.id) {
          interactionId = event.interaction.id;
        }
        totalTokens = event.interaction?.usage?.total_tokens ?? null;
      }
    }

    return { text: fullText, interactionId, totalTokens };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}
