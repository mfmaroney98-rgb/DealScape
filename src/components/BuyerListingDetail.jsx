import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

// Initialize PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
import { useParams, useLocation, Link } from 'react-router-dom';
import { sellerListingService } from '../services/sellerListingService';
import { organizationService } from '../services/organizationService';
import { ndaService } from '../services/ndaService';
import { watchlistService } from '../services/watchlistService';
import { signingService } from '../services/signingService';
import { supabase } from '../lib/supabase';
import NdaSigningModal from './NdaSigningModal';
import { fetchNaicsMap, getNaicsName, resolveTo2022NaicsCode } from '../services/naicsService';
import {
  ArrowLeft,
  Loader2,
  Building2,
  MapPin,
  Users,
  Calendar,
  Tag,
  DollarSign,
  TrendingUp,
  Globe,
  Sparkles,
  BarChart3,
  Shield,
  Award,
  Zap,
  FileText,
  Download,
  Bookmark,
  FileSignature,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Clock,
  Lock,
  Unlock,
} from 'lucide-react';

/* ─── Helpers ─────────────────────────────────────────────────────────── */

const formatCurrency = (val) => {
  if (val == null || val === '' || isNaN(Number(val))) return '--';
  const n = Number(val);
  if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + n.toLocaleString('en-US');
};

const formatPercent = (val) => {
  if (val == null || val === '' || isNaN(Number(val))) return '--';
  return (Number(val) * 100).toFixed(1) + '%';
};

const PERIOD_ORDER = ['FY-2', 'FY-1', 'FY0', 'LTM', 'FY1E'];

const getPeriodLabel = (p, historyPeriod) => {
  if (p === 'LTM') return 'LTM';
  if (historyPeriod?.date) {
    const year = historyPeriod.date.substring(0, 4);
    if (year && !isNaN(year)) {
      return p === 'FY1E' ? `FY ${year} (Est.)` : `FY ${year}`;
    }
  }
  const fallbacks = {
    'FY-2': 'FY 2022',
    'FY-1': 'FY 2023',
    FY0: 'FY 2024',
    FY1E: 'FY 2025 (Est.)',
  };
  return fallbacks[p] || p;
};

const FINANCIAL_ROWS = [
  { key: 'revenue', label: 'Revenue', type: 'currency' },
  {
    key: 'revenue_growth',
    label: 'Revenue Growth (YoY)',
    type: 'percentage',
    compute: (p, history) => {
      const priorPeriod = p === 'FY-1' ? 'FY-2' : p === 'FY0' ? 'FY-1' : p === 'FY1E' ? 'FY0' : null;
      if (!priorPeriod) return null;
      const currentRev = history[p]?.revenue;
      const priorRev = history[priorPeriod]?.revenue;
      if (currentRev && priorRev && Number(priorRev) !== 0) {
        return (Number(currentRev) - Number(priorRev)) / Number(priorRev);
      }
      return null;
    }
  },
  { key: 'gross_profit', label: 'Gross Profit', type: 'currency' },
  {
    key: 'gross_margin',
    label: 'Gross Margin',
    type: 'percentage',
    compute: (p, history) => {
      const gp = history[p]?.gross_profit;
      const rev = history[p]?.revenue;
      if (gp && rev && Number(rev) !== 0) {
        return Number(gp) / Number(rev);
      }
      return null;
    }
  },
  { key: 'ebitda', label: 'EBITDA', type: 'currency' },
  {
    key: 'ebitda_margin',
    label: 'EBITDA Margin',
    type: 'percentage',
    compute: (p, history) => {
      const ebitda = history[p]?.ebitda;
      const rev = history[p]?.revenue;
      if (ebitda && rev && Number(rev) !== 0) {
        return Number(ebitda) / Number(rev);
      }
      return null;
    }
  },
  { key: 'ebit', label: 'EBIT', type: 'currency' },
  {
    key: 'ebit_margin',
    label: 'EBIT Margin',
    type: 'percentage',
    compute: (p, history) => {
      const ebit = history[p]?.ebit;
      const rev = history[p]?.revenue;
      if (ebit && rev && Number(rev) !== 0) {
        return Number(ebit) / Number(rev);
      }
      return null;
    }
  },
  { key: 'net_income', label: 'Net Income', type: 'currency' },
  {
    key: 'net_income_margin',
    label: 'Net Income Margin',
    type: 'percentage',
    compute: (p, history) => {
      const ni = history[p]?.net_income;
      const rev = history[p]?.revenue;
      if (ni && rev && Number(rev) !== 0) {
        return Number(ni) / Number(rev);
      }
      return null;
    }
  },
  { key: 'capex', label: 'CapEx', type: 'currency' },
  {
    key: 'capex_pct',
    label: 'CapEx % of Revenue',
    type: 'percentage',
    compute: (p, history) => {
      const capex = history[p]?.capex;
      const rev = history[p]?.revenue;
      if (capex && rev && Number(rev) !== 0) {
        return Number(capex) / Number(rev);
      }
      return null;
    }
  },
];

const TIER_CONFIG = {
  Strong: {
    bgClass: 'bg-emerald-500/10 dark:bg-emerald-500/20',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    borderClass: 'border-emerald-500/30 dark:border-emerald-500/40',
    badgeBg: 'bg-emerald-500',
    label: 'Strong Match',
    icon: Award,
  },
  Moderate: {
    bgClass: 'bg-amber-500/10 dark:bg-amber-500/20',
    textClass: 'text-amber-600 dark:text-amber-400',
    borderClass: 'border-amber-500/30 dark:border-amber-500/40',
    badgeBg: 'bg-amber-500',
    label: 'Moderate Match',
    icon: Zap,
  },
  Weak: {
    bgClass: 'bg-slate-200/50 dark:bg-slate-800/50',
    textClass: 'text-slate-500 dark:text-slate-400',
    borderClass: 'border-slate-300/50 dark:border-slate-700/50',
    badgeBg: 'bg-slate-400',
    label: 'Weak Match',
    icon: BarChart3,
  },
};

const KEYWORD_CATEGORIES = [
  { id: 'industry', label: 'Industry / Vertical' },
  { id: 'business_model', label: 'Business Model' },
  { id: 'revenue_model', label: 'Revenue Model' },
  { id: 'customer_type', label: 'Customer Type' },
  { id: 'operational_model', label: 'Operational Model' },
  { id: 'differentiation', label: 'Differentiation' },
  { id: 'end_market', label: 'End Market' }
];

