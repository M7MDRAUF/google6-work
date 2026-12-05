// Complete Greater Seattle / Puget Sound Geography Corpus & Resolver (Prompt_V3 §20)

export type GeographyClass =
  | 'EXACT_CITY'
  | 'TRANSIT_CORRIDOR'
  | 'NEAR_CITY'
  | 'HYBRID_REGION'
  | 'REMOTE_ELIGIBLE'
  | 'OUTSIDE_REGION'
  | 'UNKNOWN';

export interface TransitStation {
  name: string;
  city: string;
  corridor: 'Link 1 Line' | 'Link 2 Line' | 'T Line' | 'Sounder North' | 'Sounder South';
  status: 'active' | 'future' | 'closed';
  areas: string[];
  note?: string;
}

export interface PlaceEntry {
  name: string;
  county: string[];
  kind: 'city' | 'cdp' | 'neighborhood';
  geoClass: 'EXACT_CITY' | 'TRANSIT_CORRIDOR' | 'NEAR_CITY';
  parentCity?: string;
  tags: string[];
}

export const LINK_1_LINE_STATIONS: readonly TransitStation[] = [
  { name: 'Lynnwood City Center', city: 'Lynnwood', corridor: 'Link 1 Line', status: 'active', areas: ['City Center', 'Alderwood'], note: 'Shared with 2 Line' },
  { name: 'Mountlake Terrace', city: 'Mountlake Terrace', corridor: 'Link 1 Line', status: 'active', areas: ['Town Center', 'Brier edge'] },
  { name: 'Shoreline North/185th', city: 'Shoreline', corridor: 'Link 1 Line', status: 'active', areas: ['North City', 'Echo Lake', 'Meridian Park'], note: 'Swift Blue terminus' },
  { name: 'Shoreline South/148th', city: 'Shoreline', corridor: 'Link 1 Line', status: 'active', areas: ['Ridgecrest', 'Parkwood', 'Briarcrest'] },
  { name: 'Pinehurst', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Pinehurst', 'Haller Lake', 'Bitter Lake', 'Lake City'], note: 'Opened 2026-09-30 (VF-03)' },
  { name: 'Northgate', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Northgate', 'Maple Leaf', 'Licton Springs'] },
  { name: 'Roosevelt', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Roosevelt', 'Ravenna', 'Green Lake'] },
  { name: 'U District', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['University District', 'Wallingford edge'] },
  { name: 'University of Washington', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['UW campus', 'Montlake', 'Laurelhurst'] },
  { name: 'Capitol Hill', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Capitol Hill', 'First Hill', 'Central District'] },
  { name: 'Westlake', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Downtown', 'Denny Triangle', 'South Lake Union', 'Belltown'] },
  { name: 'Symphony', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Downtown', 'Financial District'] },
  { name: 'Pioneer Square', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Pioneer Square', 'First Hill'] },
  { name: 'International District/Chinatown', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Chinatown-ID', 'Little Saigon'], note: '1/2 Line junction' },
  { name: 'Stadium', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['SODO'] },
  { name: 'SODO', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['SODO', 'Georgetown edge'] },
  { name: 'Beacon Hill', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Beacon Hill'] },
  { name: 'Mount Baker', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Mount Baker', 'North Rainier'] },
  { name: 'Columbia City', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Columbia City', 'Hillman City'] },
  { name: 'Othello', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Othello', 'NewHolly', 'Brighton'] },
  { name: 'Rainier Beach', city: 'Seattle', corridor: 'Link 1 Line', status: 'active', areas: ['Rainier Beach', 'Rainier View'] },
  { name: 'Tukwila International Boulevard', city: 'Tukwila', corridor: 'Link 1 Line', status: 'active', areas: ['Tukwila International Blvd'] },
  { name: 'SeaTac/Airport', city: 'SeaTac', corridor: 'Link 1 Line', status: 'active', areas: ['Sea-Tac Airport'] },
  { name: 'Angle Lake', city: 'SeaTac', corridor: 'Link 1 Line', status: 'active', areas: ['Angle Lake', 'S 200th St'] },
  { name: 'Kent Des Moines', city: 'Kent', corridor: 'Link 1 Line', status: 'active', areas: ['Midway', 'Highline College'], note: 'Opened 2025-12-06 (VF-02)' },
  { name: 'Star Lake', city: 'Kent', corridor: 'Link 1 Line', status: 'active', areas: ['Star Lake', 'S 272nd St'], note: 'Opened 2025-12-06' },
  { name: 'Federal Way Downtown', city: 'Federal Way', corridor: 'Link 1 Line', status: 'active', areas: ['City Center', 'Federal Way Transit Center'], note: 'Opened 2025-12-06' },
];

export const LINK_2_LINE_EASTSIDE_STATIONS: readonly TransitStation[] = [
  { name: 'Judkins Park', city: 'Seattle', corridor: 'Link 2 Line', status: 'active', areas: ['Judkins Park', 'Central District', 'Mount Baker'], note: 'Crosslake opened 2026-03-28 (VF-01)' },
  { name: 'Mercer Island', city: 'Mercer Island', corridor: 'Link 2 Line', status: 'active', areas: ['Town Center'], note: 'Opened 2026-03-28' },
  { name: 'South Bellevue', city: 'Bellevue', corridor: 'Link 2 Line', status: 'active', areas: ['Enatai', 'Mercer Slough'] },
  { name: 'East Main', city: 'Bellevue', corridor: 'Link 2 Line', status: 'active', areas: ['Surrey Downs', 'Downtown Bellevue south'] },
  { name: 'Bellevue Downtown', city: 'Bellevue', corridor: 'Link 2 Line', status: 'active', areas: ['Downtown Bellevue', 'Old Bellevue', 'Ashwood'] },
  { name: 'Wilburton', city: 'Bellevue', corridor: 'Link 2 Line', status: 'active', areas: ['Wilburton', 'Overlake Hospital'] },
  { name: 'Spring District', city: 'Bellevue', corridor: 'Link 2 Line', status: 'active', areas: ['Spring District', 'BelRed'] },
  { name: 'BelRed', city: 'Bellevue', corridor: 'Link 2 Line', status: 'active', areas: ['BelRed'] },
  { name: 'Overlake Village', city: 'Redmond', corridor: 'Link 2 Line', status: 'active', areas: ['Overlake Village'] },
  { name: 'Redmond Technology', city: 'Redmond', corridor: 'Link 2 Line', status: 'active', areas: ['Microsoft Main Campus', 'Overlake'] },
  { name: 'Marymoor Village', city: 'Redmond', corridor: 'Link 2 Line', status: 'active', areas: ['Marymoor Park', 'Southeast Redmond'], note: 'Opened May 2025' },
  { name: 'Downtown Redmond', city: 'Redmond', corridor: 'Link 2 Line', status: 'active', areas: ['Downtown Redmond', 'Redmond Town Center'], note: 'Opened May 2025' },
];

export const OTHER_TRANSIT_STATIONS: readonly TransitStation[] = [
  // Sounder North (VF-04)
  { name: 'Everett Station', city: 'Everett', corridor: 'Sounder North', status: 'active', areas: ['Downtown Everett'] },
  { name: 'Mukilteo', city: 'Mukilteo', corridor: 'Sounder North', status: 'active', areas: ['Mukilteo Waterfront'] },
  { name: 'Edmonds', city: 'Edmonds', corridor: 'Sounder North', status: 'active', areas: ['Downtown Edmonds'] },
  { name: 'King Street', city: 'Seattle', corridor: 'Sounder North', status: 'active', areas: ['Pioneer Square', 'International District'] },
  // Sounder South (VF-04)
  { name: 'Tukwila Sounder', city: 'Tukwila', corridor: 'Sounder South', status: 'active', areas: ['Longacres'] },
  { name: 'Kent Station', city: 'Kent', corridor: 'Sounder South', status: 'active', areas: ['Downtown Kent'] },
  { name: 'Auburn Station', city: 'Auburn', corridor: 'Sounder South', status: 'active', areas: ['Downtown Auburn'] },
  { name: 'Sumner', city: 'Sumner', corridor: 'Sounder South', status: 'active', areas: ['Downtown Sumner'] },
  { name: 'Puyallup', city: 'Puyallup', corridor: 'Sounder South', status: 'active', areas: ['Downtown Puyallup'] },
  { name: 'Tacoma Dome', city: 'Tacoma', corridor: 'Sounder South', status: 'active', areas: ['Dome District'] },
  { name: 'South Tacoma', city: 'Tacoma', corridor: 'Sounder South', status: 'active', areas: ['South Tacoma'] },
  { name: 'Lakewood', city: 'Lakewood', corridor: 'Sounder South', status: 'active', areas: ['Lakewood'] },
  // T Line (VF-05)
  { name: 'St Joseph', city: 'Tacoma', corridor: 'T Line', status: 'active', areas: ['Hilltop'] },
  { name: 'Hilltop District', city: 'Tacoma', corridor: 'T Line', status: 'active', areas: ['Hilltop'] },
  { name: 'Stadium District', city: 'Tacoma', corridor: 'T Line', status: 'active', areas: ['Stadium District'] },
  { name: 'Theater District', city: 'Tacoma', corridor: 'T Line', status: 'closed', areas: ['Downtown Tacoma'], note: 'Permanently closed (VF-05)' },
];

export const SWIFT_AND_ST_EXPRESS_ROUTES = {
  swift: [
    { name: 'Swift Blue', route: 'Everett Station <-> Shoreline North/185th (Everett, Lynnwood, Edmonds, Shoreline)' },
    { name: 'Swift Green', route: 'Seaway TC (Boeing-Everett) <-> Canyon Park P&R (Bothell) via Mill Creek' },
    { name: 'Swift Orange', route: 'Edmonds College (Lynnwood) <-> McCollum Park P&R (Mill Creek)' },
  ],
  stExpressDec2026: ['510', '512', '522', '532', '542', '545', '566', '574', '578', '590', '592', '594', '596', '597'],
};

const EXACT_CITIES = new Map<string, { display: string; counties: string[]; corridors: string[] }>([
  ['seattle', { display: 'Seattle', counties: ['King'], corridors: ['Link 1 Line', 'Link 2 Line', 'Sounder N/S'] }],
  ['bellevue', { display: 'Bellevue', counties: ['King'], corridors: ['Link 2 Line', 'ST Express 532'] }],
  ['redmond', { display: 'Redmond', counties: ['King'], corridors: ['Link 2 Line', 'ST Express 542/545/566'] }],
  ['kirkland', { display: 'Kirkland', counties: ['King'], corridors: ['Eastside I-405'] }],
  ['bothell', { display: 'Bothell', counties: ['King', 'Snohomish'], corridors: ['Swift Green', 'ST Express 522'] }],
  ['kenmore', { display: 'Kenmore', counties: ['King'], corridors: ['ST Express 522'] }],
  ['woodinville', { display: 'Woodinville', counties: ['King'], corridors: ['ST Express 522'] }],
  ['shoreline', { display: 'Shoreline', counties: ['King'], corridors: ['Link 1 Line', 'Link 2 Line', 'Swift Blue'] }],
  ['mountlake terrace', { display: 'Mountlake Terrace', counties: ['Snohomish'], corridors: ['Link 1 Line', 'Link 2 Line'] }],
  ['lynnwood', { display: 'Lynnwood', counties: ['Snohomish'], corridors: ['Link 1 Line', 'Link 2 Line', 'Swift Blue/Orange'] }],
  ['edmonds', { display: 'Edmonds', counties: ['Snohomish'], corridors: ['Sounder North', 'Swift Blue'] }],
  ['everett', { display: 'Everett', counties: ['Snohomish'], corridors: ['Sounder North', 'Swift Blue/Green', 'ST Express 510/512/532'] }],
  ['mercer island', { display: 'Mercer Island', counties: ['King'], corridors: ['Link 2 Line'] }],
  ['issaquah', { display: 'Issaquah', counties: ['King'], corridors: ['I-90 Eastside'] }],
  ['sammamish', { display: 'Sammamish', counties: ['King'], corridors: ['Eastside Plateau'] }],
  ['renton', { display: 'Renton', counties: ['King'], corridors: ['South King I-405'] }],
  ['newcastle', { display: 'Newcastle', counties: ['King'], corridors: ['Eastside I-405'] }],
  ['tukwila', { display: 'Tukwila', counties: ['King'], corridors: ['Link 1 Line', 'Sounder South'] }],
  ['seatac', { display: 'SeaTac', counties: ['King'], corridors: ['Link 1 Line'] }],
  ['sea-tac', { display: 'SeaTac', counties: ['King'], corridors: ['Link 1 Line'] }],
  ['burien', { display: 'Burien', counties: ['King'], corridors: ['South King'] }],
  ['kent', { display: 'Kent', counties: ['King'], corridors: ['Link 1 Line', 'Sounder South'] }],
  ['federal way', { display: 'Federal Way', counties: ['King'], corridors: ['Link 1 Line', 'ST Express 574/578'] }],
  ['auburn', { display: 'Auburn', counties: ['King', 'Pierce'], corridors: ['Sounder South', 'ST Express 566'] }],
  ['tacoma', { display: 'Tacoma', counties: ['Pierce'], corridors: ['T Line', 'Sounder South', 'ST Express 590/594'] }],
]);

const TRANSIT_CORRIDOR_CITIES = new Map<string, { display: string; counties: string[]; corridors: string[] }>([
  ['des moines', { display: 'Des Moines', counties: ['King'], corridors: ['Link 1 Line (Kent Des Moines)'] }],
  ['lake forest park', { display: 'Lake Forest Park', counties: ['King'], corridors: ['ST Express 522'] }],
  ['mill creek', { display: 'Mill Creek', counties: ['Snohomish'], corridors: ['Swift Green', 'Swift Orange'] }],
  ['mukilteo', { display: 'Mukilteo', counties: ['Snohomish'], corridors: ['Sounder North'] }],
  ['bonney lake', { display: 'Bonney Lake', counties: ['Pierce'], corridors: ['ST Express 596'] }],
  ['dupont', { display: 'DuPont', counties: ['Pierce'], corridors: ['ST Express 592'] }],
  ['lakewood', { display: 'Lakewood', counties: ['Pierce'], corridors: ['Sounder South', 'ST Express 574/592/594/597'] }],
  ['puyallup', { display: 'Puyallup', counties: ['Pierce'], corridors: ['Sounder South', 'ST Express 578'] }],
  ['sumner', { display: 'Sumner', counties: ['Pierce'], corridors: ['Sounder South', 'ST Express 596'] }],
]);

const NEAR_CITIES = new Map<string, { display: string; counties: string[]; ferry?: boolean }>([
  // King County remaining incorporated
  ['algona', { display: 'Algona', counties: ['King'] }],
  ['beaux arts village', { display: 'Beaux Arts Village', counties: ['King'] }],
  ['black diamond', { display: 'Black Diamond', counties: ['King'] }],
  ['carnation', { display: 'Carnation', counties: ['King'] }],
  ['clyde hill', { display: 'Clyde Hill', counties: ['King'] }],
  ['covington', { display: 'Covington', counties: ['King'] }],
  ['duvall', { display: 'Duvall', counties: ['King'] }],
  ['enumclaw', { display: 'Enumclaw', counties: ['King', 'Pierce'] }],
  ['hunts point', { display: 'Hunts Point', counties: ['King'] }],
  ['maple valley', { display: 'Maple Valley', counties: ['King'] }],
  ['medina', { display: 'Medina', counties: ['King'] }],
  ['milton', { display: 'Milton', counties: ['King', 'Pierce'] }],
  ['normandy park', { display: 'Normandy Park', counties: ['King'] }],
  ['north bend', { display: 'North Bend', counties: ['King'] }],
  ['pacific', { display: 'Pacific', counties: ['King', 'Pierce'] }],
  ['skykomish', { display: 'Skykomish', counties: ['King'] }],
  ['snoqualmie', { display: 'Snoqualmie', counties: ['King'] }],
  ['yarrow point', { display: 'Yarrow Point', counties: ['King'] }],
  // Snohomish County remaining incorporated
  ['arlington', { display: 'Arlington', counties: ['Snohomish'] }],
  ['brier', { display: 'Brier', counties: ['Snohomish'] }],
  ['darrington', { display: 'Darrington', counties: ['Snohomish'] }],
  ['gold bar', { display: 'Gold Bar', counties: ['Snohomish'] }],
  ['granite falls', { display: 'Granite Falls', counties: ['Snohomish'] }],
  ['index', { display: 'Index', counties: ['Snohomish'] }],
  ['lake stevens', { display: 'Lake Stevens', counties: ['Snohomish'] }],
  ['marysville', { display: 'Marysville', counties: ['Snohomish'] }],
  ['monroe', { display: 'Monroe', counties: ['Snohomish'] }],
  ['snohomish', { display: 'Snohomish', counties: ['Snohomish'] }],
  ['stanwood', { display: 'Stanwood', counties: ['Snohomish'] }],
  ['sultan', { display: 'Sultan', counties: ['Snohomish'] }],
  ['woodway', { display: 'Woodway', counties: ['Snohomish'] }],
  // Pierce County remaining incorporated
  ['buckley', { display: 'Buckley', counties: ['Pierce'] }],
  ['carbonado', { display: 'Carbonado', counties: ['Pierce'] }],
  ['eatonville', { display: 'Eatonville', counties: ['Pierce'] }],
  ['edgewood', { display: 'Edgewood', counties: ['Pierce'] }],
  ['fife', { display: 'Fife', counties: ['Pierce'] }],
  ['fircrest', { display: 'Fircrest', counties: ['Pierce'] }],
  ['gig harbor', { display: 'Gig Harbor', counties: ['Pierce'] }],
  ['orting', { display: 'Orting', counties: ['Pierce'] }],
  ['roy', { display: 'Roy', counties: ['Pierce'] }],
  ['ruston', { display: 'Ruston', counties: ['Pierce'] }],
  ['south prairie', { display: 'South Prairie', counties: ['Pierce'] }],
  ['steilacoom', { display: 'Steilacoom', counties: ['Pierce'] }],
  ['university place', { display: 'University Place', counties: ['Pierce'] }],
  ['wilkeson', { display: 'Wilkeson', counties: ['Pierce'] }],
  // Kitsap County (ferry tag -> REVIEW)
  ['bainbridge island', { display: 'Bainbridge Island', counties: ['Kitsap'], ferry: true }],
  ['bremerton', { display: 'Bremerton', counties: ['Kitsap'], ferry: true }],
  ['port orchard', { display: 'Port Orchard', counties: ['Kitsap'], ferry: true }],
  ['poulsbo', { display: 'Poulsbo', counties: ['Kitsap'], ferry: true }],
  // Unincorporated CDPs
  ['white center', { display: 'White Center (Unincorporated King)', counties: ['King'] }],
  ['skyway', { display: 'Skyway', counties: ['King'] }],
  ['fairwood', { display: 'Fairwood', counties: ['King'] }],
  ['vashon', { display: 'Vashon', counties: ['King'], ferry: true }],
  ['silver firs', { display: 'Silver Firs', counties: ['Snohomish'] }],
  ['martha lake', { display: 'Martha Lake', counties: ['Snohomish'] }],
  ['south hill', { display: 'South Hill', counties: ['Pierce'] }],
  ['parkland', { display: 'Parkland', counties: ['Pierce'] }],
  ['spanaway', { display: 'Spanaway', counties: ['Pierce'] }],
  ['silverdale', { display: 'Silverdale', counties: ['Kitsap'], ferry: true }],
]);

const EXTENDED_RING_CITIES = new Set([
  'olympia', 'lacey', 'tumwater', 'yelm', 'tenino', 'oak harbor', 'langley', 'coupeville',
  'mount vernon', 'burlington', 'anacortes', 'sedro-woolley', 'shelton',
]);

const NEIGHBORHOOD_TO_CITY: Record<string, string> = {
  'south lake union': 'seattle',
  'slu': 'seattle',
  'belltown': 'seattle',
  'denny triangle': 'seattle',
  'capitol hill': 'seattle',
  'pioneer square': 'seattle',
  'ballard': 'seattle',
  'fremont': 'seattle',
  'wallingford': 'seattle',
  'queen anne': 'seattle',
  'interbay': 'seattle',
  'magnolia': 'seattle',
  'west seattle': 'seattle',
  'northgate': 'seattle',
  'pinehurst': 'seattle',
  'university district': 'seattle',
  'u district': 'seattle',
  'green lake': 'seattle',
  'roosevelt': 'seattle',
  'ravenna': 'seattle',
  'sodo': 'seattle',
  'georgetown': 'seattle',
  'beacon hill': 'seattle',
  'columbia city': 'seattle',
  'rainier beach': 'seattle',
  'judkins park': 'seattle',
  'first hill': 'seattle',
  'eastlake': 'seattle',
  'belred': 'bellevue',
  'spring district': 'bellevue',
  'factoria': 'bellevue',
  'eastgate': 'bellevue',
  'wilburton': 'bellevue',
  'crossroads': 'bellevue',
  'overlake': 'redmond',
  'marymoor': 'redmond',
  'redmond technology': 'redmond',
  'totem lake': 'kirkland',
  'juanita': 'kirkland',
  'houghton': 'kirkland',
  'canyon park': 'bothell',
  'paine field': 'everett',
  'southcenter': 'tukwila',
  'alderwood': 'lynnwood',
  'issaquah highlands': 'issaquah',
  'klahanie': 'sammamish',
  'hilltop': 'tacoma',
  'stadium district': 'tacoma',
};

const WA_OUTSIDE_REGION = new Set([
  'spokane', 'spokane valley', 'richland', 'kennewick', 'pasco', 'tri-cities',
  'yakima', 'bellingham', 'wenatchee', 'pullman', 'walla walla', 'ellensburg',
  'moses lake', 'longview', 'aberdeen', 'port angeles', 'vancouver',
]);

const NON_WA_US_STATES = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WV|WI|WY|DC|D\.C\.|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|West Virginia|Wisconsin|Wyoming|District of Columbia|British Columbia|Ontario|Quebec|Canada|United Kingdom|UK|Germany|India|Ireland|Singapore|Japan|Australia)\b/i;

export interface GeoClassificationResult {
  geoClass: GeographyClass;
  place: string | null;
  corridorTags: string[];
  workplaceType: 'onsite' | 'hybrid' | 'remote' | 'unknown';
  reason: string;
  ferryReview?: boolean;
}

export interface GeoPolicyOptions {
  allowRemote?: boolean;
  allowHybrid?: boolean;
  enableExtendedRing?: boolean;
  includeRemote?: boolean;
  includeHybrid?: boolean;
  includeExtendedRing?: boolean;
}

export function classifySingleLocation(
  rawLocation: string,
  options: GeoPolicyOptions = {},
): GeoClassificationResult {
  const allowRemote = options.allowRemote ?? options.includeRemote ?? true;
  const allowHybrid = options.allowHybrid ?? options.includeHybrid ?? true;
  const enableExtendedRing = options.enableExtendedRing ?? options.includeExtendedRing ?? false;

  const trimmed = rawLocation.trim();
  if (!trimmed) {
    return { geoClass: 'UNKNOWN', place: null, corridorTags: [], workplaceType: 'unknown', reason: 'Empty location string' };
  }

  const lower = trimmed.toLowerCase();
  const isHybrid = /\bhybrid\b/i.test(trimmed);
  const isRemote = /\bremote\b/i.test(trimmed);
  const isOnsite = /\b(on-?site|in-?office|in-?person)\b/i.test(trimmed);
  const workplaceType: 'onsite' | 'hybrid' | 'remote' | 'unknown' = isHybrid
    ? 'hybrid'
    : isRemote
      ? 'remote'
      : isOnsite
        ? 'onsite'
        : 'unknown';

  // Hard guard: Washington, D.C.
  if (/\bwashington\s*,?\s*(d\.?c\.?|district of columbia)\b/i.test(trimmed) || /\bdc metro\b/i.test(trimmed)) {
    return {
      geoClass: 'OUTSIDE_REGION',
      place: 'Washington, D.C.',
      corridorTags: [],
      workplaceType,
      reason: 'Rejected by Washington, D.C. guard (§20.10)',
    };
  }

  // Bare "Washington" without city or WA state qualifier -> UNKNOWN
  if (/^washington(\s*,?\s*(us|usa|united states( of america)?))?$/i.test(trimmed)) {
    return {
      geoClass: 'UNKNOWN',
      place: null,
      corridorTags: [],
      workplaceType,
      reason: 'Bare "Washington" is ambiguous without city; routed to UNKNOWN (§20.10)',
    };
  }

  // Metro-area shorthands
  if (/\b(greater seattle|seattle metro(politan)?( area)?|puget sound)\b/i.test(trimmed)) {
    return {
      geoClass: isHybrid && allowHybrid ? 'HYBRID_REGION' : 'EXACT_CITY',
      place: 'Greater Seattle / Puget Sound',
      corridorTags: ['Link 1 Line', 'Link 2 Line'],
      workplaceType,
      reason: 'Matched Greater Seattle / Puget Sound metro alias',
    };
  }

  // Check if explicitly mentions a non-WA state/country (unless also explicitly mentions WA)
  const mentionsWA = /\b(WA|Washington)\b/i.test(trimmed) && !/\b(D\.?C\.?|District of Columbia)\b/i.test(trimmed);
  const nonWaMatch = trimmed.match(NON_WA_US_STATES);

  // Check exact cities first
  for (const [key, info] of EXACT_CITIES.entries()) {
    const rx = new RegExp(`\\b${key.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower)) {
      // Same-name city guard: if a non-WA state appears without WA, reject!
      if (nonWaMatch && !mentionsWA) {
        return {
          geoClass: 'OUTSIDE_REGION',
          place: `${info.display}, ${nonWaMatch[0]}`,
          corridorTags: [],
          workplaceType,
          reason: `Rejected by same-name city guard: non-WA state (${nonWaMatch[0]})`,
        };
      }
      return {
        geoClass: isHybrid && allowHybrid ? 'HYBRID_REGION' : 'EXACT_CITY',
        place: `${info.display}, WA`,
        corridorTags: info.corridors,
        workplaceType,
        reason: `Matched required Puget Sound city: ${info.display}`,
      };
    }
  }

  // Neighborhood alias dictionary
  for (const [nbhd, parentKey] of Object.entries(NEIGHBORHOOD_TO_CITY)) {
    const rx = new RegExp(`\\b${nbhd.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower)) {
      if (nonWaMatch && !mentionsWA) continue;
      const parent = EXACT_CITIES.get(parentKey)!;
      return {
        geoClass: isHybrid && allowHybrid ? 'HYBRID_REGION' : 'EXACT_CITY',
        place: `${parent.display}, WA (${nbhd})`,
        corridorTags: parent.corridors,
        workplaceType,
        reason: `Resolved neighborhood "${nbhd}" to ${parent.display}, WA`,
      };
    }
  }

  // Transit corridor cities
  for (const [key, info] of TRANSIT_CORRIDOR_CITIES.entries()) {
    const rx = new RegExp(`\\b${key.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower)) {
      if (nonWaMatch && !mentionsWA) {
        return {
          geoClass: 'OUTSIDE_REGION',
          place: `${info.display}, ${nonWaMatch[0]}`,
          corridorTags: [],
          workplaceType,
          reason: `Rejected by same-name city guard: non-WA state (${nonWaMatch[0]})`,
        };
      }
      return {
        geoClass: isHybrid && allowHybrid ? 'HYBRID_REGION' : 'TRANSIT_CORRIDOR',
        place: `${info.display}, WA`,
        corridorTags: info.corridors,
        workplaceType,
        reason: `Matched active transit corridor city: ${info.display}`,
      };
    }
  }

  // Near cities (King, Snohomish, Pierce, Kitsap + CDPs)
  for (const [key, info] of NEAR_CITIES.entries()) {
    const rx = new RegExp(`\\b${key.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower)) {
      if (nonWaMatch && !mentionsWA) {
        return {
          geoClass: 'OUTSIDE_REGION',
          place: `${info.display}, ${nonWaMatch[0]}`,
          corridorTags: [],
          workplaceType,
          reason: `Rejected by same-name city guard: non-WA state (${nonWaMatch[0]})`,
        };
      }
      const tags = info.ferry ? ['ferry', ...info.counties] : info.counties;
      return {
        geoClass: isHybrid && allowHybrid ? 'HYBRID_REGION' : 'NEAR_CITY',
        place: `${info.display}, WA`,
        corridorTags: tags,
        workplaceType,
        ferryReview: info.ferry,
        reason: info.ferry
          ? `Matched Kitsap/ferry community (${info.display}); defaults to REVIEW`
          : `Matched Puget Sound near city/CDP: ${info.display}`,
      };
    }
  }

  // Extended ring (default OFF)
  for (const ext of EXTENDED_RING_CITIES) {
    const rx = new RegExp(`\\b${ext.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower) && (!nonWaMatch || mentionsWA)) {
      if (enableExtendedRing) {
        return {
          geoClass: 'NEAR_CITY',
          place: `${ext}, WA`,
          corridorTags: ['extended'],
          workplaceType,
          reason: `Matched extended ring city (${ext}) with extended ring enabled`,
        };
      }
      return {
        geoClass: 'OUTSIDE_REGION',
        place: `${ext}, WA`,
        corridorTags: ['wa_outside', 'extended_off'],
        workplaceType,
        reason: `Extended ring city (${ext}); excluded while extended ring is OFF`,
      };
    }
  }

  // WA outside Puget Sound
  for (const outsideWa of WA_OUTSIDE_REGION) {
    const rx = new RegExp(`\\b${outsideWa.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower)) {
      return {
        geoClass: 'OUTSIDE_REGION',
        place: trimmed,
        corridorTags: ['wa_outside'],
        workplaceType,
        reason: `Washington city outside Puget Sound (${outsideWa})`,
      };
    }
  }

  // Remote eligibility (US / Washington / North America)
  if (isRemote) {
    const isUsOrWaRemote =
      /\b(us|u\.s\.|usa|united states|washington|wa|north america|anywhere)\b/i.test(trimmed) ||
      !nonWaMatch;
    if (isUsOrWaRemote && allowRemote) {
      return {
        geoClass: 'REMOTE_ELIGIBLE',
        place: trimmed,
        corridorTags: ['Remote'],
        workplaceType: 'remote',
        reason: 'Remote role open to Washington / United States',
      };
    }
    return {
      geoClass: 'OUTSIDE_REGION',
      place: trimmed,
      corridorTags: [],
      workplaceType: 'remote',
      reason: allowRemote ? 'Remote outside US/WA eligibility' : 'Remote roles disabled in settings',
    };
  }

  if (nonWaMatch) {
    return {
      geoClass: 'OUTSIDE_REGION',
      place: trimmed,
      corridorTags: [],
      workplaceType,
      reason: `Outside Puget Sound (${nonWaMatch[0]})`,
    };
  }

  return {
    geoClass: 'UNKNOWN',
    place: trimmed,
    corridorTags: [],
    workplaceType,
    reason: 'Unrecognized location string; routed to REVIEW/UNKNOWN',
  };
}

const GEO_PRIORITY: Record<GeographyClass, number> = {
  EXACT_CITY: 6,
  TRANSIT_CORRIDOR: 5,
  NEAR_CITY: 4,
  HYBRID_REGION: 3,
  REMOTE_ELIGIBLE: 2,
  UNKNOWN: 1,
  OUTSIDE_REGION: 0,
};

export function classifyJobLocations(
  locations: string[],
  options: GeoPolicyOptions = {},
): GeoClassificationResult {
  if (!locations || locations.length === 0) {
    return { geoClass: 'UNKNOWN', place: null, corridorTags: [], workplaceType: 'unknown', reason: 'No location published' };
  }
  const results = locations.map((loc) => classifySingleLocation(loc, options));
  results.sort((a, b) => GEO_PRIORITY[b.geoClass] - GEO_PRIORITY[a.geoClass]);
  return results[0];
}

export const LINK_1_STATIONS: string[] = LINK_1_LINE_STATIONS.map((s) => s.name);
export const LINK_2_STATIONS: string[] = LINK_2_LINE_EASTSIDE_STATIONS.map((s) => s.name);
export const SOUNDER_STATIONS: string[] = OTHER_TRANSIT_STATIONS.filter(
  (s) => s.corridor === 'Sounder North' || s.corridor === 'Sounder South',
).map((s) => s.name);

export const CORE_CITIES: Array<{ name: string; county: string }> = [
  ...Array.from(EXACT_CITIES.values()).map((c) => ({ name: c.display, county: c.counties.join('/') })),
  ...Array.from(TRANSIT_CORRIDOR_CITIES.values()).map((c) => ({ name: c.display, county: c.counties.join('/') })),
  ...Array.from(NEAR_CITIES.values()).map((c) => ({ name: c.display, county: c.counties.join('/') })),
];

export function getGeographyCorpusSummary() {
  return {
    link1StationsCount: LINK_1_LINE_STATIONS.length,
    link2StationsCount: LINK_2_LINE_EASTSIDE_STATIONS.length,
    sounderStationsCount: SOUNDER_STATIONS.length,
    coreCitiesCount: CORE_CITIES.length,
  };
}

export function getGeographyCorpusOverview() {
  return {
    link1LineCount: LINK_1_LINE_STATIONS.length,
    link2LineEastsideCount: LINK_2_LINE_EASTSIDE_STATIONS.length,
    exactCitiesCount: EXACT_CITIES.size,
    transitCorridorCitiesCount: TRANSIT_CORRIDOR_CITIES.size,
    nearCitiesCount: NEAR_CITIES.size,
    neighborhoodAliasesCount: Object.keys(NEIGHBORHOOD_TO_CITY).length,
    link1Line: LINK_1_LINE_STATIONS,
    link2LineEastside: LINK_2_LINE_EASTSIDE_STATIONS,
    otherStations: OTHER_TRANSIT_STATIONS,
    swiftAndExpress: SWIFT_AND_ST_EXPRESS_ROUTES,
    exactCities: Array.from(EXACT_CITIES.values()),
    transitCorridorCities: Array.from(TRANSIT_CORRIDOR_CITIES.values()),
    nearCities: Array.from(NEAR_CITIES.values()),
  };
}
