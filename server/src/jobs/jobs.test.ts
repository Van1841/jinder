import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { clean, countryFromText, htmlToText, inferCategory, inferType, parseSalary, payFromYearly, remoteWhere, safeUrl, toMillis } from './model.js';
import { adzuna, jobicy, mapAdzuna, mapArbeitnow, mapJobicy, mapJooble, mapRemoteOk, mapReed, mapFindwork, mapHimalayas, mapUsaJobs, mapRemotive, mapWeWorkRemotely, mapWorkingNomads, providersFromEnv, type Provider } from './providers.js';
import { createJobSync } from './sync.js';

vi.spyOn(console, 'log').mockImplementation(() => {});
const NOW = Date.parse('2026-12-03T10:00:00Z');

describe('text helpers', () => {
  it('turns HTML into short plain text', () => {
    expect(htmlToText('<h2>Hi</h2><p>Fish &amp; chips&nbsp;&#8211; &#x41;</p><script>alert(1)</script><ul><li>a</li><li>b</li></ul>')).toBe('Hi Fish & chips – A a b');
    expect(htmlToText(undefined)).toBe('');
    const long = htmlToText('word '.repeat(400), 100);
    expect(long.length).toBeLessThanOrEqual(101);
    expect(long.endsWith('…')).toBe(true);
  });
  it('only lets real web links through', () => {
    expect(safeUrl('https://remotive.com/x?a=1')).toBe('https://remotive.com/x?a=1');
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'not a url', '', null, 5]) expect(safeUrl(bad), String(bad)).toBeNull();
  });
  it('tidies short strings', () => expect(clean('  a \n b  ', 3)).toBe('a b'));
  it('reads times from ISO (no zone = UTC), seconds and milliseconds', () => {
    expect(toMillis('2026-11-29T18:56:57', 0)).toBe(Date.parse('2026-11-29T18:56:57Z'));
    expect(toMillis(1796292081, 0)).toBe(1796292081000);
    expect(toMillis(1796292081000, 0)).toBe(1796292081000);
    expect(toMillis('garbage', 42)).toBe(42);
  });
});

describe('where a job can be done from', () => {
  it('finds countries by name or common short name', () => {
    expect(countryFromText('Berlin, Germany')).toBe('DE');
    expect(countryFromText('US Only')).toBe('US');
    expect(countryFromText('UK')).toBe('GB');
    expect(countryFromText('Pune, India')).toBe('IN');
    expect(countryFromText('Madrid, España')).toBe('ES');
    expect(countryFromText('Europe')).toBeNull();
  });
  it('separates worldwide, one country and unmapped regions', () => {
    expect(remoteWhere('Worldwide')).toEqual({ country: '', label: '' });
    expect(remoteWhere('')).toEqual({ country: '', label: '' });
    expect(remoteWhere('US Only')).toEqual({ country: 'US', label: 'US Only' });
    // a region we cannot map must not become "open to everyone"
    expect(remoteWhere('Europe')).toEqual({ country: 'XX', label: 'Europe' });
  });
});

