import { supabase } from '../lib/supabase';

/**
 * Service to manage buyer organization watchlist (saved seller listings).
 */
export const watchlistService = {
  /**
   * Fetch all saved listing IDs for a buyer organization.
   * @param {string} orgId
   * @returns {Promise<Set<string>>}
   */
  async getWatchlistListingIds(orgId) {
    if (!orgId) return new Set();

    const { data, error } = await supabase
      .from('buyer_watchlist')
      .select('listing_id')
      .eq('organization_id', orgId);

    if (error) {
      console.error('Failed to load buyer watchlist:', error);
      return new Set();
    }

    return new Set((data || []).map(row => row.listing_id));
  },

  /**
   * Check whether a single listing is in the buyer organization's watchlist.
   * @param {string} orgId
   * @param {string} listingId
   * @returns {Promise<boolean>}
   */
  async isInWatchlist(orgId, listingId) {
    if (!orgId || !listingId) return false;

    const { data, error } = await supabase
      .from('buyer_watchlist')
      .select('id')
      .eq('organization_id', orgId)
      .eq('listing_id', listingId)
      .maybeSingle();

    if (error) {
      console.error('Failed to check watchlist status:', error);
      return false;
    }

    return Boolean(data);
  },

  /**
   * Add a listing to the buyer organization's watchlist.
   */
  async addToWatchlist(orgId, listingId, userId = null) {
    if (!orgId || !listingId) throw new Error('Organization ID and Listing ID are required');

    const { error } = await supabase
      .from('buyer_watchlist')
      .upsert(
        {
          organization_id: orgId,
          listing_id: listingId,
          added_by: userId || null,
        },
        { onConflict: 'organization_id,listing_id' }
      );

    if (error) throw error;
    return true;
  },

  /**
   * Remove a listing from the buyer organization's watchlist.
   */
  async removeFromWatchlist(orgId, listingId) {
    if (!orgId || !listingId) throw new Error('Organization ID and Listing ID are required');

    const { error } = await supabase
      .from('buyer_watchlist')
      .delete()
      .eq('organization_id', orgId)
      .eq('listing_id', listingId);

    if (error) throw error;
    return true;
  }
};
