import "server-only";

/**
 * Geographical reference data for TERROIR.
 *
 * Regions and appellations are public knowledge and are NOT secret, so this file
 * may be mirrored to the client (see src/lib/geo.ts). Producer data is secret and
 * lives in producers.raw.ts, which must never be imported by client code.
 *
 * lat/lon are approximate centroids (WGS84) used only for the schematic atlas map.
 */

export type RegionId =
  | "bordeaux" | "burgundy" | "champagne" | "loire" | "northern-rhone" | "southern-rhone"
  | "alsace" | "jura" | "savoie" | "provence" | "beaujolais" | "languedoc"
  | "roussillon" | "south-west" | "corsica"
  // International
  | "piedmont" | "tuscany" | "rioja" | "ribera-del-duero" | "priorat" | "northwest-spain"
  | "mosel" | "rheinhessen-nahe" | "rheingau-pfalz" | "lower-austria" | "douro"
  | "california" | "oregon" | "south-australia" | "western-australia-victoria" | "new-zealand"
  | "mendoza" | "south-africa";

export type Country =
  | "France" | "Italy" | "Spain" | "Germany" | "Austria" | "Portugal" | "United States"
  | "Australia" | "New Zealand" | "Argentina" | "South Africa";

export interface Region {
  id: RegionId;
  name: string;          // English display name
  frenchName: string;    // Local-language display name
  /** Defaults to France when omitted. */
  country?: Country;
  lat: number;
  lon: number;
  /** Difficulty (1–7) when the whole region is used as a question. */
  questionDifficulty: number;
}

export interface Appellation {
  id: string;
  name: string;
  region: RegionId;
  /** Sub-region label shown above the question, e.g. "Côte de Nuits". */
  subregion?: string;
  lat: number;
  lon: number;
  /** Difficulty band 3–7 for use as a question. */
  difficulty: number;
  /**
   * Scope note shown to the player so the eligibility rule is explicit.
   * For Burgundy communes the question covers village, premier cru and grand cru
   * wines from within that commune.
   */
  scope?: string;
}

