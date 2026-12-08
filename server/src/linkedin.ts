/**
 * Turns whatever a person typed (a LinkedIn link, a link without https, or just their ID) into one clean
 * https://www.linkedin.com/in/<id> (or /company/<id>) address, or null if it is not a LinkedIn profile.
 * Only these clean addresses are ever stored or shown as links, so a pasted "javascript:" or look-alike
 * domain can never reach the admin page.
 */
const BARE = /^[A-Za-z0-9][A-Za-z0-9_%-]{2,99}$/;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_%.-]{2,99}$/;

export function normalizeLinkedIn(input: string, role: 'candidate' | 'company' = 'candidate'): string | null {
  const s = input.trim();
  if (!s || s.length > 200) return null;
  if (BARE.test(s)) return `https://www.linkedin.com/${role === 'company' ? 'company' : 'in'}/${s}`;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (!/^(www\.|[a-z]{2,3}\.)?linkedin\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(in|company|pub)\/([^/]+)/i);
  if (!m || !SEGMENT.test(m[2])) return null;
  return `https://www.linkedin.com/${m[1].toLowerCase() === 'company' ? 'company' : 'in'}/${m[2]}`;
}
