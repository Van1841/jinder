import { countryInfo } from './catalog';
import { PASS_PCT, gradeFor } from './skilltest';
import type { CandidateProfile, Candidate, CategoryId, CountryCode, Job, JobType, PayPeriod, TestResult } from './types';

/**
 * Demo data. Every company and person below is fictional.
 * Pay figures are illustrative, not official market data.
 */

const job = (
  id: string,
  company: string,
  roleKey: string,
  category: CategoryId,
  country: CountryCode,
  city: string,
  type: JobType,
  min: number,
  max: number,
  period: PayPeriod,
  skills: string[],
  minExp: number,
  maxExp?: number,
  remote = false,
  hours?: [number, number],
): Job => ({
  id,
  companyId: 'seed',
  company,
  roleKey,
  category,
  country,
  city,
  remote,
  type,
  pay: { min, max, currency: countryInfo(country).currency, period },
  skills,
  minExp,
  maxExp,
  hours: hours ? { min: hours[0], max: hours[1] } : undefined,
});

export const SEED_JOBS: Job[] = [
  // kitchen
  job('sj01', 'Harbour & Co', 'head_chef', 'kitchen', 'GB', 'London', 'full_time', 38000, 46000, 'year', ['menu_planning', 'food_hygiene', 'stock_control'], 5),
  job('sj02', 'Casa Marisol', 'line_cook', 'kitchen', 'ES', 'Barcelona', 'full_time', 19000, 23000, 'year', ['grill_station', 'knife_skills', 'food_hygiene'], 1, 5),
  job('sj03', 'Spice Route Kitchen', 'line_cook', 'kitchen', 'IN', 'Mumbai', 'full_time', 20000, 30000, 'month', ['food_hygiene', 'grill_station', 'knife_skills'], 1, 6),
  job('sj04', 'Golden Crust Bakery', 'baker', 'kitchen', 'GB', 'Manchester', 'part_time', 12.8, 14.5, 'hour', ['baking', 'food_hygiene'], 0, 4),
  job('sj05', 'Tandoor Nights', 'kitchen_helper', 'kitchen', 'IN', 'Delhi', 'full_time', 14000, 18000, 'month', ['food_hygiene', 'time_management'], 0, 2),
  // hospitality
  job('sj06', 'The Copper Kettle', 'barista', 'hospitality', 'GB', 'Leeds', 'part_time', 12.5, 13.5, 'hour', ['coffee_making', 'customer_service', 'cash_handling'], 0, 3),
  job('sj07', 'Hotel Alameda', 'hotel_receptionist', 'hospitality', 'ES', 'Madrid', 'full_time', 20000, 25000, 'year', ['customer_service', 'communication', 'cash_handling'], 1),
  job('sj08', 'Grand Meridian Hotel', 'waiter', 'hospitality', 'IN', 'Bengaluru', 'full_time', 15000, 22000, 'month', ['customer_service', 'upselling', 'time_management'], 0, 3),
  job('sj09', 'Blue Anchor Pub', 'bartender', 'hospitality', 'GB', 'Glasgow', 'part_time', 13, 15, 'hour', ['cocktails', 'customer_service', 'cash_handling'], 1, 6),
  // driving
  job('sj10', 'SwiftDrop', 'delivery_rider', 'driving', 'IN', 'Pune', 'full_time', 18000, 30000, 'month', ['navigation_apps', 'clean_licence', 'time_management'], 0, 4),
  job('sj11', 'CityLink Couriers', 'van_driver', 'driving', 'GB', 'Birmingham', 'full_time', 25000, 31000, 'year', ['clean_licence', 'route_planning', 'vehicle_checks'], 1),
  job('sj12', 'Transportes Levante', 'truck_driver', 'driving', 'ES', 'Valencia', 'full_time', 24000, 32000, 'year', ['heavy_licence', 'route_planning', 'vehicle_checks'], 2),
  job('sj13', 'RideEasy Cabs', 'taxi_driver', 'driving', 'IN', 'Jaipur', 'full_time', 20000, 32000, 'month', ['clean_licence', 'navigation_apps', 'customer_service'], 0, 8),
  // trades
  job('sj14', 'BrightWire Services', 'electrician', 'trades', 'GB', 'Bristol', 'full_time', 34000, 44000, 'year', ['wiring', 'safety_certified', 'blueprint_reading'], 3),
  job('sj15', 'AquaFix', 'plumber', 'trades', 'ES', 'Seville', 'full_time', 21000, 28000, 'year', ['pipework', 'safety_certified'], 2),
  job('sj16', 'Shree Interiors', 'carpenter', 'trades', 'IN', 'Hyderabad', 'full_time', 22000, 35000, 'month', ['joinery', 'blueprint_reading'], 2),
  job('sj17', 'FreshCoat Painters', 'painter', 'trades', 'GB', 'London', 'contract', 13, 16, 'hour', ['finishing', 'attention_detail'], 0, 5),
  // retail
  job('sj18', 'Daily Basket', 'shop_assistant', 'retail', 'GB', 'Manchester', 'part_time', 12.2, 13, 'hour', ['customer_service', 'merchandising', 'cash_handling'], 0, 3),
  job('sj19', 'Moda Centro', 'sales_executive', 'retail', 'ES', 'Madrid', 'full_time', 18000, 26000, 'year', ['upselling', 'customer_service', 'communication'], 1),
  job('sj20', 'MegaMart', 'cashier', 'retail', 'IN', 'Delhi', 'full_time', 13000, 17000, 'month', ['cash_handling', 'customer_service'], 0, 3),
  // healthcare
  job('sj21', 'Willow Care Home', 'care_assistant', 'healthcare', 'GB', 'Leeds', 'full_time', 24000, 27000, 'year', ['patient_care', 'empathy', 'first_aid'], 0),
  job('sj22', 'Clínica Sol', 'nurse', 'healthcare', 'ES', 'Valencia', 'full_time', 27000, 36000, 'year', ['patient_care', 'medication_support', 'first_aid'], 2),
  job('sj23', 'CityCare Hospital', 'nurse', 'healthcare', 'IN', 'Chennai', 'full_time', 25000, 40000, 'month', ['patient_care', 'medication_support', 'empathy'], 1),
  // cleaning
  job('sj24', 'SparkleHome', 'cleaner', 'cleaning', 'GB', 'London', 'part_time', 12.8, 14, 'hour', ['deep_cleaning', 'equipment_handling', 'time_management'], 0, 5),
  job('sj25', 'Limpio Hoteles', 'housekeeper', 'cleaning', 'ES', 'Barcelona', 'full_time', 17500, 21000, 'year', ['deep_cleaning', 'attention_detail'], 0, 5),
  job('sj26', 'CleanNest Services', 'housekeeper', 'cleaning', 'IN', 'Mumbai', 'full_time', 14000, 20000, 'month', ['deep_cleaning', 'time_management'], 0, 5),
  // security
  job('sj27', 'SafeGate Security', 'security_guard', 'security', 'IN', 'Bengaluru', 'full_time', 17000, 24000, 'month', ['patrol', 'surveillance', 'conflict_resolution'], 0, 10),
  job('sj28', 'Sentinel Events', 'security_guard', 'security', 'GB', 'Manchester', 'part_time', 13, 15, 'hour', ['patrol', 'conflict_resolution', 'first_aid'], 0, 8),
  job('sj29', 'Vigilia Centros', 'cctv_operator', 'security', 'ES', 'Madrid', 'full_time', 19000, 24000, 'year', ['surveillance', 'attention_detail'], 1),
  // education
  job('sj30', 'Oakfield Primary', 'teacher', 'education', 'GB', 'Birmingham', 'full_time', 31000, 42000, 'year', ['lesson_planning', 'classroom_management', 'safeguarding'], 2),
  job('sj31', 'Little Stars Nursery', 'nursery_assistant', 'education', 'GB', 'Bristol', 'full_time', 12.2, 13.5, 'hour', ['safeguarding', 'patience', 'first_aid'], 0, 4),
  job('sj32', 'Brightpath Tutors', 'tutor', 'education', 'IN', 'Pune', 'part_time', 15000, 30000, 'month', ['lesson_planning', 'patience', 'communication'], 1, undefined, true),
  // office
  job('sj33', 'Ledger & Co', 'accountant', 'office', 'GB', 'London', 'full_time', 32000, 45000, 'year', ['bookkeeping', 'excel', 'communication'], 3),
  job('sj34', 'Gestoría Norte', 'admin_assistant', 'office', 'ES', 'Bilbao', 'full_time', 18000, 23000, 'year', ['data_entry', 'excel', 'communication'], 0, 4),
  job('sj35', 'HelpDesk Hub', 'customer_support', 'office', 'IN', 'Hyderabad', 'full_time', 18000, 28000, 'month', ['communication', 'data_entry', 'patience'], 0, 4, true),
  // tech
  job('sj36', 'Pixelforge', 'software_developer', 'tech', 'IN', 'Bengaluru', 'full_time', 70000, 120000, 'month', ['javascript', 'react', 'sql'], 2),
  job('sj37', 'Nimbus Digital', 'ui_designer', 'tech', 'GB', 'Manchester', 'full_time', 32000, 45000, 'year', ['figma', 'communication'], 2, undefined, true),
  job('sj38', 'TecnoAyuda', 'it_support', 'tech', 'ES', 'Seville', 'full_time', 20000, 27000, 'year', ['troubleshooting', 'communication'], 0, 5),
  // warehouse
  job('sj39', 'PackRight Logistics', 'warehouse_operative', 'warehouse', 'GB', 'Birmingham', 'full_time', 12.4, 13.6, 'hour', ['picking_packing', 'inventory', 'safety_certified'], 0, 4),
  job('sj40', 'Almacenes Ibérica', 'forklift_driver', 'warehouse', 'ES', 'Valencia', 'full_time', 20000, 26000, 'year', ['forklift_licence', 'safety_certified', 'inventory'], 1),
  job('sj41', 'Bharat Components', 'factory_operator', 'warehouse', 'IN', 'Pune', 'full_time', 16000, 24000, 'month', ['machine_operation', 'safety_certified'], 0, 6),
  // beauty
  job('sj42', 'Shear Studio', 'hairdresser', 'beauty', 'GB', 'Glasgow', 'full_time', 22000, 30000, 'year', ['haircutting', 'colouring', 'customer_service'], 2),
  job('sj43', 'Glow Beauty Lounge', 'beautician', 'beauty', 'IN', 'Delhi', 'full_time', 15000, 26000, 'month', ['skincare', 'nail_art', 'customer_service'], 1),
  job('sj44', 'Belleza Spa', 'massage_therapist', 'beauty', 'ES', 'Barcelona', 'full_time', 20000, 28000, 'year', ['massage', 'skincare'], 1),
];

