import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useLocation, Link } from 'react-router-dom';
import { organizationService } from '../services/organizationService';
import { fetchNaicsMap, getNaicsName, resolveTo2022NaicsCode, compressNaicsCodes } from '../services/naicsService';
import { fetchGeographyTree } from '../services/geographyService';
import {
  ArrowLeft,
  Loader2,
  Building2,
  Globe,
  ExternalLink,
  MapPin,
  Map as MapIcon,
  Users,
  FileText,
  Mail,
  DollarSign,
  Calendar,
  TrendingUp,
  Target,
  Tag,
  AlertCircle,
  CheckCircle2,
  Briefcase,
  ChevronRight,
  Plus,
  Minus,
  X,
} from 'lucide-react';

const formatCurrency = (val) => {
  if (val == null || val === '' || isNaN(Number(val))) return null;
  const n = Number(val);
  if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + n.toLocaleString('en-US');
};

const formatRange = (minVal, maxVal, isPercent = false) => {
  const fmt = (v) => {
    if (v == null || v === '' || isNaN(Number(v))) return null;
    if (isPercent) return `${Number(v)}%`;
    return formatCurrency(v);
  };
  const minStr = fmt(minVal);
  const maxStr = fmt(maxVal);
  if (minStr && maxStr) return `${minStr} – ${maxStr}`;
  if (minStr) return `${minStr}+`;
  if (maxStr) return `Up to ${maxStr}`;
  return null;
};

const isPercentMetric = (metricName = '') => {
  const m = String(metricName).toLowerCase();
  return m.includes('margin') || m.includes('growth') || m.includes('cagr') || m.includes('%') || m.includes('pct');
};

const normalizeUrl = (url) => {
  if (!url) return '';
  return url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
};

const cleanLocations = (locs) => {
  if (!Array.isArray(locs)) return [];
  return locs.map((l) => (typeof l === 'string' ? l.split(':').pop().trim() : '')).filter(Boolean);
};

const KEYWORD_GROUPS = [
  {
    title: 'Business & Revenue Profile',
    colsClass: 'grid-cols-1 md:grid-cols-3',
    items: [
      { id: 'industry', label: 'Industry / Vertical' },
      { id: 'business_model', label: 'Business Model' },
      { id: 'revenue_model', label: 'Revenue Model' }
    ]
  },
  {
    title: 'Target Customers & Markets',
    colsClass: 'grid-cols-1 md:grid-cols-2',
    items: [
      { id: 'customer_type', label: 'Customer Type (Size / Channel)' },
      { id: 'end_market', label: 'End Market (Industry Served)' }
    ]
  },
  {
    title: 'Operations & Competitive Edge',
    colsClass: 'grid-cols-1 md:grid-cols-2',
    items: [
      { id: 'operational_model', label: 'Operational Model' },
      { id: 'differentiation', label: 'Differentiation' }
    ]
  }
];