export const REGIONS: Region[] = [
  { id: "bordeaux", name: "Bordeaux", frenchName: "Bordeaux", lat: 44.85, lon: -0.45, questionDifficulty: 1 },
  { id: "burgundy", name: "Burgundy", frenchName: "Bourgogne", lat: 47.0, lon: 4.8, questionDifficulty: 1 },
  { id: "champagne", name: "Champagne", frenchName: "Champagne", lat: 49.05, lon: 4.0, questionDifficulty: 1 },
  { id: "loire", name: "Loire Valley", frenchName: "Val de Loire", lat: 47.3, lon: 0.5, questionDifficulty: 2 },
  { id: "northern-rhone", name: "Northern Rhône", frenchName: "Rhône Septentrional", lat: 45.2, lon: 4.82, questionDifficulty: 2 },
  { id: "southern-rhone", name: "Southern Rhône", frenchName: "Rhône Méridional", lat: 44.1, lon: 4.85, questionDifficulty: 2 },
  { id: "alsace", name: "Alsace", frenchName: "Alsace", lat: 48.2, lon: 7.3, questionDifficulty: 2 },
  { id: "beaujolais", name: "Beaujolais", frenchName: "Beaujolais", lat: 46.1, lon: 4.65, questionDifficulty: 2 },
  { id: "provence", name: "Provence", frenchName: "Provence", lat: 43.5, lon: 6.0, questionDifficulty: 3 },
  { id: "languedoc", name: "Languedoc", frenchName: "Languedoc", lat: 43.55, lon: 3.3, questionDifficulty: 3 },
  { id: "south-west", name: "South West France", frenchName: "Sud-Ouest", lat: 44.0, lon: 0.5, questionDifficulty: 3 },
  { id: "jura", name: "Jura", frenchName: "Jura", lat: 46.8, lon: 5.65, questionDifficulty: 3 },
  { id: "roussillon", name: "Roussillon", frenchName: "Roussillon", lat: 42.6, lon: 2.8, questionDifficulty: 4 },
  { id: "savoie", name: "Savoie", frenchName: "Savoie", lat: 45.55, lon: 5.95, questionDifficulty: 4 },
  { id: "corsica", name: "Corsica", frenchName: "Corse", lat: 42.15, lon: 9.1, questionDifficulty: 5 },
  // ── International (lat/lon approximate; the atlas map only draws France) ──
  { id: "piedmont", name: "Piedmont", frenchName: "Piemonte", country: "Italy", lat: 44.7, lon: 8.0, questionDifficulty: 2 },
  { id: "tuscany", name: "Tuscany", frenchName: "Toscana", country: "Italy", lat: 43.4, lon: 11.2, questionDifficulty: 2 },
  { id: "rioja", name: "Rioja", frenchName: "Rioja", country: "Spain", lat: 42.5, lon: -2.6, questionDifficulty: 2 },
  { id: "ribera-del-duero", name: "Ribera del Duero", frenchName: "Ribera del Duero", country: "Spain", lat: 41.65, lon: -4.0, questionDifficulty: 3 },
  { id: "priorat", name: "Catalonia", frenchName: "Catalunya", country: "Spain", lat: 41.2, lon: 0.8, questionDifficulty: 4 },
  { id: "northwest-spain", name: "Northwest Spain", frenchName: "Galicia y Bierzo", country: "Spain", lat: 42.5, lon: -7.5, questionDifficulty: 4 },
  { id: "mosel", name: "Mosel", frenchName: "Mosel", country: "Germany", lat: 49.9, lon: 7.0, questionDifficulty: 3 },
  { id: "rheinhessen-nahe", name: "Rheinhessen & Nahe", frenchName: "Rheinhessen & Nahe", country: "Germany", lat: 49.85, lon: 8.0, questionDifficulty: 4 },
  { id: "rheingau-pfalz", name: "Rheingau & Pfalz", frenchName: "Rheingau & Pfalz", country: "Germany", lat: 49.7, lon: 8.1, questionDifficulty: 4 },
  { id: "lower-austria", name: "Lower Austria", frenchName: "Niederösterreich", country: "Austria", lat: 48.4, lon: 15.6, questionDifficulty: 4 },
  { id: "douro", name: "Douro", frenchName: "Douro", country: "Portugal", lat: 41.16, lon: -7.6, questionDifficulty: 3 },
  { id: "california", name: "California", frenchName: "California", country: "United States", lat: 38.4, lon: -122.4, questionDifficulty: 2 },
  { id: "oregon", name: "Oregon", frenchName: "Oregon", country: "United States", lat: 45.2, lon: -123.1, questionDifficulty: 5 },
  { id: "south-australia", name: "South Australia", frenchName: "South Australia", country: "Australia", lat: -34.5, lon: 138.9, questionDifficulty: 3 },
  { id: "western-australia-victoria", name: "Western Australia & Victoria", frenchName: "WA & Victoria", country: "Australia", lat: -33.9, lon: 115.1, questionDifficulty: 5 },
  { id: "new-zealand", name: "New Zealand", frenchName: "Aotearoa", country: "New Zealand", lat: -41.3, lon: 174.0, questionDifficulty: 4 },
  { id: "mendoza", name: "Mendoza", frenchName: "Mendoza", country: "Argentina", lat: -33.0, lon: -68.8, questionDifficulty: 5 },
  { id: "south-africa", name: "South Africa", frenchName: "Cape Winelands", country: "South Africa", lat: -33.9, lon: 18.9, questionDifficulty: 4 },
];

const BURG_SCOPE = "Village, premier cru or grand cru wines from this commune.";