/* ─── Sub-components ──────────────────────────────────────────────────── */

const ScoreBar = ({ label, score, icon: Icon, color = 'accent' }) => {
  const colorMap = {
    accent: { bar: 'bg-accent', text: 'text-accent' },
    emerald: { bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
    amber: { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
    orange: { bar: 'bg-[#ff9500]', text: 'text-[#e08400] dark:text-[#ff9d1a]' },
    blue: { bar: 'bg-blue-500', text: 'text-blue-600 dark:text-blue-400' },
    violet: { bar: 'bg-violet-500', text: 'text-violet-600 dark:text-violet-400' },
  };
  const c = colorMap[color] || colorMap.accent;
  const pct = Math.min(100, Math.max(0, score || 0));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          {Icon && <Icon size={12} className={c.text} />}
          {label}
        </span>
        <span className={`text-xs font-bold ${c.text}`}>{Math.round(score || 0)}</span>
      </div>
      <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${c.bar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

const InfoRow = ({ label, value }) => (
  <div className="flex items-start justify-between gap-3 py-2.5 border-b border-border/40 last:border-0">
    <span className="text-xs text-muted-foreground shrink-0 font-medium">{label}</span>
    <span className="text-xs font-semibold text-foreground text-right">{value || '--'}</span>
  </div>
);

const OwnershipFlag = ({ show, label }) =>
  show ? (
      <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-foreground border border-slate-200 dark:border-slate-700 font-medium">
        {label}
      </span>
      ) : null;

      const PDFPage = ({pdf, pageNum, scale = 1.3}) => {
  const canvasRef = useRef(null);

  useEffect(() => {
        let renderTask = null;
    const renderPage = async () => {
      if (!pdf || !canvasRef.current) return;
      try {
        const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({scale});
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
      viewport: viewport,
        };
      renderTask = page.render(renderContext);
      await renderTask.promise;
      } catch (err) {
        if (err.name !== 'RenderingCancelledException') {
        console.error('Render page error:', err);
        }
      }
    };
      renderPage();
    return () => {
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdf, pageNum, scale]);

      return (
      <div className="flex justify-center w-full">
        <canvas ref={canvasRef} className="shadow-lg max-w-full bg-white rounded-xl border border-slate-200" />
      </div>
      );
};

      const InlinePDFViewer = ({url}) => {
  const [pdf, setPdf] = useState(null);
      const [numPages, setNumPages] = useState(0);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState(null);

  useEffect(() => {
    if (!url) return;
      let active = true;

    const loadPDF = async () => {
        await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const loadingTask = pdfjsLib.getDocument({url, verbosity: 0 });
      const loadedPdf = await loadingTask.promise;
      if (active) {
        setPdf(loadedPdf);
      setNumPages(loadedPdf.numPages);
      setLoading(false);
        }
      } catch (err) {
        console.error('Error loading PDF:', err);
      if (active) {
        setError('Failed to render PDF document. You can still download the file using the button above.');
      setLoading(false);
        }
      }
    };

      loadPDF();

    return () => {
        active = false;
    };
  }, [url]);

      if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground gap-3">
        <Loader2 className="animate-spin text-accent" size={28} />
        <span className="text-sm font-medium">Loading document viewer...</span>
      </div>
      );
  }

      if (error || !pdf) {
    return (
      <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground p-6 text-center">
        <p className="text-sm text-red-500 mb-2">{error}</p>
      </div>
      );
  }

      return (
      <div className="w-full overflow-y-auto bg-slate-50/50 flex flex-col gap-6 p-6" style={{ maxHeight: '820px' }}>
        {Array.from({ length: numPages }, (_, i) => (
          <PDFPage key={i + 1} pdf={pdf} pageNum={i + 1} />
        ))}
      </div>
      );
};

      /* ─── Main Component ──────────────────────────────────────────────────── */

export default function BuyerListingDetail({ previewListing = null, isPreview = false, orgId: propOrgId = null }) {
  const { id: _criteriaId, listingId: routeListingId } = useParams();
  const listingId = previewListing?.id || routeListingId;
  const location = useLocation();

  // Match data may be passed via router state (from MatchResults) to avoid re-RPC
  const [matchData, setMatchData] = useState(location.state?.match || null);

  const [listing, setListing] = useState(previewListing || null);
  const [loading, setLoading] = useState(!previewListing);
  const [error, setError] = useState(null);
  const [teaserSignedUrl, setTeaserSignedUrl] = useState(null);
  const [downloadingTeaser, setDownloadingTeaser] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [activeLogicCriteriaId, setActiveLogicCriteriaId] = useState('');
  const [naicsMap, setNaicsMap] = useState(null);
  const [advisorDetails, setAdvisorDetails] = useState({ organization: null, primaryContacts: [] });
  const [currentUser, setCurrentUser] = useState(null);
  const [buyerOrg, setBuyerOrg] = useState(null);
  const [ndaRequest, setNdaRequest] = useState(null);
  const [ndaLoading, setNdaLoading] = useState(false);
  const [ndaError, setNdaError] = useState(null);
  const [showNdaModal, setShowNdaModal] = useState(false);
  const [showRequestPrompt, setShowRequestPrompt] = useState(false);
  const [requestNote, setRequestNote] = useState('');
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [downloadingCim, setDownloadingCim] = useState(false);
  const [viewingCim, setViewingCim] = useState(false);
  const [downloadingNda, setDownloadingNda] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [savingWatchlist, setSavingWatchlist] = useState(false);

  useEffect(() => {
    fetchNaicsMap()
      .then(map => setNaicsMap(map))
      .catch(err => console.error('Failed to load NAICS from database:', err));
  }, []);

  useEffect(() => {
    if (matchData?.criteria_id) {
      setActiveLogicCriteriaId(matchData.criteria_id);
    } else if (matchData?.matchedCriteriaList?.length > 0) {
      // Fallback to the first criteria ID in the list if general criteria_id is not directly present
      setActiveLogicCriteriaId(matchData.matchedCriteriaList[0].criteriaId);
    } else if (!matchData && _criteriaId && listingId && !isPreview) {
      import('../services/cacheService.js').then(({ cacheService }) => {
        cacheService.getCachedScores(_criteriaId, [listingId]).then(cachedMap => {
          const cached = cachedMap.get(listingId);
          if (cached) {
            setMatchData({
              criteria_id: _criteriaId,
              ai_score: Number(cached.ai_score),
              ai_reasoning: cached.ai_reasoning,
              total_score: Number(cached.ai_score),
              match_tier: Number(cached.ai_score) >= 75 ? 'Strong' : Number(cached.ai_score) >= 45 ? 'Moderate' : 'Weak'
            });
          }
        }).catch(() => {});
      });
    }
  }, [matchData, _criteriaId, listingId, isPreview]);

  useEffect(() => {
    if (previewListing) {
      setListing(previewListing);
      if (previewListing.teaser_url) {
        sellerListingService.getSignedUrl(previewListing.teaser_url, 3600)
          .then(url => setTeaserSignedUrl(url))
          .catch(err => console.error('Failed to get signed teaser url:', err));
      }
      setLoading(false);
      return;
    }

    if (!listingId) return;
    const load = async () => {
      try {
        const data = await sellerListingService.getPublicListingById(listingId);
        if (!data) {
          setError('This listing is currently unavailable or has been paused by the seller.');
          return;
        }
        setListing(data);
        // Pre-generate a signed URL so the iframe can render immediately.
        // Use a long expiry (3600s = 1 hour) so the viewer stays valid while reading.
        if (data?.teaser_url) {
          try {
            const url = await sellerListingService.getSignedUrl(data.teaser_url, 3600);
            setTeaserSignedUrl(url);
          } catch {
            // Non-fatal — viewer will show an error state instead
          }
        }
      } catch (err) {
        console.error('Failed to load listing:', err);
        setError(err.message || 'Failed to load listing.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [listingId, previewListing]);

  useEffect(() => {
    if (!listing?.organization_id) {
      setAdvisorDetails({ organization: null, primaryContacts: [] });
      return;
    }

    let active = true;
    organizationService
      .getSellerAdvisorDetails(listing.organization_id, listing.primary_contact_ids || [])
      .then((details) => {
        if (active) setAdvisorDetails(details);
      })
      .catch((err) => {
        console.error('Failed to load seller advisor details:', err);
      });

    return () => {
      active = false;
    };
  }, [listing?.organization_id, listing?.primary_contact_ids]);

  useEffect(() => {
    if (isPreview || !listingId) return;
    let active = true;

    const loadNdaContext = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !active) return;

        const { data: profile } = await supabase
          .from('user_profiles')
          .select('id, organization_id, name, first_name, last_name, title, email')
          .eq('id', user.id)
          .maybeSingle();

        const resolvedOrgId = propOrgId || profile?.organization_id || null;
        if (active) {
          setCurrentUser(profile || { id: user.id, email: user.email });
        }

        if (resolvedOrgId) {
          const [org, req, saved] = await Promise.all([
            organizationService.getOrganization(resolvedOrgId).catch(() => null),
            ndaService.getBuyerNdaForListing(listingId, resolvedOrgId).catch(() => null),
            watchlistService.isInWatchlist(resolvedOrgId, listingId).catch(() => false),
          ]);
          if (active) {
            setBuyerOrg(org);
            setNdaRequest(req);
            setIsSaved(saved);
          }
        }
      } catch (err) {
        console.error('Failed to load NDA context:', err);
      }
    };

    loadNdaContext();
    return () => {
      active = false;
    };
  }, [isPreview, listingId, propOrgId]);

  const hasListingNda = Boolean(listing?.nda_template_id || listing?.custom_nda_path);
  const canInitiateNda = listing?.nda_approval_required !== false || hasListingNda;
  const isBuyerProfileComplete = Boolean(
    buyerOrg?.organization_name &&
    buyerOrg?.buyer_type &&
    (buyerOrg?.organization_summary || buyerOrg?.website_url)
  );

  const handleToggleSave = async () => {
    if (isPreview || savingWatchlist || !listingId || !buyerOrg?.id) return;
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    setSavingWatchlist(true);
    try {
      if (nextSaved) {
        await watchlistService.addToWatchlist(buyerOrg.id, listingId, currentUser?.id);
      } else {
        await watchlistService.removeFromWatchlist(buyerOrg.id, listingId);
      }
    } catch (err) {
      console.error('Failed to update watchlist:', err);
      setIsSaved(!nextSaved);
    } finally {
      setSavingWatchlist(false);
    }
  };

  const handleRequestNdaClick = () => {
    setNdaError(null);
    if (!canInitiateNda) return;
    if (!isBuyerProfileComplete) {
      setNdaError('Please complete your Buyer Organization Profile (firm name, buyer type, and overview/website) before requesting an NDA.');
      return;
    }
    if (listing?.nda_approval_required === false) {
      handleSubmitNdaRequest('');
    } else {
      setShowRequestPrompt(true);
    }
  };

  const handleSubmitNdaRequest = async (noteText) => {
    if (!listing || !buyerOrg?.id || !currentUser?.id) return;
    setNdaLoading(true);
    setNdaError(null);
    try {
      const created = await ndaService.requestNda({
        listing,
        buyerOrgId: buyerOrg.id,
        userId: currentUser.id,
        userEmail: currentUser.email,
        note: noteText,
      });
      setNdaRequest(created);
      setShowRequestPrompt(false);
      setRequestNote('');
      if (created.status === 'awaiting_buyer_signature') {
        setShowNdaModal(true);
      }
    } catch (err) {
      setNdaError(err.message || 'Failed to submit NDA request.');
    } finally {
      setNdaLoading(false);
    }
  };

  const triggerFileDownload = async (url, fallbackName) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  const handleViewCim = async () => {
    if (!listing?.id) return;
    setViewingCim(true);
    setNdaError(null);
    try {
      const { signedUrl } = await sellerListingService.getSecureDocumentUrl(listing.id, 'cim');
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setNdaError(err.message || 'Could not open CIM.');
    } finally {
      setViewingCim(false);
    }
  };

  const handleDownloadCim = async () => {
    if (!listing?.id) return;
    setDownloadingCim(true);
    setNdaError(null);
    try {
      const { signedUrl, fileName } = await sellerListingService.getSecureDocumentUrl(listing.id, 'cim');
      await triggerFileDownload(signedUrl, fileName || listing.cim_file_name || 'CIM.pdf');
    } catch (err) {
      setNdaError(err.message || 'Could not download CIM.');
    } finally {
      setDownloadingCim(false);
    }
  };

  const handleViewExecutedNda = async () => {
    if (!ndaRequest?.id) return;
    setNdaError(null);
    try {
      const url = await signingService.getExecutedPdf({ ndaRequestId: ndaRequest.id });
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setNdaError(err.message || 'Could not open executed NDA.');
    }
  };

  const handleDownloadExecutedNda = async () => {
    if (!ndaRequest?.id) return;
    setDownloadingNda(true);
    setNdaError(null);
    try {
      const url = await signingService.getExecutedPdf({ ndaRequestId: ndaRequest.id });
      await triggerFileDownload(url, ndaRequest.source_nda_file_name || 'Executed_NDA.pdf');
    } catch (err) {
      setNdaError(err.message || 'Could not download executed NDA.');
    } finally {
      setDownloadingNda(false);
    }
  };

  const isNdaExecuted = ndaRequest?.status === 'executed';
  const anonymousTeaserName = listing?.seller_anon_name
    ? `${listing.seller_anon_name} - Teaser.pdf`
    : 'Teaser.pdf';
  const displayTeaserName = !listing?.teaser_url
    ? 'Teaser'
    : isNdaExecuted
      ? (listing?.teaser_file_name || anonymousTeaserName)
      : anonymousTeaserName;

  /* File handlers */
  const handleDownloadTeaser = async () => {
    if (!listing?.teaser_url) return;
      setDownloadingTeaser(true);
      setFileError(null);
      try {
      // Re-use the already-loaded signed URL if available, otherwise fetch a fresh one
      const url = teaserSignedUrl || await sellerListingService.getSignedUrl(listing.teaser_url, 120);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = displayTeaserName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
        setFileError('Could not download teaser.');
    } finally {
        setDownloadingTeaser(false);
    }
  };

      /* Derived data */
      const tier = TIER_CONFIG[matchData?.match_tier] || TIER_CONFIG.Weak;
      const TierIcon = tier.icon;

      const financialHistory = listing?.financial_history || { };
  const hasPeriodData = (p) => {
    const data = financialHistory[p];
      if (!data) return false;
      const keys = ['revenue', 'gross_profit', 'ebitda', 'ebit', 'net_income', 'capex'];
    return keys.some(k => data[k] != null && data[k] !== '');
  };
  const availablePeriods = PERIOD_ORDER.filter(p => hasPeriodData(p));

  const keywords = (() => {
    const raw = listing?.keywords || '';
    if (Array.isArray(raw)) return raw;
    const clean = typeof raw === 'string' ? raw.replace(/[{}"[\]]/g, '') : '';
    return clean ? clean.split(',').map(k => k.trim()).filter(Boolean) : [];
  })();

  const hasCategorizedKeywords = (() => {
    const cats = listing?.categorized_keywords;
    if (!cats || typeof cats !== 'object') return false;
    return Object.values(cats).some(arr => Array.isArray(arr) && arr.length > 0);
  })();

  const locations = (() => {
    const locs = matchData?.locations || listing?.locations || [];
    return locs.map(l => l.split(':').pop()).filter(Boolean);
  })();

  /* ── Loading / error states ── */
  if (loading) {
    return (
      <div className={isPreview ? "flex flex-col items-center justify-center gap-4 py-20" : "min-h-screen flex flex-col items-center justify-center gap-4"}>
        <Loader2 className="animate-spin text-accent" size={40} />
        <p className="text-muted-foreground font-medium">Loading listing details...</p>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className={isPreview ? "p-4" : "min-h-screen p-6 animate-fade-in"}>
        <div className="max-w-6xl mx-auto py-8">
          {!isPreview && (
            <Link
              to="/dashboard/buyer"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8"
            >
              <ArrowLeft size={16} /> Back to Buyer Dashboard
            </Link>
          )}
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
            {error || 'Listing not found.'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={isPreview ? "animate-fade-in relative" : "min-h-screen p-6 animate-fade-in relative"}>
      {/* Background glows - only when standalone */}
      {!isPreview && (
        <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden pointer-events-none">
          <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-accent/5 blur-[150px] rounded-full" />
          <div className="absolute bottom-[-10%] left-[-10%] w-[30%] h-[30%] bg-emerald-500/5 blur-[120px] rounded-full" />
        </div>
      )}

      <div className={isPreview ? "w-full" : "max-w-7xl mx-auto py-10"}>

        {/* ── Preview Banner or Back nav ── */}
        {isPreview ? (
          <div className="mb-6 p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                <Eye size={20} />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground">Buyer Preview Mode</p>
                <p className="text-xs text-muted-foreground">
                  This preview displays your listing exactly as potential buyers see it. Confidential company names and internal notes are omitted.
                </p>
              </div>
            </div>
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0 w-fit">
              Live Buyer View
            </span>
          </div>
        ) : (
          <Link
            to="/dashboard/buyer"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8 group"
          >
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
            Back to Buyer Dashboard
          </Link>
        )}

          {/* ── Hero Header ── */}
          <div className={`glass rounded-3xl p-7 mb-6 border ${tier.borderClass}`}>
            <div className="flex flex-col md:flex-row md:items-start gap-6">

              {/* Score circle */}
              {matchData && (
                <div className={`w-20 h-20 rounded-2xl ${tier.bgClass} flex flex-col items-center justify-center shrink-0`}>
                  <span className={`text-2xl font-black ${tier.textClass}`}>
                    {Math.round(matchData.total_score || 0)}
                  </span>
                  <span className={`text-[9px] font-bold uppercase tracking-widest ${tier.textClass} opacity-70`}>score</span>
                </div>
              )}

              {/* Title block */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-3 mb-2">
                  <h1 className="text-2xl md:text-3xl font-black text-foreground tracking-tight">
                    {listing.seller_anon_name || 'Untitled Listing'}
                  </h1>
                  {matchData && (
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full text-white ${tier.badgeBg}`}>
                      <TierIcon size={12} />
                      {tier.label}
                    </span>
                  )}
                </div>

                {matchData?.matchedCriteriaList && matchData.matchedCriteriaList.length > 0 && (() => {
                  const strongs = matchData.matchedCriteriaList
                    .filter(item => item.matchTier === 'Strong')
                    .sort((a, b) => b.totalScore - a.totalScore);
                  const mediums = matchData.matchedCriteriaList
                    .filter(item => item.matchTier === 'Moderate')
                    .sort((a, b) => b.totalScore - a.totalScore);

                  return (
                    <div className="space-y-1.5 mb-4 select-none">
                      {strongs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 items-center">
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-black tracking-wider uppercase mr-1">Strong Fits:</span>
                          {strongs.map((item, i) => (
                            <span key={i} className="text-[9px] font-black px-2 py-0.5 bg-[#e6f4ea] dark:bg-emerald-950/60 border border-[#0f9d58]/10 dark:border-emerald-800/40 text-[#0f9d58] dark:text-emerald-400 rounded shadow-xs">
                              {Math.round(item.totalScore)} {item.criteriaName}
                            </span>
                          ))}
                        </div>
                      )}
                      {mediums.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 items-center">
                          <span className="text-[9px] text-amber-600 dark:text-amber-400 font-black tracking-wider uppercase mr-1">Medium Fits:</span>
                          {mediums.map((item, i) => (
                            <span key={i} className="text-[9px] font-black px-2 py-0.5 bg-[#fffbeb] dark:bg-amber-950/60 border border-[#fef3c7] dark:border-amber-800/40 text-[#d97706] dark:text-amber-400 rounded shadow-xs">
                              {Math.round(item.totalScore)} {item.criteriaName}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Quick stats row */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
                  {locations.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      <MapPin size={14} className="text-accent" />
                      {locations.slice(0, 3).join(', ')}{locations.length > 3 && ` +${locations.length - 3}`}
                    </span>
                  )}
                  {listing.employees_count && (
                    <span className="flex items-center gap-1.5">
                      <Users size={14} className="text-blue-500" />
                      {listing.employees_count.toLocaleString()} employees
                    </span>
                  )}
                  {listing.year_founded && (
                    <span className="flex items-center gap-1.5">
                      <Calendar size={14} className="text-violet-500" />
                      Est. {listing.year_founded}
                    </span>
                  )}
                  {(() => {
                    const rev = matchData?.search_revenue || listing?.search_revenue || financialHistory?.['LTM']?.revenue || financialHistory?.['FY0']?.revenue;
                    if (!rev) return null;
                    return (
                      <span className="flex items-center gap-1.5">
                        <DollarSign size={14} className="text-emerald-500" />
                        Rev: {formatCurrency(rev)}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleSave}
                  title={isPreview ? "Disabled in preview mode" : isSaved ? "Remove from Watchlist" : "Save to Watchlist"}
                  disabled={isPreview || savingWatchlist || !buyerOrg?.id}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${
                    isSaved
                      ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15'
                      : 'border-border/60 text-muted-foreground hover:text-foreground hover:border-accent/40 hover:bg-accent/5'
                  }`}
                >
                  <Bookmark size={15} className={isSaved ? 'fill-current' : ''} />
                  {isSaved ? 'Saved' : 'Save'}
                </button>

                {isPreview ? (
                  <button
                    title="Disabled in preview mode"
                    disabled
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-white font-semibold text-sm opacity-60 cursor-not-allowed"
                  >
                    <FileSignature size={15} />
                    {listing?.nda_approval_required === false ? 'Sign NDA' : 'Request NDA'}
                  </button>
                ) : !ndaRequest || ndaRequest.status === 'declined' || ndaRequest.status === 'withdrawn' ? (
                  <button
                    type="button"
                    onClick={handleRequestNdaClick}
                    disabled={!canInitiateNda || ndaLoading}
                    title={!canInitiateNda ? 'Seller has not configured an NDA for Instant NDA yet' : undefined}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-white font-semibold text-sm hover:bg-accent/90 transition-all shadow-lg shadow-accent/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {ndaLoading ? <Loader2 size={15} className="animate-spin" /> : <FileSignature size={15} />}
                    {!canInitiateNda
                      ? 'NDA Not Configured'
                      : listing?.nda_approval_required === false
                        ? 'Sign NDA'
                        : 'Request NDA'}
                  </button>
                ) : ndaRequest.status === 'requested' ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 text-sm font-semibold">
                      <Clock size={15} /> NDA Requested (Pending Seller)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawReason('');
                        setShowWithdrawModal(true);
                      }}
                      className="px-3 py-2.5 rounded-xl border border-border/60 text-xs font-semibold text-muted-foreground hover:text-red-500 cursor-pointer"
                    >
                      Withdraw
                    </button>
                  </div>
                ) : ndaRequest.status === 'awaiting_buyer_signature' ? (
                  <button
                    type="button"
                    onClick={() => setShowNdaModal(true)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-500/20 cursor-pointer"
                  >
                    <FileSignature size={15} />
                    Review &amp; Sign NDA
                  </button>
                ) : ndaRequest.status === 'in_redline' ? (
                  <button
                    type="button"
                    onClick={() => setShowNdaModal(true)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 text-white font-semibold text-sm hover:bg-purple-700 transition-all cursor-pointer"
                  >
                    <FileSignature size={15} />
                    In Redline — View / Upload
                  </button>
                ) : ndaRequest.status === 'awaiting_seller_countersign' ? (
                  <button
                    type="button"
                    onClick={() => setShowNdaModal(true)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 font-semibold text-sm cursor-pointer"
                  >
                    <Clock size={15} />
                    Awaiting Seller Countersign
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleViewExecutedNda}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-semibold text-sm hover:bg-emerald-500/20 transition-all cursor-pointer"
                      >
                        <CheckCircle2 size={15} />
                        NDA Executed · View
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadExecutedNda}
                        disabled={downloadingNda}
                        title="Download Executed NDA"
                        className="flex items-center justify-center p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {downloadingNda ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                      </button>
                    </div>
                    {ndaRequest.cim_access_granted && listing?.cim_url ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleViewCim}
                          disabled={viewingCim}
                          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-white font-semibold text-sm hover:bg-accent/90 transition-all shadow-lg shadow-accent/20 cursor-pointer disabled:opacity-50"
                        >
                          {viewingCim ? <Loader2 size={15} className="animate-spin" /> : <Unlock size={15} />}
                          View CIM
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadCim}
                          disabled={downloadingCim}
                          title="Download CIM"
                          className="flex items-center justify-center p-2.5 rounded-xl bg-accent text-white hover:bg-accent/90 transition-all shadow-lg shadow-accent/20 cursor-pointer disabled:opacity-50"
                        >
                          {downloadingCim ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 text-xs font-semibold">
                        <Lock size={13} /> CIM Pending Seller Release
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {ndaError && (
              <div className="mt-4 flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{ndaError}</span>
              </div>
            )}
          </div>

          {/* ── Main Layout ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* ════ LEFT COLUMN ════ */}
            <div className="lg:col-span-8 flex flex-col gap-6">

              {/* Business Summary */}
              {listing.summary && (
                <div className="glass rounded-2xl p-6">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                    <FileText size={14} className="text-accent" />
                    Business Summary
                  </h2>
                  <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
                    {listing.summary}
                  </p>
                </div>
              )}

              {/* ── Teaser Inline Viewer ── */}
              <div className="glass rounded-2xl overflow-hidden">
                {/* Header bar */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-amber-500/10 rounded-lg flex items-center justify-center shrink-0">
                      <FileText size={15} className="text-amber-500" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-foreground">
                        {displayTeaserName}
                      </h2>
                      <p className="text-[11px] text-muted-foreground">Teaser · Available to all buyers</p>
                    </div>
                  </div>
                  {listing.teaser_url && (
                    <div className="flex items-center gap-2">
                      {teaserSignedUrl && (
                        <a
                          href={teaserSignedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-all shrink-0 border border-slate-200"
                        >
                          <ExternalLink size={13} />
                          Open in New Tab
                        </a>
                      )}
                      <button
                        onClick={handleDownloadTeaser}
                        disabled={downloadingTeaser}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-white hover:bg-amber-600 text-xs font-medium transition-all disabled:opacity-50 shrink-0"
                      >
                        {downloadingTeaser
                          ? <Loader2 size={13} className="animate-spin" />
                          : <Download size={13} />}
                        Download
                      </button>
                    </div>
                  )}
                </div>

                {/* PDF viewer */}
                {teaserSignedUrl ? (
                  <InlinePDFViewer url={teaserSignedUrl} />
                ) : listing.teaser_url ? (
                  /* URL exists but signed URL is still loading / failed */
                  <div className="flex flex-col items-center justify-center h-48 text-muted-foreground gap-3">
                    <Loader2 className="animate-spin" size={28} />
                    <span className="text-sm">Loading teaser...</span>
                  </div>
                ) : (
                  /* No teaser at all */
                  <div className="flex flex-col items-center justify-center h-48 text-muted-foreground gap-3">
                    <FileText size={28} className="text-muted-foreground/30" />
                    <span className="text-sm">No teaser has been uploaded for this listing</span>
                  </div>
                )}

                {/* Error */}
                {fileError && (
                  <div className="flex items-center gap-2 text-red-500 text-xs p-3 mx-6 mb-4 rounded-xl bg-red-500/10 border border-red-500/20">
                    <AlertCircle size={14} /> {fileError}
                  </div>
                )}
              </div>

              {/* Financial History Table */}
              {availablePeriods.length > 0 && (
                <div className="glass rounded-2xl p-6 overflow-x-auto">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-5 flex items-center gap-2">
                    <TrendingUp size={14} className="text-emerald-500" />
                    Financial History
                  </h2>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border/50">
                        <th className="text-left text-xs font-bold text-muted-foreground pb-3 pr-6 w-40">Metric</th>
                        {availablePeriods.map(p => (
                          <th key={p} className="text-right text-xs font-bold text-muted-foreground pb-3 px-4">
                            {getPeriodLabel(p, financialHistory[p])}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {FINANCIAL_ROWS.map((row, idx) => {
                        const hasData = row.compute
                          ? availablePeriods.some(p => row.compute(p, financialHistory) != null)
                          : availablePeriods.some(p => financialHistory[p]?.[row.key] != null && financialHistory[p]?.[row.key] !== '');
                        if (!hasData) return null;

                        const isPercentage = row.type === 'percentage';
                        const labelClass = isPercentage
                          ? "py-2 pr-6 pl-4 text-muted-foreground/75 font-normal text-[11px] italic"
                          : "py-3 pr-6 text-muted-foreground font-semibold text-xs";
                        const valClass = isPercentage
                          ? "py-2 px-4 text-right font-medium text-slate-600 text-xs italic"
                          : "py-3 px-4 text-right font-bold text-foreground text-xs";
                        const rowBgClass = isPercentage
                          ? "bg-slate-50/20"
                          : idx % 2 === 0 ? "" : "bg-slate-50/40";
                        const trClass = `border-b border-border/20 last:border-0 transition-colors hover:bg-slate-50/60 ${rowBgClass}`;

                        return (
                          <tr key={row.key} className={trClass}>
                            <td className={labelClass}>{row.label}</td>
                            {availablePeriods.map(p => {
                              let cellContent = <span className="text-muted-foreground/30">—</span>;
                              if (row.compute) {
                                const calcVal = row.compute(p, financialHistory);
                                if (calcVal != null) {
                                  cellContent = formatPercent(calcVal);
                                }
                              } else {
                                const rawVal = financialHistory[p]?.[row.key];
                                if (rawVal != null && rawVal !== '') {
                                  cellContent = isPercentage
                                    ? formatPercent(rawVal)
                                    : formatCurrency(rawVal);
                                }
                              }
                              return (
                                <td key={p} className={valClass}>
                                  {cellContent}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

            </div>

            {/* ════ RIGHT SIDEBAR ════ */}
            <div className="lg:col-span-4 flex flex-col gap-5">

              {/* Match Score Breakdown */}
              {matchData && (() => {
                const activeCriteriaMatch = (matchData.matchedCriteriaList || []).find(
                  item => item.criteriaId === activeLogicCriteriaId
                ) || {
                  totalScore: matchData.total_score,
                  financialScore: matchData.financial_score || 0,
                  geographyScore: matchData.geography_score || 0,
                  industryScore: matchData.industry_score,
                  semanticScore: matchData.semantic_score || 0,
                  aiScore: matchData.ai_score || null,
                  aiReasoning: matchData.ai_reasoning || null,
                  stage1Score: matchData.stage1_score || 0,
                  bonusScore: matchData.bonus_score || 0,
                  bonusReasons: matchData.bonus_reasons || [],
                  matchTier: matchData.match_tier
                };

                const currentTier = TIER_CONFIG[activeCriteriaMatch.matchTier] || TIER_CONFIG[matchData.match_tier] || TIER_CONFIG.Weak;

                return (
                  <div className="glass rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <BarChart3 size={13} className="text-accent" />
                        Match Score Breakdown
                      </h3>
                      <span className="text-[9px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                        {activeCriteriaMatch.matchTier || matchData.match_tier} Fit
                      </span>
                    </div>

                    {/* Dropdown selector for matched criteria */}
                    {matchData.matchedCriteriaList && matchData.matchedCriteriaList.length > 1 && (
                      <div className="mb-4 space-y-1.5 p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl">
                        <label className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider block leading-none mb-1">
                          Inspect Criteria Fit Details
                        </label>
                        <select
                          value={activeLogicCriteriaId}
                          onChange={(e) => setActiveLogicCriteriaId(e.target.value)}
                          className="w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200 outline-none focus:border-blue-500 cursor-pointer shadow-xs"
                        >
                          {[...matchData.matchedCriteriaList]
                            .sort((a, b) => b.totalScore - a.totalScore)
                            .map((item) => (
                              <option key={item.criteriaId} value={item.criteriaId}>
                                {item.criteriaName} ({Math.round(item.totalScore)} pts - {item.matchTier})
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    {/* AI Match Reasoning Card */}
                    {activeCriteriaMatch.aiReasoning && (
                      <div className="p-4 mb-4 bg-gradient-to-br from-violet-50/80 to-blue-50/60 dark:from-violet-950/40 dark:to-blue-950/30 rounded-xl border border-violet-200/50 dark:border-violet-800/50">
                        <div className="flex items-center gap-2 mb-2">
                          <Sparkles size={13} className="text-violet-500 dark:text-violet-400" />
                          <span className="text-[10px] font-extrabold text-violet-700 dark:text-violet-300 uppercase tracking-wider">AI Match Analysis</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {activeCriteriaMatch.aiReasoning}
                        </p>
                      </div>
                    )}

                    <div className="space-y-4 p-4 bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/80 rounded-xl">
                      {activeCriteriaMatch.aiScore != null && (
                        <ScoreBar label="AI Qualitative Fit" score={activeCriteriaMatch.aiScore} icon={Sparkles} color="violet" />
                      )}
                      {activeCriteriaMatch.industryScore != null && (
                        <ScoreBar label="Industry Score" score={activeCriteriaMatch.industryScore} icon={Building2} color="orange" />
                      )}
                      <ScoreBar label="Financial Fit" score={activeCriteriaMatch.financialScore} icon={DollarSign} color="emerald" />
                      <ScoreBar label="Geography" score={activeCriteriaMatch.geographyScore} icon={Globe} color="blue" />
                      {activeCriteriaMatch.bonusScore > 0 && (
                        <ScoreBar label="Bonus" score={activeCriteriaMatch.bonusScore} icon={Shield} color="amber" />
                      )}
                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-foreground">Total Score</span>
                          <span className={`text-base font-black ${currentTier.textClass}`}>
                            {Math.round(activeCriteriaMatch.totalScore || 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bonus reasons */}
                    {activeCriteriaMatch.bonusReasons?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {activeCriteriaMatch.bonusReasons.map((r, i) => (
                          <span key={i} className="text-[9px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-transparent dark:border-amber-800/40 font-bold uppercase tracking-wider">
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Relevant NAICS Codes */}
              <div className="glass rounded-2xl p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                  <Tag size={13} className="text-[#ff9500]" />
                  Relevant NAICS Codes
                </h3>
                {listing.naics_codes && listing.naics_codes.length > 0 ? (
                  <div className="space-y-2">
                    {listing.naics_codes.map((code) => {
                      const displayCode = resolveTo2022NaicsCode(code) || code;
                      const name = getNaicsName(code, naicsMap);
                      return (
                        <div key={code} className="p-3 bg-slate-50/50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 rounded-xl flex items-start gap-2.5 hover:bg-slate-100/50 dark:hover:bg-slate-800/60 transition-colors">
                          <span className="text-[10px] font-black px-2 py-0.5 bg-[#ff9500]/10 border border-[#ff9500]/30 text-[#e08400] dark:text-[#ff9d1a] rounded shrink-0 mt-0.5">
                            {displayCode}
                          </span>
                          {name && (
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-snug">
                              {name}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground italic">No NAICS codes specified</span>
                )}
              </div>

              {/* Company Info */}
              <div className="glass rounded-2xl p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                  <Building2 size={13} className="text-blue-500" />
                  Company Info
                </h3>
                <div className="space-y-1">
                  {listing.year_founded && <InfoRow label="Year Founded" value={listing.year_founded} />}
                  {listing.employees_count && <InfoRow label="Employees" value={listing.employees_count.toLocaleString()} />}
                  {listing.legal_entity && <InfoRow label="Legal Entity" value={listing.legal_entity} />}
                  {listing.ownership_structure && <InfoRow label="Ownership" value={listing.ownership_structure} />}
                  {locations.length > 0 && (
                    <InfoRow label="Location(s)" value={locations.join(', ')} />
                  )}
                </div>
              </div>

              {/* Deal Info */}
              <div className="glass rounded-2xl p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-accent" />
                  Deal Info
                </h3>
                <div className="space-y-4">
                  {/* Transaction types */}
                  {(listing.pref_transaction_type?.length > 0 || matchData?.pref_transaction_type?.length > 0) && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Transaction Type</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(listing.pref_transaction_type || matchData?.pref_transaction_type || []).map((tt, i) => (
                            <span key={i} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-foreground border border-slate-200 dark:border-slate-700 font-medium">
                              {tt}
                            </span>
                      ))}
                          </div>
                  </div>
                )}

                      {/* Reason for sale */}
                      {(listing.categorized_keywords?.reason_for_sale?.length > 0 || matchData?.categorized_keywords?.reason_for_sale?.length > 0) && (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Reason for Sale</p>
                          <div className="flex flex-wrap gap-1.5">
                            {(listing.categorized_keywords?.reason_for_sale || matchData?.categorized_keywords?.reason_for_sale || []).map((r, i) => (
                                <span key={i} className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-foreground border border-slate-200 dark:border-slate-700 font-medium">
                                  {r}
                                </span>
                      ))}
                              </div>
                  </div>
                )}

                          {/* Owner / management transition period */}
                          {matchData?.owner_transition && (
                            <InfoRow label="Owner / Management Transition Period" value={matchData.owner_transition} />
                          )}

                          {/* Ownership flags */}
                          {(listing.is_founder_owned || listing.is_family_owned || listing.is_female_owned || listing.is_minority_owned || listing.is_operator_owned) && (
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Ownership Characteristics</p>
                              <div className="flex flex-wrap gap-1.5">
                                <OwnershipFlag show={listing.is_founder_owned} label="Founder-Owned" />
                                <OwnershipFlag show={listing.is_family_owned} label="Family-Owned" />
                                <OwnershipFlag show={listing.is_female_owned} label="Female-Owned" />
                                <OwnershipFlag show={listing.is_minority_owned} label="Minority-Owned" />
                                <OwnershipFlag show={listing.is_operator_owned} label="Operator-Owned" />
                              </div>
                            </div>
                          )}
                        </div>
            </div>

          </div>
              </div>

              {/* Keywords */}
              {(hasCategorizedKeywords || keywords.length > 0) && (
                <div className="glass rounded-3xl p-7 mt-6">
                  {hasCategorizedKeywords ? (
                    <div className="space-y-6">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <Tag size={14} className="text-accent" />
                        Keywords by Category
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                        {KEYWORD_CATEGORIES.map(cat => {
                          const tags = listing.categorized_keywords[cat.id] || [];
                          if (tags.length === 0) return null;
                          return (
                            <div key={cat.id} className="bg-slate-50/50 p-5 rounded-2xl border border-slate-200/50 flex flex-col justify-start">
                              <p className="text-[10px] uppercase tracking-wider font-extrabold text-muted-foreground mb-3">{cat.label}</p>
                              <div className="flex flex-wrap gap-1.5">
                                {tags.map((kw, i) => (
                                  <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-foreground font-medium">
                                    {kw}
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2 mb-4">
                        <Tag size={14} className="text-accent" />
                        Keywords
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {keywords.slice(0, 32).map((kw, i) => (
                          <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-foreground font-medium">
                            {kw}
                          </span>
                        ))}
                        {keywords.length > 32 && (
                          <span className="text-[10px] text-muted-foreground self-center">+{keywords.length - 32} more</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Seller Advisor */}
              <div className="glass rounded-3xl p-7 mt-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2 mb-5">
                  <Building2 size={14} className="text-accent" />
                  Seller Advisor
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-extrabold text-muted-foreground mb-1.5">
                      Organization
                    </p>
                    <p className="text-sm font-semibold text-foreground">
                      {advisorDetails.organization?.organization_name || '--'}
                    </p>
                  </div>

                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-extrabold text-muted-foreground mb-1.5">
                      Website
                    </p>
                    {advisorDetails.organization?.website_url ? (
                      <a
                        href={
                          advisorDetails.organization.website_url.startsWith('http')
                            ? advisorDetails.organization.website_url
                            : `https://${advisorDetails.organization.website_url}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline break-all"
                      >
                        <Globe size={14} className="shrink-0" />
                        <span>{advisorDetails.organization.website_url}</span>
                        <ExternalLink size={12} className="shrink-0" />
                      </a>
                    ) : (
                      <p className="text-sm text-muted-foreground">--</p>
                    )}
                  </div>

                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-extrabold text-muted-foreground mb-1.5">
                      Primary Contacts
                    </p>
                    {advisorDetails.primaryContacts.length > 0 ? (
                      <div className="space-y-2.5">
                        {advisorDetails.primaryContacts.map((contact) => {
                          const displayName =
                            contact.name ||
                            [contact.first_name, contact.last_name].filter(Boolean).join(' ') ||
                            contact.email ||
                            'Unnamed Contact';
                          return (
                            <div
                              key={contact.id}
                              className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-3"
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-foreground">{displayName}</span>
                                {contact.title && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent/10 text-accent border border-accent/20">
                                    {contact.title}
                                  </span>
                                )}
                              </div>
                              {contact.email && (
                                <a
                                  href={`mailto:${contact.email}`}
                                  className="block text-xs text-muted-foreground hover:text-accent hover:underline break-all mt-0.5"
                                >
                                  {contact.email}
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">No primary contacts assigned</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {showRequestPrompt && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                  <h3 className="text-lg font-bold text-foreground">Request NDA</h3>
                  <p className="text-xs text-muted-foreground">
                    Your buyer firm profile will be shared with the seller’s deal team for approval before the NDA is released.
                  </p>
                  <textarea
                    className="form-input w-full min-h-[90px]"
                    placeholder="Optional note to the seller (e.g. investment thesis, fund mandate, timeline)..."
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRequestPrompt(false)}
                      className="px-4 py-2 rounded-xl border border-border/60 text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={ndaLoading}
                      onClick={() => handleSubmitNdaRequest(requestNote)}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent/90 cursor-pointer disabled:opacity-50"
                    >
                      {ndaLoading && <Loader2 size={14} className="animate-spin" />}
                      Submit Request
                    </button>
                  </div>
                </div>
              </div>
            )}

            {showWithdrawModal && createPortal(
              <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                  <h3 className="text-lg font-bold text-foreground">Withdraw NDA Request?</h3>
                  <p className="text-xs text-muted-foreground">
                    Are you sure you want to withdraw your organization’s NDA request for this listing? You can submit a new request later if needed.
                  </p>
                  <textarea
                    className="form-input w-full min-h-[90px]"
                    placeholder="Optional message (e.g. reason for withdrawing, timing update)..."
                    value={withdrawReason}
                    onChange={(e) => setWithdrawReason(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={withdrawing}
                      onClick={() => setShowWithdrawModal(false)}
                      className="px-4 py-2 rounded-xl border border-border/60 text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={withdrawing}
                      onClick={async () => {
                        if (!ndaRequest?.id) return;
                        setWithdrawing(true);
                        setNdaError(null);
                        try {
                          const updated = await ndaService.withdrawNdaRequest({
                            ndaRequestId: ndaRequest.id,
                            userId: currentUser?.id,
                            userOrgId: buyerOrg?.id,
                            userEmail: currentUser?.email,
                            reason: withdrawReason,
                          });
                          setNdaRequest(updated);
                          setShowWithdrawModal(false);
                          setWithdrawReason('');
                        } catch (err) {
                          setNdaError(err.message || 'Failed to withdraw NDA request.');
                        } finally {
                          setWithdrawing(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-50"
                    >
                      {withdrawing && <Loader2 size={14} className="animate-spin" />}
                      Withdraw Request
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}

            <NdaSigningModal
              isOpen={showNdaModal}
              onClose={() => setShowNdaModal(false)}
              ndaRequest={ndaRequest}
              role="buyer"
              currentUser={currentUser}
              orgId={buyerOrg?.id}
              onUpdated={(updated) => setNdaRequest(updated)}
            />
          </div>
          );
}
