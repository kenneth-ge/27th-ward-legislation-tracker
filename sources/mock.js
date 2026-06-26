// Built-in sample legislation so the whole app works with zero API keys / offline.
// A deliberate mix of clearly Chicago-relevant and clearly-not items, so the AI
// filter step has something real to do.

function daysAgoISO(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

// Keep only items newer than the sync cutoff, mirroring real incremental behavior.
function sinceFilter(items, sinceISO) {
  const since = new Date(sinceISO);
  return items.filter(it => new Date(it.introduced_on) >= since);
}

export function mockFederal(sinceISO) {
  const items = [
    {
      source: 'federal', source_id: 'F-118-HR-4321', identifier: 'H.R. 4321',
      title: 'Chicago Transit Modernization and Safety Act',
      summary: 'Authorizes federal grants for the Chicago Transit Authority to modernize rail signaling and station accessibility.',
      url: 'https://www.congress.gov/bill/118/hr/4321',
      introduced_on: daysAgoISO(20), last_action: 'Referred to Committee on Transportation and Infrastructure.',
    },
    {
      source: 'federal', source_id: 'F-118-S-980', identifier: 'S. 980',
      title: 'Great Lakes Water Infrastructure Investment Act',
      summary: 'Funds upgrades to drinking-water and lead service line replacement for Great Lakes cities, including Chicago.',
      url: 'https://www.congress.gov/bill/118/s/980',
      introduced_on: daysAgoISO(55), last_action: 'Reported by Committee on Environment and Public Works.',
    },
    {
      source: 'federal', source_id: 'F-118-HR-1190', identifier: 'H.R. 1190',
      title: 'Rural Broadband Expansion Act',
      summary: 'Provides grants to extend broadband to rural counties with populations under 25,000.',
      url: 'https://www.congress.gov/bill/118/hr/1190',
      introduced_on: daysAgoISO(120), last_action: 'Passed House.',
    },
    {
      source: 'federal', source_id: 'F-118-HRES-77', identifier: 'H.Res. 77',
      title: 'Recognizing National Dairy Month',
      summary: 'Commemorative resolution recognizing the contributions of the dairy industry.',
      url: 'https://www.congress.gov/bill/118/hres/77',
      introduced_on: daysAgoISO(15), last_action: 'Agreed to in House.',
    },
    {
      source: 'federal', source_id: 'F-118-S-2204', identifier: 'S. 2204',
      title: 'Community Policing Grant Reauthorization',
      summary: 'Reauthorizes COPS hiring grants for large municipal police departments.',
      url: 'https://www.congress.gov/bill/118/s/2204',
      introduced_on: daysAgoISO(8), last_action: 'Introduced in Senate.',
    },
  ];
  return sinceFilter(items, sinceISO);
}

export function mockState(sinceISO) {
  const items = [
    {
      source: 'state', source_id: 'S-IL-HB3120', identifier: 'HB 3120',
      title: 'Chicago Casino Revenue Allocation Amendment',
      summary: 'Amends how revenue from the Chicago casino is allocated between city pensions and the state.',
      url: 'https://www.ilga.gov/legislation/BillStatus.asp?DocNum=3120',
      introduced_on: daysAgoISO(30), last_action: 'Assigned to Revenue & Finance Committee.',
    },
    {
      source: 'state', source_id: 'S-IL-SB0455', identifier: 'SB 455',
      title: 'Home Rule Tax Authority Limitation Act',
      summary: 'Limits the ability of home-rule municipalities (including Chicago) to levy new local taxes without referendum.',
      url: 'https://www.ilga.gov/legislation/BillStatus.asp?DocNum=455',
      introduced_on: daysAgoISO(48), last_action: 'Third Reading - Passed Senate.',
    },
    {
      source: 'state', source_id: 'S-IL-HB0890', identifier: 'HB 890',
      title: 'Downstate Agricultural Equipment Tax Credit',
      summary: 'Creates an income tax credit for the purchase of agricultural equipment in downstate counties.',
      url: 'https://www.ilga.gov/legislation/BillStatus.asp?DocNum=890',
      introduced_on: daysAgoISO(75), last_action: 'Referred to Rules Committee.',
    },
    {
      source: 'state', source_id: 'S-IL-SB1702', identifier: 'SB 1702',
      title: 'CPS Elected School Board Transition Act',
      summary: 'Sets the timeline and district boundaries for the transition to a fully elected Chicago Public Schools board.',
      url: 'https://www.ilga.gov/legislation/BillStatus.asp?DocNum=1702',
      introduced_on: daysAgoISO(12), last_action: 'Do Pass as Amended.',
    },
    {
      source: 'state', source_id: 'S-IL-HR0044', identifier: 'HR 44',
      title: 'Congratulating the State Wrestling Champions',
      summary: 'Resolution congratulating a downstate high school wrestling team.',
      url: 'https://www.ilga.gov/legislation/BillStatus.asp?DocNum=44',
      introduced_on: daysAgoISO(5), last_action: 'Resolution Adopted.',
    },
  ];
  return sinceFilter(items, sinceISO);
}

export function mockCounty(sinceISO) {
  const items = [
    {
      source: 'county', source_id: 'C-25-1188', identifier: '25-1188',
      title: 'Cook County Property Tax Relief for Chicago Homeowners',
      summary: 'Ordinance establishing a property tax relief program targeting owner-occupied homes in the City of Chicago.',
      url: 'https://cook-county.legistar.com/LegislationDetail.aspx?ID=251188',
      introduced_on: daysAgoISO(18), last_action: 'Referred to Finance Committee.',
    },
    {
      source: 'county', source_id: 'C-25-0902', identifier: '25-0902',
      title: 'Forest Preserve Trail Maintenance Appropriation',
      summary: 'Appropriates funds for trail maintenance in suburban Cook County forest preserves.',
      url: 'https://cook-county.legistar.com/LegislationDetail.aspx?ID=250902',
      introduced_on: daysAgoISO(40), last_action: 'Approved.',
    },
    {
      source: 'county', source_id: 'C-25-1305', identifier: '25-1305',
      title: 'Cook County Health Clinic Expansion - Chicago South Side',
      summary: 'Authorizes a new Cook County Health community clinic on the South Side of Chicago.',
      url: 'https://cook-county.legistar.com/LegislationDetail.aspx?ID=251305',
      introduced_on: daysAgoISO(9), last_action: 'Introduced.',
    },
    {
      source: 'county', source_id: 'C-25-0777', identifier: '25-0777',
      title: 'Honorary Resolution - Suburban Volunteer of the Year',
      summary: 'Ceremonial resolution honoring a volunteer in a northwest suburban township.',
      url: 'https://cook-county.legistar.com/LegislationDetail.aspx?ID=250777',
      introduced_on: daysAgoISO(3), last_action: 'Adopted.',
    },
  ];
  return sinceFilter(items, sinceISO);
}
