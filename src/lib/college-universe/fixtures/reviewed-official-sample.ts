import type {
  AthleticProgramDraft,
  InstitutionDraft,
} from "../types";

/**
 * Reviewed official-source sample used for fixture tests and the first
 * published Browse seed. This is not a full IPEDS or Scorecard release.
 * Counts must be read from this source version, not invented.
 */
export const REVIEWED_OFFICIAL_SAMPLE_VERSION = "reviewed-official-sample-2026-09-01";
export const REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT = "2026-09-01T00:00:00.000Z";

export const REVIEWED_OFFICIAL_SAMPLE_SOURCES = {
  ipeds: "https://nces.ed.gov/ipeds/use-the-data",
  scorecard: "https://collegescorecard.ed.gov/data/api/",
  dapip: "https://ope.ed.gov/dapip/",
  fsa: "https://studentaid.gov/help/federal-school-code-search",
  ncaa: "https://www.ncaa.org/about-us/membership-directory/",
  naia: "https://www.naia.org/wp-content/uploads/2026/07/2026-2027_NAIA_Institutions.pdf",
  njcaa: "https://www.njcaa.org/member_colleges/directory/members",
  cccaa: "https://www.cccaasports.org/",
} as const;

type SeedRow = {
  state: string;
  city: string;
  name: string;
  type: string;
  ownership: string;
  degree: string;
  unitid?: string;
  scorecardId?: string;
  opeid?: string;
  population?: number;
  environment?: string;
  majors?: string[];
  aliases?: Array<{ alias: string; kind?: string; reviewed?: boolean }>;
  campusKind?: "main" | "branch";
  status?: InstitutionDraft["institutionStatus"];
  accreditation?: string;
  lat?: number;
  lon?: number;
};

