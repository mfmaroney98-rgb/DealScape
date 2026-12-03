import { supabase } from '../lib/supabase';

/**
 * Service to manage organizations.
 */
export const organizationService = {
  /**
   * Fetches internal organization details.
   */
  async getOrganization(orgId) {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', orgId)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Creates a new organization and links it to the profile.
   */
  async createOrganization(name, type, userId) {
    // 1. Create Organization
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .insert({ organization_name: name, type })
      .select()
      .single();

    if (orgError) throw orgError;

    // 2. Link Profile to Organization using upsert to ensure record exists
    const { error: profileError } = await supabase
      .from('user_profiles')
      .upsert({ 
        id: userId,
        organization_id: org.id,
        updated_at: new Date().toISOString()
      });

    if (profileError) throw profileError;

    return org;
  },

  /**
   * Updates organization details.
   */
  async updateOrganization(orgId, updates) {
    const { data, error } = await supabase
      .from('organizations')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', orgId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Fetches divisions for an organization.
   */
  async getDivisions(orgId) {
    const org = await this.getOrganization(orgId);
    return org.divisions || [];
  },

  /**
   * Adds a new division to an organization.
   */
  async createDivision(orgId, name) {
    const org = await this.getOrganization(orgId);
    const divisions = org.divisions || [];
    if (!divisions.includes(name)) {
      divisions.push(name);
      await this.updateOrganization(orgId, { divisions });
    }
    return name;
  },

  /**
   * Fetches all organizations of type 'buyer'.
   */
  async getBuyerOrganizations() {
    const { data, error } = await supabase
      .from('organizations')
      .select('id, organization_name, type, buyer_type')
      .eq('type', 'buyer')
      .order('organization_name', { ascending: true });

    if (error) throw error;
    return data;
  },

  /**
   * Fetches all users belonging to an organization, sorted A-Z by first name.
   */
  async getOrganizationUsers(orgId) {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, name, first_name, last_name, email, title, role, organization_id, created_at, updated_at')
      .eq('organization_id', orgId);

    if (error) throw error;
    return (data || []).sort((a, b) => {
      const aName = (a.first_name || a.name || a.email || '').trim().toLowerCase();
      const bName = (b.first_name || b.name || b.email || '').trim().toLowerCase();
      return aName.localeCompare(bName);
    });
  },

  /**
   * Manually adds a user to an organization.
   */
  async addOrganizationUser(orgId, { firstName, lastName, email, title, role = 'seller' }) {
    const cleanFirst = firstName?.trim() || null;
    const cleanLast = lastName?.trim() || null;
    const fullName = [cleanFirst, cleanLast].filter(Boolean).join(' ') || null;

    const { data, error } = await supabase
      .from('user_profiles')
      .insert({
        organization_id: orgId,
        first_name: cleanFirst,
        last_name: cleanLast,
        name: fullName,
        email: email?.trim() || null,
        title: title?.trim() || null,
        role,
        updated_at: new Date().toISOString()
      })
      .select('id, name, first_name, last_name, email, title, role, organization_id, created_at, updated_at')
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Removes a user from an organization.
   */
  async removeOrganizationUser(userId) {
    const { error } = await supabase
      .from('user_profiles')
      .delete()
      .eq('id', userId);

    if (error) {
      // Fallback: if user is referenced by listings/criteria, unlink from organization
      const { error: unlinkError } = await supabase
        .from('user_profiles')
        .update({ organization_id: null, updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (unlinkError) throw error;
    }
    return true;
  },

  /**
   * Fetches public seller advisor details (organization name, website, and assigned primary contacts).
   */
  async getSellerAdvisorDetails(orgId, primaryContactIds = []) {
    if (!orgId) return { organization: null, primaryContacts: [] };

    const orgPromise = supabase
      .from('organizations')
      .select('id, organization_name, website_url')
      .eq('id', orgId)
      .maybeSingle();

    const contactsPromise = Array.isArray(primaryContactIds) && primaryContactIds.length > 0
      ? supabase
          .from('user_profiles')
          .select('id, name, first_name, last_name, title, email')
          .in('id', primaryContactIds)
      : Promise.resolve({ data: [], error: null });

    const [orgRes, contactsRes] = await Promise.all([orgPromise, contactsPromise]);
    if (orgRes.error) throw orgRes.error;
    if (contactsRes.error) throw contactsRes.error;

    const contactMap = new Map((contactsRes.data || []).map(c => [c.id, c]));
    const primaryContacts = (Array.isArray(primaryContactIds) ? primaryContactIds : [])
      .map(id => contactMap.get(id))
      .filter(Boolean);

    return {
      organization: orgRes.data || null,
      primaryContacts
    };
  },

  /**
   * Fetches a seller organization's buyer-facing profile:
   * core org details, team members, and active anonymized listings (never seller_name or cim_url).
   */
  async getSellerPublicProfile(orgId) {
    if (!orgId) throw new Error('Organization ID is required');

    const [orgRes, usersRes, listingsRes] = await Promise.all([
      supabase
        .from('organizations')
        .select('id, organization_name, type, website_url, organization_summary, headquarters, other_locations, created_at')
        .eq('id', orgId)
        .maybeSingle(),
      supabase
        .from('user_profiles')
        .select('id, name, first_name, last_name, title, email')
        .eq('organization_id', orgId),
      supabase
        .from('seller_listings')
        .select(
          'id, seller_anon_name, summary, locations, pref_transaction_type, ' +
          'search_revenue, search_ebitda, search_ebitda_margin, naics_codes, created_at'
        )
        .eq('organization_id', orgId)
        .eq('status', 'Active')
        .order('created_at', { ascending: false })
    ]);

    if (orgRes.error) throw orgRes.error;
    if (usersRes.error) console.warn('Could not load seller team members:', usersRes.error);
    if (listingsRes.error) console.warn('Could not load seller active listings:', listingsRes.error);

    const teamMembers = (usersRes.data || []).sort((a, b) => {
      const aName = (a.first_name || a.name || a.email || '').trim().toLowerCase();
      const bName = (b.first_name || b.name || b.email || '').trim().toLowerCase();
      return aName.localeCompare(bName);
    });

    return {
      organization: orgRes.data || null,
      teamMembers,
      activeListings: listingsRes.data || []
    };
  },

  /**
   * Fetches a buyer organization's seller-facing profile:
   * core org details, team members, and active (non-archived) investment criteria.
   */
  async getBuyerPublicProfile(orgId) {
    if (!orgId) throw new Error('Organization ID is required');

    const [orgRes, usersRes, criteriaRes] = await Promise.all([
      supabase
        .from('organizations')
        .select(
          'id, organization_name, type, buyer_type, website_url, organization_summary, ' +
          'headquarters, other_locations, aum, year_founded, funds, ' +
          'overview_document_url, overview_file_name, created_at'
        )
        .eq('id', orgId)
        .maybeSingle(),
      supabase
        .from('user_profiles')
        .select('id, name, first_name, last_name, title, email')
        .eq('organization_id', orgId),
      supabase
        .from('buyer_criteria')
        .select(
          'id, investment_criteria_name, locations, naics_codes, keywords, ' +
          'categorized_keywords, pref_transaction_type, financial_criteria, ' +
          'search_enterprise_value_min, search_enterprise_value_max, ' +
          'search_equity_value_min, search_equity_value_max, ' +
          'require_founder_owned, require_female_owned, require_minority_owned, ' +
          'require_family_owned, require_operator_owned, ' +
          'overview_document_url, overview_file_name, created_at'
        )
        .eq('organization_id', orgId)
        .eq('archived', false)
        .order('created_at', { ascending: false })
    ]);

    if (orgRes.error) throw orgRes.error;
    if (usersRes.error) console.warn('Could not load buyer team members:', usersRes.error);
    if (criteriaRes.error) console.warn('Could not load buyer criteria:', criteriaRes.error);

    const teamMembers = (usersRes.data || []).sort((a, b) => {
      const aName = (a.first_name || a.name || a.email || '').trim().toLowerCase();
      const bName = (b.first_name || b.name || b.email || '').trim().toLowerCase();
      return aName.localeCompare(bName);
    });

    return {
      organization: orgRes.data || null,
      teamMembers,
      criteriaList: criteriaRes.data || []
    };
  }
};
