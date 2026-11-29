import React, { useState, useMemo, useRef } from 'react';
import {
  Download,
  FileJson,
  Upload,
  Printer,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Search,
  ClipboardCopy
} from 'lucide-react';
import { BatchMetadata, BatchRecord } from '../types/hardware';
import {
  exportBatchHistoryCSV,
  exportBatchHistoryJSON,
  buildBatchTicketSummary,
  parseBatchHistoryJSON
} from '../utils/csvExport';

interface BatchHistoryTableProps {
  records: BatchRecord[];
  metadata?: BatchMetadata;
  onMetadataChange?: (next: BatchMetadata) => void;
  onLogFail?: (moduleName: string, details: string) => void;
  onImportRecords?: (records: BatchRecord[], metadata?: BatchMetadata) => void;
  onClearHistory: () => void;
}

export const BatchHistoryTable: React.FC<BatchHistoryTableProps> = ({
  records,
  metadata = { technician: '', assetTag: '' },
  onMetadataChange,
  onLogFail,
  onImportRecords,
  onClearHistory
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PASS' | 'FAIL'>('ALL');
  const [failModule, setFailModule] = useState('Keyboard');
  const [failDetails, setFailDetails] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportRecords) return;
    try {
      const text = await file.text();
      const parsed = parseBatchHistoryJSON(text);
      onImportRecords(parsed.records, parsed.metadata);
      setImportError(null);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to parse JSON report.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const passCount = useMemo(
    () => records.filter((r) => r.status === 'PASS').length,
    [records]
  );
  const failCount = records.length - passCount;
  const passRatePct =
    records.length > 0 ? Math.round((passCount / records.length) * 100) : 0;

  const handleCopySummary = async () => {
    if (records.length === 0) return;
    const summary = buildBatchTicketSummary(records, metadata);
    try {
      await navigator.clipboard?.writeText(summary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.module.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q) ||
        r.timestamp.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const handleAddFail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLogFail) return;
    const note = failDetails.trim() || 'Defect reported during QA inspection';
    onLogFail(`${failModule} — FAIL`, note);
    setFailDetails('');
  };
  return (
    <section className="module-panel active">
      <div className="print-certificate-header">
        <h2>Hardware Diagnostic Suite — QA Verification Certificate</h2>
        <p>
          Generated: {new Date().toLocaleString()} · Verified Modules: {records.length}
          {metadata.assetTag ? ` · Asset / Serial: ${metadata.assetTag}` : ''}
          {metadata.technician ? ` · Technician: ${metadata.technician}` : ''}
        </p>
      </div>
      <div className="batch-log-container">
        <div className="batch-log-header">
          <div>
            <h3 className="card-title">Batch Testing Verification Log</h3>
            <p className="card-desc">
              Complete audit log of all hardware units verified during the current testing session.
            </p>
          </div>
          <div className="card-actions">
            <button
              className="btn btn-primary"
              onClick={() => exportBatchHistoryCSV(records, metadata)}
              disabled={records.length === 0}
            >
              <Download size={15} />
              <span>Export CSV Report</span>
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => exportBatchHistoryJSON(records, metadata)}
              disabled={records.length === 0}
            >
              <FileJson size={15} />
              <span>Export JSON Report</span>
            </button>
            {onImportRecords && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleImportFile(e)}
                />
                <button
                  className="btn btn-secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={15} />
                  <span>Import JSON</span>
                </button>
              </>
            )}
            <button
              className="btn btn-secondary"
              onClick={() => void handleCopySummary()}
              disabled={records.length === 0}
            >
              <ClipboardCopy size={15} />
              <span>{copiedSummary ? 'Copied!' : 'Copy Ticket Summary'}</span>
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => window.print()}
              disabled={records.length === 0}
            >
              <Printer size={15} />
              <span>Print / PDF Certificate</span>
            </button>
            <button
              className="btn btn-danger"
              onClick={onClearHistory}
              disabled={records.length === 0}
            >
              <Trash2 size={15} />
              <span>Clear Session Log</span>
            </button>
          </div>
        </div>

        {importError && (
          <div className="batch-meta-bar" style={{ color: '#ef4444' }}>
            {importError}
          </div>
        )}

        <div className="batch-kpi-strip">
          <div className="batch-kpi-item">
            <span className="batch-kpi-label">Total Units</span>
            <strong className="batch-kpi-val">{records.length}</strong>
          </div>
          <div className="batch-kpi-item">
            <span className="batch-kpi-label">PASS</span>
            <strong className="batch-kpi-val text-green">{passCount}</strong>
          </div>
          <div className="batch-kpi-item">
            <span className="batch-kpi-label">FAIL</span>
            <strong className="batch-kpi-val" style={{ color: '#ef4444' }}>
              {failCount}
            </strong>
          </div>
          <div className="batch-kpi-item">
            <span className="batch-kpi-label">Pass Rate</span>
            <strong className="batch-kpi-val">{passRatePct}%</strong>
          </div>
        </div>

        <div className="batch-meta-bar">
          <label className="batch-meta-field">
            <span>Technician Name</span>
            <input
              type="text"
              className="btn text-input"
              placeholder="e.g. Alex M."
              value={metadata.technician}
              onChange={(e) =>
                onMetadataChange?.({ ...metadata, technician: e.target.value })
              }
            />
          </label>
          <label className="batch-meta-field">
            <span>Asset Tag / Serial #</span>
            <input
              type="text"
              className="btn text-input"
              placeholder="e.g. SN-2026-9941"
              value={metadata.assetTag}
              onChange={(e) =>
                onMetadataChange?.({ ...metadata, assetTag: e.target.value })
              }
            />
          </label>
          <label className="batch-meta-field">
            <span>Search Log</span>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <Search size={14} />
              <input
                type="text"
                className="btn text-input"
                style={{ width: '100%' }}
                placeholder="Filter by module or note..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </label>
          <label className="batch-meta-field" style={{ flex: '0 1 140px' }}>
            <span>Status Filter</span>
            <select
              className="btn select-input"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'PASS' | 'FAIL')
              }
            >
              <option value="ALL">All ({records.length})</option>
              <option value="PASS">PASS Only</option>
              <option value="FAIL">FAIL Only</option>
            </select>
          </label>
        </div>

        {onLogFail && (
          <form className="batch-meta-bar" onSubmit={handleAddFail}>
            <select
              className="btn select-input"
              value={failModule}
              onChange={(e) => setFailModule(e.target.value)}
              aria-label="Defect Module"
            >
              <option value="Keyboard">Keyboard</option>
              <option value="Mouse">Mouse</option>
              <option value="Display">Display</option>
              <option value="Audio / Mic / Camera">Audio / Mic / Camera</option>
              <option value="Controller">Controller</option>
              <option value="Touch / Stylus">Touch / Stylus</option>
              <option value="System / Battery">System / Battery</option>
            </select>
            <input
              type="text"
              className="btn text-input"
              style={{ flex: '1 1 260px' }}
              placeholder="Describe hardware defect (e.g. Sticky Spacebar, Dead pixel at center)..."
              value={failDetails}
              onChange={(e) => setFailDetails(e.target.value)}
            />
            <button type="submit" className="btn btn-danger">
              <AlertTriangle size={14} />
              <span>Log Defect (FAIL)</span>
            </button>
          </form>
        )}

        <div className="table-scroll-wrapper">
          <table className="batch-table">
          <thead>
            <tr>
              <th>Unit #</th>
              <th>Module / Device Type</th>
              <th>Diagnostic Summary</th>
              <th>Result</th>
              <th>Verified Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty-table-cell">
                  {records.length === 0
                    ? 'No verified devices recorded in this session yet.'
                    : 'No log entries match your current search or filter.'}
                </td>
              </tr>
            ) : (
              filteredRecords.map((item) => (
                <tr key={item.id}>
                  <td className="mono-cell">#{item.id}</td>
                  <td className="strong-cell">{item.module}</td>
                  <td className="muted-cell">{item.details}</td>
                  <td>
                    {item.status === 'FAIL' ? (
                      <span className="badge-fail">
                        <AlertTriangle size={12} />
                        <span>FAIL</span>
                      </span>
                    ) : (
                      <span className="badge-pass">
                        <CheckCircle2 size={12} />
                        <span>PASS</span>
                      </span>
                    )}
                  </td>
                  <td className="mono-cell">{item.timestamp}</td>
                </tr>
              ))
            )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
