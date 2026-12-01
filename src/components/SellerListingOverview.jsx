import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { sellerListingService } from '../services/sellerListingService';
import { organizationService } from '../services/organizationService';
import { supabase } from '../lib/supabase';
import BuyerListingDetail from './BuyerListingDetail';
import SellerNdaPipeline from './SellerNdaPipeline';
import { ArrowLeft, Loader2, Edit3, EyeOff, Eye, XCircle, Trash2, Users, FileText, CheckCircle2, Download, AlertCircle, Archive, Handshake, Lock, UserPlus, X, Search, GripVertical, FileSignature } from 'lucide-react';

export default function SellerListingOverview({ orgId, isCorporate }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // overview, buyers, preview
  const [downloadingFile, setDownloadingFile] = useState(null); // 'teaser' or 'cim' or null
  const [viewingFile, setViewingFile] = useState(null); // 'teaser' or 'cim' or null
  const [downloadError, setDownloadError] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [orgUsers, setOrgUsers] = useState([]);
  const [teamUpdating, setTeamUpdating] = useState(false);
  const [teamError, setTeamError] = useState(null);
  const [addingRole, setAddingRole] = useState(null); // 'primary' | 'member' | null
  const [teamSearch, setTeamSearch] = useState('');
  const [draggedTeamItem, setDraggedTeamItem] = useState(null); // { role, index } | null
  const [dragOverTeamItem, setDragOverTeamItem] = useState(null); // { role, index } | null
  const teamDropdownRef = useRef(null);

  useEffect(() => {
    if (!addingRole) {
      setTeamSearch('');
      return;
    }
    const handleClickOutside = (e) => {
      if (teamDropdownRef.current && !teamDropdownRef.current.contains(e.target)) {
        setAddingRole(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [addingRole]);

  const handleView = async (type, path) => {
    if (!path) return;
    setViewingFile(type);
    setDownloadError(null);
    try {
      const signedUrl = await sellerListingService.getSignedUrl(path);
      window.open(signedUrl, '_blank');
    } catch (err) {
      console.error(`Error viewing ${type}:`, err);
      setDownloadError(`Failed to generate view link for ${type}.`);
    } finally {
      setViewingFile(null);
    }
  };

  const handleDownload = async (type, path) => {
    if (!path) return;
    setDownloadingFile(type);
    setDownloadError(null);
    try {
      const signedUrl = await sellerListingService.getSignedUrl(path);

      // Fetch the file as a blob to trigger a direct local browser download
      const response = await fetch(signedUrl);
      if (!response.ok) throw new Error('Network response was not ok');
      const blob = await response.blob();

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = listing[`${type}_file_name`] || `${type}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error(`Error downloading ${type}:`, err);
      setDownloadError(`Failed to download ${type}.`);
    } finally {
      setDownloadingFile(null);
    }
  };

  const handleStatusChange = async (newStatus, confirmMessage) => {
    setStatusError(null);
    if (
      newStatus === 'Active' &&
      listing?.nda_approval_required === false &&
      !listing?.nda_template_id &&
      !listing?.custom_nda_path
    ) {
      setStatusError(
        'Instant NDA is enabled, so you must attach an organization NDA template or custom NDA PDF (via Edit Listing) before publishing or activating this listing.'
      );
      return;
    }

    if (confirmMessage && !window.confirm(confirmMessage)) {
      return;
    }

    setStatusUpdating(true);
    try {
      const updated = await sellerListingService.updateListingStatus(id, newStatus);
      setListing(prev => ({ ...prev, ...updated }));
    } catch (err) {
      console.error(`Error updating listing status to ${newStatus}:`, err);
      setStatusError(err.message || `Failed to update listing status to ${newStatus}.`);
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleDeleteListing = async () => {
    if (!window.confirm("Are you sure you want to withdraw this listing? You will still be able to access it under the 'Withdrawn' tab on your listings page.")) {
      return;
    }

    setLoading(true);
    try {
      await sellerListingService.deleteListing(id);
      navigate('/dashboard/seller/listings');
    } catch (err) {
      console.error("Error withdrawing listing:", err);
      setError(err.message || 'Failed to withdraw listing.');
      setLoading(false);
    }
  };

  const handleAssignTeamUser = async (role, selectedUserId) => {
    if (!selectedUserId || !listing) return;
    const field = role === 'primary' ? 'primary_contact_ids' : 'team_member_ids';
    const currentIds = Array.isArray(listing[field]) ? listing[field] : [];
    if (currentIds.includes(selectedUserId)) {
      setAddingRole(null);
      return;
    }

    const updatedIds = [...currentIds, selectedUserId];
    setTeamUpdating(true);
    setTeamError(null);
    try {
      const updated = await sellerListingService.updateListing(listing.id, { [field]: updatedIds });
      setListing(prev => ({ ...prev, ...updated }));
      setAddingRole(null);
    } catch (err) {
      console.error(`Error assigning user to ${field}:`, err);
      setTeamError(err.message || 'Failed to update deal team.');
    } finally {
      setTeamUpdating(false);
    }
  };

  const handleRemoveTeamUser = async (role, userIdToRemove) => {
    if (!listing) return;
    const field = role === 'primary' ? 'primary_contact_ids' : 'team_member_ids';
    const currentIds = Array.isArray(listing[field]) ? listing[field] : [];
    const updatedIds = currentIds.filter(uid => uid !== userIdToRemove);

    setTeamUpdating(true);
    setTeamError(null);
    try {
      const updated = await sellerListingService.updateListing(listing.id, { [field]: updatedIds });
      setListing(prev => ({ ...prev, ...updated }));
    } catch (err) {
      console.error(`Error removing user from ${field}:`, err);
      setTeamError(err.message || 'Failed to update deal team.');
    } finally {
      setTeamUpdating(false);
    }
  };

  const handleReorderTeamUser = async (role, fromIndex, toIndex) => {
    if (!listing || fromIndex === toIndex || fromIndex == null || toIndex == null) return;
    const field = role === 'primary' ? 'primary_contact_ids' : 'team_member_ids';
    const currentIds = Array.isArray(listing[field]) ? [...listing[field]] : [];
    if (fromIndex < 0 || fromIndex >= currentIds.length || toIndex < 0 || toIndex >= currentIds.length) return;

    const [moved] = currentIds.splice(fromIndex, 1);
    currentIds.splice(toIndex, 0, moved);

    // Optimistic update so UI doesn't snap back while saving
    const previousIds = listing[field];
    setListing(prev => ({ ...prev, [field]: currentIds }));
    setTeamUpdating(true);
    setTeamError(null);
    try {
      const updated = await sellerListingService.updateListing(listing.id, { [field]: currentIds });
      setListing(prev => ({ ...prev, ...updated }));
    } catch (err) {
      console.error(`Error reordering ${field}:`, err);
      setListing(prev => ({ ...prev, [field]: previousIds }));
      setTeamError(err.message || 'Failed to reorder deal team.');
    } finally {
      setTeamUpdating(false);
    }
  };

  useEffect(() => {
    const fetchListing = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          navigate('/');
          return;
        }

        const data = await sellerListingService.getListingById(id, orgId, isCorporate);
        setListing(data);

        if (data?.organization_id) {
          try {
            const users = await organizationService.getOrganizationUsers(data.organization_id);
            setOrgUsers(users || []);
          } catch (userErr) {
            console.error("Error fetching organization users:", userErr);
          }
        }
      } catch (err) {
        console.error("Error fetching listing:", err);
        setError(err.message || 'Failed to load listing details.');
      } finally {
        setLoading(false);
      }
    };

    if (id && orgId) {
      fetchListing();
    }
  }, [id, navigate, orgId, isCorporate]);

  const formatCurrency = (val) => {
    if (!val && val !== 0) return '--';
    return '$' + Number(val).toLocaleString('en-US');
  };

  const getLatestFinancial = (history, field) => {
    if (!history) return '--';
    if (history['LTM'] && history['LTM'][field] !== null && history['LTM'][field] !== '') return formatCurrency(history['LTM'][field]);
    if (history['FY0'] && history['FY0'][field] !== null && history['FY0'][field] !== '') return formatCurrency(history['FY0'][field]);
    if (history['FY-1'] && history['FY-1'][field] !== null && history['FY-1'][field] !== '') return formatCurrency(history['FY-1'][field]);
    if (history['FY-2'] && history['FY-2'][field] !== null && history['FY-2'][field] !== '') return formatCurrency(history['FY-2'][field]);
    return '--';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="animate-spin text-indigo-500" size={32} />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="min-h-screen p-6 animate-fade-in">
        <div className="max-w-6xl mx-auto py-12">
          <Link to="/dashboard/seller/listings" className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-8">
            <ArrowLeft size={16} /> Back to Listings
          </Link>
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 text-sm">
            {error || 'Listing not found.'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 animate-fade-in relative">
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-500/10 blur-[120px] rounded-full" />
      </div>

      <div className="max-w-7xl mx-auto py-12">
        <div className="flex items-center justify-between mb-8">
          <Link to="/dashboard/seller/listings" className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
            <ArrowLeft size={16} /> Back to Listings
          </Link>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{listing.seller_name || listing.seller_anon_name || "Unnamed Listing"}</h1>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-4 mb-8 border-b border-slate-200 dark:border-slate-700/50 pb-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-6 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap cursor-pointer ${activeTab === 'overview'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
          >
            Listing Overview
          </button>
          <button
            onClick={() => setActiveTab('buyers')}
            className={`px-6 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap cursor-pointer ${activeTab === 'buyers'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
          >
            Buyers
          </button>
          <button
            onClick={() => setActiveTab('ndas')}
            className={`inline-flex items-center gap-2 px-6 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap cursor-pointer ${activeTab === 'ndas'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
          >
            <FileSignature size={15} />
            NDAs &amp; Access
          </button>
          <button
            onClick={() => setActiveTab('preview')}
            className={`px-6 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap cursor-pointer ${activeTab === 'preview'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
          >
            View Like a Buyer
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

            {/* Left Column */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* Company Information */}
              <div className="p-6 rounded-2xl border border-slate-200/60 dark:border-slate-700/40">
                <h3 className="text-xl font-bold mb-4 text-indigo-400 dark:text-white">Company Information</h3>
                <div className="space-y-4">
                  <div>
                    <span className="text-sm text-slate-500 dark:text-slate-400 block mb-1">Anonymous Title</span>
                    <span className="text-slate-900 dark:text-slate-200 font-medium">{listing.seller_anon_name || '--'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-sm text-slate-500 dark:text-slate-400 block mb-1">Year Founded</span>
                      <span className="text-slate-900 dark:text-slate-200 font-medium">{listing.year_founded || '--'}</span>
                    </div>
                    <div>
                      <span className="text-sm text-slate-500 dark:text-slate-400 block mb-1">Headquarters</span>
                      <span className="text-slate-900 dark:text-slate-200 font-medium">
                        {Array.isArray(listing.locations) && listing.locations.length > 0
                          ? listing.locations.map(l => l.split(':').pop()).filter(Boolean).join(', ') || '--'
                          : '--'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-700/50">
                    <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">Latest Financials</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">Revenue</span>
                        <span className="text-sm text-indigo-400 dark:text-white font-medium">{getLatestFinancial(listing.financial_history, 'revenue')}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">EBITDA</span>
                        <span className="text-sm text-indigo-400 dark:text-white font-medium">{getLatestFinancial(listing.financial_history, 'ebitda')}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">Gross Profit</span>
                        <span className="text-sm text-indigo-400 dark:text-white font-medium">{getLatestFinancial(listing.financial_history, 'gross_profit')}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">Net Income</span>
                        <span className="text-sm text-indigo-400 dark:text-white font-medium">{getLatestFinancial(listing.financial_history, 'net_income')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Business Summary */}
              <div className="p-6 rounded-2xl border border-slate-200/60 dark:border-slate-700/40">
                <h3 className="text-xl font-bold mb-3 text-indigo-400 dark:text-white">Business Summary</h3>
                {listing.summary ? (
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {listing.summary}
                  </p>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400 italic">
                    No anonymous business summary added yet. Edit the listing to add one.
                  </p>
                )}
              </div>

              {/* Buyer Information (Mock) */}
              <div className="p-6 rounded-2xl border border-slate-200/60 dark:border-slate-700/40">
                <h3 className="text-xl font-bold mb-4 text-indigo-400 dark:text-white">Buyer Information</h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-500 dark:text-slate-400"># Ideal Matches</span>
                    <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">0</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-500 dark:text-slate-400"># NDAs Requested</span>
                    <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400">0</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-500 dark:text-slate-400"># NDAs Requested but Not Sent</span>
                    <span className="text-lg font-bold text-orange-600 dark:text-orange-400">0</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-slate-500 dark:text-slate-400"># NDAs Sent</span>
                    <span className="text-lg font-bold text-blue-600 dark:text-blue-400">0</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Middle Column */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* Files */}
              <div className="p-6 rounded-2xl border border-slate-200/60 dark:border-slate-700/40">
                <h3 className="text-xl font-bold mb-6 text-indigo-400 dark:text-white flex items-center gap-2">
                  <FileText className="text-indigo-600 dark:text-indigo-400" size={20} /> Files
                </h3>
                {downloadError && (
                  <div className="p-3 mb-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                    <AlertCircle size={14} className="flex-shrink-0" />
                    <span>{downloadError}</span>
                  </div>
                )}
                <div className="space-y-6">
                  {/* Teaser */}
                  <div>
                    <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Teaser</h4>
                    {listing.teaser_file_name ? (
                      <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700/40 hover:border-slate-300 dark:hover:border-slate-600/40 transition-colors flex items-center justify-between gap-3 group">
                        <div className="flex items-center gap-2.5 overflow-hidden">
                          <FileText className="text-amber-500 dark:text-amber-400 flex-shrink-0" size={18} />
                          <span className="text-sm text-slate-900 dark:text-slate-200 font-medium truncate" title={listing.teaser_file_name}>
                            {listing.teaser_file_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleView('teaser', listing.teaser_url)}
                            disabled={viewingFile !== null || downloadingFile !== null}
                            className="flex-shrink-0 flex items-center justify-center p-2 rounded-lg bg-slate-200/50 dark:bg-slate-700/40 hover:bg-slate-200 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            title="View Teaser"
                          >
                            {viewingFile === 'teaser' ? (
                              <Loader2 className="animate-spin" size={16} />
                            ) : (
                              <Eye size={16} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('teaser', listing.teaser_url)}
                            disabled={viewingFile !== null || downloadingFile !== null}
                            className="flex-shrink-0 flex items-center justify-center p-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            title="Download Teaser"
                          >
                            {downloadingFile === 'teaser' ? (
                              <Loader2 className="animate-spin" size={16} />
                            ) : (
                              <Download size={16} />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 italic bg-slate-50 dark:bg-slate-800/30 p-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800/60">
                        Teaser has not been uploaded
                      </p>
                    )}
                  </div>

                  {/* CIM */}
                  <div>
                    <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">CIM</h4>
                    {listing.cim_file_name ? (
                      <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700/40 hover:border-slate-300 dark:hover:border-slate-600/40 transition-colors flex items-center justify-between gap-3 group">
                        <div className="flex items-center gap-2.5 overflow-hidden">
                          <FileText className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" size={18} />
                          <span className="text-sm text-slate-900 dark:text-slate-200 font-medium truncate" title={listing.cim_file_name}>
                            {listing.cim_file_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleView('cim', listing.cim_url)}
                            disabled={viewingFile !== null || downloadingFile !== null}
                            className="flex-shrink-0 flex items-center justify-center p-2 rounded-lg bg-slate-200/50 dark:bg-slate-700/40 hover:bg-slate-200 dark:hover:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            title="View CIM"
                          >
                            {viewingFile === 'cim' ? (
                              <Loader2 className="animate-spin" size={16} />
                            ) : (
                              <Eye size={16} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('cim', listing.cim_url)}
                            disabled={viewingFile !== null || downloadingFile !== null}
                            className="flex-shrink-0 flex-shrink-0 flex items-center justify-center p-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            title="Download CIM"
                          >
                            {downloadingFile === 'cim' ? (
                              <Loader2 className="animate-spin" size={16} />
                            ) : (
                              <Download size={16} />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 italic bg-slate-50 dark:bg-slate-800/30 p-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800/60">
                        CIM has not been uploaded
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl border border-slate-200/60 dark:border-slate-700/40">
                <h3 className="text-xl font-bold mb-6 text-indigo-400 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={20} /> Listing Status
                </h3>
                <div className="space-y-5">
                  <div>
                    <span className="text-sm text-slate-500 dark:text-slate-400 block mb-1">Current Status</span>
                    {(() => {
                      const statusStyles = {
                        Active: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400',
                        'Under Offer': 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20 text-indigo-700 dark:text-indigo-400',
                        Paused: 'bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/20 text-orange-700 dark:text-orange-400',
                        Draft: 'bg-slate-100 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
                        Closed: 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/20 text-blue-700 dark:text-blue-400',
                        Withdrawn: 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400',
                      };
                      const currentStatus = listing.status || 'Draft';
                      const badgeClass = statusStyles[currentStatus] || statusStyles.Draft;
                      return (
                        <span className={`inline-flex items-center px-3 py-1 rounded-full border text-sm font-medium ${badgeClass}`}>
                          {currentStatus === 'Paused'
                            ? 'Paused (Hidden from Buyers)'
                            : currentStatus === 'Under Offer'
                              ? 'Under Offer (Exclusivity)'
                              : currentStatus}
                        </span>
                      );
                    })()}
                  </div>
                  <div>
                    <span className="text-sm text-slate-500 dark:text-slate-400 block mb-1">Date Uploaded to DealScape</span>
                    <span className="text-slate-900 dark:text-slate-200 font-medium">
                      {new Date(listing.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm text-slate-500 dark:text-slate-400 block mb-1">Date Closed</span>
                    <span className="text-slate-500 italic">--</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {statusError && (
                <div className="flex items-start gap-2.5 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>{statusError}</span>
                </div>
              )}
              {/* Actions */}
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => navigate(`/onboarding/seller/edit/${listing.id}`)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-indigo-50 border border-indigo-200/40 dark:bg-indigo-950/30 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold transition-all hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer shadow-sm">
                  <Edit3 size={18} /> Edit Listing
                </button>
                {listing.status === 'Active' && (
                  <button
                    onClick={() => handleStatusChange(
                      'Under Offer',
                      'Mark this listing as Under Offer (Exclusivity)? It will stay in your Active & Offers tab but will be hidden from new buyer searches and matches.'
                    )}
                    disabled={statusUpdating}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-indigo-50 border border-indigo-200/40 dark:bg-indigo-950/30 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-semibold transition-all hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {statusUpdating ? <Loader2 size={18} className="animate-spin" /> : <Lock size={18} />} Mark Under Offer (Exclusivity)
                  </button>
                )}
                {(listing.status === 'Active' || listing.status === 'Under Offer') && (
                  <button
                    onClick={() => handleStatusChange(
                      'Paused',
                      'Pause this listing? It will be hidden from buyers and excluded from buyer search and matches until you make it active again.'
                    )}
                    disabled={statusUpdating}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-orange-50 border border-orange-200/40 dark:bg-orange-950/30 dark:border-orange-500/30 text-orange-700 dark:text-orange-300 font-semibold transition-all hover:bg-orange-100 dark:hover:bg-orange-900/40 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {statusUpdating ? <Loader2 size={18} className="animate-spin" /> : <EyeOff size={18} />} Pause Listing
                  </button>
                )}
                {(listing.status === 'Draft' || listing.status === 'Paused' || listing.status === 'Under Offer' || listing.status === 'Withdrawn' || listing.status === 'Closed') && (
                  <button
                    onClick={() => handleStatusChange(
                      'Active',
                      listing.status === 'Draft'
                        ? 'Publish this listing? It will become visible to matched buyers.'
                        : 'Make this listing active? It will become visible to buyers again.'
                    )}
                    disabled={statusUpdating}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-50 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold transition-all hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {statusUpdating ? <Loader2 size={18} className="animate-spin" /> : <Eye size={18} />} {listing.status === 'Draft' ? 'Publish Listing' : 'Make Active'}
                  </button>
                )}
                {(listing.status === 'Active' || listing.status === 'Under Offer' || listing.status === 'Paused') && (
                  <button
                    onClick={() => handleStatusChange(
                      'Closed',
                      'Mark this deal as Closed? It will be hidden from buyers and moved to your Closed tab.'
                    )}
                    disabled={statusUpdating}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-100 border border-close-deal dark:bg-blue-950/30 dark:border-blue-500/30 text-blue-800 dark:text-blue-300 font-semibold transition-all hover:bg-blue-200/70 dark:hover:bg-blue-900/40 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {statusUpdating ? <Loader2 size={18} className="animate-spin" /> : <Handshake size={18} />} Close Deal
                  </button>
                )}
                {listing.status !== 'Withdrawn' && (
                  <button
                    onClick={handleDeleteListing}
                    disabled={statusUpdating}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-red-50 border border-red-200/40 dark:bg-red-950/30 dark:border-red-500/30 text-red-700 dark:text-red-300 font-semibold transition-all hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    <Archive size={18} /> Withdraw Listing
                  </button>
                )}
              </div>

              {/* Deal Team */}
              <div className="p-6 rounded-2xl mt-2 border border-slate-200/60 dark:border-slate-700/40">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-indigo-400 dark:text-white flex items-center gap-2">
                    <Users className="text-indigo-600 dark:text-indigo-400" size={20} /> Deal Team
                  </h3>
                  {teamUpdating && <Loader2 className="animate-spin text-indigo-500" size={16} />}
                </div>

                {teamError && (
                  <div className="p-3 mb-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                    <AlertCircle size={14} className="flex-shrink-0" />
                    <span>{teamError}</span>
                  </div>
                )}

                <div className="space-y-6">
                  {[
                    {
                      role: 'primary',
                      heading: 'Primary Contacts *',
                      emptyText: 'No primary contact assigned',
                      addLabel: '+ Add',
                      ids: Array.isArray(listing.primary_contact_ids) ? listing.primary_contact_ids : []
                    },
                    {
                      role: 'member',
                      heading: 'Other Team Members',
                      emptyText: 'No other team members assigned',
                      addLabel: '+ Add',
                      ids: Array.isArray(listing.team_member_ids) ? listing.team_member_ids : []
                    }
                  ].map(({ role, heading, emptyText, addLabel, ids }) => {
                    const assignedUsers = ids
                      .map(uid => orgUsers.find(u => u.id === uid))
                      .filter(Boolean);
                    const availableUsers = orgUsers.filter(u => !ids.includes(u.id));
                    const isAdding = addingRole === role;

                    return (
                      <div key={role}>
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">{heading}</h4>
                          {!isAdding && availableUsers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setAddingRole(role)}
                              disabled={teamUpdating}
                              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {addLabel}
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          {assignedUsers.length > 0 ? (
                            assignedUsers.map((member, idx) => {
                              const displayName = member.name || [member.first_name, member.last_name].filter(Boolean).join(' ') || member.email || 'Unnamed User';
                              const isDragging = draggedTeamItem?.role === role && draggedTeamItem?.index === idx;
                              const isDragOver = dragOverTeamItem?.role === role && dragOverTeamItem?.index === idx && draggedTeamItem?.index !== idx;
                              return (
                                <div
                                  key={member.id}
                                  draggable={!teamUpdating}
                                  onDragStart={(e) => {
                                    setDraggedTeamItem({ role, index: idx });
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  onDragOver={(e) => {
                                    if (draggedTeamItem?.role !== role) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverTeamItem?.role !== role || dragOverTeamItem?.index !== idx) {
                                      setDragOverTeamItem({ role, index: idx });
                                    }
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    if (draggedTeamItem?.role === role) {
                                      handleReorderTeamUser(role, draggedTeamItem.index, idx);
                                    }
                                    setDraggedTeamItem(null);
                                    setDragOverTeamItem(null);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedTeamItem(null);
                                    setDragOverTeamItem(null);
                                  }}
                                  className={`bg-slate-50 dark:bg-slate-800/30 border p-3.5 rounded-xl flex items-start justify-between gap-3 transition-all ${isDragging ? 'opacity-50' : ''
                                    } ${isDragOver
                                      ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                                      : 'border-slate-200 dark:border-slate-700/40'
                                    }`}
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <GripVertical
                                      size={16}
                                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0 mt-0.5"
                                      title="Drag to reorder"
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-slate-900 dark:text-slate-200 font-medium text-sm truncate">
                                          {displayName}
                                        </span>
                                        {member.title && (
                                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/20">
                                            {member.title}
                                          </span>
                                        )}
                                      </div>
                                      <span className="block text-xs text-slate-500 dark:text-slate-400 break-all mt-0.5">
                                        {member.email || 'No email'}
                                      </span>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTeamUser(role, member.id)}
                                    disabled={teamUpdating}
                                    className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                                    title={`Remove from ${heading.replace(' *', '')}`}
                                  >
                                    <X size={15} />
                                  </button>
                                </div>
                              );
                            })
                          ) : !isAdding ? (
                            <div
                              className={`bg-slate-50 dark:bg-slate-800/30 border border-slate-200 dark:border-transparent px-4 rounded-xl flex items-center justify-center text-center ${orgUsers.length === 0 ? 'flex-col py-4' : 'h-10'
                                }`}
                            >
                              <span className="text-sm text-slate-500 italic block">{emptyText}</span>
                              {orgUsers.length === 0 && (
                                <Link
                                  to="/dashboard/seller/profile"
                                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline mt-2"
                                >
                                  Add users in Seller Profile
                                </Link>
                              )}
                            </div>
                          ) : null}

                          {isAdding && (() => {
                            const q = teamSearch.trim().toLowerCase();
                            const filteredUsers = q
                              ? availableUsers.filter(u => {
                                const fullName = (u.name || [u.first_name, u.last_name].filter(Boolean).join(' ')).toLowerCase();
                                const title = (u.title || '').toLowerCase();
                                const email = (u.email || '').toLowerCase();
                                return fullName.includes(q) || title.includes(q) || email.includes(q);
                              })
                              : availableUsers;

                            return (
                              <div
                                ref={teamDropdownRef}
                                className={`relative flex items-center gap-2 h-10 ${assignedUsers.length > 0 ? 'mt-1' : ''}`}
                              >
                                <div className="relative flex-1 h-10">
                                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={teamSearch}
                                    onChange={(e) => setTeamSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Escape') setAddingRole(null);
                                    }}
                                    placeholder="Search users by name, title, or email..."
                                    disabled={teamUpdating}
                                    className="form-input text-sm h-10 py-0 !pl-9 pr-3 w-full"
                                    autoFocus
                                  />
                                  <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-56 overflow-y-auto py-1">
                                    {filteredUsers.length === 0 ? (
                                      <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400 text-center italic">
                                        No matching users found
                                      </div>
                                    ) : (
                                      filteredUsers.map(u => {
                                        const labelName = u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email || 'Unnamed User';
                                        return (
                                          <button
                                            key={u.id}
                                            type="button"
                                            onClick={() => handleAssignTeamUser(role, u.id)}
                                            disabled={teamUpdating}
                                            className="w-full text-left px-3 py-2 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer flex items-center justify-between gap-2"
                                          >
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-sm font-medium text-slate-900 dark:text-slate-200 truncate">
                                                  {labelName}
                                                </span>
                                                {u.title && (
                                                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/20">
                                                    {u.title}
                                                  </span>
                                                )}
                                              </div>
                                              {u.email && (
                                                <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                                                  {u.email}
                                                </span>
                                              )}
                                            </div>
                                          </button>
                                        );
                                      })
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setAddingRole(null)}
                                  disabled={teamUpdating}
                                  className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="Cancel"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500 mt-4">* Includes emails for notifications</p>
              </div>
            </div>

          </div>
        )}

        {/* Placeholders for other tabs */}
        {activeTab === 'buyers' && (
          <div className="p-12 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 text-center flex flex-col items-center justify-center min-h-[400px]">
            <div className="w-16 h-16 bg-indigo-50 dark:bg-indigo-500/10 rounded-2xl mb-4 flex items-center justify-center">
              <Users className="text-indigo-600 dark:text-indigo-400" size={32} />
            </div>
            <h2 className="text-2xl font-bold text-indigo-400 dark:text-white mb-2">Buyer Matches</h2>
            <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              This section will display all relevant buyers based on the score between their investment criteria and this seller listing.
            </p>
            <span className="mt-8 px-4 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-medium border border-slate-200 dark:border-slate-700">Coming Soon</span>
          </div>
        )}

        {activeTab === 'ndas' && (
          <SellerNdaPipeline listingId={id} orgId={listing.organization_id || orgId} listing={listing} />
        )}

        {activeTab === 'preview' && (
          <BuyerListingDetail previewListing={listing} isPreview={true} />
        )}
      </div>
    </div>
  );
}
