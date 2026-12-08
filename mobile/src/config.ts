/**
 * One switch for all fictional demo content: the sample jobs and candidates, and the "they swipe back at
 * random" behaviour that lets you try matching alone. Set to false when real companies and candidates exist
 * and every demo job, candidate and fake match disappears. Nothing else needs to change.
 */
export const DEMO_DATA = false;

/**
 * Real job postings from outside job sources (Remotive, Adzuna...), served by our own server from a cache.
 * Set to false to hide them. With no server or no job source configured there are simply none to show.
 */
export const EXTERNAL_JOBS = true;

/**
 * True while accounts and data are stored only on the phone (no backend yet). Shows a clear banner on sign-up.
 * Set to false once a real backend holds accounts.
 */
export const LOCAL_ACCOUNTS = false;
