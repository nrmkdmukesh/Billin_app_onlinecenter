import { useState, useMemo } from 'react';
import { Plus, Search, Edit3, Trash2, Package, X } from 'lucide-react';
import { useStore } from '../context/useStore';
import { formatCurrency } from '../utils/billing';

const EMPTY_FORM = {
  name: '',
  category: '',
  sellingPrice: '',
  purchasePrice: '',
  stockQuantity: '',
  minStockLevel: '5',
  barcode: '',
};

const SUGGESTED_CATEGORIES = [
  'Printing & Xerox',
  'Online Services',
  'Photo & Scan',
  'Stationery',
  'Accessories',
];

export default function ProductsPage() {
  const { products, settings, addProduct, updateProduct, deleteProduct, requestConfirm } = useStore();
  const sym = settings.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category || 'General'));
    return ['All', ...Array.from(set)];
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && (p.category || 'General') !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter]);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category || '',
      sellingPrice: String(product.sellingPrice),
      purchasePrice: String(product.purchasePrice),
      stockQuantity: String(product.stockQuantity),
      minStockLevel: String(product.minStockLevel),
      barcode: product.barcode || '',
    });
    setModalOpen(true);
  };

  const generateQuickBarcode = () => {
    const code = `890${Math.floor(1000 + Math.random() * 9000)}`;
    setForm((f) => ({ ...f, barcode: code }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingId) {
      const ok = updateProduct(editingId, form);
      if (ok) setModalOpen(false);
    } else {
      const created = addProduct(form);
      if (created) setModalOpen(false);
    }
  };

  const handleDelete = (product) => {
    requestConfirm({
      title: 'Delete Product',
      message: `Are you sure you want to delete "${product.name}"? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: () => deleteProduct(product.id),
    });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Product Management</h2>
          <p className="page-subtitle">Add, update, and manage prices, barcodes, and stock levels</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={openAddModal}>
            <Plus size={18} />
            + Add Product
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
            <div className="input-with-icon" style={{ flex: '1 1 240px', maxWidth: 380 }}>
              <Search size={16} className="input-icon-left" />
              <input
                type="text"
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, barcode, category..."
              />
            </div>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 165 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>
            Showing {filtered.length} of {products.length} products
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <Package size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
            <div>No products found. Click <strong>+ Add Product</strong> to add one.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product &amp; Barcode</th>
                  <th>Category</th>
                  <th className="text-right">Purchase Price</th>
                  <th className="text-right">Selling Price</th>
                  <th className="text-center">Stock</th>
                  <th className="text-center">Min Level</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => {
                  const isLow = product.stockQuantity <= product.minStockLevel;
                  return (
                    <tr key={product.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{product.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Barcode: {product.barcode || '—'}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{product.category || 'General'}</span>
                      </td>
                      <td className="text-right tabular-nums">
                        {formatCurrency(product.purchasePrice, sym)}
                      </td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                        {formatCurrency(product.sellingPrice, sym)}
                      </td>
                      <td className="text-center tabular-nums">
                        <span
                          className={`badge ${
                            product.stockQuantity === 0
                              ? 'badge-danger'
                              : isLow
                              ? 'badge-warning'
                              : 'badge-success'
                          }`}
                        >
                          {product.stockQuantity}
                        </span>
                      </td>
                      <td className="text-center tabular-nums">{product.minStockLevel}</td>
                      <td className="text-right">
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(product)}
                          >
                            <Edit3 size={14} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(product)}
                          >
                            <Trash2 size={14} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editingId ? 'Edit Product' : 'Add New Product'}</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Product Name *</label>
                  <input
                    type="text"
                    className="input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. A4 Color Printout"
                    required
                    autoFocus
                  />
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <input
                      type="text"
                      list="voc-categories"
                      className="input"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      placeholder="Stationery"
                    />
                    <datalist id="voc-categories">
                      {SUGGESTED_CATEGORIES.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Barcode</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="input"
                        value={form.barcode}
                        onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                        placeholder="Scan or enter code"
                      />
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={generateQuickBarcode}
                        title="Generate random barcode"
                      >
                        Auto
                      </button>
                    </div>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Purchase Price ({sym}) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input"
                      value={form.purchasePrice}
                      onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                      placeholder="0.00"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Selling Price ({sym}) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="input"
                      value={form.sellingPrice}
                      onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                      placeholder="0.00"
                      required
                    />
                  </div>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Stock Quantity *</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="input"
                      value={form.stockQuantity}
                      onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                      placeholder="0"
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Minimum Stock Level</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="input"
                      value={form.minStockLevel}
                      onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
                      placeholder="5"
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setForm(EMPTY_FORM)}>
                  Clear
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingId ? 'Update' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
