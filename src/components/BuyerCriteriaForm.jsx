import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { buyerService } from '../services/buyerService';
import { organizationService } from '../services/organizationService';
import TagInput from './TagInput';
import { fetchNaicsSectors, expandNaicsCodes, normalizeTo2022Naics, getSectorCodeForNaics } from '../services/naicsService';
import { fetchGeographyTree } from '../services/geographyService';
import { fetchFinancialMetrics } from '../services/financialMetricsService';
import {
  Target,
  Map,
  TrendingUp,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Users,
  Search,
  Globe,
  Plus,
  Minus,
  X,
  Loader2,
  Tag,
  Briefcase,
  PieChart,
  UploadCloud,
  Sparkles,
  AlertCircle,
  FileText,
  Trash2,
  ExternalLink
} from 'lucide-react';
import { aiService } from '../services/aiService';

const KEYWORD_GROUPS = [
  {
    title: 'Business & Revenue Profile',
    colsClass: 'grid-cols-1 md:grid-cols-3',
    items: [
      { id: 'industry', label: 'Industry / Vertical', example: 'Industrials, HealthTech' },
      { id: 'business_model', label: 'Business Model', example: 'B2B SaaS, Managed Services' },
      { id: 'revenue_model', label: 'Revenue Model', example: 'Subscription, Recurring' }
    ]
  },
  {
    title: 'Target Customers & Markets',
    colsClass: 'grid-cols-1 md:grid-cols-2',
    items: [
      { id: 'customer_type', label: 'Customer Type (Size / Channel)', example: 'Enterprise, Mid-Market, SMB, B2G, DTC' },
      { id: 'end_market', label: 'End Market (Industry Served)', example: 'Hospitals, Aerospace, K-12 Schools' }
    ]
  },
  {
    title: 'Operations & Competitive Edge',
    colsClass: 'grid-cols-1 md:grid-cols-2',
    items: [
      { id: 'operational_model', label: 'Operational Model', example: 'Asset-light, Remote-first' },
      { id: 'differentiation', label: 'Differentiation', example: 'Proprietary IP, Sole-source' }
    ]
  }
];

const TRANSACTION_GROUPS = {
  'M&A & Buyouts': [
    'Total Sale',
    'Acquisition of Majority Stake',
    'Management Buyout',
    'Merger',
    'Divestiture',
    'Asset Sale'
  ],
  'Equity & Venture Capital': [
    'Acquisition of Minority Stake',
    'Minority Equity Raise',
    'SAFE / Convertible Note',
    'Angel / Pre-Seed Round',
    'Seed Round',
    'Series A',
    'Series B',
    'Series C & Beyond'
  ],
  'Debt & Specialty Finance': [
    'Debt Raise',
    'Mezzanine Financing',
    'Bridge Loan'
  ],
  'Corporate Actions & Special Situations': [
    'Recapitalization',
    'Restructuring',
    'Distressed Sale',
    'Joint Venture / Strategic Alliance'
  ]
};





