import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { signingService } from '../services/signingService';
import { sellerListingService } from '../services/sellerListingService';
import NdaSigningModal from './NdaSigningModal';
import {
  FileSignature,
  Loader2,
  CheckCircle2,
  Clock,
  Lock,
  Unlock,
  Download,
  ExternalLink,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';

const STATUS_META = {
  requested: {
    label: 'Pending Approval',
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
  awaiting_buyer_signature: {
    label: 'Ready to Sign',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
  in_redline: {
    label: 'In Redline',
    cls: 'bg-purple-50 text-purple-700 border-purple-200',
    dot: 'bg-purple-500',
  },
  awaiting_seller_countersign: {
    label: 'Awaiting Countersign',
    cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500',
  },
  executed: {
    label: 'Executed',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  declined: {
    label: 'Declined',
    cls: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
  withdrawn: {
    label: 'Withdrawn',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
  },
};

export default function BuyerNdaTracker({
  requests = [],
  loading = false,
  orgId,
  currentUser,
  searchQuery = '',
  onRefresh,
}) {
  const [statusFilter, setStatusFilter] = useState('all'); // all | action | pending | unlocked | closed
  const [activeModalReq, setActiveModalReq] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState(null);

  const counts = useMemo(() => {
    const action = requests.filter((r) =>
      ['awaiting_buyer_signature', 'in_redline'].includes(r.status)
    ).length;
    const pending = requests.filter(
      (r) =>
        ['requested', 'awaiting_seller_countersign'].includes(r.status) ||
        (r.status === 'executed' && !r.cim_access_granted)
    ).length;
    const unlocked = requests.filter(
      (r) => r.status === 'executed' && r.cim_access_granted
    ).length;
    const closed = requests.filter((r) =>
      ['declined', 'withdrawn'].includes(r.status)
    ).length;
    return { all: requests.length, action, pending, unlocked, closed };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter === 'action') {
        if (!['awaiting_buyer_signature', 'in_redline'].includes(r.status)) return false;
      } else if (statusFilter === 'pending') {
        if (
          !['requested', 'awaiting_seller_countersign'].includes(r.status) &&
          !(r.status === 'executed' && !r.cim_access_granted)
        ) {
          return false;
        }
      } else if (statusFilter === 'unlocked') {
        if (!(r.status === 'executed' && r.cim_access_granted)) return false;
      } else if (statusFilter === 'closed') {
        if (!['declined', 'withdrawn'].includes(r.status)) return false;
      }

      if (searchQuery?.trim()) {
        const q = searchQuery.toLowerCase();
        const name = (r.listing?.seller_anon_name || '').toLowerCase();
        const requester = (r.requested_by?.name || r.requested_by?.email || '').toLowerCase();
        const statusLabel = (STATUS_META[r.status]?.label || r.status).toLowerCase();
        if (!name.includes(q) && !requester.includes(q) && !statusLabel.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [requests, statusFilter, searchQuery]);

  const triggerDownload = async (url, filename) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  const handleViewNda = async (req) => {
    setBusyKey(`view-nda-${req.id}`);
    setError(null);
    try {
      const url = await signingService.getExecutedPdf({ ndaRequestId: req.id });
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err.message || 'Could not open executed NDA.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadNda = async (req) => {
    setBusyKey(`dl-nda-${req.id}`);
    setError(null);
    try {
      const url = await signingService.getExecutedPdf({ ndaRequestId: req.id });
      await triggerDownload(url, req.source_nda_file_name || 'Executed_NDA.pdf');
    } catch (err) {
      setError(err.message || 'Could not download executed NDA.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleViewCim = async (req) => {
    setBusyKey(`view-cim-${req.id}`);
    setError(null);
    try {
      const { signedUrl } = await sellerListingService.getSecureDocumentUrl(req.listing_id, 'cim');
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err.message || 'Could not open CIM.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadCim = async (req) => {
    setBusyKey(`dl-cim-${req.id}`);
    setError(null);
    try {
      const { signedUrl, fileName } = await sellerListingService.getSecureDocumentUrl(req.listing_id, 'cim');
      await triggerDownload(signedUrl, fileName || req.listing?.cim_file_name || 'CIM.pdf');
    } catch (err) {
      setError(err.message || 'Could not download CIM.');
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="animate-spin text-blue-500" size={26} />
        <span className="text-xs font-semibold">Loading organization NDA requests...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Filter Pill Bar */}
      <div className="px-5 py-3 border-b border-slate-200 bg-[#fafbfd] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All Requests', count: counts.all },
            { id: 'action', label: 'Action Needed', count: counts.action },
            { id: 'pending', label: 'Pending Seller', count: counts.pending },
            { id: 'unlocked', label: 'CIM Unlocked', count: counts.unlocked },
            { id: 'closed', label: 'Declined / Withdrawn', count: counts.closed },
          ].map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-medium text-slate-400">
          Showing all NDA requests for your organization
        </span>
      </div>

      {error && (
        <div className="mx-5 mt-3 flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Table or Empty State */}
      {filteredRequests.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
            <FileSignature size={22} />
          </div>
          <h4 className="text-sm font-bold text-slate-800 mb-1">
            {requests.length === 0 ? 'No NDA requests yet' : 'No NDA requests match this filter'}
          </h4>
          <p className="text-xs text-slate-500 max-w-sm">
            {requests.length === 0
              ? 'When you or a teammate request an NDA on a listing, its live status, redlines, and CIM access will appear here.'
              : 'Try selecting a different status filter or clearing your search query.'}
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#fafbfd] border-b border-slate-200 sticky top-0 z-10">
              <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400 h-9">
                <th className="px-5">Listing</th>
                <th className="px-4">NDA Status</th>
                <th className="px-4">CIM Access</th>
                <th className="px-4">Requested By</th>
                <th className="px-4">Updated</th>
                <th className="px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.map((req) => {
                const meta = STATUS_META[req.status] || STATUS_META.requested;
                const requesterName =
                  req.requested_by?.name ||
                  [req.requested_by?.first_name, req.requested_by?.last_name].filter(Boolean).join(' ') ||
                  req.requested_by?.email ||
                  'Team Member';

                return (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/dashboard/buyer/listing/${req.listing_id}`}
                          className="text-xs font-bold text-slate-900 hover:text-blue-600 hover:underline transition-colors"
                        >
                          {req.listing?.seller_anon_name || 'Untitled Project'}
                        </Link>
                        {req.listing?.status && req.listing.status !== 'Active' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                            {req.listing.status}
                          </span>
                        )}
                      </div>
                      {req.listing?.locations?.length > 0 && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {req.listing.locations[0].split(':').pop()}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${meta.cls}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                        {meta.label}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      {req.status === 'executed' ? (
                        req.cim_access_granted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <Unlock size={12} /> Unlocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                            <Lock size={12} /> Pending Seller
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-slate-600 font-medium">
                      {requesterName}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {new Date(req.updated_at || req.created_at).toLocaleDateString()}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {req.status === 'awaiting_buyer_signature' && (
                          <button
                            type="button"
                            onClick={() => setActiveModalReq(req)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all cursor-pointer"
                          >
                            <FileSignature size={13} /> Review &amp; Sign
                          </button>
                        )}

                        {req.status === 'in_redline' && (
                          <button
                            type="button"
                            onClick={() => setActiveModalReq(req)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-all cursor-pointer"
                          >
                            <MessageSquare size={13} /> Review Redline
                          </button>
                        )}

                        {req.status === 'executed' && (
                          <>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleViewNda(req)}
                                disabled={busyKey === `view-nda-${req.id}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                              >
                                {busyKey === `view-nda-${req.id}` ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <CheckCircle2 size={12} />
                                )}
                                View NDA
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadNda(req)}
                                disabled={busyKey === `dl-nda-${req.id}`}
                                title="Download Executed NDA"
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-all cursor-pointer disabled:opacity-50"
                              >
                                {busyKey === `dl-nda-${req.id}` ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Download size={13} />
                                )}
                              </button>
                            </div>

                            {req.cim_access_granted && req.listing?.cim_url && (
                              <div className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleViewCim(req)}
                                  disabled={busyKey === `view-cim-${req.id}`}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                                >
                                  {busyKey === `view-cim-${req.id}` ? (
                                    <Loader2 size={12} className="animate-spin" />
                                  ) : (
                                    <Unlock size={12} />
                                  )}
                                  View CIM
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadCim(req)}
                                  disabled={busyKey === `dl-cim-${req.id}`}
                                  title="Download CIM"
                                  className="inline-flex items-center justify-center p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer disabled:opacity-50"
                                >
                                  {busyKey === `dl-cim-${req.id}` ? (
                                    <Loader2 size={13} className="animate-spin" />
                                  ) : (
                                    <Download size={13} />
                                  )}
                                </button>
                              </div>
                            )}
                          </>
                        )}

                        {['requested', 'awaiting_seller_countersign', 'declined', 'withdrawn'].includes(req.status) && (
                          <button
                            type="button"
                            onClick={() => setActiveModalReq(req)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                          >
                            <Clock size={12} /> Details
                          </button>
                        )}

                        <Link
                          to={`/dashboard/buyer/listing/${req.listing_id}`}
                          title="Open Listing"
                          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 transition-all"
                        >
                          <ExternalLink size={13} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <NdaSigningModal
        isOpen={Boolean(activeModalReq)}
        onClose={() => setActiveModalReq(null)}
        ndaRequest={activeModalReq}
        role="buyer"
        currentUser={currentUser}
        orgId={orgId}
        onUpdated={async () => {
          if (onRefresh) await onRefresh();
        }}
      />
    </div>
  );
}