describe('category and type', () => {
  it('reads the title, in English and German', () => {
    const cases: [string, string][] = [
      ['Senior Software Engineer', 'tech'],
      ['Softwareentwickler C#/.NET (m/w/d)', 'tech'],
      ['Line Cook', 'kitchen'],
      ['Koch (m/w/d)', 'kitchen'],
      ['Chef de Projet Business Intelligence', 'office'],
      ["Chef d'équipe contrôle expertise automobile (H/F)", 'office'],
      ['Chef d’équipe (H/F)', 'office'],
      ['Senior Chef de Partie', 'kitchen'],
      ['Delivery Driver', 'driving'],
      ['Registered Nurse', 'healthcare'],
      ['Electrician', 'trades'],
      ['Warehouse Operative', 'warehouse'],
      ['Hotel Receptionist', 'hospitality'],
      ['Primary School Teacher', 'education'],
      ['Security Guard', 'security'],
      ['Hairdresser', 'beauty'],
      ['Store Assistant Manager', 'retail'],
      ['Cleaner', 'cleaning'],
    ];
    for (const [title, cat] of cases) expect(inferCategory(title), title).toBe(cat);
  });
  it('uses the source hint only when the title says nothing', () => {
    expect(inferCategory('Coordinator', 'retail')).toBe('retail');
    expect(inferCategory('Coordinator')).toBe('office');
    expect(inferCategory('Registered Nurse', 'tech')).toBe('healthcare');
  });
  it('reads part-time, internship and contract', () => {
    expect(inferType('Teilzeit')).toBe('part_time');
    expect(inferType(['Praktikum'])).toBe('internship');
    expect(inferType('Befristeter Arbeitsvertrag')).toBe('contract');
    expect(inferType('Unbefristeter arbeitsvertrag', 'berufserfahren')).toBe('full_time');
    expect(inferType('permanent', 'full_time')).toBe('full_time');
    expect(inferType('contract')).toBe('contract');
  });
});

describe('salary', () => {
  it('reads the shapes Remotive really sends', () => {
    expect(parseSalary('$3.5k–$5k/month')).toEqual({ min: 3500, max: 5000, currency: 'USD', period: 'month' });
    expect(parseSalary('$57K - $67K')).toEqual({ min: 57000, max: 67000, currency: 'USD', period: 'year' });
    expect(parseSalary('$14 - $20/hour')).toEqual({ min: 14, max: 20, currency: 'USD', period: 'hour' });
    expect(parseSalary('£40,000 - £50,000')).toEqual({ min: 40000, max: 50000, currency: 'GBP', period: 'year' });
    expect(parseSalary('$80-100k')).toEqual({ min: 80000, max: 100000, currency: 'USD', period: 'year' });
  });
  it('gives up rather than guess', () => {
    expect(parseSalary('OTE $25k - $35k')).toBeNull(); // commission included
    expect(parseSalary('$35,3k- $52k')).toBeNull(); // garbled
    expect(parseSalary('competitive')).toBeNull();
    expect(parseSalary('Promote: $50k - $60k/year')).not.toBeNull(); // "OTE" inside another word is not the commission marker
    expect(parseSalary('20 - 30')).toBeNull(); // no currency
    expect(parseSalary('$20 - $30')).toBeNull(); // no period and too small to be a yearly salary
    expect(parseSalary(undefined)).toBeNull();
  });
  it('ignores yearly figures that are clearly data errors', () => {
    expect(payFromYearly(960, 1200, 'USD')).toBeNull();
    expect(payFromYearly(0, 0, 'USD')).toBeNull();
    expect(payFromYearly(50000, 40000, 'USD')).toBeNull();
    expect(payFromYearly(50000, 60000, 'USD')).toEqual({ min: 50000, max: 60000, currency: 'USD', period: 'year' });
  });
});