export default function BuyerCriteriaForm({ userId, orgId, isCorporate = false, onComplete }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditing = !!id;

  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState(null);
  const [expandedContinents, setExpandedContinents] = useState(new Set());
  const [expandedCountries, setExpandedCountries] = useState(new Set());

  const [isParsing, setIsParsing] = useState(false);
  const [criteriaFiles, setCriteriaFiles] = useState([]);
  const [pendingPdfFile, setPendingPdfFile] = useState(null);
  const [autoFilledFields, setAutoFilledFields] = useState([]);
  const [autoFilledTags, setAutoFilledTags] = useState([]);




  // Geography data loaded from Supabase
  const [geoTree, setGeoTree] = useState([]);
  const [geoLoading, setGeoLoading] = useState(true);
  const [geoError, setGeoError] = useState(null);

  useEffect(() => {
    fetchGeographyTree()
      .then(data => setGeoTree(data))
      .catch(err => setGeoError(err.message || 'Failed to load geography data'))
      .finally(() => setGeoLoading(false));
  }, []);

  const [expandedNaicsSectors, setExpandedNaicsSectors] = useState(new Set());
  const [expandedNaicsSubsectors, setExpandedNaicsSubsectors] = useState(new Set());

  // NAICS data loaded from Supabase
  const [naicsSectors, setNaicsSectors] = useState([]);
  const [naicsLoading, setNaicsLoading] = useState(true);
  const [naicsError, setNaicsError] = useState(null);

  useEffect(() => {
    fetchNaicsSectors()
      .then(data => setNaicsSectors(data))
      .catch(err => setNaicsError(err.message || 'Failed to load NAICS codes'))
      .finally(() => setNaicsLoading(false));
  }, []);

  // Financial metrics loaded from Supabase
  const [financialMetrics, setFinancialMetrics] = useState([]);

  useEffect(() => {
    fetchFinancialMetrics()
      .then(data => setFinancialMetrics(data))
      .catch(() => {
        setFinancialMetrics(['Revenue', 'Gross Profit', 'EBITDA', 'EBITDA Margin', 'Net Income']);
      });
  }, []);

  useEffect(() => {
    if (isEditing) {
      if (!orgId && !isCorporate) {
        setLoading(true);
        return;
      }
      setLoading(true);
      buyerService.getCriteriaById(id, orgId, isCorporate)
        .then(data => {
          if (data) {
            setFormData(prev => {
              const loadedCategorized = data.categorized_keywords || {};
              const loadedReasonForSale = Array.isArray(data.reason_for_sale)
                ? data.reason_for_sale
                : (loadedCategorized.reason_for_sale || []);
              
              if (!loadedCategorized.reason_for_sale && Array.isArray(data.reason_for_sale)) {
                loadedCategorized.reason_for_sale = data.reason_for_sale;
              }

              return {
                ...prev,
                ...data,
                user_id: data.user_id || userId,
                organization_id: data.organization_id || orgId,
                organization_name: data.organization_name || prev.organization_name,
                financial_criteria: Array.isArray(data.financial_criteria) ? data.financial_criteria : prev.financial_criteria,
                locations: Array.isArray(data.locations) ? data.locations : [],
                keywords: Array.isArray(data.keywords) ? data.keywords : [],
                categorized_keywords: loadedCategorized,
                reason_for_sale: loadedReasonForSale,
                naics_codes: Array.isArray(data.naics_codes) ? data.naics_codes : [],
                overview_document_url: data.overview_document_url || '',
                overview_file_name: data.overview_file_name || ''
              };
            });
          }
        })
        .catch(err => {
          console.error('Failed to load criteria:', err);
          setError('Failed to load investment criteria data.');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [isEditing, id, orgId, userId, isCorporate]);

  const [formData, setFormData] = useState({
    user_id: userId,
    organization_id: orgId,
    organization_name: '',
    investment_criteria_name: '',
    financial_criteria: [
      { id: Date.now(), metric: 'Revenue', min: '', max: '' }
    ],
    search_enterprise_value_min: '',
    search_enterprise_value_max: '',
    search_equity_value_min: '',
    search_equity_value_max: '',
    locations: [],
    keywords: [],
    categorized_keywords: {},
    naics_codes: [],
    pref_transaction_type: [],
    require_founder_owned: false,
    require_female_owned: false,
    require_minority_owned: false,
    require_family_owned: false,
    require_operator_owned: false,
    reason_for_sale: [],
    embedding: null,
    last_embedded_text: '',
    overview_document_url: '',
    overview_file_name: ''
  });

  // Sync userId and orgId to formData when they become available
  useEffect(() => {
    if (userId && !formData.user_id) {
      setFormData(prev => ({ ...prev, user_id: userId }));
    }
    if (orgId && !formData.organization_id) {
      setFormData(prev => ({ ...prev, organization_id: orgId }));
    }
    if (orgId && !formData.organization_name) {
      organizationService.getOrganization(orgId)
        .then(org => {
          if (org) {
            setFormData(prev => ({ ...prev, organization_name: org.organization_name }));
          }
        })
        .catch(err => console.error('Failed to load organization name for criteria form:', err));
    }
  }, [userId, orgId, formData.user_id, formData.organization_id, formData.organization_name]);

  const [naicsExpandedOnLoad, setNaicsExpandedOnLoad] = useState(false);

  useEffect(() => {
    if (!loading && naicsSectors.length > 0 && !naicsExpandedOnLoad) {
      if (formData.naics_codes.length > 0) {
        const expanded = expandNaicsCodes(formData.naics_codes, naicsSectors);
        if (expanded.length !== formData.naics_codes.length || expanded.some((c, i) => c !== formData.naics_codes[i])) {
          setFormData(prev => ({
            ...prev,
            naics_codes: expanded
          }));
        }
      }
      setNaicsExpandedOnLoad(true);
    }
  }, [loading, naicsSectors, formData.naics_codes, naicsExpandedOnLoad]);



  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Format a number with commas (e.g. 40000000 -> "40,000,000") while preserving decimals
  const formatWithCommas = (value) => {
    if (!value && value !== 0 && value !== '0') return '';
    const strVal = value.toString();
    const parts = strVal.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join('.');
  };

  // Display value for currency fields: "$1,234,567", "-$1,234,567", or "" if empty
  const displayCurrency = (value) => {
    if (!value && value !== 0 && value !== '0') return '';
    const num = Number(value);
    if (!isNaN(num) && num < 0) {
      return '-$' + formatWithCommas(Math.abs(num));
    }
    return '$' + formatWithCommas(value);
  };

  // Display value for number fields with commas but no $
  const displayNumber = (value) => {
    if (!value && value !== 0 && value !== '0') return '';
    return formatWithCommas(value);
  };

  // Display value for percentage fields: "25%" or "" if empty
  const displayPercentage = (value) => {
    if (!value && value !== 0 && value !== '0') return '';
    return formatWithCommas(value) + '%';
  };

  // Handle currency input: strip non-digits, store raw string
  const handleCurrencyChange = (name, rawValue) => {
    const digits = rawValue.replace(/[^0-9.-]/g, '');
    setFormData(prev => ({
      ...prev,
      [name]: digits
    }));
  };

  const handleFinancialCriteriaChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...(prev.financial_criteria || [])];
      if (!updated[index]) return prev;

      if (field === 'min' || field === 'max') {
        const lowerMetric = (updated[index].metric || '').toLowerCase();
        const isPct = lowerMetric.includes('margin') || lowerMetric.includes('growth') || lowerMetric.includes('%') || lowerMetric.includes('cagr') || lowerMetric.includes('capex %');

        let rawValue = value;
        const oldVal = updated[index][field];
        const oldFormatted = isPct ? displayPercentage(oldVal) : displayCurrency(oldVal);

        if (isPct && oldFormatted.endsWith('%') && value === oldFormatted.slice(0, -1)) {
          rawValue = value.slice(0, -1);
        }

        let digits = rawValue.replace(/[^0-9.-]/g, '');
        const decimalParts = digits.split('.');
        if (decimalParts.length > 2) {
          digits = decimalParts[0] + '.' + decimalParts.slice(1).join('');
        }

        updated[index] = { ...updated[index], [field]: digits, autoFilled: false };
      } else {
        updated[index] = { ...updated[index], [field]: value, autoFilled: false };
      }
      return { ...prev, financial_criteria: updated };
    });
  };

  const addFinancialCriteria = () => {
    setFormData(prev => ({
      ...prev,
      financial_criteria: [
        ...(prev.financial_criteria || []),
        { id: Date.now(), metric: 'Revenue', min: '', max: '' }
      ]
    }));
  };

  const removeFinancialCriteria = (index) => {
    setFormData(prev => ({
      ...prev,
      financial_criteria: (prev.financial_criteria || []).filter((_, i) => i !== index)
    }));
  };

  // NAICS code toggle handlers
  const toggleNaicsSectorExpand = (e, sectorCode) => {
    e.stopPropagation();
    setExpandedNaicsSectors(prev => {
      const next = new Set(prev);
      if (next.has(sectorCode)) next.delete(sectorCode);
      else next.add(sectorCode);
      return next;
    });
  };

  const toggleNaicsSubsectorExpand = (e, subsectorCode) => {
    e.stopPropagation();
    setExpandedNaicsSubsectors(prev => {
      const next = new Set(prev);
      if (next.has(subsectorCode)) next.delete(subsectorCode);
      else next.add(subsectorCode);
      return next;
    });
  };

  const handleNaicsSectorToggle = (sector) => {
    const sectorAliases = sector.code === '31-33'
      ? ['31', '32', '33']
      : sector.code === '44-45'
        ? ['44', '45']
        : sector.code === '48-49'
          ? ['48', '49']
          : [];
    const allCodes = [
      sector.code,
      ...sector.subsectors.map(s => s.code),
      ...sector.subsectors.flatMap(s => (s.industryGroups || []).map(ig => ig.code))
    ];
    const codesToRemove = new Set([...allCodes, ...sectorAliases]);
    setFormData(prev => {
      const allSelected = allCodes.every(c => prev.naics_codes.includes(c));
      let updated = [...prev.naics_codes];
      if (allSelected) {
        updated = updated.filter(c => !codesToRemove.has(c));
      } else {
        allCodes.forEach(c => { if (!updated.includes(c)) updated.push(c); });
      }
      return { ...prev, naics_codes: updated };
    });
  };

  const handleNaicsSubsectorToggle = (sectorCode, subsector) => {
    const subsectorCode = subsector.code;
    const allSubCodes = [subsectorCode, ...(subsector.industryGroups || []).map(ig => ig.code)];
    
    setFormData(prev => {
      let updated = [...prev.naics_codes];
      const allSelected = allSubCodes.every(c => updated.includes(c));
      
      if (allSelected) {
        updated = updated.filter(c => !allSubCodes.includes(c));
        // Deselect parent sector code
        updated = updated.filter(c => c !== sectorCode);
      } else {
        allSubCodes.forEach(c => { if (!updated.includes(c)) updated.push(c); });
        // Check if all subsectors selected → also select parent
        const sector = naicsSectors.find(s => s.code === sectorCode);
        if (sector) {
          const allSectorSubCodes = [
            ...sector.subsectors.map(s => s.code),
            ...sector.subsectors.flatMap(s => (s.industryGroups || []).map(ig => ig.code))
          ];
          if (allSectorSubCodes.every(c => updated.includes(c))) {
            if (!updated.includes(sectorCode)) updated.push(sectorCode);
          }
        }
      }
      return { ...prev, naics_codes: updated };
    });
  };

  const handleNaicsIndustryGroupToggle = (sectorCode, subsectorCode, igCode) => {
    setFormData(prev => {
      let updated = [...prev.naics_codes];
      if (updated.includes(igCode)) {
        updated = updated.filter(c => c !== igCode);
        // Deselect parent subsector and sector
        updated = updated.filter(c => c !== subsectorCode && c !== sectorCode);
      } else {
        if (!updated.includes(igCode)) updated.push(igCode);
        
        // Check if all industry groups in subsector are selected
        const sector = naicsSectors.find(s => s.code === sectorCode);
        const subsector = sector?.subsectors.find(s => s.code === subsectorCode);
        
        if (subsector && (subsector.industryGroups || []).every(ig => updated.includes(ig.code))) {
          if (!updated.includes(subsectorCode)) updated.push(subsectorCode);
          
          // Check if all subsectors in sector are selected
          if (sector.subsectors.every(s => updated.includes(s.code))) {
            if (!updated.includes(sectorCode)) updated.push(sectorCode);
          }
        }
      }
      return { ...prev, naics_codes: updated };
    });
  };

  // Preferred transaction types toggle for buyer
  const handlePrefTransactionToggle = (type) => {
    setFormData(prev => {
      const current = prev.pref_transaction_type || [];
      const exists = current.includes(type);
      const updated = exists ? current.filter(t => t !== type) : [...current, type];
      return { ...prev, pref_transaction_type: updated };
    });
  };

  // Handle plain number input (employees): strip non-digits
  const handleNumberChange = (name, rawValue) => {
    const digits = rawValue.replace(/[^0-9]/g, '');
    setFormData(prev => ({
      ...prev,
      [name]: digits === '' ? '' : Number(digits)
    }));
  };

  const makeStateKey = (countryCode, stateName) => `${countryCode}:${stateName}`;

  const handleStateToggle = (countryCode, stateName) => {
    const key = makeStateKey(countryCode, stateName);
    setFormData(prev => ({
      ...prev,
      locations: prev.locations.includes(key)
        ? prev.locations.filter(s => s !== key)
        : [...prev.locations, key]
    }));
  };

  const handleCountryToggle = (country) => {
    const keys = country.states.map(s => makeStateKey(country.code, s));
    setFormData(prev => {
      const allSelected = keys.every(k => prev.locations.includes(k));
      let newLocations = [...prev.locations];
      if (allSelected) {
        newLocations = newLocations.filter(k => !keys.includes(k));
      } else {
        keys.forEach(k => { if (!newLocations.includes(k)) newLocations.push(k); });
      }
      return { ...prev, locations: newLocations };
    });
  };

  const toggleCountryExpand = (e, countryCode) => {
    e.stopPropagation();
    setExpandedCountries(prev => {
      const next = new Set(prev);
      if (next.has(countryCode)) next.delete(countryCode);
      else next.add(countryCode);
      return next;
    });
  };

  const handleContinentToggle = (continent) => {
    const allKeys = continent.countries.flatMap(c => c.states.map(s => makeStateKey(c.code, s)));
    setFormData(prev => {
      const allSelected = allKeys.length > 0 && allKeys.every(k => prev.locations.includes(k));
      let newLocations = [...prev.locations];
      if (allSelected) {
        newLocations = newLocations.filter(k => !allKeys.includes(k));
      } else {
        allKeys.forEach(k => { if (!newLocations.includes(k)) newLocations.push(k); });
      }
      return { ...prev, locations: newLocations };
    });
  };

  const toggleContinentExpand = (e, continentName) => {
    e.stopPropagation();
    setExpandedContinents(prev => {
      const next = new Set(prev);
      if (next.has(continentName)) next.delete(continentName);
      else next.add(continentName);
      return next;
    });
  };

  const handleExtractData = async () => {
    if (criteriaFiles.length === 0) return;
    setIsParsing(true);
    setError(null);
    try {
      let combinedText = '';
      for (const file of criteriaFiles) {
        combinedText += `\n--- START OF DOCUMENT: ${file.name} ---\n`;
        combinedText += await aiService.extractTextFromPDF(file);
        combinedText += `\n--- END OF DOCUMENT: ${file.name} ---\n`;
      }
      const parsedData = await aiService.parseBuyerCriteriaDocument(combinedText);
      const rawNaicsCodes = parsedData.naics_codes || [];
      // Update form data
      // Update form data
      let hasEv = false;
      let hasEq = false;
      let parsedEvMin = '';
      let parsedEvMax = '';
      let parsedEqMin = '';
      let parsedEqMax = '';

      setFormData(prev => {
        // Merge financial criteria
        const existingMetrics = (prev.financial_criteria || []).map(c => c.metric);
        const newFinancialCriteria = [...(prev.financial_criteria || [])];
        if (parsedData.financial_criteria) {
          parsedData.financial_criteria.forEach(fc => {
            if (fc.metric === 'Enterprise Value') {
              parsedEvMin = fc.min || '';
              parsedEvMax = fc.max || '';
              hasEv = true;
            } else if (fc.metric === 'Equity Value') {
              parsedEqMin = fc.min || '';
              parsedEqMax = fc.max || '';
              hasEq = true;
            } else {
              const index = existingMetrics.indexOf(fc.metric);
              if (index !== -1) {
                newFinancialCriteria[index] = { ...newFinancialCriteria[index], min: fc.min || '', max: fc.max || '', autoFilled: true };
              } else {
                newFinancialCriteria.push({ id: Date.now() + Math.random(), ...fc, autoFilled: true });
              }
            }
          });
        }
        // Flatten keywords
        const flattenedKeywords = (parsedData.keywords && typeof parsedData.keywords === 'object')
          ? Object.values(parsedData.keywords).flat().filter(Boolean)
          : (Array.isArray(parsedData.keywords) ? parsedData.keywords : []);

        const rawNaicsCodes = parsedData.naics_codes || [];
        const normalizedNaics = normalizeTo2022Naics(rawNaicsCodes, naicsSectors);
        const expandedNaics = expandNaicsCodes(normalizedNaics, naicsSectors);

        const loadedCategorized = (parsedData.keywords && typeof parsedData.keywords === 'object') ? parsedData.keywords : prev.categorized_keywords;
        const extractedReasonForSale = loadedCategorized?.reason_for_sale || [];

        return {
          ...prev,
          investment_criteria_name: parsedData.investment_criteria_name || prev.investment_criteria_name,
          financial_criteria: newFinancialCriteria,
          search_enterprise_value_min: hasEv ? parsedEvMin : prev.search_enterprise_value_min,
          search_enterprise_value_max: hasEv ? parsedEvMax : prev.search_enterprise_value_max,
          search_equity_value_min: hasEq ? parsedEqMin : prev.search_equity_value_min,
          search_equity_value_max: hasEq ? parsedEqMax : prev.search_equity_value_max,
          require_founder_owned: parsedData.require_founder_owned ?? prev.require_founder_owned,
          require_female_owned: parsedData.require_female_owned ?? prev.require_female_owned,
          require_minority_owned: parsedData.require_minority_owned ?? prev.require_minority_owned,
          require_family_owned: parsedData.require_family_owned ?? prev.require_family_owned,
          require_operator_owned: parsedData.require_operator_owned ?? prev.require_operator_owned,
          keywords: flattenedKeywords.length ? [...new Set([...prev.keywords, ...flattenedKeywords])] : prev.keywords,
          categorized_keywords: loadedCategorized,
          reason_for_sale: extractedReasonForSale,
          naics_codes: expandedNaics.length ? [...new Set([...prev.naics_codes, ...expandedNaics])] : prev.naics_codes
        };
      });
      // Track highlighted fields
      const updatedFields = [...new Set([...autoFilledFields])];
      if (parsedData.investment_criteria_name) updatedFields.push('investment_criteria_name');
      if (parsedData.financial_criteria?.length) updatedFields.push('financial_criteria');
      if (hasEv) updatedFields.push('search_enterprise_value');
      if (hasEq) updatedFields.push('search_equity_value');
      if (parsedData.require_founder_owned !== undefined) updatedFields.push('require_founder_owned');
      if (parsedData.require_female_owned !== undefined) updatedFields.push('require_female_owned');
      if (parsedData.require_minority_owned !== undefined) updatedFields.push('require_minority_owned');
      if (parsedData.require_family_owned !== undefined) updatedFields.push('require_family_owned');
      if (parsedData.require_operator_owned !== undefined) updatedFields.push('require_operator_owned');
      if (rawNaicsCodes.length) updatedFields.push('naics_codes');
      if (parsedData.keywords) updatedFields.push('keywords');

      setAutoFilledFields(updatedFields);
      if (parsedData.keywords) {
        setAutoFilledTags(Object.values(parsedData.keywords).flat().filter(Boolean));
      }

      // Auto-expand NAICS tree for parsed codes (aligned with 2022 classification)
      if (rawNaicsCodes && Array.isArray(rawNaicsCodes)) {
        const normalizedForExpand = normalizeTo2022Naics(rawNaicsCodes, naicsSectors);
        setExpandedNaicsSectors(prev => {
          const next = new Set(prev);
          normalizedForExpand.forEach(code => {
            const sec = getSectorCodeForNaics(code);
            if (sec) next.add(sec);
          });
          return next;
        });
        setExpandedNaicsSubsectors(prev => {
          const next = new Set(prev);
          normalizedForExpand.forEach(code => {
            if (code.length >= 3) next.add(code.substring(0, 3));
          });
          return next;
        });
      }

      // Generate segmented embeddings from extracted keywords for granular matching
      if (parsedData.keywords && typeof parsedData.keywords === 'object') {
        try {
          const { industryVec, modelVec, targetVec } = await aiService.generateSegmentedEmbeddings(parsedData.keywords);
          setFormData(prev => ({ 
            ...prev, 
            embedding_industry: industryVec,
            embedding_model: modelVec,
            embedding_target: targetVec,
            last_embedded_text: JSON.stringify(parsedData.keywords) 
          }));
        } catch (err) {
          console.warn('Failed to generate segmented embeddings during extraction:', err);
        }
      }
    } catch (err) {
      console.error('AI Parsing Error:', err);
      setError(`Extraction failed: ${err.message || err.toString()}`);
    } finally {
      setIsParsing(false);
    }
  };

  const getInputClass = (name, baseClass = 'form-input') => {
    return `${baseClass} transition-colors`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Map the dynamic financial_criteria array to flat columns for high-performance searching
      const metricMapping = {
        'Revenue': 'search_revenue',
        'Revenue Growth (YoY)': 'search_revenue_growth_yoy',
        'Revenue CAGR': 'search_revenue_cagr',
        'Gross Profit': 'search_gross_profit',
        'Gross Profit Margin': 'search_gross_margin',
        'EBITDA': 'search_ebitda',
        'EBITDA Growth (YoY)': 'search_ebitda_growth_yoy',
        'EBITDA Margin': 'search_ebitda_margin',
        'EBIT': 'search_ebit',
        'EBIT Margin': 'search_ebit_margin',
        'Net Income': 'search_net_income',
        'Net Margin': 'search_net_margin',
        'CapEx % of Revenue': 'search_capex_pct'
      };

      const flattenedData = { ...formData };

      // Initialize all searchable columns to null first
      Object.values(metricMapping).forEach(col => {
        flattenedData[`${col}_min`] = null;
        flattenedData[`${col}_max`] = null;
      });

      // Populate columns from the dynamic list
      if (Array.isArray(formData.financial_criteria)) {
        formData.financial_criteria.forEach(fc => {
          const colBase = metricMapping[fc.metric];
          if (colBase) {
            const isPct = (fc.metric || '').toLowerCase().includes('margin') ||
              (fc.metric || '').toLowerCase().includes('growth') ||
              (fc.metric || '').toLowerCase().includes('%') ||
              (fc.metric || '').toLowerCase().includes('cagr') ||
              (fc.metric || '').toLowerCase().includes('capex %');

            let parsedMin = fc.min === '' || fc.min == null ? null : Number(fc.min);
            let parsedMax = fc.max === '' || fc.max == null ? null : Number(fc.max);

            if (isPct) {
              if (parsedMin !== null) parsedMin = parsedMin / 100;
              if (parsedMax !== null) parsedMax = parsedMax / 100;
            }

            flattenedData[`${colBase}_min`] = parsedMin;
            flattenedData[`${colBase}_max`] = parsedMax;
          }
        });
      }


      // Triple-Vector Refresh: Regenerate segmented embeddings if keywords have changed
      const currentKeywordsJson = JSON.stringify(formData.categorized_keywords || {});
      if (currentKeywordsJson !== formData.last_embedded_text) {
        try {
          const { industryVec, modelVec, targetVec } = await aiService.generateSegmentedEmbeddings(formData.categorized_keywords);
          flattenedData.embedding_industry = industryVec;
          flattenedData.embedding_model = modelVec;
          flattenedData.embedding_target = targetVec;
          flattenedData.last_embedded_text = currentKeywordsJson;
        } catch (err) {
          console.warn('Failed to generate segmented buyer criteria embeddings:', err);
        }
      }

      flattenedData.search_enterprise_value_min = formData.search_enterprise_value_min === '' || formData.search_enterprise_value_min == null ? null : Number(formData.search_enterprise_value_min);
      flattenedData.search_enterprise_value_max = formData.search_enterprise_value_max === '' || formData.search_enterprise_value_max == null ? null : Number(formData.search_enterprise_value_max);
      flattenedData.search_equity_value_min = formData.search_equity_value_min === '' || formData.search_equity_value_min == null ? null : Number(formData.search_equity_value_min);
      flattenedData.search_equity_value_max = formData.search_equity_value_max === '' || formData.search_equity_value_max == null ? null : Number(formData.search_equity_value_max);

      flattenedData.reason_for_sale = formData.reason_for_sale || formData.categorized_keywords?.reason_for_sale || [];

      // Upload criteria overview document if a new PDF file is pending
      let finalOverviewUrl = formData.overview_document_url || null;
      let finalOverviewFileName = formData.overview_file_name || null;

      if (pendingPdfFile) {
        try {
          const uploadRes = await buyerService.uploadCriteriaDocument(id, pendingPdfFile);
          if (uploadRes && uploadRes.url) {
            finalOverviewUrl = uploadRes.url;
            finalOverviewFileName = uploadRes.fileName;
          }
        } catch (uploadErr) {
          console.warn('Failed to upload criteria overview document:', uploadErr);
        }
      }

      flattenedData.overview_document_url = finalOverviewUrl;
      flattenedData.overview_file_name = finalOverviewFileName;

      await buyerService.saveCriteria(flattenedData);

      if (onComplete) {
        await onComplete();
      }

      if (isEditing) {
        navigate(-1);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto py-12 px-6 animate-fade-in">
      <div className="mb-12 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-500/10 rounded-2xl mb-4">
          <Target className="text-indigo-400" size={32} />
        </div>
        <h1 className="text-4xl font-black mb-4 tracking-tight">Investment Criteria</h1>
        <p className="text-slate-400 max-w-lg mx-auto">
          Define your target profile. These settings will help us match you with the best available seller listings. It is recommended to create one investment criteria per industry to maximize matching accuracy.
        </p>

        {/* Document Parsing Upload Area */}
        <div className="max-w-xl mx-auto mt-10 relative">
          {isParsing && (
            <div className="absolute inset-[-1rem] bg-slate-900/80 backdrop-blur-sm z-30 flex flex-col items-center justify-center rounded-2xl">
              <Loader2 className="text-indigo-500 mb-4 animate-spin" size={32} />
              <p className="text-indigo-200 font-medium">Extracting criteria via AI...</p>
            </div>
          )}

          <div className="glass p-6 rounded-2xl border-dashed border-2 border-slate-700 hover:border-indigo-500/50 transition-colors">
            <div className="flex flex-col items-center gap-4 text-center">
              <input
                type="file"
                id="criteria-upload"
                accept=".pdf,.doc,.docx"
                multiple
                onChange={(e) => {
                  const newFiles = Array.from(e.target.files || []);
                  setCriteriaFiles(prev => [...prev, ...newFiles]);
                  const firstPdf = newFiles.find(f => f.name.toLowerCase().endsWith('.pdf'));
                  if (firstPdf && !pendingPdfFile && !formData.overview_document_url) {
                    setPendingPdfFile(firstPdf);
                  }
                }}
                className="hidden"
              />
              <label htmlFor="criteria-upload" className="cursor-pointer flex flex-col items-center gap-2">
                <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center transition-colors">
                  <UploadCloud size={24} />
                </div>
                <p className="font-bold text-white">Upload Investment Criteria</p>
                <p className="text-xs text-slate-400 max-w-xs">
                  Upload one or more investment mandates or criteria documents (PDF/Word). We'll automatically fill out the form for you.
                </p>
              </label>

              {criteriaFiles.length > 0 && (
                <div className="w-full max-w-md mt-4 space-y-2">
                  <div className="flex items-center justify-between px-2 mb-2">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Uploaded Files ({criteriaFiles.length})</span>
                    <button
                      type="button"
                      onClick={() => setCriteriaFiles([])}
                      className="text-xs text-red-400 hover:text-red-300 font-medium"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="max-h-40 overflow-y-auto pr-2 space-y-2">
                    {criteriaFiles.map((file, idx) => (
                      <div key={`${file.name}-${idx}`} className="flex items-center justify-between p-3 bg-slate-800/50 rounded-xl border border-slate-700/50 group animate-fade-in">
                        <div className="flex items-center gap-3 overflow-hidden">
                          <FileText size={18} className="text-indigo-400 shrink-0" />
                          <span className="text-sm text-slate-200 truncate">{file.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCriteriaFiles(prev => prev.filter((_, i) => i !== idx))}
                          className="text-slate-500 hover:text-red-400 p-1 transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {!isParsing && (
                    <button
                      type="button"
                      onClick={handleExtractData}
                      className="w-full mt-4 btn-primary flex items-center justify-center gap-2 py-3 bg-amber-500 hover:bg-amber-600 border-none text-white font-bold rounded-xl shadow-lg shadow-amber-500/20 transition-all"
                    >
                      <Sparkles size={16} />
                      Extract with AI ({criteriaFiles.length} {criteriaFiles.length === 1 ? 'file' : 'files'})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Section 0: Criteria Identity */}
        <div className="glass p-8 rounded-3xl shadow-xl relative overflow-hidden">
          <div className="geo-row group" style={{ marginBottom: '1.5rem', cursor: 'default' }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Target style={{ color: '#818cf8' }} size={20} />
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Criteria Identity</h2>
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label className="form-label mb-2">Investment Criteria Name</label>
            <input
              type="text"
              name="investment_criteria_name"
              className={getInputClass('investment_criteria_name')}
              placeholder="e.g. Mid-Market Software (US/Canada)"
              value={formData.investment_criteria_name || ''}
              onChange={(e) => {
                if (autoFilledFields.includes('investment_criteria_name')) {
                  setAutoFilledFields(prev => prev.filter(f => f !== 'investment_criteria_name'));
                }
                handleChange(e);
              }}
              required
            />
            <p className="text-xs text-slate-500 mt-2">
              Give this specific set of filters a descriptive name for your dashboard.
            </p>
          </div>

          {/* Criteria Overview PDF Attachment */}
          <div className="mt-6 pt-6 border-t border-slate-700/50">
            <label className="form-label mb-2 block font-semibold text-slate-300">
              Criteria Overview PDF
            </label>
            <p className="text-xs text-slate-400 mb-3">
              Attach an overview document or thesis PDF specifically for this industry or transaction type.
            </p>

            {formData.overview_document_url ? (
              <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700/70 flex items-center justify-between animate-fade-in">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 shrink-0">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-200 truncate">
                      {formData.overview_file_name || 'Criteria Overview Document'}
                    </p>
                    <p className="text-xs text-slate-400">Attached criteria overview PDF</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={formData.overview_document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
                  >
                    <ExternalLink size={14} />
                    <span>View PDF</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData(prev => ({ ...prev, overview_document_url: '', overview_file_name: '' }));
                      setPendingPdfFile(null);
                    }}
                    className="text-slate-400 hover:text-red-400 p-1.5 transition-colors rounded-lg hover:bg-red-500/10"
                    title="Remove document"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ) : pendingPdfFile ? (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between animate-fade-in">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 shrink-0">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-amber-200 truncate">
                      {pendingPdfFile.name}
                    </p>
                    <p className="text-xs text-amber-400/80">Pending upload — will be saved with this criteria</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPdfFile(null)}
                  className="text-slate-400 hover:text-red-400 p-1.5 transition-colors rounded-lg hover:bg-red-500/10"
                  title="Cancel attachment"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 flex-wrap">
                <input
                  type="file"
                  id="single-criteria-overview-upload"
                  accept=".pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setPendingPdfFile(file);
                    }
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="single-criteria-overview-upload"
                  className="btn-secondary text-xs px-3.5 py-2 flex items-center gap-2 cursor-pointer hover:border-indigo-500/50 transition-colors"
                >
                  <UploadCloud size={15} className="text-indigo-400" />
                  <span>Attach Overview PDF</span>
                </label>
                <span className="text-xs text-slate-500">
                  Upload an overview PDF specifically for this criteria.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Section: Deal Size */}
        <div className="glass" style={{ padding: '2rem', borderRadius: '1.5rem', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', overflow: 'hidden', position: 'relative' }}>
          <div style={{ position: 'absolute', top: 0, right: 0, padding: '1rem', opacity: 0.1 }}>
            <Briefcase size={80} />
          </div>

          <div className="geo-row group" style={{ marginBottom: '2rem', cursor: 'default' }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Briefcase style={{ color: '#818cf8' }} size={20} />
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Deal Size</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Enterprise Value */}
            <div className="field-group p-4 bg-slate-900/10 border border-slate-700/50 rounded-2xl">
              <label className="form-label mb-2 block font-semibold text-slate-300">Enterprise Value</label>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  className="form-input flex-1"
                  placeholder="$ Min"
                  value={displayCurrency(formData.search_enterprise_value_min)}
                  onChange={(e) => {
                    if (autoFilledFields.includes('search_enterprise_value')) {
                      setAutoFilledFields(prev => prev.filter(f => f !== 'search_enterprise_value'));
                    }
                    handleCurrencyChange('search_enterprise_value_min', e.target.value);
                  }}
                />
                <span className="text-slate-400 font-medium px-1">To</span>
                <input
                  type="text"
                  className="form-input flex-1"
                  placeholder="$ Max"
                  value={displayCurrency(formData.search_enterprise_value_max)}
                  onChange={(e) => {
                    if (autoFilledFields.includes('search_enterprise_value')) {
                      setAutoFilledFields(prev => prev.filter(f => f !== 'search_enterprise_value'));
                    }
                    handleCurrencyChange('search_enterprise_value_max', e.target.value);
                  }}
                />
              </div>
            </div>

            {/* Equity Value */}
            <div className="field-group p-4 bg-slate-900/10 border border-slate-700/50 rounded-2xl">
              <label className="form-label mb-2 block font-semibold text-slate-300">Equity Value (or investment size / check)</label>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  className="form-input flex-1"
                  placeholder="$ Min"
                  value={displayCurrency(formData.search_equity_value_min)}
                  onChange={(e) => {
                    if (autoFilledFields.includes('search_equity_value')) {
                      setAutoFilledFields(prev => prev.filter(f => f !== 'search_equity_value'));
                    }
                    handleCurrencyChange('search_equity_value_min', e.target.value);
                  }}
                />
                <span className="text-slate-400 font-medium px-1">To</span>
                <input
                  type="text"
                  className="form-input flex-1"
                  placeholder="$ Max"
                  value={displayCurrency(formData.search_equity_value_max)}
                  onChange={(e) => {
                    if (autoFilledFields.includes('search_equity_value')) {
                      setAutoFilledFields(prev => prev.filter(f => f !== 'search_equity_value'));
                    }
                    handleCurrencyChange('search_equity_value_max', e.target.value);
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 1: Financial Range */}
        <div className="glass" style={{ padding: '2rem', borderRadius: '1.5rem', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', overflow: 'hidden', position: 'relative' }}>
          <div style={{ position: 'absolute', top: 0, right: 0, padding: '1rem', opacity: 0.1 }}>
            <DollarSign size={80} />
          </div>

          <div className="geo-row group" style={{ marginBottom: '2rem', cursor: 'default' }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(16,185,129,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp style={{ color: '#34d399' }} size={20} />
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Financial Performance Range</h2>
          </div>

          <div className="flex flex-col gap-4 mb-4">
            {(formData.financial_criteria || []).map((criteria, index) => (
              <div key={criteria.id} className="field-group p-4 rounded-xl">
                <div className="flex items-center justify-between mb-3">
                  <select
                    className="form-input"
                    style={{ width: '50%', appearance: 'auto', cursor: 'pointer', padding: '0.6rem 0.75rem' }}
                    value={criteria.metric}
                    onChange={(e) => handleFinancialCriteriaChange(index, 'metric', e.target.value)}
                  >
                    {financialMetrics.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-red-400 transition-colors"
                    onClick={() => removeFinancialCriteria(index)}
                    title="Remove criteria"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="range-row flex items-center gap-3">
                  {(() => {
                    const lowerMetric = (criteria.metric || '').toLowerCase();
                    const isPct = lowerMetric.includes('margin') || lowerMetric.includes('growth') || lowerMetric.includes('%') || lowerMetric.includes('cagr') || lowerMetric.includes('capex %');
                    return (
                      <>
                        <input
                          type="text"
                          className="form-input flex-1"
                          placeholder={isPct ? "% Min" : "$ Min"}
                          value={isPct ? displayPercentage(criteria.min) : displayCurrency(criteria.min)}
                          onChange={(e) => handleFinancialCriteriaChange(index, 'min', e.target.value)}
                        />
                        <span className="range-separator px-1">To</span>
                        <input
                          type="text"
                          className="form-input flex-1"
                          placeholder={isPct ? "% Max" : "$ Max"}
                          value={isPct ? displayPercentage(criteria.max) : displayCurrency(criteria.max)}
                          onChange={(e) => handleFinancialCriteriaChange(index, 'max', e.target.value)}
                        />
                      </>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="flex items-center gap-2 text-indigo-400 hover:text-indigo-300 transition-colors mt-2 text-sm font-semibold w-fit px-2"
            onClick={addFinancialCriteria}
          >
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center">
              <Plus size={18} />
            </div>
            Add another criteria
          </button>
        </div>

        {/* Section 2: Strategic Characteristics */}
        <div className="glass p-8 rounded-3xl shadow-xl relative">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <Tag className="text-amber-400" size={20} />
            </div>
            <h2 className="text-xl font-bold">Strategic Characteristics</h2>
          </div>
          <p className="text-xs text-slate-500 mb-6 -mt-6 ml-[3.25rem]">
            Focus on one industry or vertical per criteria for the most accurate semantic matches.
          </p>
          <div className="space-y-8">
            {/* Row 1: Business & Revenue Profile */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500 mb-3 px-1">
                {KEYWORD_GROUPS[0].title}
              </h3>
              <div className={`grid ${KEYWORD_GROUPS[0].colsClass} gap-6`}>
                {KEYWORD_GROUPS[0].items.map(cat => (
                  <div key={cat.id} className="bg-slate-50 p-6 rounded-3xl border border-slate-200 flex flex-col transition-all hover:border-accent/30 hover:shadow-md">
                    <label className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-bold mb-6 flex justify-between items-center px-1">
                      {cat.label}
                    </label>
                    <div className="flex-1">
                      <TagInput
                        tags={formData.categorized_keywords?.[cat.id] || []}
                        onChange={(newTags) => {
                          setFormData(prev => {
                            const updatedCategorized = {
                              ...(prev.categorized_keywords || {}),
                              [cat.id]: newTags
                            };
                            return {
                              ...prev,
                              categorized_keywords: updatedCategorized,
                              keywords: Object.values(updatedCategorized).flat().filter(Boolean)
                            };
                          });
                        }}
                        placeholder={`e.g. ${cat.example}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 2: Target Customers & Markets + Operations & Competitive Edge (4 boxes in 1 row) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {KEYWORD_GROUPS.slice(1).map(group => (
                <div key={group.title}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-500 mb-3 px-1">
                    {group.title}
                  </h3>
                  <div className={`grid ${group.colsClass} gap-6`}>
                    {group.items.map(cat => (
                      <div key={cat.id} className="bg-slate-50 p-6 rounded-3xl border border-slate-200 flex flex-col transition-all hover:border-accent/30 hover:shadow-md">
                        <label className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-bold mb-6 flex justify-between items-center px-1">
                          {cat.label}
                        </label>
                        <div className="flex-1">
                          <TagInput
                            tags={formData.categorized_keywords?.[cat.id] || []}
                            onChange={(newTags) => {
                              setFormData(prev => {
                                const updatedCategorized = {
                                  ...(prev.categorized_keywords || {}),
                                  [cat.id]: newTags
                                };
                                return {
                                  ...prev,
                                  categorized_keywords: updatedCategorized,
                                  keywords: Object.values(updatedCategorized).flat().filter(Boolean)
                                };
                              });
                            }}
                            placeholder={`e.g. ${cat.example}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Section 3: Geographical & Industry Focus */}
        <div className="glass p-8 rounded-3xl shadow-xl relative">
          <div className="flex items-center gap-6 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <Globe className="text-blue-400" size={20} />
              </div>
              <h2 className="text-xl font-bold">Geographical & Industry Focus</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Left Column: Geographies */}
            <div>
              <label className="form-label flex items-center gap-2 mb-4">
                <Globe size={16} className="text-slate-400" />
                Geographical Focus
              </label>
              <div className="geo-tree" style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                {geoLoading ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.875rem' }}>
                    Loading geography data...
                  </div>
                ) : geoError ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: '#f87171', fontSize: '0.875rem' }}>
                    {geoError}
                  </div>
                ) : (
                  geoTree.map((continent, coIdx) => {
                    const isLastContinent = coIdx === geoTree.length - 1;
                    const allContinentKeys = continent.countries.flatMap(c => c.states.map(s => makeStateKey(c.code, s)));
                    const allContSelected = allContinentKeys.length > 0 && allContinentKeys.every(k => formData.locations.includes(k));
                    const someContSelected = allContinentKeys.some(k => formData.locations.includes(k)) && !allContSelected;
                    const isContExpanded = expandedContinents.has(continent.name);

                    return (
                      <div key={continent.name} className={`geo-branch ${isLastContinent ? 'geo-branch-last' : ''}`}>
                        <div className="geo-row group">
                          <button
                            type="button"
                            onClick={(e) => toggleContinentExpand(e, continent.name)}
                            className={`geo-expand-btn ${isContExpanded ? 'expanded' : ''}`}
                          >
                            {isContExpanded ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
                          </button>
                          <div
                            className={`geo-check ${allContSelected ? 'checked' : someContSelected ? 'partial' : ''}`}
                            onClick={(e) => { e.stopPropagation(); handleContinentToggle(continent); }}
                          >
                            {allContSelected && <CheckCircle2 size={14} />}
                          </div>
                          <span className="geo-label-semi" onClick={() => handleContinentToggle(continent)}>
                            {continent.name}
                          </span>
                        </div>

                        {isContExpanded && (
                          <div className="geo-children">
                            {continent.countries.map((country, cIdx) => {
                              const isLastCountry = cIdx === continent.countries.length - 1;
                              const ctryKeys = country.states.map(s => makeStateKey(country.code, s));
                              const allCtrySelected = ctryKeys.length > 0 && ctryKeys.every(k => formData.locations.includes(k));
                              const someCtrySelected = ctryKeys.some(k => formData.locations.includes(k)) && !allCtrySelected;
                              const isCtryExpanded = expandedCountries.has(country.code);

                              return (
                                <div key={country.code} className={`geo-branch ${isLastCountry ? 'geo-branch-last' : ''}`}>
                                  <div className="geo-row group">
                                    <button
                                      type="button"
                                      onClick={(e) => toggleCountryExpand(e, country.code)}
                                      className={`geo-expand-btn ${isCtryExpanded ? 'expanded' : ''}`}
                                    >
                                      {isCtryExpanded ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
                                    </button>
                                    <div
                                      className={`geo-check-sm ${allCtrySelected ? 'checked' : someCtrySelected ? 'partial' : ''}`}
                                      onClick={() => handleCountryToggle(country)}
                                    >
                                      {allCtrySelected && <CheckCircle2 size={12} />}
                                    </div>
                                    <span className="geo-label-state" onClick={() => handleCountryToggle(country)}>
                                      {country.name}
                                    </span>
                                  </div>

                                  {isCtryExpanded && (
                                    <div className="geo-children">
                                      {country.states.map((stateName, sIdx) => {
                                        const isLastState = sIdx === country.states.length - 1;
                                        const stateKey = makeStateKey(country.code, stateName);
                                        const isStateSelected = formData.locations.includes(stateKey);
                                        return (
                                          <div key={stateKey} className={`geo-branch ${isLastState ? 'geo-branch-last' : ''}`}>
                                            <div className="geo-row group">
                                              <div className="geo-expand-spacer" />
                                              <div
                                                className={`geo-check-sm ${isStateSelected ? 'checked' : ''}`}
                                                onClick={() => handleStateToggle(country.code, stateName)}
                                              >
                                                {isStateSelected && <CheckCircle2 size={10} />}
                                              </div>
                                              <span
                                                className={`geo-label-state ${isStateSelected ? 'selected' : ''}`}
                                                onClick={() => handleStateToggle(country.code, stateName)}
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
                  })
                )}
              </div>
            </div>

            {/* Right Column: Industry Codes */}
            <div>
              <label className="form-label flex items-center gap-2 mb-4">
                <Briefcase size={16} className="text-slate-400" />
                NAICS Industry Codes
              </label>
              <div className="geo-tree" style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                {naicsLoading ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.875rem' }}>
                    Loading NAICS codes...
                  </div>
                ) : naicsError ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: '#f87171', fontSize: '0.875rem' }}>
                    {naicsError}
                  </div>
                ) : (
                  naicsSectors.map((sector, sIdx) => {
                    const isLastSector = sIdx === naicsSectors.length - 1;
                    const allSubCodes = [
                      ...sector.subsectors.map(s => s.code),
                      ...sector.subsectors.flatMap(s => (s.industryGroups || []).map(ig => ig.code))
                    ];
                    const allSelected = [sector.code, ...allSubCodes].every(c => formData.naics_codes.includes(c));
                    const someSelected = allSubCodes.some(c => formData.naics_codes.includes(c)) && !allSelected;
                    const isExpanded = expandedNaicsSectors.has(sector.code);

                    return (
                      <div key={sector.code} className={`geo-branch ${isLastSector ? 'geo-branch-last' : ''}`}>
                        <div className="geo-row group">
                          <button
                            type="button"
                            onClick={(e) => toggleNaicsSectorExpand(e, sector.code)}
                            className={`geo-expand-btn ${isExpanded ? 'expanded' : ''}`}
                          >
                            {isExpanded ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
                          </button>
                          <div
                            className={`geo-check-sm ${allSelected ? 'checked' : someSelected ? 'partial' : ''}`}
                            onClick={() => handleNaicsSectorToggle(sector)}
                          >
                            {allSelected && <CheckCircle2 size={12} />}
                          </div>
                          <span
                            className="geo-label-semi"
                            style={{ fontSize: '0.875rem' }}
                            onClick={() => handleNaicsSectorToggle(sector)}
                          >
                            <span style={{ color: 'var(--color-accent)', fontFamily: 'monospace', marginRight: '0.3rem' }}>{sector.code}</span>
                            {sector.name}
                          </span>
                        </div>

                        {isExpanded && (
                          <div className="geo-children">
                            {sector.subsectors.map((sub, ssIdx) => {
                              const isLastSub = ssIdx === sector.subsectors.length - 1;
                              const igCodes = (sub.industryGroups || []).map(ig => ig.code);
                              const isSubAllSelected = [sub.code, ...igCodes].every(c => formData.naics_codes.includes(c));
                              const isSubSomeSelected = igCodes.some(c => formData.naics_codes.includes(c)) && !isSubAllSelected;
                              const isSubExpanded = expandedNaicsSubsectors.has(sub.code);

                              return (
                                <div key={sub.code} className={`geo-branch ${isLastSub ? 'geo-branch-last' : ''}`}>
                                  <div className="geo-row group">
                                    {sub.industryGroups?.length > 0 ? (
                                      <button
                                        type="button"
                                        onClick={(e) => toggleNaicsSubsectorExpand(e, sub.code)}
                                        className={`geo-expand-btn ${isSubExpanded ? 'expanded' : ''}`}
                                      >
                                        {isSubExpanded ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
                                      </button>
                                    ) : (
                                      <div className="geo-expand-spacer" />
                                    )}
                                    <div
                                      className={`geo-check-sm ${isSubAllSelected ? 'checked' : isSubSomeSelected ? 'partial' : ''}`}
                                      onClick={() => handleNaicsSubsectorToggle(sector.code, sub)}
                                    >
                                      {isSubAllSelected && <CheckCircle2 size={10} />}
                                    </div>
                                    <span
                                      className={`geo-label-state ${isSubAllSelected ? 'selected' : ''}`}
                                      style={{ fontSize: '0.875rem' }}
                                      onClick={() => handleNaicsSubsectorToggle(sector.code, sub)}
                                    >
                                      <span style={{ color: 'var(--color-accent)', fontFamily: 'monospace', marginRight: '0.3rem' }}>{sub.code}</span>
                                      {sub.name}
                                    </span>
                                  </div>

                                  {isSubExpanded && sub.industryGroups && (
                                    <div className="geo-children">
                                      {sub.industryGroups.map((ig, igIdx) => {
                                        const isLastIg = igIdx === sub.industryGroups.length - 1;
                                        const isIgSelected = formData.naics_codes.includes(ig.code);
                                        return (
                                          <div key={ig.code} className={`geo-branch ${isLastIg ? 'geo-branch-last' : ''}`}>
                                            <div className="geo-row group">
                                              <div className="geo-expand-spacer" />
                                              <div
                                                className={`geo-check-sm ${isIgSelected ? 'checked' : ''}`}
                                                onClick={() => handleNaicsIndustryGroupToggle(sector.code, sub.code, ig.code)}
                                              >
                                                {isIgSelected && <CheckCircle2 size={8} />}
                                              </div>
                                              <span
                                                className={`geo-label-state ${isIgSelected ? 'selected' : ''}`}
                                                style={{ fontSize: '0.825rem', opacity: 0.9 }}
                                                onClick={() => handleNaicsIndustryGroupToggle(sector.code, sub.code, ig.code)}
                                              >
                                                <span style={{ color: 'var(--color-accent)', fontFamily: 'monospace', marginRight: '0.3rem' }}>{ig.code}</span>
                                                {ig.name}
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
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Strategic Considerations */}
        <div className="glass p-8 rounded-3xl shadow-xl relative">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center">
              <PieChart className="text-purple-400" size={20} />
            </div>
            <h2 className="text-xl font-bold">Strategic Considerations</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div>
              <label className="form-label mb-4">Preferred Transaction Types</label>
              <div className="space-y-6">
                {Object.entries(TRANSACTION_GROUPS).map(([groupName, types]) => (
                  <div key={groupName}>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{groupName}</h4>
                    <div className="grid grid-cols-1 gap-2 pl-2">
                      {types.map(type => (
                        <label key={type} className="flex items-center gap-3 cursor-pointer group">
                          <input
                            type="checkbox"
                            name="pref_transaction_type"
                            className="h-5 w-5 rounded border-slate-700 bg-slate-900 focus:ring-indigo-500 text-indigo-500"
                            checked={formData.pref_transaction_type?.includes(type)}
                            onChange={() => {
                              if (autoFilledFields.includes('pref_transaction_type')) {
                                setAutoFilledFields(prev => prev.filter(f => f !== 'pref_transaction_type'));
                              }
                              handlePrefTransactionToggle(type);
                            }}
                          />
                          <span className="text-sm transition-colors text-slate-700 group-hover:text-slate-900">
                            {type}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="form-label mb-6">Ownership Characteristics</label>
              <div className="grid grid-cols-1 gap-4">
                {[
                  { key: 'require_founder_owned', label: 'Founder-Owned' },
                  { key: 'require_family_owned', label: 'Family-Owned' },
                  { key: 'require_operator_owned', label: 'Operator-Owned' },
                  { key: 'require_female_owned', label: 'Female-Owned' },
                  { key: 'require_minority_owned', label: 'Minority-Owned' }
                ].map(pref => (
                  <label key={pref.key} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      name={pref.key}
                      className="h-5 w-5 rounded border-slate-700 bg-slate-900 focus:ring-indigo-500 text-indigo-500"
                      checked={!!formData[pref.key]}
                      onChange={(e) => {
                        if (autoFilledFields.includes(pref.key)) {
                          setAutoFilledFields(prev => prev.filter(f => f !== pref.key));
                        }
                        handleChange(e);
                      }}
                    />
                    <span className="text-sm transition-colors text-slate-700 group-hover:text-slate-900">
                      {pref.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-12 pt-8 border-t border-slate-200">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2">
                <label className="form-label flex items-center gap-2 mb-4">
                  <Tag size={16} className="text-slate-400" />
                  Ideal Reason for Sale
                </label>
                <TagInput
                  tags={formData.categorized_keywords?.reason_for_sale || formData.reason_for_sale || []}
                  onChange={(tags) => setFormData(prev => {
                    const updatedCategorized = {
                      ...(prev.categorized_keywords || {}),
                      reason_for_sale: tags
                    };
                    return {
                      ...prev,
                      categorized_keywords: updatedCategorized,
                      reason_for_sale: tags,
                      keywords: Object.values(updatedCategorized).flat().filter(Boolean)
                    };
                  })}
                  placeholder="e.g. Owner retirement, Growth capital, Corporate divestiture..."
                />
              </div>
              <div>
                <label className="form-label flex items-center gap-2 mb-4">
                  <Users size={16} className="text-slate-400" />
                  Owner / Management Transition Preference
                </label>
                <select
                  name="owner_transition"
                  className="form-input bg-white py-3 h-[46px]"
                  style={{ height: '46px' }}
                  value={formData.owner_transition || ''}
                  onChange={handleChange}
                >
                  <option value="">Any / Not Specified</option>
                  <option value="Flexible / open to discussion">Flexible / open to discussion</option>
                  <option value="Short transition only (0–12 months)">Short transition only (0–12 months)</option>
                  <option value="1–2 years">1–2 years</option>
                  <option value="3+ years">3+ years</option>
                </select>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Specify the transaction motivations and owner / management transition periods you are most interested in. This is displayed on your matches but does not affect the semantic score.
            </p>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
            <CheckCircle2 size={16} className="rotate-45" />
            {error}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-center items-center gap-6 py-10">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn-secondary px-12 py-4 text-lg font-bold border-slate-700 hover:border-slate-500 text-slate-400 hover:text-white transition-all h-auto"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary-emerald flex items-center gap-3 px-16 py-4 text-lg font-bold shadow-2xl shadow-emerald-500/20 group h-auto"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={20} />
            ) : (
              <>
                {isEditing ? 'Update Investment Criteria' : 'Save Investment Criteria'}
                <ChevronRight className="group-hover:translate-x-1 transition-transform" size={24} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