const cand = (
  id: string,
  name: string,
  roleKey: string,
  category: CategoryId,
  country: CountryCode,
  city: string,
  experience: number,
  skills: string[],
  salary: number,
  period: PayPeriod,
): Candidate => ({
  id,
  name,
  roleKey,
  category,
  country,
  city,
  experience,
  experienceMonths: 0,
  skills,
  salary,
  period,
  bio: '',
  scope: 'city',
  alsoOpenTo: [],
  jobTypes: [],
  hoursPerWeek: 0,
});

export const SEED_CANDIDATES: Candidate[] = [
  cand('sc01', 'Priya Nair', 'line_cook', 'kitchen', 'IN', 'Mumbai', 3, ['food_hygiene', 'grill_station', 'knife_skills'], 26000, 'month'),
  cand('sc02', 'Marcus Reid', 'head_chef', 'kitchen', 'GB', 'London', 8, ['menu_planning', 'stock_control', 'food_hygiene'], 42000, 'year'),
  cand('sc03', 'Lucía Fernández', 'hotel_receptionist', 'hospitality', 'ES', 'Madrid', 2, ['customer_service', 'communication'], 21500, 'year'),
  cand('sc04', 'Arjun Mehta', 'delivery_rider', 'driving', 'IN', 'Pune', 2, ['navigation_apps', 'clean_licence'], 24000, 'month'),
  cand('sc05', 'Tom Hartley', 'electrician', 'trades', 'GB', 'Bristol', 6, ['wiring', 'safety_certified', 'blueprint_reading'], 40000, 'year'),
  cand('sc06', 'Carmen Ruiz', 'nurse', 'healthcare', 'ES', 'Valencia', 4, ['patient_care', 'medication_support', 'first_aid'], 31000, 'year'),
  cand('sc07', 'Fatima Khan', 'teacher', 'education', 'GB', 'Birmingham', 5, ['lesson_planning', 'classroom_management', 'safeguarding'], 36000, 'year'),
  cand('sc08', 'Ravi Kumar', 'security_guard', 'security', 'IN', 'Bengaluru', 5, ['patrol', 'surveillance'], 21000, 'month'),
  cand('sc09', 'Sophie Turner', 'shop_assistant', 'retail', 'GB', 'Manchester', 1, ['customer_service', 'cash_handling'], 12.6, 'hour'),
  cand('sc10', 'Diego Alvarez', 'truck_driver', 'driving', 'ES', 'Valencia', 7, ['heavy_licence', 'route_planning', 'vehicle_checks'], 29000, 'year'),
  cand('sc11', 'Anjali Sharma', 'accountant', 'office', 'IN', 'Hyderabad', 4, ['bookkeeping', 'excel'], 45000, 'month'),
  cand('sc12', 'Jack Wilson', 'warehouse_operative', 'warehouse', 'GB', 'Birmingham', 3, ['picking_packing', 'safety_certified'], 13, 'hour'),
  cand('sc13', 'Elena Castro', 'hairdresser', 'beauty', 'ES', 'Barcelona', 4, ['haircutting', 'colouring'], 25000, 'year'),
  cand('sc14', 'Sunita Devi', 'housekeeper', 'cleaning', 'IN', 'Mumbai', 6, ['deep_cleaning', 'attention_detail'], 16000, 'month'),
  cand('sc15', 'Aisha Patel', 'software_developer', 'tech', 'IN', 'Bengaluru', 3, ['javascript', 'react', 'sql'], 95000, 'month'),
  cand('sc16', "Liam O'Connor", 'plumber', 'trades', 'GB', 'London', 9, ['pipework', 'safety_certified'], 45000, 'year'),
  cand('sc17', 'Mohammed Iqbal', 'baker', 'kitchen', 'GB', 'Manchester', 2, ['baking', 'food_hygiene'], 13.2, 'hour'),
  cand('sc18', 'Pablo Navarro', 'waiter', 'hospitality', 'ES', 'Seville', 3, ['customer_service', 'upselling'], 20000, 'year'),
  cand('sc19', 'Kavya Reddy', 'customer_support', 'office', 'IN', 'Hyderabad', 2, ['communication', 'data_entry'], 22000, 'month'),
  cand('sc20', 'Hannah Clarke', 'care_assistant', 'healthcare', 'GB', 'Leeds', 4, ['patient_care', 'empathy', 'first_aid'], 26000, 'year'),
];