/* Fixtures copy the real field names the sources sent on 3 Dec 2026. */
const remotiveRaw = {
  '0-legal-notice': 'Please link back',
  jobs: [
    { id: 2091165, url: 'https://remotive.com/remote-jobs/software-development/full-stack-developer-2091165', title: 'Full-Stack Developer', company_name: 'Fluence', category: 'Software Development', tags: ['api', 'AWS', 'api'], job_type: 'contract', publication_date: '2026-11-29T18:56:57', candidate_required_location: 'Worldwide', salary: '$3.5k–$5k/month', description: '<p>Build &amp; ship</p>' },
    { id: 1, url: 'javascript:alert(1)', title: 'Evil', company_name: 'X' },
    { id: 2, url: 'https://remotive.com/x', title: 'Customer Hero', company_name: 'Y', category: 'Customer Service', job_type: 'full_time', candidate_required_location: 'USA', publication_date: '2026-12-01T00:00:00' },
  ],
};
const arbeitnowRaw = { data: [{ slug: 'koch-berlin-1', company_name: 'Hotel Adler', title: 'Koch (m/w/d)', description: '<p>Wir suchen</p>', remote: false, url: 'https://www.arbeitnow.com/jobs/companies/hotel-adler/koch-berlin-1', tags: ['Gastronomie'], job_types: ['Teilzeit'], location: 'Berlin', created_at: 1796292081 }] };
const remoteOkRaw = [
  { last_updated: 1, legal: 'link back please' },
  { id: '1138447', position: 'Sr. Partnerships Development Representative', company: 'Lyra Health', tags: ['sales'], description: '<div>text</div>', location: 'US Only', salary_min: 62832, salary_max: 86394, url: 'https://remoteOK.com/remote-jobs/remote-sr-1138447', epoch: 1796209226 },
];
const adzunaRaw = {
  results: [
    { id: '555', title: 'Staff Nurse', company: { display_name: 'NHS' }, location: { display_name: 'Pune, Maharashtra', area: ['India', 'Maharashtra', 'Pune'] }, description: 'snippet…', created: '2026-12-02T08:00:00Z', redirect_url: 'https://www.adzuna.in/land/ad/555', contract_time: 'full_time', category: { tag: 'healthcare-nursing-jobs', label: 'Healthcare' }, salary_min: 300000, salary_max: 400000, salary_is_predicted: '0' },
    { id: '556', title: 'Cook', company: { display_name: 'Cafe' }, location: { display_name: 'Pune', area: ['India', 'Pune'] }, created: '2026-12-02T08:00:00Z', redirect_url: 'https://www.adzuna.in/land/ad/556', salary_min: 200000, salary_max: 250000, salary_is_predicted: '1' },
  ],
};

describe('provider mappers', () => {
  it('Remotive: maps fields, keeps attribution, drops unsafe links', () => {
    const jobs = mapRemotive(remotiveRaw, NOW);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ id: 'remotive:2091165', sourceName: 'Remotive', title: 'Full-Stack Developer', country: '', remote: true, type: 'contract', category: 'tech', description: 'Build & ship', pay: { min: 3500, max: 5000, currency: 'USD', period: 'month' }, skills: ['api', 'AWS'] });
    expect(jobs[0].url).toContain('remotive.com');
    expect(jobs[1]).toMatchObject({ country: 'US', category: 'office', pay: null });
  });
  it('Arbeitnow: German board, part-time from job_types', () => {
    const [j] = mapArbeitnow(arbeitnowRaw, NOW);
    expect(j).toMatchObject({ id: 'arbeitnow:koch-berlin-1', country: 'DE', city: 'Berlin', type: 'part_time', category: 'kitchen', pay: null, postedAt: 1796292081000 });
  });
  it('Arbeitnow: does not call a posting German when it names another country or no place', () => {
    const at = (location: string) => mapArbeitnow({ data: [{ ...arbeitnowRaw.data[0], location }] }, NOW)[0].country;
    expect(at('London, Greater London, United Kingdom')).toBe('GB');
    expect(at('')).toBe('XX');
  });
  it('Jooble: keeps foreign-language and abroad ads out of India', () => {
    const ad = (id: number, title: string, snippet = 'Apply now') => ({ id, title, snippet, link: `https://in.jooble.org/jdp/${id}`, location: 'Kolkatta' });
    const jobs = mapJooble({ jobs: [ad(1, 'Cook'), ad(2, 'Chauffeur Poids Lourd (H/F)'), ad(3, 'Chauffeur', 'Wil jij werken voor ons'), ad(4, 'Beautician / Qatar'), ad(5, 'Join us as a Cook')] }, 'India', NOW);
    expect(jobs.map((j) => [j.title, j.country])).toEqual([['Cook', 'IN'], ['Beautician / Qatar', 'QA'], ['Join us as a Cook', 'IN']]);
    expect(jobs[0].city).toBe('Kolkata');
  });
  it('Remote OK: skips the legal-notice row and uses the listing page as the link', () => {
    const jobs = mapRemoteOk(remoteOkRaw, NOW);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ id: 'remoteok:1138447', sourceName: 'Remote OK', country: 'US', pay: { min: 62832, max: 86394, currency: 'USD', period: 'year' } });
    expect(jobs[0].url).toContain('remoteok.com/remote-jobs');
  });
  it('Adzuna: local currency, city from area, never shows Adzuna’s own salary estimate as pay', () => {
    const jobs = mapAdzuna(adzunaRaw, 'IN', NOW);
    expect(jobs[0]).toMatchObject({ id: 'adzuna:IN:555', country: 'IN', city: 'Pune', category: 'healthcare', type: 'full_time', pay: { min: 300000, max: 400000, currency: 'INR', period: 'year' } });
    expect(jobs[1].pay).toBeNull();
  });
  it('Jooble: country comes from the place we searched', () => {
    const jobs = mapJooble({ jobs: [{ id: 9, title: 'Barista', company: 'Cafe', location: 'Madrid', snippet: 's', link: 'https://jooble.org/desc/9', updated: '2026-12-01T00:00:00.0000000' }] }, 'Spain', NOW);
    expect(jobs[0]).toMatchObject({ id: 'jooble:9', country: 'ES', category: 'hospitality', sourceName: 'Jooble' });
  });
});

