import { useState, useMemo, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  RotateCcw,
  Settings,
  Copy,
  Check,
  Loader2,
  Square,
} from 'lucide-react';
import { useStore } from '../context/useStore';
import {
  buildStoreSnapshot,
  resolveGeminiConfig,
  streamBusinessAssistant,
} from '../utils/gemini';

const QUICK_PROMPTS = [
  {
    label: "Today's Sales & Profit Summary",
    prompt:
      "Give me a concise summary of today's sales, gross profit, pending dues, and any notable activity.",
  },
  {
    label: 'Low-Stock Restock Plan',
    prompt:
      'Review my low-stock products and recommend how many units to reorder for each along with estimated purchase cost.',
  },
  {
    label: 'Pending Dues Reminders',
    prompt:
      'Draft polite, ready-to-send WhatsApp payment reminder messages for customers with pending or partial invoice balances.',
  },
  {
    label: 'Top Sellers & Margins',
    prompt:
      'Analyze my top-selling items and catalog pricing margins. Suggest 2 practical ways to improve profitability.',
  },
];

export default function AssistantPage({ onNavigate }) {
  const { products, invoices, purchases, expenses, settings, showToast } = useStore();
  const geminiConfig = resolveGeminiConfig(settings);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [interactionId, setInteractionId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const abortRef = useRef(null);
  const threadEndRef = useRef(null);

  const snapshot = useMemo(
    () => buildStoreSnapshot({ products, invoices, purchases, expenses, settings }),
    [products, invoices, purchases, expenses, settings]
  );

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleResetChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setInteractionId(null);
    setStreaming(false);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleSend = async (promptOverride) => {
    const promptText = (promptOverride ?? input).trim();
    if (!promptText || streaming) return;

    if (!geminiConfig.isConfigured) {
      showToast('Add your Gemini API key in Settings -> Gemini AI first.', 'error');
      return;
    }

    if (!promptOverride) {
      setInput('');
    }

    const userMsgId = `u-${Date.now()}`;
    const aiMsgId = `a-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', text: promptText },
      { id: aiMsgId, role: 'assistant', text: '', loading: true },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      const result = await streamBusinessAssistant({
        apiKey: geminiConfig.apiKey,
        model: geminiConfig.model,
        prompt: promptText,
        previousInteractionId: interactionId,
        storeSnapshot: snapshot,
        signal: controller.signal,
        onDelta: (_chunk, fullText) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId ? { ...m, text: fullText, loading: false } : m
            )
          );
        },
      });

      if (result.interactionId) {
        setInteractionId(result.interactionId);
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMsgId
            ? {
                ...m,
                text: result.text || m.text || 'No response text returned.',
                loading: false,
                tokens: result.totalTokens,
              }
            : m
        )
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, text: m.text || 'Response stopped.', loading: false }
              : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, text: err.message, loading: false, error: true }
              : m
          )
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast('Unable to copy to clipboard.', 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={21} color="var(--primary)" />
            AI Business Copilot
          </h2>
          <p className="page-subtitle">
            Ask Gemini about today&apos;s sales, restock priorities, margins, or customer follow-ups
          </p>
        </div>
        <div className="page-actions">
          <span className="badge badge-blue">{geminiConfig.model}</span>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onNavigate('settings')}
          >
            <Settings size={15} />
            AI Settings
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleResetChat}
            disabled={messages.length === 0 && !streaming}
          >
            <RotateCcw size={15} />
            New Chat
          </button>
        </div>
      </div>

      {!geminiConfig.isConfigured && (
        <div
          className="alert-banner warning"
          style={{ marginBottom: 16, justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <span>
            Gemini API key is not configured yet. Add your key in{' '}
            <strong>Settings &rarr; Gemini AI</strong> to start chatting with your live store data.
          </span>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => onNavigate('settings')}
          >
            Configure API Key
          </button>
        </div>
      )}

      <div className="stats-grid" style={{ marginBottom: 16 }}>
        <div className="stat-card">
          <div>
            <div className="stat-label">Today&apos;s Sales</div>
            <div className="stat-value tabular-nums">{snapshot.todaySummary.sales}</div>
            <div className="stat-meta">{snapshot.todaySummary.bills} bills today</div>
          </div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Month Net Est.</div>
            <div className="stat-value tabular-nums" style={{ color: 'var(--success)' }}>
              {snapshot.monthSummary.netProfitEstimate}
            </div>
            <div className="stat-meta">
              Expenses: {snapshot.monthSummary.expenses}
            </div>
          </div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Low-Stock Alerts</div>
            <div
              className="stat-value tabular-nums"
              style={{
                color: snapshot.lowStockProducts.length > 0 ? 'var(--danger)' : 'var(--success)',
              }}
            >
              {snapshot.lowStockProducts.length}
            </div>
            <div className="stat-meta">Catalog size: {snapshot.counts.products}</div>
          </div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Open Pending Dues</div>
            <div className="stat-value tabular-nums" style={{ color: 'var(--warning)' }}>
              {snapshot.pendingInvoices.length}
            </div>
            <div className="stat-meta">Invoices with balance due</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Sparkles size={16} color="var(--primary)" />
            Live Store Insights Chat
          </h3>
          {interactionId && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Multi-turn session active
            </span>
          )}
        </div>

        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                className="btn btn-sm btn-outline"
                disabled={streaming}
                onClick={() => handleSend(qp.prompt)}
              >
                <Sparkles size={13} color="var(--primary)" />
                {qp.label}
              </button>
            ))}
          </div>

          <div className="ai-chat-thread">
            {messages.length === 0 ? (
              <div className="empty-state" style={{ padding: '42px 16px' }}>
                <Sparkles size={28} color="var(--primary)" style={{ marginBottom: 8 }} />
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                  Ask anything about your shop
                </div>
                <div style={{ fontSize: 13 }}>
                  Pick a quick prompt above or type a question below—Gemini reads your current
                  products, sales, purchases, expenses, and pending balances.
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`ai-chat-bubble ${msg.role} ${msg.error ? 'error' : ''}`}
                >
                  <div className="ai-chat-meta">
                    <span>{msg.role === 'user' ? 'You' : 'Gemini Copilot'}</span>
                    {msg.role === 'assistant' && msg.text && !msg.loading && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '2px 6px', fontSize: 11.5 }}
                        onClick={() => handleCopy(msg.id, msg.text)}
                      >
                        {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                  <div className="ai-chat-text">
                    {msg.loading && !msg.text ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Loader2 size={14} className="spin" />
                        Thinking...
                      </span>
                    ) : (
                      msg.text
                    )}
                  </div>
                  {msg.tokens != null && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                      Total tokens: {msg.tokens}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={threadEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              type="text"
              className="input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask e.g. Which stationery items are running low or what was my profit today?"
              disabled={streaming}
            />
            {streaming ? (
              <button type="button" className="btn btn-danger" onClick={handleStop}>
                <Square size={14} />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!input.trim()}
              >
                <Send size={15} />
                Ask Gemini
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