export const APPELLATIONS: Appellation[] = [
  // ── Bordeaux ─────────────────────────────────────────────
  { id: "pauillac", name: "Pauillac", region: "bordeaux", subregion: "Médoc", lat: 45.2, lon: -0.75, difficulty: 3 },
  { id: "margaux", name: "Margaux", region: "bordeaux", subregion: "Médoc", lat: 45.04, lon: -0.67, difficulty: 3 },
  { id: "saint-julien", name: "Saint-Julien", region: "bordeaux", subregion: "Médoc", lat: 45.15, lon: -0.74, difficulty: 3 },
  { id: "saint-estephe", name: "Saint-Estèphe", region: "bordeaux", subregion: "Médoc", lat: 45.26, lon: -0.77, difficulty: 4 },
  { id: "pomerol", name: "Pomerol", region: "bordeaux", subregion: "Right Bank", lat: 44.93, lon: -0.2, difficulty: 3 },
  { id: "saint-emilion", name: "Saint-Émilion", region: "bordeaux", subregion: "Right Bank", lat: 44.89, lon: -0.16, difficulty: 3, scope: "Saint-Émilion and Saint-Émilion Grand Cru." },
  { id: "pessac-leognan", name: "Pessac-Léognan", region: "bordeaux", subregion: "Graves", lat: 44.75, lon: -0.6, difficulty: 4 },
  { id: "sauternes", name: "Sauternes", region: "bordeaux", subregion: "Graves", lat: 44.53, lon: -0.34, difficulty: 4, scope: "Includes Barsac estates, whose wines may also be labelled Sauternes." },
  { id: "haut-medoc", name: "Haut-Médoc", region: "bordeaux", subregion: "Médoc", lat: 45.1, lon: -0.75, difficulty: 5 },
  { id: "moulis", name: "Moulis-en-Médoc", region: "bordeaux", subregion: "Médoc", lat: 45.06, lon: -0.77, difficulty: 6 },
  { id: "listrac", name: "Listrac-Médoc", region: "bordeaux", subregion: "Médoc", lat: 45.07, lon: -0.8, difficulty: 6 },
  { id: "medoc", name: "Médoc", region: "bordeaux", subregion: "Bas-Médoc", lat: 45.35, lon: -0.9, difficulty: 6, scope: "The Médoc appellation itself (northern Médoc), not the communal appellations." },
  { id: "fronsac", name: "Fronsac", region: "bordeaux", subregion: "Right Bank", lat: 44.94, lon: -0.27, difficulty: 6, scope: "Fronsac and Canon-Fronsac." },
  { id: "lalande-de-pomerol", name: "Lalande-de-Pomerol", region: "bordeaux", subregion: "Right Bank", lat: 44.96, lon: -0.21, difficulty: 6 },

  // ── Burgundy ─────────────────────────────────────────────
  { id: "chablis", name: "Chablis", region: "burgundy", subregion: "Yonne", lat: 47.81, lon: 3.8, difficulty: 3, scope: "Petit Chablis, Chablis, Chablis Premier Cru or Chablis Grand Cru." },
  { id: "gevrey-chambertin", name: "Gevrey-Chambertin", region: "burgundy", subregion: "Côte de Nuits", lat: 47.23, lon: 4.97, difficulty: 3, scope: BURG_SCOPE },
  { id: "morey-saint-denis", name: "Morey-Saint-Denis", region: "burgundy", subregion: "Côte de Nuits", lat: 47.2, lon: 4.96, difficulty: 5, scope: BURG_SCOPE },
  { id: "chambolle-musigny", name: "Chambolle-Musigny", region: "burgundy", subregion: "Côte de Nuits", lat: 47.19, lon: 4.95, difficulty: 4, scope: BURG_SCOPE },
  { id: "vosne-romanee", name: "Vosne-Romanée", region: "burgundy", subregion: "Côte de Nuits", lat: 47.16, lon: 4.95, difficulty: 3, scope: BURG_SCOPE },
  { id: "nuits-saint-georges", name: "Nuits-Saint-Georges", region: "burgundy", subregion: "Côte de Nuits", lat: 47.14, lon: 4.95, difficulty: 4, scope: BURG_SCOPE },
  { id: "pommard", name: "Pommard", region: "burgundy", subregion: "Côte de Beaune", lat: 47.01, lon: 4.8, difficulty: 4, scope: BURG_SCOPE },
  { id: "volnay", name: "Volnay", region: "burgundy", subregion: "Côte de Beaune", lat: 46.99, lon: 4.77, difficulty: 4, scope: BURG_SCOPE },
  { id: "meursault", name: "Meursault", region: "burgundy", subregion: "Côte de Beaune", lat: 46.98, lon: 4.77, difficulty: 3, scope: BURG_SCOPE },
  { id: "puligny-montrachet", name: "Puligny-Montrachet", region: "burgundy", subregion: "Côte de Beaune", lat: 46.95, lon: 4.75, difficulty: 4, scope: BURG_SCOPE },
  { id: "chassagne-montrachet", name: "Chassagne-Montrachet", region: "burgundy", subregion: "Côte de Beaune", lat: 46.94, lon: 4.73, difficulty: 4, scope: BURG_SCOPE },
  { id: "saint-aubin", name: "Saint-Aubin", region: "burgundy", subregion: "Côte de Beaune", lat: 46.95, lon: 4.7, difficulty: 6 },
  { id: "santenay", name: "Santenay", region: "burgundy", subregion: "Côte de Beaune", lat: 46.91, lon: 4.7, difficulty: 6 },
  { id: "mercurey", name: "Mercurey", region: "burgundy", subregion: "Côte Chalonnaise", lat: 46.84, lon: 4.72, difficulty: 6 },
  { id: "pouilly-fuisse", name: "Pouilly-Fuissé", region: "burgundy", subregion: "Mâconnais", lat: 46.29, lon: 4.75, difficulty: 5 },

  // ── Beaujolais ───────────────────────────────────────────
  { id: "morgon", name: "Morgon", region: "beaujolais", subregion: "Beaujolais Crus", lat: 46.16, lon: 4.67, difficulty: 4 },
  { id: "fleurie", name: "Fleurie", region: "beaujolais", subregion: "Beaujolais Crus", lat: 46.19, lon: 4.7, difficulty: 4 },
  { id: "moulin-a-vent", name: "Moulin-à-Vent", region: "beaujolais", subregion: "Beaujolais Crus", lat: 46.2, lon: 4.73, difficulty: 5 },

  // ── Northern Rhône ───────────────────────────────────────
  { id: "cote-rotie", name: "Côte-Rôtie", region: "northern-rhone", lat: 45.48, lon: 4.8, difficulty: 3 },
  { id: "condrieu", name: "Condrieu", region: "northern-rhone", lat: 45.46, lon: 4.77, difficulty: 5 },
  { id: "hermitage", name: "Hermitage", region: "northern-rhone", lat: 45.07, lon: 4.85, difficulty: 3 },
  { id: "crozes-hermitage", name: "Crozes-Hermitage", region: "northern-rhone", lat: 45.1, lon: 4.86, difficulty: 5 },
  { id: "saint-joseph", name: "Saint-Joseph", region: "northern-rhone", lat: 45.1, lon: 4.8, difficulty: 4 },
  { id: "cornas", name: "Cornas", region: "northern-rhone", lat: 44.96, lon: 4.85, difficulty: 4 },
  { id: "saint-peray", name: "Saint-Péray", region: "northern-rhone", lat: 44.95, lon: 4.84, difficulty: 7 },

  // ── Southern Rhône ───────────────────────────────────────
  { id: "chateauneuf-du-pape", name: "Châteauneuf-du-Pape", region: "southern-rhone", lat: 44.06, lon: 4.83, difficulty: 3 },
  { id: "gigondas", name: "Gigondas", region: "southern-rhone", lat: 44.16, lon: 5.0, difficulty: 4 },
  { id: "vacqueyras", name: "Vacqueyras", region: "southern-rhone", lat: 44.14, lon: 4.98, difficulty: 5 },

  // ── Loire ────────────────────────────────────────────────
  { id: "sancerre", name: "Sancerre", region: "loire", subregion: "Centre-Loire", lat: 47.33, lon: 2.84, difficulty: 3 },
  { id: "pouilly-fume", name: "Pouilly-Fumé", region: "loire", subregion: "Centre-Loire", lat: 47.29, lon: 2.96, difficulty: 4 },
  { id: "chinon", name: "Chinon", region: "loire", subregion: "Touraine", lat: 47.17, lon: 0.24, difficulty: 4 },
  { id: "bourgueil", name: "Bourgueil", region: "loire", subregion: "Touraine", lat: 47.28, lon: 0.17, difficulty: 5 },
  { id: "vouvray", name: "Vouvray", region: "loire", subregion: "Touraine", lat: 47.41, lon: 0.8, difficulty: 4 },
  { id: "montlouis", name: "Montlouis-sur-Loire", region: "loire", subregion: "Touraine", lat: 47.39, lon: 0.83, difficulty: 6 },
  { id: "saumur-champigny", name: "Saumur-Champigny", region: "loire", subregion: "Anjou-Saumur", lat: 47.24, lon: -0.03, difficulty: 5 },
  { id: "savennieres", name: "Savennières", region: "loire", subregion: "Anjou-Saumur", lat: 47.38, lon: -0.66, difficulty: 6, scope: "Includes Savennières-Roche-aux-Moines and Savennières-Coulée-de-Serrant." },
  { id: "muscadet-sevre-et-maine", name: "Muscadet Sèvre et Maine", region: "loire", subregion: "Pays Nantais", lat: 47.15, lon: -1.4, difficulty: 5 },

  // ── Alsace / Champagne / Savoie (single regional AOCs) ───
  { id: "alsace", name: "Alsace", region: "alsace", lat: 48.2, lon: 7.3, difficulty: 2, scope: "Alsace and Alsace Grand Cru." },
  { id: "champagne", name: "Champagne", region: "champagne", lat: 49.05, lon: 4.0, difficulty: 1 },
  { id: "vin-de-savoie", name: "Vin de Savoie", region: "savoie", lat: 45.55, lon: 5.95, difficulty: 6, scope: "Vin de Savoie, including its named crus and Roussette de Savoie." },

  // ── Jura ─────────────────────────────────────────────────
  { id: "arbois", name: "Arbois", region: "jura", lat: 46.9, lon: 5.77, difficulty: 5, scope: "Includes Arbois-Pupillin." },
  { id: "chateau-chalon", name: "Château-Chalon", region: "jura", lat: 46.75, lon: 5.62, difficulty: 7 },
  { id: "cotes-du-jura", name: "Côtes du Jura", region: "jura", lat: 46.7, lon: 5.55, difficulty: 6 },

  // ── Provence ─────────────────────────────────────────────
  { id: "bandol", name: "Bandol", region: "provence", lat: 43.14, lon: 5.75, difficulty: 4 },
  { id: "cassis", name: "Cassis", region: "provence", lat: 43.21, lon: 5.54, difficulty: 7 },

  // ── Languedoc ────────────────────────────────────────────
  { id: "pic-saint-loup", name: "Pic Saint-Loup", region: "languedoc", lat: 43.78, lon: 3.8, difficulty: 6 },
  { id: "faugeres", name: "Faugères", region: "languedoc", lat: 43.57, lon: 3.18, difficulty: 6 },

  // ── South West ───────────────────────────────────────────
  { id: "cahors", name: "Cahors", region: "south-west", lat: 44.45, lon: 1.44, difficulty: 5 },
  { id: "madiran", name: "Madiran", region: "south-west", lat: 43.55, lon: -0.06, difficulty: 5 },
  { id: "jurancon", name: "Jurançon", region: "south-west", lat: 43.29, lon: -0.39, difficulty: 6 },
  { id: "irouleguy", name: "Irouléguy", region: "south-west", lat: 43.18, lon: -1.32, difficulty: 7 },

  // ── Corsica ──────────────────────────────────────────────
  { id: "patrimonio", name: "Patrimonio", region: "corsica", lat: 42.7, lon: 9.36, difficulty: 7 },
  { id: "ajaccio", name: "Ajaccio", region: "corsica", lat: 41.93, lon: 8.74, difficulty: 7 },

  // ── France additions ─────────────────────────────────────
  { id: "saumur", name: "Saumur", region: "loire", subregion: "Anjou-Saumur", lat: 47.26, lon: -0.08, difficulty: 6 },

  // ── Italy ────────────────────────────────────────────────
  { id: "barolo", name: "Barolo", region: "piedmont", subregion: "Langhe", lat: 44.61, lon: 7.94, difficulty: 3 },
  { id: "barbaresco", name: "Barbaresco", region: "piedmont", subregion: "Langhe", lat: 44.72, lon: 8.08, difficulty: 4 },
  { id: "brunello-di-montalcino", name: "Brunello di Montalcino", region: "tuscany", lat: 43.06, lon: 11.49, difficulty: 3 },
  { id: "chianti-classico", name: "Chianti Classico", region: "tuscany", lat: 43.5, lon: 11.3, difficulty: 4 },
  { id: "bolgheri", name: "Bolgheri", region: "tuscany", subregion: "Tuscan Coast", lat: 43.23, lon: 10.61, difficulty: 4, scope: "Bolgheri DOC, including Bolgheri Sassicaia." },
  // ── Spain ────────────────────────────────────────────────
  { id: "rioja-doca", name: "Rioja", region: "rioja", lat: 42.5, lon: -2.6, difficulty: 3, scope: "Rioja DOCa." },
  { id: "ribera-del-duero-do", name: "Ribera del Duero", region: "ribera-del-duero", lat: 41.65, lon: -4.0, difficulty: 4 },
  { id: "priorat-doq", name: "Priorat", region: "priorat", lat: 41.2, lon: 0.8, difficulty: 5 },
  { id: "bierzo", name: "Bierzo", region: "northwest-spain", lat: 42.6, lon: -6.7, difficulty: 6 },
  { id: "rias-baixas", name: "Rías Baixas", region: "northwest-spain", lat: 42.4, lon: -8.7, difficulty: 6 },
  // ── Germany ──────────────────────────────────────────────
  { id: "mosel-anbaugebiet", name: "Mosel", region: "mosel", lat: 49.9, lon: 7.0, difficulty: 4, scope: "Mosel, Saar and Ruwer." },
  { id: "rheinhessen", name: "Rheinhessen", region: "rheinhessen-nahe", lat: 49.8, lon: 8.2, difficulty: 5 },
  { id: "nahe", name: "Nahe", region: "rheinhessen-nahe", lat: 49.8, lon: 7.8, difficulty: 6 },
  { id: "rheingau", name: "Rheingau", region: "rheingau-pfalz", lat: 50.0, lon: 8.0, difficulty: 5 },
  { id: "pfalz", name: "Pfalz", region: "rheingau-pfalz", lat: 49.3, lon: 8.15, difficulty: 5 },
  // ── Austria ──────────────────────────────────────────────
  { id: "wachau", name: "Wachau", region: "lower-austria", lat: 48.37, lon: 15.42, difficulty: 5 },
  { id: "kamptal", name: "Kamptal", region: "lower-austria", lat: 48.48, lon: 15.67, difficulty: 6 },
  { id: "kremstal", name: "Kremstal", region: "lower-austria", lat: 48.41, lon: 15.6, difficulty: 7 },
  // ── Portugal ─────────────────────────────────────────────
  { id: "porto", name: "Port", region: "douro", lat: 41.16, lon: -7.6, difficulty: 3, scope: "Port wine (Porto DOC)." },
  { id: "douro-doc", name: "Douro", region: "douro", lat: 41.16, lon: -7.55, difficulty: 5, scope: "Douro DOC still wines." },
  // ── United States ────────────────────────────────────────
  { id: "napa-valley", name: "Napa Valley", region: "california", lat: 38.5, lon: -122.4, difficulty: 3 },
  { id: "sonoma", name: "Sonoma County", region: "california", lat: 38.5, lon: -122.85, difficulty: 5, scope: "Sonoma County AVAs, including Sonoma Coast and Russian River Valley." },
  { id: "willamette-valley", name: "Willamette Valley", region: "oregon", lat: 45.2, lon: -123.1, difficulty: 5 },
  // ── Australia ────────────────────────────────────────────
  { id: "barossa", name: "Barossa", region: "south-australia", lat: -34.53, lon: 138.95, difficulty: 4, scope: "Barossa Valley and Eden Valley." },
  { id: "mclaren-vale", name: "McLaren Vale", region: "south-australia", lat: -35.22, lon: 138.55, difficulty: 6 },
  { id: "margaret-river", name: "Margaret River", region: "western-australia-victoria", lat: -33.95, lon: 115.07, difficulty: 6 },
  { id: "yarra-valley", name: "Yarra Valley", region: "western-australia-victoria", lat: -37.7, lon: 145.5, difficulty: 6 },
  // ── New Zealand ──────────────────────────────────────────
  { id: "central-otago", name: "Central Otago", region: "new-zealand", lat: -45.0, lon: 169.2, difficulty: 6 },
  { id: "marlborough", name: "Marlborough", region: "new-zealand", lat: -41.5, lon: 173.9, difficulty: 5 },
  { id: "martinborough", name: "Martinborough", region: "new-zealand", lat: -41.2, lon: 175.45, difficulty: 7, scope: "Martinborough / Wairarapa." },
  // ── Argentina / South Africa ─────────────────────────────
  { id: "mendoza-gi", name: "Mendoza", region: "mendoza", lat: -33.0, lon: -68.8, difficulty: 5, scope: "Mendoza, including Luján de Cuyo and the Uco Valley." },
  { id: "swartland", name: "Swartland", region: "south-africa", lat: -33.35, lon: 18.7, difficulty: 6 },
  { id: "stellenbosch", name: "Stellenbosch", region: "south-africa", lat: -33.93, lon: 18.86, difficulty: 6 },
];