describe('Jobicy', () => {
  const raw = {
    jobs: [
      { id: 1, url: 'https://jobicy.com/jobs/1-dev', jobTitle: 'Senior Backend Engineer', companyName: 'Acme', jobIndustry: ['Software Engineering'], jobTypeSlugs: ['full-time'], jobGeo: 'Germany', jobDescription: '<p>Build <b>APIs</b>.</p>', pubDate: '2026-12-03T16:35:28+00:00', salaryMin: 90000, salaryMax: 120000, salaryCurrency: 'eur', salaryPeriod: 'yearly' },
      { id: 2, url: 'https://jobicy.com/jobs/2-x', jobTitle: 'Support Agent', companyName: 'Foo', jobIndustry: ['Customer Support & Success'], jobTypeSlugs: ['part-time'], jobGeo: 'Europe,  USA', jobDescription: 'Help people.', pubDate: '2026-12-02T10:00:00+00:00', salaryMin: 15, salaryMax: 20, salaryCurrency: 'USD', salaryPeriod: 'hourly' },
      { id: 3, url: 'javascript:alert(1)', jobTitle: 'Bad link', companyName: 'X' },
      { id: 4, url: 'https://jobicy.com/jobs/4', jobTitle: 'Anywhere job', companyName: 'Y', jobGeo: 'Anywhere', salaryMin: 800, salaryMax: 900, salaryCurrency: 'USD', salaryPeriod: 'yearly' },
    ],
  };
  it('maps listings, keeps the Jobicy link, and drops unsafe ones', () => {
    const jobs = mapJobicy(raw, NOW);
    expect(jobs.map((j) => j.id)).toEqual(['jobicy:1', 'jobicy:2', 'jobicy:4']);
    expect(jobs[0]).toMatchObject({ source: 'jobicy', sourceName: 'Jobicy', url: 'https://jobicy.com/jobs/1-dev', category: 'tech', country: 'DE', remote: true, type: 'full_time', description: 'Build APIs.' });
    expect(jobs[0].pay).toEqual({ min: 90000, max: 120000, currency: 'EUR', period: 'year' });
  });
  it('several regions are not guessed as one country, hourly pay is kept, absurd yearly pay is dropped', () => {
    const jobs = mapJobicy(raw, NOW);
    expect(jobs[1]).toMatchObject({ country: 'XX', type: 'part_time', pay: { min: 15, max: 20, currency: 'USD', period: 'hour' } });
    expect(jobs[2].country).toBe('');
    expect(jobs[2].pay).toBeNull();
  });
  it('asks Jobicy once, for its newest 100', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => raw })) as unknown as typeof fetch;
    expect(await jobicy.load(f, NOW)).toHaveLength(3);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe('We Work Remotely and Working Nomads', () => {
  const rss = `<rss><channel>
    <item><title>Acme: Senior Chef de Partie</title><region>Europe Only</region><category>Customer Support</category><type>Full-Time</type>
      <description>&lt;p&gt;Cook &amp;amp; lead.&lt;/p&gt;</description><link>https://weworkremotely.com/remote-jobs/acme-chef</link><pubDate>Fri, 04 Dec 2026 09:00:00 +0000</pubDate></item>
    <item><title>Bad: Link</title><link>javascript:alert(1)</link></item>
    <item><title>Globex: Rust Developer</title><category>Full-Stack Programming</category><type>Contract</type><link>https://weworkremotely.com/remote-jobs/globex-rust</link></item>
  </channel></rss>`;
  it('reads the RSS feed, splits "Company: Title", and drops unsafe links', () => {
    const jobs = mapWeWorkRemotely(rss, NOW);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ source: 'weworkremotely', sourceName: 'We Work Remotely', company: 'Acme', title: 'Senior Chef de Partie', url: 'https://weworkremotely.com/remote-jobs/acme-chef', remote: true, type: 'full_time', description: 'Cook & lead.' });
    expect(jobs[1]).toMatchObject({ company: 'Globex', title: 'Rust Developer', category: 'tech', type: 'contract' });
    expect(mapWeWorkRemotely(undefined, NOW)).toEqual([]);
  });
  it('reads the Working Nomads feed and keeps their link', () => {
    const jobs = mapWorkingNomads(
      [
        { url: 'https://www.workingnomads.com/job/go/2068767/', title: 'Backend Engineer', description: '<p>Build.</p>', company_name: 'Lemon', category_name: 'Development', tags: 'python,aws', location: 'Anywhere', pub_date: '2026-12-03T10:00:00-05:00' },
        { url: 'javascript:1', title: 'x' },
        { title: 'no url' },
      ],
      NOW,
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ id: 'workingnomads:2068767', source: 'workingnomads', company: 'Lemon', category: 'tech', url: 'https://www.workingnomads.com/job/go/2068767/' });
  });
});

