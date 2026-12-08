import type { CategoryId, PayPeriod } from './types';

// Country data lives in countries.ts; re-exported here so existing imports keep working.
export { COUNTRIES, countryForLang, countryInfo, countryName, currencySymbol } from './countries';

/** Static reference data: categories, roles, skills, cities, countries. Display names live in i18n. */

export const CATEGORIES: { id: CategoryId; icon: string }[] = [
  { id: 'kitchen', icon: 'silverware-fork-knife' },
  { id: 'hospitality', icon: 'coffee' },
  { id: 'driving', icon: 'truck-delivery' },
  { id: 'trades', icon: 'hammer-wrench' },
  { id: 'retail', icon: 'storefront' },
  { id: 'healthcare', icon: 'medical-bag' },
  { id: 'cleaning', icon: 'broom' },
  { id: 'security', icon: 'shield-check' },
  { id: 'education', icon: 'school' },
  { id: 'office', icon: 'briefcase' },
  { id: 'tech', icon: 'laptop' },
  { id: 'warehouse', icon: 'warehouse' },
  { id: 'beauty', icon: 'content-cut' },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export const ROLES_BY_CATEGORY: Record<CategoryId, string[]> = {
  kitchen: ['head_chef', 'line_cook', 'kitchen_helper', 'baker'],
  hospitality: ['waiter', 'barista', 'hotel_receptionist', 'bartender'],
  driving: ['delivery_rider', 'van_driver', 'taxi_driver', 'truck_driver'],
  trades: ['electrician', 'plumber', 'carpenter', 'painter'],
  retail: ['shop_assistant', 'cashier', 'sales_executive'],
  healthcare: ['nurse', 'care_assistant', 'pharmacy_assistant'],
  cleaning: ['cleaner', 'housekeeper'],
  security: ['security_guard', 'cctv_operator'],
  education: ['teacher', 'tutor', 'nursery_assistant'],
  office: ['receptionist', 'accountant', 'admin_assistant', 'customer_support'],
  tech: ['software_developer', 'ui_designer', 'it_support'],
  warehouse: ['warehouse_operative', 'factory_operator', 'forklift_driver'],
  beauty: ['hairdresser', 'beautician', 'massage_therapist'],
};

/** Suggested skill keys per category (used as quick-pick chips in forms). */
export const SKILLS_BY_CATEGORY: Record<CategoryId, string[]> = {
  kitchen: ['food_hygiene', 'knife_skills', 'menu_planning', 'grill_station', 'baking', 'stock_control', 'plating', 'allergen_awareness', 'sauces', 'batch_cooking'],
  hospitality: ['customer_service', 'cash_handling', 'coffee_making', 'cocktails', 'upselling', 'time_management', 'table_service', 'pos_systems', 'teamwork', 'foreign_languages', 'complaint_handling'],
  driving: ['clean_licence', 'route_planning', 'vehicle_checks', 'navigation_apps', 'heavy_licence', 'defensive_driving', 'vehicle_maintenance', 'delivery_apps', 'loading_unloading'],
  trades: ['wiring', 'pipework', 'joinery', 'finishing', 'safety_certified', 'blueprint_reading', 'tiling', 'plastering', 'welding', 'power_tools', 'measuring'],
  retail: ['customer_service', 'cash_handling', 'merchandising', 'upselling', 'inventory', 'stock_replenishment', 'visual_display', 'product_knowledge', 'pos_systems'],
  healthcare: ['first_aid', 'patient_care', 'medication_support', 'empathy', 'personal_care', 'mobility_support', 'record_keeping', 'dementia_care', 'vital_signs'],
  cleaning: ['deep_cleaning', 'equipment_handling', 'time_management', 'attention_detail', 'laundry', 'window_cleaning', 'chemical_safety', 'floor_care'],
  security: ['patrol', 'surveillance', 'conflict_resolution', 'first_aid', 'access_control', 'report_writing', 'crowd_control'],
  education: ['lesson_planning', 'classroom_management', 'safeguarding', 'patience', 'communication', 'child_development', 'assessment', 'parent_communication', 'special_needs'],
  office: ['bookkeeping', 'excel', 'communication', 'scheduling', 'data_entry', 'typing', 'email_writing', 'filing', 'word_processing', 'crm'],
  tech: ['javascript', 'react', 'figma', 'troubleshooting', 'sql', 'python', 'html_css', 'git', 'typescript', 'networking'],
  warehouse: ['forklift_licence', 'picking_packing', 'inventory', 'machine_operation', 'safety_certified', 'pallet_jack', 'quality_checks', 'shipping_receiving'],
  beauty: ['haircutting', 'colouring', 'skincare', 'nail_art', 'massage', 'makeup', 'waxing', 'barbering', 'hygiene_standards'],
};

/** Categories whose skills transfer well. Used by ThirdWheel's "also open to" fix. */
export const RELATED: Record<CategoryId, CategoryId[]> = {
  kitchen: ['hospitality', 'warehouse'],
  hospitality: ['kitchen', 'retail'],
  driving: ['warehouse', 'retail'],
  trades: ['warehouse', 'cleaning'],
  retail: ['hospitality', 'office'],
  healthcare: ['education', 'cleaning'],
  cleaning: ['hospitality', 'warehouse'],
  security: ['retail', 'driving'],
  education: ['office', 'healthcare'],
  office: ['retail', 'tech'],
  tech: ['office'],
  warehouse: ['driving', 'trades'],
  beauty: ['retail', 'hospitality'],
};

/** City suggestions per country (quick-pick chips). Any city can still be typed; this is just a shortcut. */
export const CITIES: Record<string, string[]> = {
  GB: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow', 'Bristol'],
  ES: ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao'],
  IN: ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Pune', 'Jaipur', 'Chennai', 'Kolkata', 'Ahmedabad', 'Lucknow'],
  US: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Miami', 'Phoenix'],
  CA: ['Toronto', 'Vancouver', 'Calgary', 'Montreal'],
  AU: ['Sydney', 'Melbourne', 'Brisbane', 'Perth'],
  AE: ['Dubai', 'Abu Dhabi', 'Sharjah'],
  PK: ['Karachi', 'Lahore', 'Islamabad'],
  BD: ['Dhaka', 'Chattogram', 'Khulna'],
  NP: ['Kathmandu', 'Pokhara'],
  LK: ['Colombo', 'Kandy'],
  NG: ['Lagos', 'Abuja', 'Kano'],
  KE: ['Nairobi', 'Mombasa'],
  ZA: ['Johannesburg', 'Cape Town', 'Durban'],
  PH: ['Manila', 'Cebu', 'Davao'],
  ID: ['Jakarta', 'Surabaya', 'Bandung'],
  SG: ['Singapore'],
  DE: ['Berlin', 'Munich', 'Hamburg', 'Frankfurt'],
  FR: ['Paris', 'Lyon', 'Marseille'],
  IT: ['Rome', 'Milan', 'Naples'],
  BR: ['São Paulo', 'Rio de Janeiro', 'Brasília'],
  MX: ['Mexico City', 'Guadalajara', 'Monterrey'],
  SA: ['Riyadh', 'Jeddah'],
  TR: ['Istanbul', 'Ankara', 'Izmir'],
  EG: ['Cairo', 'Alexandria'],
};

export const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship'] as const;
export const PAY_PERIODS: PayPeriod[] = ['hour', 'month', 'year'];
