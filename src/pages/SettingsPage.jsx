import { useState, useRef } from 'react';
import { Save, Download, Upload, Trash2, RotateCcw, Store, Sparkles, Eye, EyeOff } from 'lucide-react';
import { useStore } from '../context/useStore';
import { GEMINI_MODELS, resolveGeminiConfig } from '../utils/gemini';

export default function SettingsPage() {
  const { settings, updateSettings, exportBackup, importBackup, resetAllData, requestConfirm } =
    useStore();

  const [form, setForm] = useState({ ...settings });
  const [showApiKey, setShowApiKey] = useState(false);
  const fileInputRef = useRef(null);
  const geminiConfig = resolveGeminiConfig(form);

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings(form);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importBackup(String(reader.result || ''));
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Settings &amp; Data Backup</h2>
          <p className="page-subtitle">
            Customize shop details on printed bills and export or import your localStorage data
          </p>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Store size={17} />
              Shop &amp; Invoice Settings
            </h3>
          </div>
          <form onSubmit={handleSave}>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Shop Name</label>
                <input
                  type="text"
                  className="input"
                  value={form.shopName}
                  onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Tagline / Services</label>
                <input
                  type="text"
                  className="input"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                />
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input
                    type="text"
                    className="input"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Address</label>
                  <input
                    type="text"
                    className="input"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Invoice Prefix</label>
                  <input
                    type="text"
                    className="input"
                    value={form.invoicePrefix}
                    onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                    placeholder="VOC"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Currency Symbol</label>
                  <input
                    type="text"
                    className="input"
                    value={form.currencySymbol}
                    onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                    placeholder="₹"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Invoice Footer Note</label>
                <input
                  type="text"
                  className="input"
                  value={form.footerNote}
                  onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 4 }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.allowZeroStockSale)}
                  onChange={(e) => setForm({ ...form, allowZeroStockSale: e.target.checked })}
                />
                <span style={{ fontSize: 13.5, fontWeight: 500 }}>
                  Allow selling items even when stock quantity reaches 0
                </span>
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="submit" className="btn btn-primary btn-lg">
                  <Save size={16} />
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Backup &amp; Storage Management</h3>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              All products, purchases, invoices, stock history, payments, and settings are stored
              locally in your browser&apos;s <code>localStorage</code>. Export a JSON backup regularly
              to keep a safe copy on your computer.
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" className="btn btn-primary btn-lg" onClick={exportBackup}>
                <Download size={17} />
                Export Data
              </button>

              <button
                type="button"
                className="btn btn-outline btn-lg"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={17} />
                Import Data
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
            </div>

            <div
              style={{
                borderTop: '1px solid var(--border-color)',
                paddingTop: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--danger)' }}>Reset Options</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    requestConfirm({
                      title: 'Reset to Sample Data',
                      message:
                        'This will replace your current products, invoices, purchases, and history with the default sample catalog.',
                      confirmLabel: 'Reset Data',
                      danger: true,
                      onConfirm: () => resetAllData(true),
                    })
                  }
                >
                  <RotateCcw size={15} />
                  Load Sample Catalog
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() =>
                    requestConfirm({
                      title: 'Delete All Data',
                      message:
                        'Are you sure you want to permanently clear all products, invoices, purchases, and stock logs from localStorage?',
                      confirmLabel: 'Delete',
                      danger: true,
                      onConfirm: () => resetAllData(false),
                    })
                  }
                >
                  <Trash2 size={15} />
                  Clear All Data
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-header">
          <h3 className="card-title">
            <Sparkles size={17} color="var(--primary)" />
            Gemini AI Integration
          </h3>
          <span className={`badge ${geminiConfig.isConfigured ? 'badge-success' : 'badge-warning'}`}>
            {geminiConfig.isConfigured
              ? geminiConfig.source === 'env'
                ? 'Configured via .env (VITE_GEMINI_API_KEY)'
                : 'API Key Saved'
              : 'Not Configured'}
          </span>
        </div>
        <form onSubmit={handleSave}>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Power <strong>AI Quick Bill</strong> (Sales), <strong>Supplier Bill Scanner</strong> (Purchase),
              and the <strong>AI Business Copilot</strong> using the official <code>@google/genai</code> SDK.
              Your API key is stored locally in this browser&apos;s <code>localStorage</code> (or set{' '}
              <code>VITE_GEMINI_API_KEY</code> in <code>.env.local</code> for development).
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Gemini API Key</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    className="input"
                    value={form.geminiApiKey || ''}
                    onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })}
                    placeholder="AIza..."
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    title={showApiKey ? 'Hide API key' : 'Show API key'}
                  >
                    {showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Gemini Model</label>
                <select
                  className="select"
                  value={form.geminiModel || 'gemini-4-hydrogen'}
                  onChange={(e) => setForm({ ...form, geminiModel: e.target.value })}
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.id})
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {GEMINI_MODELS.find((m) => m.id === (form.geminiModel || 'gemini-4-hydrogen'))?.description}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                <Save size={15} />
                Save AI Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