describe('Reed, USAJobs and Findwork (written from their documentation, never run with a real key)', () => {
  it('maps Reed jobs: UK, dd/mm/yyyy dates, hourly vs yearly pay', () => {
    const jobs = mapReed({ results: [
      { jobId: 1, employerName: 'Cafe', jobTitle: 'Commis Chef', locationName: 'Leeds', minimumSalary: 12, maximumSalary: 14, currency: 'GBP', date: '03/12/2026', jobDescription: 'Cook.', jobUrl: 'https://www.reed.co.uk/jobs/1' },
      { jobId: 2, employerName: 'Fab', jobTitle: 'Driver', locationName: 'Hull', minimumSalary: 30000, maximumSalary: 36000, currency: 'GBP', date: '01/12/2026', jobUrl: 'https://www.reed.co.uk/jobs/2' },
      { jobId: 3, jobTitle: 'Bad', jobUrl: 'javascript:1' },
    ] }, NOW);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ id: 'reed:1', country: 'GB', city: 'Leeds', pay: { min: 12, max: 14, currency: 'GBP', period: 'hour' }, postedAt: Date.UTC(2026, 11, 3) });
    expect(jobs[1].pay).toEqual({ min: 30000, max: 36000, currency: 'GBP', period: 'year' });
  });
  it('maps USAJobs: US, yearly and hourly pay', () => {
    const jobs = mapUsaJobs({ SearchResult: { SearchResultItems: [
      { MatchedObjectId: '77', MatchedObjectDescriptor: { PositionTitle: 'Warehouse Worker', PositionURI: 'https://www.usajobs.gov/job/77', OrganizationName: 'Navy', PositionLocation: [{ CityName: 'Norfolk, Virginia' }], PositionRemuneration: [{ MinimumRange: '40000', MaximumRange: '52000', RateIntervalCode: 'Per Year' }], PublicationStartDate: '2026-12-02', UserArea: { Details: { JobSummary: 'Move stock.' } } } },
      { MatchedObjectId: '78', MatchedObjectDescriptor: { PositionTitle: 'x', PositionURI: 'ftp://nope' } },
    ] } }, NOW);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ id: 'usajobs:77', country: 'US', company: 'Navy', category: 'warehouse', pay: { min: 40000, max: 52000, currency: 'USD', period: 'year' }, description: 'Move stock.' });
  });
  it('maps Findwork jobs', () => {
    const jobs = mapFindwork({ results: [{ id: 'a1', role: 'Backend Dev', company_name: 'Acme', employment_type: 'Full-time', location: 'Anywhere', remote: true, text: '<p>Code.</p>', url: 'https://findwork.dev/a1', date_posted: '2026-12-03T10:00:00Z', keywords: ['python', 'aws'] }] }, NOW);
    expect(jobs[0]).toMatchObject({ id: 'findwork:a1', remote: true, type: 'full_time', skills: expect.arrayContaining(['python']), description: 'Code.' });
  });
  it('switch on only with their keys', () => {
    expect(providersFromEnv({ REED_API_KEY: 'r' }).map((p) => p.id)).toContain('reed');
    expect(providersFromEnv({ USAJOBS_API_KEY: 'k' }).map((p) => p.id)).not.toContain('usajobs');
    expect(providersFromEnv({ USAJOBS_API_KEY: 'k', USAJOBS_EMAIL: 'a@b.co' }).map((p) => p.id)).toContain('usajobs');
    expect(providersFromEnv({ FINDWORK_API_KEY: 'f' }).map((p) => p.id)).toContain('findwork');
  });
});