const extractFlatKeywords = (criteria) => {
  if (!criteria?.keywords) return [];
  if (Array.isArray(criteria.keywords)) return [...new Set(criteria.keywords.filter(Boolean))];
  if (typeof criteria.keywords === 'string') {
    const clean = criteria.keywords.replace(/[{}"[\]]/g, '');
    return [...new Set(clean.split(',').map((k) => k.trim()).filter(Boolean))];
  }
  return [];
};

export default function BuyerOrganizationOverview() {
  const { orgId } = useParams();
  const location = useLocation();
  const backTo = location.state?.from || '/dashboard/seller/listings';
  const backLabel = location.state?.backLabel || 'Back to Seller Listings';

  const [data, setData] = useState({ organization: null, teamMembers: [], criteriaList: [] });
  const [naicsMap, setNaicsMap] = useState(null);
  const [geoTree, setGeoTree] = useState([]);
  const [selectedCriteria, setSelectedCriteria] = useState(null);
  const [expandedContinents, setExpandedContinents] = useState(new Set());
  const [expandedCountries, setExpandedCountries] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!selectedCriteria) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedCriteria(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCriteria]);

  useEffect(() => {
    fetchNaicsMap()
      .then((map) => setNaicsMap(map))
      .catch((err) => console.warn('Failed to load NAICS map:', err));
    fetchGeographyTree()
      .then((tree) => setGeoTree(tree || []))
      .catch((err) => console.warn('Failed to load geography tree:', err));
  }, []);

  useEffect(() => {
    if (!selectedCriteria || geoTree.length === 0) return;
    const rawLocs = Array.isArray(selectedCriteria.locations) ? selectedCriteria.locations : [];
    const locSet = new Set(rawLocs);
    const nextContinents = new Set();
    const nextCountries = new Set();

    geoTree.forEach((continent) => {
      let continentHasMatch = false;
      continent.countries.forEach((country) => {
        const matchedStates = country.states.filter((s) => locSet.has(`${country.code}:${s}`));
        if (matchedStates.length > 0) {
          continentHasMatch = true;
          // Auto-expand partially selected countries; keep full-country selections collapsed by default
          if (matchedStates.length < country.states.length) {
            nextCountries.add(country.code);
          }
        }
      });
      if (continentHasMatch) {
        nextContinents.add(continent.name);
      }
    });

    setExpandedContinents(nextContinents);
    setExpandedCountries(nextCountries);
  }, [selectedCriteria, geoTree]);

  useEffect(() => {
    if (!orgId) return;
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await organizationService.getBuyerPublicProfile(orgId);
        if (!active) return;
        if (!result.organization) {
          setError('This buyer organization profile could not be found or is unavailable.');
        } else {
          setData(result);
        }
      } catch (err) {
        console.error('Failed to load buyer organization profile:', err);
        if (active) setError(err.message || 'Failed to load buyer organization profile.');
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [orgId]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-indigo-500" size={40} />
        <p className="text-muted-foreground font-medium">Loading buyer organization profile...</p>
      </div>
    );
  }

  if (error || !data.organization) {
    return (
      <div className="min-h-screen p-6 animate-fade-in">
        <div className="max-w-6xl mx-auto py-10">
          <Link
            to={backTo}
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8"
          >
            <ArrowLeft size={16} /> {backLabel}
          </Link>
          <div className="flex items-start gap-3 p-5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error || 'Organization not found.'}</span>
          </div>
        </div>
      </div>
    );
  }

  const { organization: org, teamMembers, criteriaList } = data;
  const otherLocations = Array.isArray(org.other_locations) ? org.other_locations.filter(Boolean) : [];
  const funds = Array.isArray(org.funds) ? org.funds.filter((f) => f && (f.name || f.size != null)) : [];
  const formattedAum = formatCurrency(org.aum);

  return (
    <div className="min-h-screen p-6 animate-fade-in relative">
      {/* Background glows */}
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-500/10 blur-[140px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-emerald-500/5 blur-[120px] rounded-full" />
      </div>

      <div className="max-w-7xl mx-auto py-10 space-y-6">
        {/* Back Nav */}
        <div>
          <Link
            to={backTo}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={16} />
            {backLabel}
          </Link>
        </div>

        {/* Hero Header */}
        <div className="glass rounded-3xl p-7 md:p-8">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 shrink-0">
                <Building2 size={28} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20">
                    Buyer Organization
                  </span>
                  {org.buyer_type && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                      {org.buyer_type}
                    </span>
                  )}
                </div>

                <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground tracking-tight break-words">
                  {org.organization_name}
                </h1>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-sm text-muted-foreground">
                  {org.headquarters && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={14} className="text-indigo-500 shrink-0" />
                      <span>{org.headquarters}</span>
                    </span>
                  )}
                  {org.year_founded && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={14} className="text-indigo-500 shrink-0" />
                      <span>Founded {org.year_founded}</span>
                    </span>
                  )}
                  {org.website_url && (
                    <a
                      href={normalizeUrl(org.website_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-medium hover:underline break-all"
                    >
                      <Globe size={14} className="shrink-0" />
                      <span>{org.website_url}</span>
                      <ExternalLink size={12} className="shrink-0" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Key Metrics Strip */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {formattedAum && (
                <div className="px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-border/60 text-center min-w-[120px]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">AUM</p>
                  <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{formattedAum}</p>
                </div>
              )}
              <div className="px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-border/60 text-center min-w-[110px]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Criteria</p>
                <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{criteriaList.length}</p>
              </div>
              <div className="px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-border/60 text-center min-w-[100px]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Team</p>
                <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{teamMembers.length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Organization Description */}
            <div className="glass rounded-3xl p-7 space-y-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <FileText size={15} className="text-indigo-500" />
                Organization Description
              </h2>
              {org.organization_summary ? (
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
                  {org.organization_summary}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  No organization description has been provided yet.
                </p>
              )}

              {org.overview_document_url && (
                <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                      <FileText size={20} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {org.overview_file_name || 'Firm Overview Document'}
                      </p>
                      <p className="text-xs text-muted-foreground">Firm Overview PDF</p>
                    </div>
                  </div>
                  <a
                    href={org.overview_document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors shrink-0"
                  >
                    <ExternalLink size={14} />
                    View PDF
                  </a>
                </div>
              )}
            </div>

            {/* Active Investment Criteria */}
            <div className="glass rounded-3xl p-7">
              <div className="flex items-center justify-between gap-2 mb-5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Target size={15} className="text-indigo-500" />
                  Active Investment Criteria
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-muted-foreground">
                  {criteriaList.length} {criteriaList.length === 1 ? 'mandate' : 'mandates'}
                </span>
              </div>

              {criteriaList.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-border/50">
                  <Target size={28} className="mx-auto text-muted-foreground/60 mb-2" />
                  <p className="text-sm font-medium text-muted-foreground">
                    No active investment criteria shared for this buyer.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {criteriaList.map((criteria) => {
                    const evRange = formatRange(
                      criteria.search_enterprise_value_min,
                      criteria.search_enterprise_value_max
                    );
                    const eqRange = formatRange(
                      criteria.search_equity_value_min,
                      criteria.search_equity_value_max
                    );
                    const finItems = Array.isArray(criteria.financial_criteria)
                      ? criteria.financial_criteria
                          .map((fc) => ({
                            metric: fc.metric,
                            range: formatRange(fc.min, fc.max, isPercentMetric(fc.metric)),
                          }))
                          .filter((fc) => fc.metric && fc.range)
                      : [];
                    const txTypes = Array.isArray(criteria.pref_transaction_type)
                      ? criteria.pref_transaction_type.filter(Boolean)
                      : [];
                    const rawNaics = Array.isArray(criteria.naics_codes) ? criteria.naics_codes : [];
                    const resolvedNaics = rawNaics.length > 0
                      ? compressNaicsCodes(rawNaics.map((c) => resolveTo2022NaicsCode(c)))
                      : [];

                    return (
                      <button
                        key={criteria.id}
                        type="button"
                        onClick={() => setSelectedCriteria(criteria)}
                        className="group w-full text-left p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-border/60 hover:border-indigo-500/40 hover:bg-slate-50 dark:hover:bg-slate-900/80 transition-all cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-2.5 flex-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h3 className="text-base font-bold text-foreground group-hover:text-indigo-500 dark:group-hover:text-indigo-400 transition-colors">
                                {criteria.investment_criteria_name || 'Investment Mandate'}
                              </h3>
                              {criteria.overview_document_url && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                                  <FileText size={11} />
                                  Mandate PDF
                                </span>
                              )}
                            </div>

                            {(evRange || eqRange || finItems.length > 0) && (
                              <div className="flex flex-wrap gap-1.5">
                                {evRange && (
                                  <span className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-border/60 font-semibold text-foreground">
                                    EV: {evRange}
                                  </span>
                                )}
                                {eqRange && (
                                  <span className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-border/60 font-semibold text-foreground">
                                    Equity: {eqRange}
                                  </span>
                                )}
                                {finItems.slice(0, 3).map((fc, idx) => (
                                  <span
                                    key={idx}
                                    className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-border/60 font-semibold text-foreground"
                                  >
                                    {fc.metric}: {fc.range}
                                  </span>
                                ))}
                                {finItems.length > 3 && (
                                  <span className="text-xs text-muted-foreground self-center ml-1">
                                    +{finItems.length - 3} more
                                  </span>
                                )}
                              </div>
                            )}

                            {(resolvedNaics.length > 0 || txTypes.length > 0) && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                {resolvedNaics.length > 0 && (
                                  <span className="inline-flex items-center gap-1.5">
                                    <Briefcase size={12} className="text-indigo-500 shrink-0" />
                                    {resolvedNaics.length} target {resolvedNaics.length === 1 ? 'industry' : 'industries'}
                                  </span>
                                )}
                                {txTypes.length > 0 && (
                                  <span className="inline-flex items-center gap-1.5">
                                    <CheckCircle2 size={12} className="text-indigo-500 shrink-0" />
                                    {txTypes.slice(0, 2).join(', ')}
                                    {txTypes.length > 2 && ` +${txTypes.length - 2}`}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5">
                            <span className="hidden sm:inline">View Details</span>
                            <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Firm Snapshot */}
            <div className="glass rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <MapIcon size={13} className="text-indigo-500" />
                Firm Details
              </h3>
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">Buyer Type</span>
                  <span className="text-xs font-semibold text-foreground text-right">
                    {org.buyer_type || '--'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">AUM</span>
                  <span className="text-xs font-semibold text-foreground text-right">
                    {formattedAum || '--'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">Year Founded</span>
                  <span className="text-xs font-semibold text-foreground text-right">
                    {org.year_founded || '--'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">Headquarters</span>
                  <span className="text-xs font-semibold text-foreground text-right">
                    {org.headquarters || '--'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40 last:border-0">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">Website</span>
                  {org.website_url ? (
                    <a
                      href={normalizeUrl(org.website_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all text-right"
                    >
                      <span>{org.website_url}</span>
                      <ExternalLink size={11} className="shrink-0" />
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">--</span>
                  )}
                </div>

                {otherLocations.length > 0 && (
                  <div className="pt-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Other Offices / Locations
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {otherLocations.map((loc, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-foreground border border-slate-200 dark:border-slate-700 font-medium"
                        >
                          {loc}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Funds Under Management */}
            {funds.length > 0 && (
              <div className="glass rounded-2xl p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2 mb-4">
                  <TrendingUp size={13} className="text-indigo-500" />
                  Funds Under Management
                </h3>
                <div className="space-y-2.5">
                  {funds.map((fund, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/80"
                    >
                      <span className="text-xs font-semibold text-foreground truncate">
                        {fund.name || `Fund ${idx + 1}`}
                      </span>
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">
                        {formatCurrency(fund.size) || '--'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Team Members */}
            <div className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Users size={13} className="text-indigo-500" />
                  Team Members
                </h3>
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {teamMembers.length}
                </span>
              </div>

              {teamMembers.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No team members listed.</p>
              ) : (
                <div className="space-y-2.5">
                  {teamMembers.map((member) => {
                    const displayName =
                      member.name ||
                      [member.first_name, member.last_name].filter(Boolean).join(' ') ||
                      member.email ||
                      'Team Member';

                    return (
                      <div
                        key={member.id}
                        className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/80"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-foreground">{displayName}</span>
                          {member.title && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                              {member.title}
                            </span>
                          )}
                        </div>
                        {member.email && (
                          <a
                            href={`mailto:${member.email}`}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-indigo-500 hover:underline break-all mt-1"
                          >
                            <Mail size={11} className="shrink-0" />
                            <span>{member.email}</span>
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {selectedCriteria && createPortal((() => {
        const evRange = formatRange(
          selectedCriteria.search_enterprise_value_min,
          selectedCriteria.search_enterprise_value_max
        );
        const eqRange = formatRange(
          selectedCriteria.search_equity_value_min,
          selectedCriteria.search_equity_value_max
        );
        const finItems = Array.isArray(selectedCriteria.financial_criteria)
          ? selectedCriteria.financial_criteria
              .map((fc) => ({
                metric: fc.metric,
                range: formatRange(fc.min, fc.max, isPercentMetric(fc.metric)),
              }))
              .filter((fc) => fc.metric && fc.range)
          : [];
        const rawLocs = Array.isArray(selectedCriteria.locations) ? selectedCriteria.locations : [];
        const locSet = new Set(rawLocs);
        const allTreeKeys = new Set(
          geoTree.flatMap((continent) =>
            continent.countries.flatMap((c) => c.states.map((s) => `${c.code}:${s}`))
          )
        );
        const unmatchedLocs = cleanLocations(rawLocs.filter((loc) => !allTreeKeys.has(loc)));

        const txTypes = Array.isArray(selectedCriteria.pref_transaction_type)
          ? selectedCriteria.pref_transaction_type.filter(Boolean)
          : [];
        const rawNaics = Array.isArray(selectedCriteria.naics_codes) ? selectedCriteria.naics_codes : [];
        const resolvedNaics = rawNaics.length > 0
          ? compressNaicsCodes(rawNaics.map((c) => resolveTo2022NaicsCode(c)))
          : [];

        const categorizedKw = selectedCriteria.categorized_keywords;
        const hasCategorizedKeywords =
          categorizedKw &&
          typeof categorizedKw === 'object' &&
          Object.values(categorizedKw).some((arr) => Array.isArray(arr) && arr.length > 0);
        const flatKeywords = extractFlatKeywords(selectedCriteria);

        const ownershipReqs = [
          selectedCriteria.require_founder_owned && 'Founder-Owned',
          selectedCriteria.require_family_owned && 'Family-Owned',
          selectedCriteria.require_female_owned && 'Female-Owned',
          selectedCriteria.require_minority_owned && 'Minority-Owned',
          selectedCriteria.require_operator_owned && 'Operator-Owned',
        ].filter(Boolean);

        const toggleContinentExpand = (name) => {
          setExpandedContinents((prev) => {
            const next = new Set(prev);
            if (next.has(name)) next.delete(name);
            else next.add(name);
            return next;
          });
        };

        const toggleCountryExpand = (code) => {
          setExpandedCountries((prev) => {
            const next = new Set(prev);
            if (next.has(code)) next.delete(code);
            else next.add(code);
            return next;
          });
        };

        return (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
            onClick={() => setSelectedCriteria(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1">
                    Investment Mandate Details
                  </p>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white break-words">
                    {selectedCriteria.investment_criteria_name || 'Investment Mandate'}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedCriteria.overview_document_url && (
                    <a
                      href={selectedCriteria.overview_document_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 text-xs font-semibold transition-colors"
                    >
                      <FileText size={13} />
                      <span>{selectedCriteria.overview_file_name || 'Mandate PDF'}</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedCriteria(null)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    aria-label="Close modal"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6">
                {(evRange || eqRange || finItems.length > 0) && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                      <DollarSign size={12} className="text-indigo-500" />
                      Financial &amp; Deal Size Targets
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {evRange && (
                        <span className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-foreground">
                          Enterprise Value: {evRange}
                        </span>
                      )}
                      {eqRange && (
                        <span className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-foreground">
                          Equity Value: {eqRange}
                        </span>
                      )}
                      {finItems.map((fc, idx) => (
                        <span
                          key={idx}
                          className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-foreground"
                        >
                          {fc.metric}: {fc.range}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(geoTree.length > 0 || unmatchedLocs.length > 0) && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                      <MapPin size={12} className="text-indigo-500" />
                      Target Geographies
                    </p>
                    {geoTree.length > 0 && (
                      <div className="geo-tree min-h-[220px] max-h-[420px] overflow-y-auto pr-2 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800/80 p-3">
                        {geoTree.map((continent, coIdx) => {
                          const isLastContinent = coIdx === geoTree.length - 1;
                          const allContinentKeys = continent.countries.flatMap((c) =>
                            c.states.map((s) => `${c.code}:${s}`)
                          );
                          const allContSelected =
                            allContinentKeys.length > 0 && allContinentKeys.every((k) => locSet.has(k));
                          const someContSelected =
                            allContinentKeys.some((k) => locSet.has(k)) && !allContSelected;
                          const isContExpanded = expandedContinents.has(continent.name);

                          return (
                            <div key={continent.name} className={`geo-branch ${isLastContinent ? 'geo-branch-last' : ''}`}>
                              <div className="geo-row group">
                                <button
                                  type="button"
                                  onClick={() => toggleContinentExpand(continent.name)}
                                  className={`geo-expand-btn ${isContExpanded ? 'expanded' : ''}`}
                                >
                                  {isContExpanded ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
                                </button>
                                <div
                                  className={`geo-check pointer-events-none ${allContSelected ? 'checked' : someContSelected ? 'partial' : ''}`}
                                >
                                  {allContSelected && <CheckCircle2 size={14} />}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleContinentExpand(continent.name)}
                                  className={`geo-label-semi text-left ${
                                    allContSelected || someContSelected
                                      ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                                      : 'opacity-70'
                                  }`}
                                >
                                  {continent.name}
                                </button>
                              </div>

                              {isContExpanded && (
                                <div className="geo-children">
                                  {continent.countries.map((country, cIdx) => {
                                    const isLastCountry = cIdx === continent.countries.length - 1;
                                    const ctryKeys = country.states.map((s) => `${country.code}:${s}`);
                                    const allCtrySelected =
                                      ctryKeys.length > 0 && ctryKeys.every((k) => locSet.has(k));
                                    const someCtrySelected =
                                      ctryKeys.some((k) => locSet.has(k)) && !allCtrySelected;
                                    const isCtryExpanded = expandedCountries.has(country.code);

                                    return (
                                      <div key={country.code} className={`geo-branch ${isLastCountry ? 'geo-branch-last' : ''}`}>
                                        <div className="geo-row group">
                                          <button
                                            type="button"
                                            onClick={() => toggleCountryExpand(country.code)}
                                            className={`geo-expand-btn ${isCtryExpanded ? 'expanded' : ''}`}
                                          >
                                            {isCtryExpanded ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
                                          </button>
                                          <div
                                            className={`geo-check-sm pointer-events-none ${allCtrySelected ? 'checked' : someCtrySelected ? 'partial' : ''}`}
                                          >
                                            {allCtrySelected && <CheckCircle2 size={12} />}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => toggleCountryExpand(country.code)}
                                            className={`geo-label-state text-left ${
                                              allCtrySelected || someCtrySelected
                                                ? 'selected font-semibold'
                                                : 'opacity-70'
                                            }`}
                                          >
                                            {country.name}
                                          </button>
                                        </div>

                                        {isCtryExpanded && (
                                          <div className="geo-children">
                                            {country.states.map((stateName, sIdx) => {
                                              const isLastState = sIdx === country.states.length - 1;
                                              const stateKey = `${country.code}:${stateName}`;
                                              const isStateSelected = locSet.has(stateKey);
                                              return (
                                                <div
                                                  key={stateKey}
                                                  className={`geo-branch ${isLastState ? 'geo-branch-last' : ''}`}
                                                >
                                                  <div className="geo-row">
                                                    <div className="geo-expand-spacer" />
                                                    <div
                                                      className={`geo-check-sm pointer-events-none ${isStateSelected ? 'checked' : ''}`}
                                                    >
                                                      {isStateSelected && <CheckCircle2 size={10} />}
                                                    </div>
                                                    <span
                                                      className={`geo-label-state ${
                                                        isStateSelected ? 'selected font-semibold' : 'opacity-65'
                                                      }`}
                                                    >
                                                      {stateName}
                                                    </span>
                                                  </div>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {unmatchedLocs.length > 0 && (
                      <div className={`flex flex-wrap gap-1.5 ${geoTree.length > 0 ? 'mt-2.5' : ''}`}>
                        {unmatchedLocs.map((loc, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-foreground border border-slate-200 dark:border-slate-700 font-medium"
                          >
                            {loc}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {resolvedNaics.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                      <Briefcase size={12} className="text-indigo-500" />
                      Target Industries (NAICS)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {resolvedNaics.map((code, idx) => {
                        const name = naicsMap ? getNaicsName(code, naicsMap) : null;
                        return (
                          <span
                            key={idx}
                            className="text-[11px] px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-medium"
                          >
                            {code}
                            {name ? ` — ${name}` : ''}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(txTypes.length > 0 || ownershipReqs.length > 0) && (
                  <div className="flex flex-wrap gap-6">
                    {txTypes.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                          <CheckCircle2 size={12} className="text-indigo-500" />
                          Transaction Types
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {txTypes.map((tt, idx) => (
                            <span
                              key={idx}
                              className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-foreground border border-slate-200 dark:border-slate-700 font-medium"
                            >
                              {tt}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {ownershipReqs.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5">
                          Ownership Focus
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {ownershipReqs.map((reqLabel, idx) => (
                            <span
                              key={idx}
                              className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-medium"
                            >
                              {reqLabel}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(hasCategorizedKeywords || flatKeywords.length > 0) && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                      <Tag size={12} className="text-indigo-500" />
                      {hasCategorizedKeywords ? 'Keywords by Category' : 'Focus Keywords'}
                    </p>

                    {hasCategorizedKeywords ? (() => {
                      const renderKeywordGroup = (group) => {
                        const populatedItems = group.items.filter(
                          (cat) => (categorizedKw[cat.id] || []).length > 0
                        );
                        if (populatedItems.length === 0) return null;
                        return (
                          <div key={group.title}>
                            <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 mb-2.5 px-0.5">
                              {group.title}
                            </h4>
                            <div className={`grid ${group.colsClass} gap-3`}>
                              {populatedItems.map((cat) => {
                                const tags = categorizedKw[cat.id] || [];
                                return (
                                  <div
                                    key={cat.id}
                                    className="bg-slate-50/70 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-800/80 flex flex-col justify-start"
                                  >
                                    <p className="text-[10px] uppercase tracking-wider font-extrabold text-muted-foreground mb-2">
                                      {cat.label}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {tags.map((kw, i) => (
                                        <span
                                          key={i}
                                          className="text-[11px] px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-foreground font-medium"
                                        >
                                          {kw}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      };

                      const row1 = renderKeywordGroup(KEYWORD_GROUPS[0]);
                      const row2Groups = KEYWORD_GROUPS.slice(1).map(renderKeywordGroup).filter(Boolean);

                      return (
                        <div className="space-y-5">
                          {row1}
                          {row2Groups.length > 0 && (
                            <div className={`grid grid-cols-1 ${row2Groups.length > 1 ? 'md:grid-cols-2' : ''} gap-4`}>
                              {row2Groups}
                            </div>
                          )}
                        </div>
                      );
                    })() : (
                      <div className="flex flex-wrap gap-1.5">
                        {flatKeywords.map((kw, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-foreground font-medium"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })(), document.body)}
    </div>
  );
}
