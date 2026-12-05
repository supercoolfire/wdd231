/**
 * ticker-symbols.mjs — Personal Finance Dashboard: Static stock data
 * Author: Jayser Pilapil
 * Description: 23 predetermined companies tracked by the dashboard.
 *              Modeled after the chamber discover-light.mjs pattern —
 *              static data as an ES module export, not a fetched JSON file.
 * Version: 1.0
 */

export const stocks = [
  { symbol: 'AAPL',  name: 'Apple Inc.',               sector: 'Technology',    exchange: 'NASDAQ', description: 'Designs and sells consumer electronics, software, and services including iPhone, Mac, and the App Store.' },
  { symbol: 'MSFT',  name: 'Microsoft Corporation',    sector: 'Technology',    exchange: 'NASDAQ', description: 'Provides software, cloud services, and hardware including Windows, Azure, and Xbox.' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.',            sector: 'Technology',    exchange: 'NASDAQ', description: 'Parent company of Google, operating the world\'s largest search engine and YouTube.' },
  { symbol: 'AMZN',  name: 'Amazon.com Inc.',          sector: 'Consumer',      exchange: 'NASDAQ', description: 'Operates the largest e-commerce marketplace and Amazon Web Services cloud platform.' },
  { symbol: 'TSLA',  name: 'Tesla Inc.',               sector: 'Automotive',    exchange: 'NASDAQ', description: 'Manufactures electric vehicles, energy storage systems, and solar products.' },
  { symbol: 'META',  name: 'Meta Platforms Inc.',      sector: 'Technology',    exchange: 'NASDAQ', description: 'Owns Facebook, Instagram, and WhatsApp, reaching over 3 billion people monthly.' },
  { symbol: 'NVDA',  name: 'NVIDIA Corporation',       sector: 'Technology',    exchange: 'NASDAQ', description: 'Designs GPUs for gaming, AI, and data center workloads powering modern deep learning.' },
  { symbol: 'JPM',   name: 'JPMorgan Chase & Co.',     sector: 'Finance',       exchange: 'NYSE',   description: 'Largest U.S. bank by assets, offering investment banking, retail banking, and asset management.' },
  { symbol: 'BAC',   name: 'Bank of America Corp.',    sector: 'Finance',       exchange: 'NYSE',   description: 'Second-largest U.S. bank, serving consumer, corporate, and investment clients worldwide.' },
  { symbol: 'V',     name: 'Visa Inc.',                sector: 'Finance',       exchange: 'NYSE',   description: 'Operates the world\'s largest retail electronic payments network across 200+ countries.' },
  { symbol: 'JNJ',   name: 'Johnson & Johnson',        sector: 'Healthcare',    exchange: 'NYSE',   description: 'Develops pharmaceuticals, medical devices, and consumer health products globally.' },
  { symbol: 'PFE',   name: 'Pfizer Inc.',              sector: 'Healthcare',    exchange: 'NYSE',   description: 'Discovers and manufactures biopharmaceuticals including vaccines and oncology treatments.' },
  { symbol: 'UNH',   name: 'UnitedHealth Group',       sector: 'Healthcare',    exchange: 'NYSE',   description: 'Provides managed healthcare services and insurance to over 50 million people.' },
  { symbol: 'XOM',   name: 'Exxon Mobil Corporation',  sector: 'Energy',        exchange: 'NYSE',   description: 'World\'s largest publicly traded oil and gas company with integrated upstream and downstream operations.' },
  { symbol: 'CVX',   name: 'Chevron Corporation',      sector: 'Energy',        exchange: 'NYSE',   description: 'Integrated energy company engaged in oil exploration, refining, and renewable energy.' },
  { symbol: 'WMT',   name: 'Walmart Inc.',             sector: 'Consumer',      exchange: 'NYSE',   description: 'World\'s largest retailer by revenue, operating over 10,500 stores and a growing e-commerce platform.' },
  { symbol: 'MCD',   name: 'McDonald\'s Corporation',  sector: 'Consumer',      exchange: 'NYSE',   description: 'Operates and franchises over 40,000 fast-food restaurants in more than 100 countries.' },
  { symbol: 'DIS',   name: 'The Walt Disney Company',  sector: 'Entertainment', exchange: 'NYSE',   description: 'Media and entertainment conglomerate owning Disney+, ESPN, Pixar, Marvel, and theme parks.' },
  { symbol: 'NFLX',  name: 'Netflix Inc.',             sector: 'Entertainment', exchange: 'NASDAQ', description: 'World\'s leading subscription streaming service with over 260 million paid members globally.' },
  { symbol: 'INTC',  name: 'Intel Corporation',        sector: 'Technology',    exchange: 'NASDAQ', description: 'Designs and manufactures semiconductors and processors powering computers worldwide.' },
  { symbol: 'AMD',   name: 'Advanced Micro Devices',   sector: 'Technology',    exchange: 'NASDAQ', description: 'Designs high-performance CPUs and GPUs for computing, gaming, and data center markets.' },
  { symbol: 'BA',    name: 'Boeing Company',           sector: 'Industrial',    exchange: 'NYSE',   description: 'Manufactures commercial jetliners, military aircraft, and space and security systems.' },
  { symbol: 'CAT',   name: 'Caterpillar Inc.',         sector: 'Industrial',    exchange: 'NYSE',   description: 'World\'s largest manufacturer of construction and mining equipment, diesel engines, and turbines.' },
];