describe('Himalayas', () => {
  it('maps a listing, turns epoch seconds into milliseconds and keeps a single country', () => {
    const jobs = mapHimalayas(
      { jobs: [{ title: 'Backend Engineer', companyName: 'Acme', guid: 'https://himalayas.app/jobs/1', applicationLink: 'https://himalayas.app/jobs/1', description: '<p>Build things</p>', locationRestrictions: ['India'], employmentType: 'Full Time', minSalary: 1200000, maxSalary: 1800000, currency: 'INR', salaryPeriod: 'year', pubDate: 1796379688 }, { title: '', guid: 'x' }, { title: 'Bad', guid: 'javascript:alert(1)' }] },
      NOW,
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ source: 'himalayas', title: 'Backend Engineer', company: 'Acme', remote: true, type: 'full_time', country: 'IN', postedAt: 1796379688000 });
    expect(jobs[0].description).toContain('Build things');
  });
});

describe('which sources switch on', () => {
  it('uses the free ones by default, and key-based ones only with keys', () => {
    expect(providersFromEnv({}).map((p) => p.id)).toEqual(['remotive', 'arbeitnow', 'remoteok', 'jobicy', 'weworkremotely']);
    expect(providersFromEnv({ ADZUNA_APP_ID: 'a' }).map((p) => p.id)).not.toContain('adzuna');
    expect(providersFromEnv({ ADZUNA_APP_ID: 'a', ADZUNA_APP_KEY: 'b', JOOBLE_KEY: 'c' }).map((p) => p.id)).toEqual(['remotive', 'arbeitnow', 'remoteok', 'jobicy', 'weworkremotely', 'adzuna', 'jooble']);
    expect(providersFromEnv({ JOBS_PROVIDERS: 'remotive' }).map((p) => p.id)).toEqual(['remotive']);
  });
  it('never puts the API key in an error message', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })) as unknown as typeof fetch;
    const p = adzuna({ appId: 'SECRETID', appKey: 'SECRETKEY', countries: ['in'], pages: 1 });
    const err = await p.load(f, NOW).catch((e: Error) => e);
    expect((err as Error).message).toBe('HTTP 401');
  });
  it('Adzuna asks once per country and page, and survives one country failing', async () => {
    const f = vi.fn(async (url: string) => (url.includes('/jobs/zz/') ? { ok: false, status: 400, json: async () => ({}) } : { ok: true, status: 200, json: async () => adzunaRaw })) as unknown as typeof fetch;
    const p = adzuna({ appId: 'a', appKey: 'b', countries: ['zz', 'in'], pages: 2 });
    const jobs = await p.load(f, NOW);
    expect(jobs).toHaveLength(4); // 2 results x 2 pages for India; ZZ gave up after its first failure
    expect(f).toHaveBeenCalledTimes(3);
    expect(String((f as unknown as { mock: { calls: string[][] } }).mock.calls[1][0])).toContain('/jobs/in/search/1?');
  });
});