/* ---- demo jobs around the world (fictional employers, illustrative pay in local currency) ---- */
SEED_JOBS.push(
  job('sj45', 'Brightside Diner', 'line_cook', 'kitchen', 'US', 'Chicago', 'full_time', 17, 21, 'hour', ['food_hygiene', 'grill_station', 'knife_skills'], 1, 6),
  job('sj46', 'MetroDrive Delivery', 'delivery_rider', 'driving', 'US', 'Houston', 'part_time', 15, 22, 'hour', ['navigation_apps', 'delivery_apps', 'time_management'], 0, 3, false, [15, 30]),
  job('sj47', 'Lone Star Electric', 'electrician', 'trades', 'US', 'Phoenix', 'full_time', 62000, 82000, 'year', ['wiring', 'safety_certified', 'blueprint_reading'], 3),
  job('sj48', 'CareWell Home Health', 'care_assistant', 'healthcare', 'US', 'Miami', 'full_time', 32000, 40000, 'year', ['patient_care', 'personal_care', 'empathy'], 0),
  job('sj49', 'Maple Roast Cafe', 'barista', 'hospitality', 'CA', 'Toronto', 'part_time', 16, 19, 'hour', ['coffee_making', 'customer_service', 'pos_systems'], 0, 3, false, [15, 28]),
  job('sj50', 'NorthBuild', 'carpenter', 'trades', 'CA', 'Vancouver', 'full_time', 52000, 72000, 'year', ['joinery', 'measuring', 'power_tools'], 2),
  job('sj51', 'Harbourside Hotel', 'hotel_receptionist', 'hospitality', 'AU', 'Sydney', 'full_time', 55000, 68000, 'year', ['customer_service', 'communication', 'pos_systems'], 1),
  job('sj52', 'OzFresh Warehousing', 'warehouse_operative', 'warehouse', 'AU', 'Melbourne', 'full_time', 54000, 66000, 'year', ['picking_packing', 'pallet_jack', 'safety_certified'], 0, 4),
  job('sj53', 'Gulf Gourmet', 'head_chef', 'kitchen', 'AE', 'Dubai', 'full_time', 9000, 16000, 'month', ['menu_planning', 'plating', 'stock_control'], 5),
  job('sj54', 'Desert Rose Spa', 'massage_therapist', 'beauty', 'AE', 'Dubai', 'full_time', 3500, 6000, 'month', ['massage', 'hygiene_standards', 'skincare'], 1),
  job('sj55', 'Skyline Security', 'security_guard', 'security', 'AE', 'Abu Dhabi', 'full_time', 2200, 3500, 'month', ['patrol', 'access_control', 'report_writing'], 0, 10),
  job('sj56', 'Karachi Kebab House', 'line_cook', 'kitchen', 'PK', 'Karachi', 'full_time', 45000, 70000, 'month', ['grill_station', 'food_hygiene', 'batch_cooking'], 1),
  job('sj57', 'Lahore Logistics', 'truck_driver', 'driving', 'PK', 'Lahore', 'full_time', 55000, 85000, 'month', ['heavy_licence', 'route_planning', 'vehicle_checks'], 2),
  job('sj58', 'Dhaka Garments Ltd', 'factory_operator', 'warehouse', 'BD', 'Dhaka', 'full_time', 14000, 22000, 'month', ['machine_operation', 'quality_checks', 'safety_certified'], 0, 5),
  job('sj59', 'Padma Tutors', 'tutor', 'education', 'BD', 'Dhaka', 'part_time', 8000, 20000, 'month', ['lesson_planning', 'patience', 'communication'], 1, undefined, true, [6, 15]),
  job('sj60', 'Himal Trek Lodge', 'kitchen_helper', 'kitchen', 'NP', 'Kathmandu', 'full_time', 18000, 28000, 'month', ['food_hygiene', 'teamwork'], 0, 3),
  job('sj61', 'Ceylon Tea Rooms', 'waiter', 'hospitality', 'LK', 'Colombo', 'full_time', 45000, 70000, 'month', ['table_service', 'customer_service', 'foreign_languages'], 0, 4),
  job('sj62', 'Lagos Fresh Foods', 'cashier', 'retail', 'NG', 'Lagos', 'full_time', 90000, 140000, 'month', ['cash_handling', 'pos_systems', 'customer_service'], 0, 3),
  job('sj63', 'Naija Wheels', 'taxi_driver', 'driving', 'NG', 'Abuja', 'full_time', 120000, 220000, 'month', ['clean_licence', 'navigation_apps', 'customer_service'], 0, 8),
  job('sj64', 'Savannah Safari Lodge', 'housekeeper', 'cleaning', 'KE', 'Nairobi', 'full_time', 18000, 28000, 'month', ['deep_cleaning', 'laundry', 'attention_detail'], 0, 5),
  job('sj65', 'Cape Winelands Estate', 'bartender', 'hospitality', 'ZA', 'Cape Town', 'full_time', 9000, 14000, 'month', ['cocktails', 'customer_service', 'cash_handling'], 1, 6),
  job('sj66', 'Jozi Plumbing Co', 'plumber', 'trades', 'ZA', 'Johannesburg', 'full_time', 14000, 24000, 'month', ['pipework', 'safety_certified', 'measuring'], 2),
  job('sj67', 'Manila Contact Hub', 'customer_support', 'office', 'PH', 'Manila', 'full_time', 22000, 32000, 'month', ['communication', 'typing', 'crm'], 0, 4),
  job('sj68', 'Cebu Beach Resort', 'massage_therapist', 'beauty', 'PH', 'Cebu', 'full_time', 15000, 24000, 'month', ['massage', 'hygiene_standards'], 1),
  job('sj69', 'Warung Nusantara', 'line_cook', 'kitchen', 'ID', 'Jakarta', 'full_time', 4000000, 6000000, 'month', ['grill_station', 'food_hygiene', 'sauces'], 1),
  job('sj70', 'RideKita', 'delivery_rider', 'driving', 'ID', 'Bandung', 'part_time', 2500000, 4500000, 'month', ['navigation_apps', 'delivery_apps'], 0, 3, false, [20, 35]),
  job('sj71', 'Marina Bay Dental', 'receptionist', 'office', 'SG', 'Singapore', 'full_time', 2800, 3600, 'month', ['communication', 'scheduling', 'crm'], 1),
  job('sj72', 'Baeckerei Sonnenschein', 'baker', 'kitchen', 'DE', 'Berlin', 'full_time', 28000, 34000, 'year', ['baking', 'food_hygiene', 'stock_control'], 1),
  job('sj73', 'Rhein Logistik', 'forklift_driver', 'warehouse', 'DE', 'Frankfurt', 'full_time', 31000, 38000, 'year', ['forklift_licence', 'safety_certified', 'inventory'], 1),
  job('sj74', 'Maison Lumiere', 'waiter', 'hospitality', 'FR', 'Paris', 'full_time', 22000, 28000, 'year', ['table_service', 'customer_service', 'foreign_languages'], 0, 5),
  job('sj75', 'Trattoria Bella', 'line_cook', 'kitchen', 'IT', 'Rome', 'full_time', 20000, 26000, 'year', ['sauces', 'knife_skills', 'food_hygiene'], 1),
  job('sj76', 'Sabor Brasil', 'line_cook', 'kitchen', 'BR', 'São Paulo', 'full_time', 2200, 3200, 'month', ['grill_station', 'food_hygiene', 'batch_cooking'], 1),
  job('sj77', 'Rio Beauty Studio', 'hairdresser', 'beauty', 'BR', 'Rio de Janeiro', 'full_time', 2500, 4500, 'month', ['haircutting', 'colouring', 'customer_service'], 1),
  job('sj78', 'Casa Maya', 'bartender', 'hospitality', 'MX', 'Mexico City', 'full_time', 9000, 14000, 'month', ['cocktails', 'customer_service', 'cash_handling'], 1),
  job('sj79', 'Monterrey Metal', 'factory_operator', 'warehouse', 'MX', 'Monterrey', 'full_time', 11000, 16000, 'month', ['machine_operation', 'quality_checks', 'safety_certified'], 0, 5),
  job('sj80', 'Riyadh Mart', 'shop_assistant', 'retail', 'SA', 'Riyadh', 'full_time', 2800, 4000, 'month', ['customer_service', 'product_knowledge', 'pos_systems'], 0, 3),
  job('sj81', 'Anadolu Bakery', 'baker', 'kitchen', 'TR', 'Istanbul', 'full_time', 28000, 42000, 'month', ['baking', 'food_hygiene', 'batch_cooking'], 1),
  job('sj82', 'Nile Bites', 'cashier', 'retail', 'EG', 'Cairo', 'full_time', 6500, 9500, 'month', ['cash_handling', 'customer_service', 'typing'], 0, 3),
  job('sj83', 'Cloudly', 'software_developer', 'tech', 'US', 'Remote', 'full_time', 85000, 130000, 'year', ['javascript', 'typescript', 'git'], 2, undefined, true),
  job('sj84', 'PixelNest', 'ui_designer', 'tech', 'CA', 'Remote', 'full_time', 65000, 90000, 'year', ['figma', 'html_css'], 2, undefined, true),
);

