import { useState, useEffect } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { organizationService } from '../services/organizationService';
import {
  ArrowLeft,
  Loader2,
  Building2,
  Globe,
  ExternalLink,
  MapPin,
  Map as MapIcon,
  Users,
  Briefcase,
  FileText,
  Mail,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';

const formatCurrency = (val) => {
  if (val == null || val === '' || isNaN(Number(val))) return null;
  const n = Number(val);
  if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + n.toLocaleString('en-US');
};

const formatPercent = (val) => {
  if (val == null || val === '' || isNaN(Number(val))) return null;
  return (Number(val) * 100).toFixed(1) + '%';
};

const normalizeUrl = (url) => {
  if (!url) return '';
  return url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
};

const cleanLocations = (locs) => {
  if (!Array.isArray(locs)) return [];
  return locs.map((l) => (typeof l === 'string' ? l.split(':').pop().trim() : '')).filter(Boolean);
};

export default function SellerOrganizationOverview() {
  const { orgId } = useParams();
  const location = useLocation();
  const backTo = location.state?.from || '/dashboard/buyer';
  const backLabel = location.state?.backLabel || 'Back to Buyer Dashboard';

  const [data, setData] = useState({ organization: null, teamMembers: [], activeListings: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!orgId) return;
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await organizationService.getSellerPublicProfile(orgId);
        if (!active) return;
        if (!result.organization) {
          setError('This organization profile could not be found or is unavailable.');
        } else {
          setData(result);
        }
      } catch (err) {
        console.error('Failed to load seller organization profile:', err);
        if (active) setError(err.message || 'Failed to load organization profile.');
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
        <Loader2 className="animate-spin text-accent" size={40} />
        <p className="text-muted-foreground font-medium">Loading organization profile...</p>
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

  const { organization: org, teamMembers, activeListings } = data;
  const otherLocations = Array.isArray(org.other_locations) ? org.other_locations.filter(Boolean) : [];

  return (
    <div className="min-h-screen p-6 animate-fade-in relative">
      {/* Background glows */}
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-accent/5 blur-[150px] rounded-full" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[30%] h-[30%] bg-emerald-500/5 blur-[120px] rounded-full" />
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
              <div className="w-14 h-14 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent shrink-0">
                <Building2 size={28} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap mb-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-accent/10 text-accent border border-accent/20">
                    Seller / Advisor
                  </span>
                </div>
                <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground tracking-tight break-words">
                  {org.organization_name}
                </h1>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-sm text-muted-foreground">
                  {org.headquarters && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={14} className="text-accent shrink-0" />
                      <span>{org.headquarters}</span>
                    </span>
                  )}
                  {org.website_url && (
                    <a
                      href={normalizeUrl(org.website_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-accent font-medium hover:underline break-all"
                    >
                      <Globe size={14} className="shrink-0" />
                      <span>{org.website_url}</span>
                      <ExternalLink size={12} className="shrink-0" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Counts */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-border/60 text-center min-w-[110px]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Active Deals</p>
                <p className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">{activeListings.length}</p>
              </div>
              <div className="px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-border/60 text-center min-w-[110px]">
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
            {/* Organization Summary */}
            <div className="glass rounded-3xl p-7">
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2 mb-4">
                <FileText size={15} className="text-accent" />
                Organization Overview
              </h2>
              {org.organization_summary ? (
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
                  {org.organization_summary}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  No organization summary has been provided yet.
                </p>
              )}
            </div>

            {/* Active Anonymized Listings */}
            <div className="glass rounded-3xl p-7">
              <div className="flex items-center justify-between gap-2 mb-5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Briefcase size={15} className="text-accent" />
                  Active Listings
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-muted-foreground">
                  {activeListings.length} {activeListings.length === 1 ? 'listing' : 'listings'}
                </span>
              </div>

              {activeListings.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-border/50">
                  <Briefcase size={28} className="mx-auto text-muted-foreground/60 mb-2" />
                  <p className="text-sm font-medium text-muted-foreground">
                    No active listings currently available from this organization.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {activeListings.map((listing) => {
                    const rev = formatCurrency(listing.search_revenue);
                    const ebitda = formatCurrency(listing.search_ebitda);
                    const margin = formatPercent(listing.search_ebitda_margin);
                    const locs = cleanLocations(listing.locations);

                    return (
                      <Link
                        key={listing.id}
                        to={`/dashboard/buyer/listing/${listing.id}`}
                        state={{
                          from: `/dashboard/buyer/organizations/${org.id}`,
                          backLabel: `Back to ${org.organization_name}`,
                        }}
                        className="group block p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-border/60 hover:border-accent/40 hover:bg-slate-50 dark:hover:bg-slate-900/80 transition-all"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-2 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-base font-bold text-foreground group-hover:text-accent transition-colors">
                                {listing.seller_anon_name || 'Confidential Listing'}
                              </h3>
                              {Array.isArray(listing.pref_transaction_type) &&
                                listing.pref_transaction_type.slice(0, 2).map((tt, idx) => (
                                  <span
                                    key={idx}
                                    className="text-[11px] px-2 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/20 font-medium"
                                  >
                                    {tt}
                                  </span>
                                ))}
                            </div>

                            {listing.summary && (
                              <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                                {listing.summary}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {rev && (
                                <span className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-border/60 font-semibold text-foreground">
                                  Rev: {rev}
                                </span>
                              )}
                              {ebitda && (
                                <span className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-border/60 font-semibold text-foreground">
                                  EBITDA: {ebitda}
                                </span>
                              )}
                              {margin && (
                                <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 font-semibold text-emerald-600 dark:text-emerald-400">
                                  Margin: {margin}
                                </span>
                              )}
                              {locs.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground ml-1">
                                  <MapPin size={12} className="shrink-0" />
                                  {locs.slice(0, 2).join(', ')}
                                  {locs.length > 2 && ` +${locs.length - 2}`}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="w-8 h-8 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0 group-hover:bg-accent group-hover:text-white transition-colors mt-0.5">
                            <ArrowRight size={15} />
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Firm Details */}
            <div className="glass rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <MapIcon size={13} className="text-accent" />
                Firm Details
              </h3>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">Headquarters</span>
                  <span className="text-xs font-semibold text-foreground text-right">
                    {org.headquarters || '--'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                  <span className="text-xs text-muted-foreground font-medium shrink-0">Website</span>
                  {org.website_url ? (
                    <a
                      href={normalizeUrl(org.website_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline break-all text-right"
                    >
                      <span>{org.website_url}</span>
                      <ExternalLink size={11} className="shrink-0" />
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">--</span>
                  )}
                </div>
                {otherLocations.length > 0 && (
                  <div className="pt-1">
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

            {/* Team Members */}
            <div className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Users size={13} className="text-accent" />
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
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent/10 text-accent border border-accent/20">
                              {member.title}
                            </span>
                          )}
                        </div>
                        {member.email && (
                          <a
                            href={`mailto:${member.email}`}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-accent hover:underline break-all mt-1"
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
    </div>
  );
}