/* ------------------------------ the cache ------------------------------ */

const job = (over: Partial<ReturnType<typeof mapRemotive>[number]> = {}) => ({ ...mapRemotive(remotiveRaw, NOW)[0], ...over });
const fake = (id: string, jobs: () => ReturnType<typeof job>[], intervalMs = 1000): Provider & { calls: number } => {
  const p = { id, name: id, homepage: `https://${id}.test`, intervalMs, calls: 0, load: async () => { p.calls++; return jobs(); } };
  return p;
};

describe('job cache', () => {
  it('loads once, then not again until the source’s interval has passed', async () => {
    let t = NOW;
    const p = fake('a', () => [job()]);
    const sync = createJobSync({ providers: [p], now: () => t });
    await sync.refreshDue();
    await sync.refreshDue();
    expect(p.calls).toBe(1);
    t += 999;
    await sync.refreshDue();
    expect(p.calls).toBe(1);
    t += 2;
    await sync.refreshDue();
    expect(p.calls).toBe(2);
  });

  it('keeps the old jobs when a refresh fails or comes back empty, and retries sooner', async () => {
    let t = NOW;
    let mode: 'ok' | 'fail' | 'empty' = 'ok';
    const p = fake('a', () => {
      if (mode === 'fail') throw new Error('HTTP 500');
      return mode === 'empty' ? [] : [job()];
    }, 3_600_000);
    const sync = createJobSync({ providers: [p], now: () => t });
    await sync.refreshDue();
    mode = 'fail';
    t += 3_600_001;
    await sync.refreshDue();
    expect(sync.list({}).jobs).toHaveLength(1);
    expect(sync.list({}).sources[0].error).toBe('HTTP 500');
    mode = 'empty';
    t += 15 * 60_000 + 1; // failure retry is 15 min, not another hour
    await sync.refreshDue();
    expect(p.calls).toBe(3);
    expect(sync.list({}).jobs).toHaveLength(1);
  });

  it('survives a restart through the cache file', async () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'jobs-')), 'sub', 'jobs.json');
    const a = createJobSync({ providers: [fake('a', () => [job()])], cacheFile: file, now: () => NOW });
    await a.refreshDue();
    expect(JSON.parse(readFileSync(file, 'utf8')).a.jobs).toHaveLength(1);
    const p2 = fake('a', () => [job({ id: 'remotive:other' })]);
    const b = createJobSync({ providers: [p2], cacheFile: file, now: () => NOW + 10 });
    expect(b.list({}).jobs).toHaveLength(1); // served straight away
    await b.refreshDue();
    expect(p2.calls).toBe(0); // fresh enough, so no new request
  });

  it('filters by country (plus worldwide remote), category and words; hides old and duplicate jobs', async () => {
    const old = job({ id: 'remotive:old', title: 'Old one', postedAt: NOW - 60 * 86_400_000 });
    const jobs = [
      job({ id: 'r:1', country: 'IN', category: 'healthcare', title: 'Nurse', company: 'A' }),
      job({ id: 'r:2', country: '', category: 'tech', title: 'Dev', company: 'B' }),
      job({ id: 'r:3', country: 'DE', category: 'tech', title: 'Entwickler', company: 'C' }),
      job({ id: 'r:4', country: 'XX', category: 'tech', title: 'Europe only', company: 'D' }),
      job({ id: 'r:5', country: 'IN', category: 'healthcare', title: 'Nurse', company: 'A' }), // duplicate
      old,
    ];
    const sync = createJobSync({ providers: [fake('a', () => jobs)], now: () => NOW });
    await sync.refreshDue();
    expect(sync.list({}).jobs.map((j) => j.id).sort()).toEqual(['r:1', 'r:2', 'r:3', 'r:4']);
    expect(sync.list({ country: 'in' }).jobs.map((j) => j.id).sort()).toEqual(['r:1', 'r:2']);
    expect(sync.list({ country: 'IN', categories: ['tech'] }).jobs.map((j) => j.id)).toEqual(['r:2']);
    expect(sync.list({ q: 'entwick' }).jobs.map((j) => j.id)).toEqual(['r:3']);
    expect(sync.list({ categories: ['not-a-category'] }).jobs).toHaveLength(4);
    expect(sync.list({ limit: 2 }).jobs).toHaveLength(2);
  });
});