/* ---- weekly hours on offer (part-time and contract jobs) ---- */
const JOB_HOURS: Record<string, [number, number]> = {
  sj04: [20, 30], sj06: [16, 24], sj09: [12, 24], sj17: [20, 40], sj18: [16, 24],
  sj24: [10, 20], sj28: [12, 30], sj32: [6, 15],
};
for (const j of SEED_JOBS) {
  const h = JOB_HOURS[j.id];
  if (h) j.hours = { min: h[0], max: h[1] };
}

/* ---- what each fictional candidate is looking for, and what they can prove ---- */
const PREFS: Record<string, { types: JobType[]; hours?: number; test?: [CategoryId, number]; video?: boolean }> = {
  sc01: { types: ['full_time'], test: ['kitchen', 80], video: true },
  sc02: { types: ['full_time'], test: ['kitchen', 100], video: true },
  sc03: { types: ['full_time', 'part_time'], hours: 25, test: ['hospitality', 60] },
  sc04: { types: ['full_time', 'part_time'], hours: 30 },
  sc05: { types: ['full_time', 'contract'], test: ['trades', 80], video: true },
  sc06: { types: ['full_time'], test: ['healthcare', 100] },
  sc07: { types: ['full_time'], test: ['education', 80], video: true },
  sc08: { types: ['full_time', 'part_time'], hours: 30, test: ['security', 60] },
  sc09: { types: ['part_time'], hours: 16, test: ['retail', 40] },
  sc10: { types: ['full_time', 'contract'], test: ['driving', 100] },
  sc11: { types: ['full_time'], test: ['office', 80] },
  sc12: { types: ['full_time', 'part_time'], hours: 20 },
  sc13: { types: ['full_time', 'part_time'], hours: 25, test: ['beauty', 80], video: true },
  sc14: { types: ['part_time', 'full_time'], hours: 20, test: ['cleaning', 60] },
  sc15: { types: ['full_time', 'contract'], test: ['tech', 100], video: true },
  sc16: { types: ['contract', 'full_time'], test: ['trades', 80] },
  sc17: { types: ['part_time'], hours: 20, test: ['kitchen', 60] },
  sc18: { types: ['part_time', 'full_time'], hours: 24, test: ['hospitality', 80] },
  sc19: { types: ['full_time'], test: ['office', 80] },
  sc20: { types: ['full_time', 'part_time'], hours: 30, test: ['healthcare', 60], video: true },
};

export const SEED_VIDEO = new Set<string>();
/** Fictional candidates who "have a CV". There is no real file behind these. */
export const SEED_RESUME = new Set<string>(['sc01', 'sc02', 'sc05', 'sc07', 'sc11', 'sc15', 'sc16', 'sc20']);
const SEED_MONTHS: Record<string, number> = { sc01: 4, sc03: 7, sc09: 6, sc13: 8, sc17: 3, sc19: 10 };
export const SEED_TESTS: TestResult[] = [];
for (const c of SEED_CANDIDATES) {
  const p = PREFS[c.id];
  if (!p) continue;
  c.jobTypes = p.types;
  c.hoursPerWeek = p.hours ?? 0;
  c.experienceMonths = SEED_MONTHS[c.id] ?? 0;
  if (p.video) SEED_VIDEO.add(c.id);
  if (p.test) {
    const [category, pct] = p.test;
    SEED_TESTS.push({ userId: c.id, category, correct: pct / 20, total: 5, pct, grade: gradeFor(pct), passed: pct >= PASS_PCT, at: 1_790_000_000_000 });
  }
}

export type { CandidateProfile };