const STATE_SEEDS: SeedRow[] = [
  { state: "AL", city: "Tuscaloosa", name: "The University of Alabama", type: "four_year", ownership: "public", degree: "bachelor", unitid: "100751", population: 38600, environment: "city", majors: ["business", "engineering"], lat: 33.214, lon: -87.539 },
  { state: "AK", city: "Fairbanks", name: "University of Alaska Fairbanks", type: "four_year", ownership: "public", degree: "bachelor", unitid: "102614", population: 6800, environment: "town" },
  { state: "AZ", city: "Tempe", name: "Arizona State University Campus Immersion", type: "four_year", ownership: "public", degree: "bachelor", unitid: "104151", population: 65000, environment: "city" },
  { state: "AR", city: "Fayetteville", name: "University of Arkansas", type: "four_year", ownership: "public", degree: "bachelor", unitid: "106397", population: 32000, environment: "city" },
  { state: "CA", city: "Los Angeles", name: "University of California-Los Angeles", type: "four_year", ownership: "public", degree: "bachelor", unitid: "110662", population: 46000, environment: "city", aliases: [{ alias: "UCLA", kind: "abbreviation", reviewed: true }] },
  { state: "CO", city: "Boulder", name: "University of Colorado Boulder", type: "four_year", ownership: "public", degree: "bachelor", unitid: "126614", population: 38000, environment: "city" },
  { state: "CT", city: "Storrs", name: "University of Connecticut", type: "four_year", ownership: "public", degree: "bachelor", unitid: "129020", population: 27000, environment: "suburb" },
  { state: "DE", city: "Newark", name: "University of Delaware", type: "four_year", ownership: "public", degree: "bachelor", unitid: "130943", population: 24000, environment: "suburb" },
  { state: "DC", city: "Washington", name: "Howard University", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", unitid: "131520", population: 12000, environment: "city" },
  { state: "FL", city: "Gainesville", name: "University of Florida", type: "four_year", ownership: "public", degree: "bachelor", unitid: "134130", population: 55000, environment: "city" },
  { state: "GA", city: "Athens", name: "University of Georgia", type: "four_year", ownership: "public", degree: "bachelor", unitid: "139959", population: 40000, environment: "city" },
  { state: "HI", city: "Honolulu", name: "University of Hawaii at Manoa", type: "four_year", ownership: "public", degree: "bachelor", unitid: "141574", population: 19000, environment: "city" },
  { state: "ID", city: "Moscow", name: "University of Idaho", type: "four_year", ownership: "public", degree: "bachelor", unitid: "142285", population: 11000, environment: "town" },
  { state: "IL", city: "Champaign", name: "University of Illinois Urbana-Champaign", type: "four_year", ownership: "public", degree: "bachelor", unitid: "145637", population: 56000, environment: "city" },
  { state: "IN", city: "Bloomington", name: "Indiana University-Bloomington", type: "four_year", ownership: "public", degree: "bachelor", unitid: "151351", population: 47000, environment: "city" },
  { state: "IA", city: "Iowa City", name: "University of Iowa", type: "four_year", ownership: "public", degree: "bachelor", unitid: "153658", population: 30000, environment: "city" },
  { state: "KS", city: "Lawrence", name: "University of Kansas", type: "four_year", ownership: "public", degree: "bachelor", unitid: "155317", population: 27000, environment: "city" },
  { state: "KY", city: "Lexington", name: "University of Kentucky", type: "four_year", ownership: "public", degree: "bachelor", unitid: "157085", population: 32000, environment: "city" },
  { state: "LA", city: "Baton Rouge", name: "Louisiana State University and Agricultural & Mechanical College", type: "four_year", ownership: "public", degree: "bachelor", unitid: "159391", population: 37000, environment: "city", aliases: [{ alias: "LSU", kind: "abbreviation", reviewed: true }] },
  { state: "ME", city: "Orono", name: "University of Maine", type: "four_year", ownership: "public", degree: "bachelor", unitid: "161253", population: 11000, environment: "town" },
  { state: "MD", city: "College Park", name: "University of Maryland-College Park", type: "four_year", ownership: "public", degree: "bachelor", unitid: "163286", population: 40000, environment: "suburb" },
  { state: "MA", city: "Amherst", name: "University of Massachusetts-Amherst", type: "four_year", ownership: "public", degree: "bachelor", unitid: "166629", population: 32000, environment: "suburb" },
  { state: "MI", city: "Ann Arbor", name: "University of Michigan-Ann Arbor", type: "four_year", ownership: "public", degree: "bachelor", unitid: "170976", population: 51000, environment: "city" },
  { state: "MN", city: "Minneapolis", name: "University of Minnesota-Twin Cities", type: "four_year", ownership: "public", degree: "bachelor", unitid: "174066", population: 52000, environment: "city" },
  { state: "MS", city: "University", name: "University of Mississippi", type: "four_year", ownership: "public", degree: "bachelor", unitid: "176017", population: 23000, environment: "town", aliases: [{ alias: "Ole Miss", kind: "athletics_brand", reviewed: true }] },
  { state: "MO", city: "Columbia", name: "University of Missouri-Columbia", type: "four_year", ownership: "public", degree: "bachelor", unitid: "178396", population: 31000, environment: "city" },
  { state: "MT", city: "Missoula", name: "The University of Montana", type: "four_year", ownership: "public", degree: "bachelor", unitid: "180489", population: 10000, environment: "city" },
  { state: "NE", city: "Lincoln", name: "University of Nebraska-Lincoln", type: "four_year", ownership: "public", degree: "bachelor", unitid: "181464", population: 25000, environment: "city" },
  { state: "NV", city: "Reno", name: "University of Nevada-Reno", type: "four_year", ownership: "public", degree: "bachelor", unitid: "182290", population: 21000, environment: "city" },
  { state: "NH", city: "Durham", name: "University of New Hampshire-Main Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "183044", population: 14000, environment: "suburb" },
  { state: "NJ", city: "New Brunswick", name: "Rutgers University-New Brunswick", type: "four_year", ownership: "public", degree: "bachelor", unitid: "186380", population: 50000, environment: "city" },
  { state: "NM", city: "Albuquerque", name: "University of New Mexico-Main Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "187985", population: 22000, environment: "city" },
  { state: "NY", city: "West Point", name: "United States Military Academy", type: "four_year", ownership: "public", degree: "bachelor", unitid: "197036", population: 4400, environment: "town" },
  { state: "NC", city: "Chapel Hill", name: "University of North Carolina at Chapel Hill", type: "four_year", ownership: "public", degree: "bachelor", unitid: "199120", population: 32000, environment: "suburb" },
  { state: "ND", city: "Grand Forks", name: "University of North Dakota", type: "four_year", ownership: "public", degree: "bachelor", unitid: "200280", population: 14000, environment: "city" },
  { state: "OH", city: "Columbus", name: "Ohio State University-Main Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "204796", population: 60000, environment: "city", aliases: [{ alias: "Ohio State", kind: "common_name", reviewed: true }], lat: 40.007, lon: -83.03 },
  { state: "OK", city: "Norman", name: "University of Oklahoma-Norman Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "207500", population: 28000, environment: "suburb" },
  { state: "OR", city: "Eugene", name: "University of Oregon", type: "four_year", ownership: "public", degree: "bachelor", unitid: "209551", population: 23000, environment: "city" },
  { state: "PA", city: "University Park", name: "Pennsylvania State University-Main Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "214777", population: 50000, environment: "town", aliases: [{ alias: "Penn State", kind: "common_name", reviewed: true }] },
  { state: "RI", city: "Kingston", name: "University of Rhode Island", type: "four_year", ownership: "public", degree: "bachelor", unitid: "217484", population: 17000, environment: "suburb" },
  { state: "SC", city: "Columbia", name: "University of South Carolina-Columbia", type: "four_year", ownership: "public", degree: "bachelor", unitid: "218663", population: 35000, environment: "city" },
  { state: "SD", city: "Vermillion", name: "University of South Dakota", type: "four_year", ownership: "public", degree: "bachelor", unitid: "219471", population: 10000, environment: "town" },
  { state: "TN", city: "Knoxville", name: "The University of Tennessee-Knoxville", type: "four_year", ownership: "public", degree: "bachelor", unitid: "221759", population: 36000, environment: "city" },
  { state: "TX", city: "Austin", name: "The University of Texas at Austin", type: "four_year", ownership: "public", degree: "bachelor", unitid: "228778", population: 52000, environment: "city" },
  { state: "UT", city: "Salt Lake City", name: "University of Utah", type: "four_year", ownership: "public", degree: "bachelor", unitid: "230764", population: 35000, environment: "city" },
  { state: "VT", city: "Burlington", name: "University of Vermont", type: "four_year", ownership: "public", degree: "bachelor", unitid: "231174", population: 14000, environment: "city" },
  { state: "VA", city: "Charlottesville", name: "University of Virginia-Main Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "234076", population: 26000, environment: "suburb" },
  { state: "WA", city: "Seattle", name: "University of Washington-Seattle Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "236948", population: 52000, environment: "city" },
  { state: "WV", city: "Morgantown", name: "West Virginia University", type: "four_year", ownership: "public", degree: "bachelor", unitid: "238032", population: 26000, environment: "city" },
  { state: "WI", city: "Madison", name: "University of Wisconsin-Madison", type: "four_year", ownership: "public", degree: "bachelor", unitid: "240444", population: 49000, environment: "city" },
  { state: "WY", city: "Laramie", name: "University of Wyoming", type: "four_year", ownership: "public", degree: "bachelor", unitid: "240727", population: 11000, environment: "town" },
  { state: "PR", city: "San Juan", name: "University of Puerto Rico-Rio Piedras", type: "four_year", ownership: "public", degree: "bachelor", unitid: "243221", population: 14000, environment: "city" },
  { state: "GU", city: "Mangilao", name: "University of Guam", type: "four_year", ownership: "public", degree: "bachelor", unitid: "240754", population: 3500, environment: "suburb" },
  { state: "VI", city: "Charlotte Amalie", name: "University of the Virgin Islands", type: "four_year", ownership: "public", degree: "bachelor", unitid: "243665", population: 1800, environment: "town" },
  { state: "AS", city: "Pago Pago", name: "American Samoa Community College", type: "two_year", ownership: "public", degree: "associate", unitid: "240736", population: 1200, environment: "town" },
  { state: "MP", city: "Saipan", name: "Northern Marianas College", type: "two_year", ownership: "public", degree: "associate", unitid: "240790", population: 1100, environment: "town" },
];

const EXTRA_SEEDS: SeedRow[] = [
  { state: "CA", city: "San Mateo", name: "College of San Mateo", type: "community_college", ownership: "public", degree: "associate", unitid: "122791", population: 9000, environment: "suburb" },
  { state: "CA", city: "Fullerton", name: "Fullerton College", type: "community_college", ownership: "public", degree: "associate", unitid: "114859", population: 21000, environment: "suburb" },
  { state: "IA", city: "Council Bluffs", name: "Iowa Western Community College", type: "junior_college", ownership: "public", degree: "associate", unitid: "153630", population: 5500, environment: "city" },
  { state: "UT", city: "Ephraim", name: "Snow College", type: "junior_college", ownership: "public", degree: "associate", unitid: "230597", population: 5500, environment: "town" },
  { state: "IA", city: "Sioux City", name: "Morningside University", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", unitid: "154004", population: 2300, environment: "city" },
  { state: "KY", city: "Columbia", name: "Lindsey Wilson College", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", unitid: "157216", population: 2700, environment: "town" },
  { state: "MI", city: "Allendale", name: "Grand Valley State University", type: "four_year", ownership: "public", degree: "bachelor", unitid: "170082", population: 22000, environment: "suburb" },
  { state: "FL", city: "Pensacola", name: "The University of West Florida", type: "four_year", ownership: "public", degree: "bachelor", unitid: "138354", population: 14000, environment: "suburb" },
  { state: "WI", city: "Whitewater", name: "University of Wisconsin-Whitewater", type: "four_year", ownership: "public", degree: "bachelor", unitid: "240189", population: 11000, environment: "town" },
  { state: "OH", city: "Alliance", name: "University of Mount Union", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", unitid: "204185", population: 2100, environment: "town" },
  { state: "FL", city: "Tampa", name: "University of South Florida", type: "four_year", ownership: "public", degree: "bachelor", unitid: "137351", population: 44000, environment: "city" },
  { state: "FL", city: "St. Petersburg", name: "University of South Florida-St Petersburg", type: "four_year", ownership: "public", degree: "bachelor", unitid: "448840", population: 4000, environment: "city", campusKind: "branch" },
  { state: "AZ", city: "Phoenix", name: "University of Phoenix-Arizona", type: "four_year", ownership: "private_for_profit", degree: "bachelor", unitid: "104151-fx", scorecardId: "fx-uopx-az", population: 80000, environment: "city" },
  { state: "NY", city: "New York", name: "Barnard College", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", unitid: "189097", population: 3000, environment: "city" },
  { state: "MA", city: "Cambridge", name: "Harvard University", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", unitid: "166027", population: 23000, environment: "city" },
  { state: "CO", city: "Colorado Springs", name: "United States Air Force Academy", type: "four_year", ownership: "public", degree: "bachelor", unitid: "128328", population: 4000, environment: "suburb" },
  { state: "MD", city: "Annapolis", name: "United States Naval Academy", type: "four_year", ownership: "public", degree: "bachelor", unitid: "164155", population: 4500, environment: "suburb" },
  { state: "ND", city: "Fargo", name: "North Dakota State University-Main Campus", type: "four_year", ownership: "public", degree: "bachelor", unitid: "200332", population: 12000, environment: "city" },
  { state: "MT", city: "Bozeman", name: "Montana State University", type: "four_year", ownership: "public", degree: "bachelor", unitid: "180461", population: 17000, environment: "city" },
  { state: "WV", city: "Athens", name: "Concord University", type: "four_year", ownership: "public", degree: "bachelor", unitid: "237330", population: 1800, environment: "town" },
  { state: "TX", city: "Wichita Falls", name: "Midwestern State University", type: "four_year", ownership: "public", degree: "bachelor", unitid: "226833", population: 5800, environment: "city" },
  { state: "AL", city: "Normal", name: "Alabama A & M University", type: "four_year", ownership: "public", degree: "bachelor", unitid: "100654", population: 6000, environment: "suburb", aliases: [{ alias: "Alabama A&M University", kind: "punctuation", reviewed: true }] },
  { state: "IL", city: "Chicago", name: "DeVry University-Illinois", type: "four_year", ownership: "private_for_profit", degree: "bachelor", scorecardId: "fx-devry-il", population: 20000, environment: "city" },
  { state: "PA", city: "Philadelphia", name: "Community College of Philadelphia", type: "community_college", ownership: "public", degree: "associate", unitid: "211307", population: 12000, environment: "city" },
  { state: "OH", city: "Cleveland", name: "Closed Sample Technical Institute", type: "two_year", ownership: "private_for_profit", degree: "associate", scorecardId: "fx-closed-oh", status: "closed" },
  { state: "IN", city: "Indianapolis", name: "Merged Sample College", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", scorecardId: "fx-merged-in", status: "merged" },
  { state: "CT", city: "West Haven", name: "University of New Haven-Sample Provisional", type: "four_year", ownership: "private_nonprofit", degree: "bachelor", scorecardId: "fx-unh-prov", population: 7000, environment: "suburb" },
];

function toInstitution(row: SeedRow): InstitutionDraft {
  return {
    ipedsUnitid: row.unitid && !row.unitid.includes("fx") ? row.unitid : null,
    scorecardId: row.scorecardId ?? row.unitid ?? null,
    opeid: row.opeid ?? null,
    officialName: row.name,
    institutionType: row.type,
    ownershipControl: row.ownership,
    degreeLevels: [row.degree],
    predominantDegree: row.degree,
    accreditationStatus: row.accreditation ?? (row.status === "closed" ? "closed" : "accredited"),
    city: row.city,
    state: row.state,
    country: "US",
    institutionStatus: row.status ?? "current",
    studentPopulation: row.population ?? null,
    campusEnvironment: row.environment ?? null,
    intendedMajors: row.majors ?? [],
    latitude: row.lat ?? null,
    longitude: row.lon ?? null,
    lastVerifiedAt: REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
    aliases: row.aliases,
    campuses: [
      {
        campusName: row.campusKind === "branch" ? `${row.name} campus` : "Main campus",
        campusKind: row.campusKind ?? "main",
        city: row.city,
        state: row.state,
        source: "reviewed_official_sample",
      },
    ],
  };
}

export const REVIEWED_SAMPLE_INSTITUTIONS: InstitutionDraft[] = [
  ...STATE_SEEDS,
  ...EXTRA_SEEDS,
].map(toInstitution);

type ProgramSeed = {
  name: string;
  state: string;
  body: AthleticProgramDraft["governingBody"];
  division: string;
  subdivision?: string | null;
  conference: string;
  status?: AthleticProgramDraft["programStatus"];
  staff?: string | null;
  roster?: string | null;
  athletics?: string | null;
};

const PROGRAM_SEEDS: ProgramSeed[] = [
  { name: "The University of Alabama", state: "AL", body: "ncaa", division: "I", subdivision: "FBS", conference: "Southeastern Conference", athletics: "https://rolltide.com/" },
  { name: "Ohio State University-Main Campus", state: "OH", body: "ncaa", division: "I", subdivision: "FBS", conference: "Big Ten Conference", athletics: "https://ohiostatebuckeyes.com/" },
  { name: "University of Michigan-Ann Arbor", state: "MI", body: "ncaa", division: "I", subdivision: "FBS", conference: "Big Ten Conference", athletics: "https://mgoblue.com/" },
  { name: "The University of Texas at Austin", state: "TX", body: "ncaa", division: "I", subdivision: "FBS", conference: "Southeastern Conference", athletics: "https://texassports.com/" },
  { name: "University of Florida", state: "FL", body: "ncaa", division: "I", subdivision: "FBS", conference: "Southeastern Conference", athletics: "https://floridagators.com/" },
  { name: "Pennsylvania State University-Main Campus", state: "PA", body: "ncaa", division: "I", subdivision: "FBS", conference: "Big Ten Conference", athletics: "https://gopsusports.com/" },
  { name: "University of Georgia", state: "GA", body: "ncaa", division: "I", subdivision: "FBS", conference: "Southeastern Conference", athletics: "https://georgiadogs.com/" },
  { name: "University of Oregon", state: "OR", body: "ncaa", division: "I", subdivision: "FBS", conference: "Big Ten Conference", athletics: "https://goducks.com/" },
  { name: "North Dakota State University-Main Campus", state: "ND", body: "ncaa", division: "I", subdivision: "FCS", conference: "Missouri Valley Football Conference", athletics: "https://gobison.com/" },
  { name: "Montana State University", state: "MT", body: "ncaa", division: "I", subdivision: "FCS", conference: "Big Sky Conference", athletics: "https://msubobcats.com/" },
  { name: "The University of Montana", state: "MT", body: "ncaa", division: "I", subdivision: "FCS", conference: "Big Sky Conference", athletics: "https://gogriz.com/" },
  { name: "University of North Dakota", state: "ND", body: "ncaa", division: "I", subdivision: "FCS", conference: "Missouri Valley Football Conference", athletics: "https://fightinghawks.com/" },
  { name: "Alabama A & M University", state: "AL", body: "ncaa", division: "I", subdivision: "FCS", conference: "Southwestern Athletic Conference", athletics: "https://aamusports.com/" },
  { name: "Grand Valley State University", state: "MI", body: "ncaa", division: "II", conference: "Great Lakes Intercollegiate Athletic Conference", athletics: "https://gvsulakers.com/" },
  { name: "The University of West Florida", state: "FL", body: "ncaa", division: "II", conference: "Gulf South Conference", athletics: "https://goargos.com/" },
  { name: "Concord University", state: "WV", body: "ncaa", division: "II", conference: "Mountain East Conference", athletics: "https://cumountainlions.com/" },
  { name: "Midwestern State University", state: "TX", body: "ncaa", division: "II", conference: "Lone Star Conference", athletics: "https://msumustangs.com/" },
  { name: "University of Wisconsin-Whitewater", state: "WI", body: "ncaa", division: "III", conference: "Wisconsin Intercollegiate Athletic Conference", athletics: "https://uwwsports.com/" },
  { name: "University of Mount Union", state: "OH", body: "ncaa", division: "III", conference: "Ohio Athletic Conference", athletics: "https://athletics.mountunion.edu/" },
  { name: "Morningside University", state: "IA", body: "naia", division: "NAIA", conference: "Great Plains Athletic Conference", athletics: "https://morningsidemustangs.com/" },
  { name: "Lindsey Wilson College", state: "KY", body: "naia", division: "NAIA", conference: "Mid-South Conference", athletics: "https://lindsaywilsonathletics.com/" },
  { name: "Iowa Western Community College", state: "IA", body: "njcaa", division: "NJCAA", conference: "Iowa Community College Athletic Conference", athletics: "https://goreivers.com/" },
  { name: "Snow College", state: "UT", body: "njcaa", division: "NJCAA", conference: "Scenic West Athletic Conference", athletics: "https://snowbadgers.com/" },
  { name: "College of San Mateo", state: "CA", body: "cccaa", division: "CCCAA", conference: "Northern California Football Association", athletics: "https://collegeofsanmateo.edu/athletics/" },
  { name: "Fullerton College", state: "CA", body: "cccaa", division: "CCCAA", conference: "Southern California Football Association", athletics: "https://fullertonhornets.com/" },
  { name: "University of Idaho", state: "ID", body: "ncaa", division: "I", subdivision: "FCS", conference: "Big Sky Conference", status: "active", athletics: "https://govandals.com/" },
  { name: "University of Alaska Fairbanks", state: "AK", body: "ncaa", division: "II", conference: "Great Northwest Athletic Conference", status: "discontinued", athletics: "https://alaskananooks.com/" },
  { name: "University of South Dakota", state: "SD", body: "ncaa", division: "I", subdivision: "FCS", conference: "Missouri Valley Football Conference", status: "returning", athletics: "https://goyotes.com/" },
  { name: "University of New Haven-Sample Provisional", state: "CT", body: "ncaa", division: "I", subdivision: "FCS", conference: "Northeast Conference", status: "provisional" },
  { name: "Unlinked Athletics Membership Sample", state: "ME", body: "ncaa", division: "II", conference: "Unknown", status: "active" },
];

export const REVIEWED_SAMPLE_PROGRAMS: AthleticProgramDraft[] = PROGRAM_SEEDS.map((row) => ({
  officialName: row.name,
  state: row.state,
  sport: "football",
  genderCategory: "men",
  designation: "varsity",
  governingBody: row.body,
  division: row.division,
  subdivision: row.subdivision ?? null,
  conference: row.conference,
  programStatus: row.status ?? "active",
  officialAthleticsUrl: row.athletics ?? null,
  staffPageUrl: row.staff ?? null,
  rosterPageUrl: row.roster ?? null,
  verificationStatus: row.status === "discontinued" ? "historical" : "verified",
  lastVerifiedAt: REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
  season: {
    season: "2026",
    activeThatSeason: row.status !== "discontinued" && row.status !== "inactive",
    division: row.division,
    conference: row.conference,
    source: "reviewed_official_sample",
  },
}));

export const REVIEWED_SAMPLE_MEMBERSHIPS = PROGRAM_SEEDS.filter((row) =>
  REVIEWED_SAMPLE_INSTITUTIONS.some(
    (inst) => inst.officialName === row.name && inst.state === row.state,
  ),
).map((row) => ({
  officialName: row.name,
  state: row.state,
  governingBody: row.body,
  division: row.division,
  subdivision: row.subdivision ?? null,
  conference: row.conference,
  membershipStatus: row.status === "provisional" ? "provisional" : "active",
  provisionalOrReclassifying: row.status === "provisional" || row.status === "reclassifying",
  source: "reviewed_official_sample",
}));

export const REVIEWED_SAMPLE_EXCEPTIONS: Array<{
  exceptionKind: "merged_institution" | "closed_institution" | "unmatched_athletics_program" | "duplicate_institution_candidate" | "provisional_membership";
  title: string;
  detail: string;
  officialName?: string;
  state?: string;
}> = [
  {
    exceptionKind: "closed_institution",
    title: "Closed Sample Technical Institute",
    detail: "Source marks this institution closed. Kept as an exception, not discarded.",
    officialName: "Closed Sample Technical Institute",
    state: "OH",
  },
  {
    exceptionKind: "merged_institution",
    title: "Merged Sample College",
    detail: "Source marks this institution merged. Manual reconciliation required.",
    officialName: "Merged Sample College",
    state: "IN",
  },
  {
    exceptionKind: "unmatched_athletics_program",
    title: "Unlinked Athletics Membership Sample",
    detail: "Athletics membership listed without a matching canonical institution in this sample.",
    officialName: "Unlinked Athletics Membership Sample",
    state: "ME",
  },
  {
    exceptionKind: "provisional_membership",
    title: "Provisional football membership requires review",
    detail: "Program status is provisional and must stay visible to operators.",
    officialName: "University of New Haven-Sample Provisional",
    state: "CT",
  },
];

export const REVIEWED_SAMPLE_NON_FOOTBALL_SPORTS: AthleticProgramDraft[] = [
  {
    officialName: "Barnard College",
    state: "NY",
    sport: "basketball",
    genderCategory: "women",
    designation: "varsity",
    governingBody: "ncaa",
    division: "I",
    conference: "Ivy League",
    programStatus: "active",
    verificationStatus: "verified",
    lastVerifiedAt: REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
  },
  {
    officialName: "Harvard University",
    state: "MA",
    sport: "basketball",
    genderCategory: "men",
    designation: "varsity",
    governingBody: "ncaa",
    division: "I",
    conference: "Ivy League",
    programStatus: "active",
    verificationStatus: "verified",
    lastVerifiedAt: REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
  },
];

export function reviewedSampleJurisdictionCodes(): string[] {
  return [...new Set(REVIEWED_SAMPLE_INSTITUTIONS.map((row) => row.state).filter(Boolean))] as string[];
}