describe('GET /api/jobs', () => {
  it('serves the cached jobs, with the source list for attribution', async () => {
    const sync = createJobSync({ providers: [fake('a', () => [job({ country: 'IN', id: 'r:1' }), job({ country: 'DE', id: 'r:2', title: 'Other' })])], now: () => NOW });
    await sync.refreshDue();
    const app = createApp({ llm: null, jobs: sync });
    const res = await request(app).get('/api/jobs?country=in&category=tech,healthcare&limit=10');
    expect(res.status).toBe(200);
    expect(res.body.jobs.map((j: { id: string }) => j.id)).toEqual(['r:1']);
    expect(res.body.sources[0]).toMatchObject({ id: 'a', homepage: 'https://a.test', count: 2 });
    expect(res.headers['cache-control']).toContain('max-age');
  });
  it('answers with an empty list (not an error) when no job source is configured', async () => {
    const res = await request(createApp({ llm: null })).get('/api/jobs');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ updatedAt: null, sources: [], jobs: [], total: 0 });
  });
  it('never returns more than 500 jobs in one response, whatever limit is asked for, and pages with offset', async () => {
    const many = Array.from({ length: 700 }, (_, i) => job({ id: `r:${i}`, title: `Job ${i}`, company: `Co ${i}` }));
    const sync = createJobSync({ providers: [fake('a', () => many)], now: () => NOW });
    await sync.refreshDue();
    const res = await request(createApp({ llm: null, jobs: sync })).get('/api/jobs?limit=100000');
    expect(res.body.jobs).toHaveLength(500);
    const next = await request(createApp({ llm: null, jobs: sync })).get('/api/jobs?limit=100000&offset=500');
    expect(next.body.jobs.length).toBeGreaterThan(0);
    expect(next.body.jobs[0].id).not.toBe(res.body.jobs[0].id);
    expect(res.body.total).toBeGreaterThan(500);
    expect(res.headers['x-robots-tag']).toContain('noindex');
  }, 30_000);
  it('with a client key set, requests without it are refused and requests with it work', async () => {
    const app = createApp({ llm: null, clientKey: 'k-123' });
    expect((await request(app).get('/api/jobs')).status).toBe(401);
    expect((await request(app).get('/api/jobs').set('x-jinder-key', 'wrong')).status).toBe(401);
    expect((await request(app).get('/api/jobs').set('x-jinder-key', 'k-123')).status).toBe(200);
  });
  it('an hourly limit stops a script that stays under the per-minute limit', async () => {
    const app = createApp({ llm: null, limitPerMinute: 100, jobsPerHour: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await request(app).get('/api/jobs')).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });
  it('ignores junk in the query', async () => {
    const res = await request(createApp({ llm: null })).get('/api/jobs?country=%3Cscript%3E&limit=abc&q=' + 'x'.repeat(500));
    expect(res.status).toBe(200);
  });
});
