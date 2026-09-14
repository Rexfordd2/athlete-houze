/**
 * Football taxonomy v1.
 * Labels and descriptions are separate from scoring. Keys are canonical and stable.
 * Position-specific keys are namespaced so `wr.run_blocking` never collides with
 * `te.run_blocking`, and coverage `press_man` never collides with CB `press_man`.
 */

export const FOOTBALL_TAXONOMY_VERSION = "football-taxonomy-v1" as const;

export const FOOTBALL_PHASE_CATEGORIES = [
  "personnel",
  "formation",
  "run",
  "pass",
  "operating",
  "fronts",
  "coverage",
  "pressure",
  "qb",
  "rb",
  "wr",
  "te",
  "ol",
  "center",
  "guard",
  "tackle",
  "dl",
  "lb",
  "cb",
  "safety",
  "special_teams",
] as const;

export type FootballPhaseCategory = (typeof FOOTBALL_PHASE_CATEGORIES)[number];

export const FOOTBALL_SIDES = ["offense", "defense", "special_teams"] as const;
export type FootballSide = (typeof FOOTBALL_SIDES)[number];

export const FOOTBALL_POSITION_IDS = [
  "qb",
  "rb",
  "fb",
  "wr",
  "te",
  "h",
  "ol",
  "c",
  "g",
  "t",
  "dl",
  "edge",
  "lb",
  "cb",
  "s",
  "nickel",
  "star",
  "k",
  "p",
  "ls",
  "holder",
  "st",
] as const;

export type FootballPositionId = (typeof FOOTBALL_POSITION_IDS)[number];

export type FootballTaxonomyConcept = {
  key: string;
  localKey: string;
  phaseCategory: FootballPhaseCategory;
  side: FootballSide;
  label: string;
  description: string;
};

function c(
  phaseCategory: FootballPhaseCategory,
  side: FootballSide,
  localKey: string,
  label: string,
  description: string,
): FootballTaxonomyConcept {
  return {
    key: `${phaseCategory}.${localKey}`,
    localKey,
    phaseCategory,
    side,
    label,
    description,
  };
}

const PERSONNEL: FootballTaxonomyConcept[] = [
  c("personnel", "offense", "10", "10 personnel", "How much 10 personnel (1 RB, 0 TE) has been part of your actual game usage."),
  c("personnel", "offense", "11", "11 personnel", "How much 11 personnel (1 RB, 1 TE) has been part of your actual game usage."),
  c("personnel", "offense", "12", "12 personnel", "How much 12 personnel (1 RB, 2 TE) has been part of your actual game usage."),
  c("personnel", "offense", "13", "13 personnel", "How much 13 personnel (1 RB, 3 TE) has been part of your actual game usage."),
  c("personnel", "offense", "20", "20 personnel", "How much 20 personnel (2 RB, 0 TE) has been part of your actual game usage."),
  c("personnel", "offense", "21", "21 personnel", "How much 21 personnel (2 RB, 1 TE) has been part of your actual game usage."),
  c("personnel", "offense", "22", "22 personnel", "How much 22 personnel (2 RB, 2 TE) has been part of your actual game usage."),
];

const FORMATION: FootballTaxonomyConcept[] = [
  c("formation", "offense", "under_center", "Under center", "How much under-center operation has been part of your actual game responsibility."),
  c("formation", "offense", "shotgun", "Shotgun", "How much shotgun operation has been part of your actual game responsibility."),
  c("formation", "offense", "pistol", "Pistol", "How much pistol operation has been part of your actual game responsibility."),
  c("formation", "offense", "spread_2x2", "Spread 2x2", "How much 2x2 spread presentation has been part of your actual game usage."),
  c("formation", "offense", "trips_3x1", "Trips 3x1", "How much 3x1 trips presentation has been part of your actual game usage."),
  c("formation", "offense", "empty", "Empty", "How much empty-set presentation has been part of your actual game usage."),
  c("formation", "offense", "condensed", "Condensed", "How much condensed-split presentation has been part of your actual game usage."),
  c("formation", "offense", "bunch", "Bunch", "How much bunch presentation has been part of your actual game usage."),
  c("formation", "offense", "unbalanced", "Unbalanced", "How much unbalanced presentation has been part of your actual game usage."),
  c("formation", "offense", "wing_hback", "Wing / H-back", "How much wing or H-back presentation has been part of your actual game usage."),
  c("formation", "offense", "pre_snap_motion", "Pre-snap motion", "How much pre-snap motion has been part of your actual game usage."),
  c("formation", "offense", "shifts", "Shifts", "How much pre-snap shifts have been part of your actual game usage."),
];

const RUN: FootballTaxonomyConcept[] = [
  c("run", "offense", "inside_zone", "Inside zone", "How much inside-zone running has been part of your actual game responsibility."),
  c("run", "offense", "wide_zone", "Wide zone", "How much wide-zone / outside-zone running has been part of your actual game responsibility."),
  c("run", "offense", "duo", "Duo", "How much duo running has been part of your actual game responsibility."),
  c("run", "offense", "power", "Power", "How much power / gap running has been part of your actual game responsibility."),
  c("run", "offense", "counter", "Counter", "How much counter running has been part of your actual game responsibility."),
  c("run", "offense", "pin_pull", "Pin and pull", "How much pin-and-pull running has been part of your actual game responsibility."),
  c("run", "offense", "trap_wham", "Trap / wham", "How much trap or wham running has been part of your actual game responsibility."),
  c("run", "offense", "sweep", "Sweep", "How much sweep running has been part of your actual game responsibility."),
  c("run", "offense", "zone_read", "Zone read", "How much zone-read running has been part of your actual game responsibility."),
  c("run", "offense", "power_read", "Power read", "How much power-read running has been part of your actual game responsibility."),
  c("run", "offense", "veer_triple_option", "Veer / triple option", "How much veer or triple-option running has been part of your actual game responsibility."),
  c("run", "offense", "midline", "Midline", "How much midline option running has been part of your actual game responsibility."),
  c("run", "offense", "designed_qb_run", "Designed QB run", "How much designed quarterback run has been part of your actual game responsibility."),
];

const PASS: FootballTaxonomyConcept[] = [
  c("pass", "offense", "quick_game", "Quick game", "How much quick-game passing has been part of your actual game responsibility."),
  c("pass", "offense", "dropback_progression", "Dropback progression", "How much dropback progression passing has been part of your actual game responsibility."),
  c("pass", "offense", "mesh_shallow", "Mesh / shallow", "How much mesh or shallow passing has been part of your actual game responsibility."),
  c("pass", "offense", "y_h_cross", "Y / H cross", "How much Y-cross or H-cross passing has been part of your actual game responsibility."),
  c("pass", "offense", "four_verticals", "Four verticals", "How much four-verticals passing has been part of your actual game responsibility."),
  c("pass", "offense", "play_action", "Play-action", "How much play-action passing has been part of your actual game responsibility."),
  c("pass", "offense", "boot_movement_pass", "Boot / movement pass", "How much boot or movement passing has been part of your actual game responsibility."),
  c("pass", "offense", "screens", "Screens", "How much screen passing has been part of your actual game responsibility."),
  c("pass", "offense", "vertical_shots", "Vertical shots", "How much vertical-shot passing has been part of your actual game responsibility."),
  c("pass", "offense", "rpo", "RPO", "How much RPO usage has been part of your actual game responsibility."),
];

const OPERATING: FootballTaxonomyConcept[] = [
  c("operating", "offense", "huddle", "Huddle", "How much huddle operation has been part of your actual game usage."),
  c("operating", "offense", "no_huddle", "No huddle", "How much no-huddle operation has been part of your actual game usage."),
  c("operating", "offense", "fast_tempo", "Fast tempo", "How much fast-tempo operation has been part of your actual game usage."),
  c("operating", "offense", "multiple_tempo", "Multiple tempo", "How much multiple-tempo operation has been part of your actual game usage."),
  c("operating", "offense", "audibles_checks", "Audibles / checks", "How much audible or check usage has been part of your actual game responsibility."),
  c("operating", "offense", "motion_heavy", "Motion-heavy", "How much motion-heavy operation has been part of your actual game usage."),
  c("operating", "offense", "formation_multiple", "Formation multiple", "How much multiple-formation operation has been part of your actual game usage."),
];

const FRONTS: FootballTaxonomyConcept[] = [
  c("fronts", "defense", "four_down_even", "Four-down even", "How much four-down even front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "three_down_odd", "Three-down odd", "How much three-down odd front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "four_three", "4-3", "How much 4-3 front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "three_four", "3-4", "How much 3-4 front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "four_two_five", "4-2-5", "How much 4-2-5 front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "three_three_five", "3-3-5", "How much 3-3-5 front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "tite_mint", "Tite / mint", "How much tite or mint front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "bear", "Bear", "How much bear front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "nickel", "Nickel", "How much nickel front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "big_nickel", "Big nickel", "How much big-nickel front usage has been part of your actual game responsibility."),
  c("fronts", "defense", "dime", "Dime", "How much dime front usage has been part of your actual game responsibility."),
];

const COVERAGE: FootballTaxonomyConcept[] = [
  c("coverage", "defense", "cover_0", "Cover 0", "How much Cover 0 usage has been part of your actual game responsibility."),
  c("coverage", "defense", "cover_1", "Cover 1", "How much Cover 1 usage has been part of your actual game responsibility."),
  c("coverage", "defense", "cover_2", "Cover 2", "How much Cover 2 usage has been part of your actual game responsibility."),
  c("coverage", "defense", "cover_3", "Cover 3", "How much Cover 3 usage has been part of your actual game responsibility."),
  c("coverage", "defense", "quarters", "Quarters", "How much quarters coverage usage has been part of your actual game responsibility."),
  c("coverage", "defense", "cover_6", "Cover 6", "How much Cover 6 usage has been part of your actual game responsibility."),
  c("coverage", "defense", "match_quarters", "Match quarters", "How much match-quarters usage has been part of your actual game responsibility."),
  c("coverage", "defense", "pattern_match", "Pattern match", "How much pattern-match coverage usage has been part of your actual game responsibility."),
  c("coverage", "defense", "robber", "Robber", "How much robber coverage usage has been part of your actual game responsibility."),
  c("coverage", "defense", "press_man", "Press man", "How much press-man coverage usage has been part of your actual game responsibility."),
  c("coverage", "defense", "off_man", "Off man", "How much off-man coverage usage has been part of your actual game responsibility."),
];

const PRESSURE: FootballTaxonomyConcept[] = [
  c("pressure", "defense", "four_man", "Four-man rush", "How much four-man rush usage has been part of your actual game responsibility."),
  c("pressure", "defense", "simulated_pressure", "Simulated pressure", "How much simulated-pressure usage has been part of your actual game responsibility."),
  c("pressure", "defense", "zone_blitz", "Zone blitz", "How much zone-blitz usage has been part of your actual game responsibility."),
  c("pressure", "defense", "man_blitz", "Man blitz", "How much man-blitz usage has been part of your actual game responsibility."),
  c("pressure", "defense", "creeper", "Creeper", "How much creeper pressure usage has been part of your actual game responsibility."),
  c("pressure", "defense", "edge_pressure", "Edge pressure", "How much edge-pressure usage has been part of your actual game responsibility."),
  c("pressure", "defense", "interior_pressure", "Interior pressure", "How much interior-pressure usage has been part of your actual game responsibility."),
];

const QB: FootballTaxonomyConcept[] = [
  c("qb", "offense", "quick_game_distribution", "Quick-game distribution", "How much quick-game distribution has been part of your actual quarterback responsibility."),
  c("qb", "offense", "full_field_progression", "Full-field progression", "How much full-field progression has been part of your actual quarterback responsibility."),
  c("qb", "offense", "vertical_passing", "Vertical passing", "How much vertical passing has been part of your actual quarterback responsibility."),
  c("qb", "offense", "play_action_boot", "Play-action / boot", "How much play-action or boot passing has been part of your actual quarterback responsibility."),
  c("qb", "offense", "rpo_decision", "RPO decision", "How much RPO decision-making has been part of your actual quarterback responsibility."),
  c("qb", "offense", "zone_read_decision", "Zone-read decision", "How much zone-read decision-making has been part of your actual quarterback responsibility."),
  c("qb", "offense", "option_decision", "Option decision", "How much option decision-making has been part of your actual quarterback responsibility."),
  c("qb", "offense", "designed_qb_run", "Designed QB run", "How much designed quarterback run has been part of your actual quarterback responsibility."),
  c("qb", "offense", "pocket_movement", "Pocket movement", "How much pocket movement has been part of your actual quarterback responsibility."),
  c("qb", "offense", "protection_identification", "Protection identification", "How much protection identification has been part of your actual quarterback responsibility."),
  c("qb", "offense", "under_center_operation", "Under-center operation", "How much under-center operation has been part of your actual quarterback responsibility."),
  c("qb", "offense", "shotgun_operation", "Shotgun operation", "How much shotgun operation has been part of your actual quarterback responsibility."),
];

const RB: FootballTaxonomyConcept[] = [
  c("rb", "offense", "inside_zone_vision", "Inside-zone vision", "How much inside-zone vision responsibility has been part of your actual backfield usage."),
  c("rb", "offense", "wide_zone_one_cut", "Wide-zone one-cut", "How much wide-zone one-cut running has been part of your actual backfield usage."),
  c("rb", "offense", "gap_power_running", "Gap / power running", "How much gap or power running has been part of your actual backfield usage."),
  c("rb", "offense", "counter_usage", "Counter usage", "How much counter usage has been part of your actual backfield responsibility."),
  c("rb", "offense", "duo_running", "Duo running", "How much duo running has been part of your actual backfield usage."),
  c("rb", "offense", "perimeter_usage", "Perimeter usage", "How much perimeter usage has been part of your actual backfield responsibility."),
  c("rb", "offense", "backfield_receiving", "Backfield receiving", "How much backfield receiving has been part of your actual game responsibility."),
  c("rb", "offense", "detached_receiving", "Detached receiving", "How much detached receiving has been part of your actual game responsibility."),
  c("rb", "offense", "pass_protection", "Pass protection", "How much pass protection has been part of your actual backfield responsibility."),
  c("rb", "offense", "lead_blocking", "Lead blocking", "How much lead blocking has been part of your actual backfield responsibility."),
  c("rb", "offense", "insert_kickout", "Insert / kickout", "How much insert or kickout blocking has been part of your actual backfield responsibility."),
  c("rb", "offense", "option_pitch_role", "Option / pitch role", "How much option or pitch responsibility has been part of your actual backfield usage."),
];

const WR: FootballTaxonomyConcept[] = [
  c("wr", "offense", "boundary_x", "Boundary X", "How much boundary-X alignment has been part of your actual receiver responsibility."),
  c("wr", "offense", "field_z", "Field Z", "How much field-Z alignment has been part of your actual receiver responsibility."),
  c("wr", "offense", "slot", "Slot", "How much slot alignment has been part of your actual receiver responsibility."),
  c("wr", "offense", "motion_receiver", "Motion receiver", "How much motion-receiver usage has been part of your actual game responsibility."),
  c("wr", "offense", "press_release", "Press release", "How much press-release usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "vertical_routes", "Vertical routes", "How much vertical-route usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "intermediate_routes", "Intermediate routes", "How much intermediate-route usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "quick_game_routes", "Quick-game routes", "How much quick-game route usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "choice_option_routes", "Choice / option routes", "How much choice or option-route usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "mesh_crossers", "Mesh / crossers", "How much mesh or crossing-route usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "screen_yac", "Screen / YAC", "How much screen or yards-after-catch usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "contested_catch_usage", "Contested-catch usage", "How much contested-catch usage has been part of your actual receiver responsibility."),
  c("wr", "offense", "run_blocking", "Run blocking", "How much run blocking has been part of your actual receiver responsibility."),
];

const TE: FootballTaxonomyConcept[] = [
  c("te", "offense", "inline_y", "Inline Y", "How much inline-Y alignment has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "wing_h", "Wing / H", "How much wing or H alignment has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "detached_f", "Detached F", "How much detached-F alignment has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "run_blocking", "Run blocking", "How much run blocking has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "split_zone_blocking", "Split-zone blocking", "How much split-zone blocking has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "lead_insert_blocking", "Lead / insert blocking", "How much lead or insert blocking has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "pass_protection", "Pass protection", "How much pass protection has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "seam_receiving", "Seam receiving", "How much seam receiving has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "crossing_routes", "Crossing routes", "How much crossing-route usage has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "slot_receiving", "Slot receiving", "How much slot receiving has been part of your actual tight-end / H responsibility."),
  c("te", "offense", "motion_usage", "Motion usage", "How much motion usage has been part of your actual tight-end / H responsibility."),
];

const OL: FootballTaxonomyConcept[] = [
  c("ol", "offense", "inside_zone_combos", "Inside-zone combos", "How much inside-zone combo blocking has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "wide_zone_reach", "Wide-zone reach", "How much wide-zone reach blocking has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "duo_displacement", "Duo displacement", "How much duo displacement has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "power_down_blocks", "Power down blocks", "How much power down-blocking has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "counter_pull", "Counter pull", "How much counter-pull usage has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "trap_pull", "Trap pull", "How much trap-pull usage has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "pin_pull", "Pin and pull", "How much pin-and-pull usage has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "vertical_pass_set", "Vertical pass set", "How much vertical pass-set usage has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "quick_game_protection", "Quick-game protection", "How much quick-game protection has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "full_slide", "Full slide", "How much full-slide protection has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "half_slide_man", "Half-slide / man", "How much half-slide or man protection has been part of your actual offensive-line responsibility."),
  c("ol", "offense", "screen_open_field", "Screen / open field", "How much screen or open-field blocking has been part of your actual offensive-line responsibility."),
];

const CENTER: FootballTaxonomyConcept[] = [
  c("center", "offense", "snap_responsibility", "Snap responsibility", "How much snap responsibility has been part of your actual center usage."),
  c("center", "offense", "front_identification", "Front identification", "How much front identification has been part of your actual center responsibility."),
  c("center", "offense", "protection_calls", "Protection calls", "How much protection-call responsibility has been part of your actual center usage."),
];

const GUARD: FootballTaxonomyConcept[] = [
  c("guard", "offense", "pull_frequency", "Pull frequency", "How much pulling has been part of your actual guard responsibility."),
  c("guard", "offense", "interior_displacement", "Interior displacement", "How much interior displacement has been part of your actual guard responsibility."),
  c("guard", "offense", "space_blocking", "Space blocking", "How much space blocking has been part of your actual guard responsibility."),
];

const TACKLE: FootballTaxonomyConcept[] = [
  c("tackle", "offense", "edge_pass_protection", "Edge pass protection", "How much edge pass protection has been part of your actual tackle responsibility."),
  c("tackle", "offense", "island_pass_sets", "Island pass sets", "How much island pass-set usage has been part of your actual tackle responsibility."),
  c("tackle", "offense", "reach_blocks", "Reach blocks", "How much reach-block usage has been part of your actual tackle responsibility."),
];

const DL: FootballTaxonomyConcept[] = [
  c("dl", "defense", "zero_one_tech", "0 / 1 technique", "How much 0-tech or 1-tech alignment has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "three_tech", "3 technique", "How much 3-tech alignment has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "four_i_five_tech", "4i / 5 technique", "How much 4i or 5-tech alignment has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "two_gap", "Two-gap", "How much two-gap usage has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "one_gap_penetration", "One-gap penetration", "How much one-gap penetration has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "edge_setting", "Edge setting", "How much edge-setting has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "speed_rush", "Speed rush", "How much speed-rush usage has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "power_rush", "Power rush", "How much power-rush usage has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "stunts_games", "Stunts / games", "How much stunt or game usage has been part of your actual defensive-line / edge responsibility."),
  c("dl", "defense", "contain_read", "Contain read", "How much contain-read usage has been part of your actual defensive-line / edge responsibility."),
];

const LB: FootballTaxonomyConcept[] = [
  c("lb", "defense", "mike_communication", "Mike communication", "How much Mike communication has been part of your actual linebacker responsibility."),
  c("lb", "defense", "interior_run_fit", "Interior run fit", "How much interior run-fit usage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "scrape_pursuit", "Scrape / pursuit", "How much scrape or pursuit usage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "edge_overhang_fit", "Edge / overhang fit", "How much edge or overhang fit has been part of your actual linebacker responsibility."),
  c("lb", "defense", "rb_man", "RB man", "How much running-back man coverage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "te_man", "TE man", "How much tight-end man coverage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "hook_curl_zone", "Hook / curl zone", "How much hook or curl zone usage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "pattern_match", "Pattern match", "How much pattern-match usage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "pressure_blitz", "Pressure / blitz", "How much pressure or blitz usage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "qb_spy", "QB spy", "How much quarterback-spy usage has been part of your actual linebacker responsibility."),
  c("lb", "defense", "apex_space", "Apex / space", "How much apex or space usage has been part of your actual linebacker responsibility."),
];

const CB: FootballTaxonomyConcept[] = [
  c("cb", "defense", "press_man", "Press man", "How much press-man usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "off_man", "Off man", "How much off-man usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "cover_1", "Cover 1", "How much Cover 1 usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "cover_2", "Cover 2", "How much Cover 2 usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "cover_3", "Cover 3", "How much Cover 3 usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "quarters", "Quarters", "How much quarters usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "pattern_matching", "Pattern matching", "How much pattern-matching usage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "boundary_corner", "Boundary corner", "How much boundary-corner alignment has been part of your actual cornerback responsibility."),
  c("cb", "defense", "field_corner", "Field corner", "How much field-corner alignment has been part of your actual cornerback responsibility."),
  c("cb", "defense", "slot_coverage", "Slot coverage", "How much slot coverage has been part of your actual cornerback responsibility."),
  c("cb", "defense", "run_support", "Run support", "How much run support has been part of your actual cornerback responsibility."),
  c("cb", "defense", "db_pressure", "DB pressure", "How much defensive-back pressure has been part of your actual cornerback responsibility."),
];

const SAFETY: FootballTaxonomyConcept[] = [
  c("safety", "defense", "deep_post", "Deep post", "How much deep-post usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "split_field", "Split field", "How much split-field usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "box_safety", "Box safety", "How much box-safety usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "robber", "Robber", "How much robber usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "slot_man", "Slot man", "How much slot-man usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "pattern_match", "Pattern match", "How much pattern-match usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "te_matchup", "TE matchup", "How much tight-end matchup usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "run_fit", "Run fit", "How much run-fit usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "pressure", "Pressure", "How much pressure usage has been part of your actual safety / nickel / star responsibility."),
  c("safety", "defense", "rotation_disguise", "Rotation / disguise", "How much rotation or disguise usage has been part of your actual safety / nickel / star responsibility."),
];

const SPECIAL_TEAMS: FootballTaxonomyConcept[] = [
  c("special_teams", "special_teams", "kickoff_coverage", "Kickoff coverage", "How much kickoff coverage has been part of your actual special-teams responsibility."),
  c("special_teams", "special_teams", "kick_return", "Kick return", "How much kick-return usage has been part of your actual special-teams responsibility."),
  c("special_teams", "special_teams", "punt_coverage", "Punt coverage", "How much punt coverage has been part of your actual special-teams responsibility."),
  c("special_teams", "special_teams", "punt_return", "Punt return", "How much punt-return usage has been part of your actual special-teams responsibility."),
  c("special_teams", "special_teams", "field_goal_protection", "Field-goal protection", "How much field-goal protection has been part of your actual special-teams responsibility."),
  c("special_teams", "special_teams", "field_goal_block", "Field-goal block", "How much field-goal block usage has been part of your actual special-teams responsibility."),
  c("special_teams", "special_teams", "holder", "Holder", "How much holder responsibility has been part of your actual special-teams usage."),
  c("special_teams", "special_teams", "long_snapper", "Long snapper", "How much long-snapper responsibility has been part of your actual special-teams usage."),
  c("special_teams", "special_teams", "punter", "Punter", "How much punter responsibility has been part of your actual special-teams usage."),
  c("special_teams", "special_teams", "kicker", "Kicker", "How much kicker responsibility has been part of your actual special-teams usage."),
];

export const FOOTBALL_TAXONOMY_CONCEPTS: readonly FootballTaxonomyConcept[] = [
  ...PERSONNEL,
  ...FORMATION,
  ...RUN,
  ...PASS,
  ...OPERATING,
  ...FRONTS,
  ...COVERAGE,
  ...PRESSURE,
  ...QB,
  ...RB,
  ...WR,
  ...TE,
  ...OL,
  ...CENTER,
  ...GUARD,
  ...TACKLE,
  ...DL,
  ...LB,
  ...CB,
  ...SAFETY,
  ...SPECIAL_TEAMS,
];

export const FOOTBALL_TAXONOMY_BY_KEY: ReadonlyMap<string, FootballTaxonomyConcept> = new Map(
  FOOTBALL_TAXONOMY_CONCEPTS.map((concept) => [concept.key, concept]),
);

export const UNIVERSAL_OFFENSE_PHASES: readonly FootballPhaseCategory[] = [
  "personnel",
  "formation",
  "run",
  "pass",
  "operating",
];

export const UNIVERSAL_DEFENSE_PHASES: readonly FootballPhaseCategory[] = [
  "fronts",
  "coverage",
  "pressure",
];

export const FOOTBALL_PHASE_LABELS: Record<FootballPhaseCategory, string> = {
  personnel: "Personnel",
  formation: "Formation / presentation",
  run: "Run",
  pass: "Pass",
  operating: "Operating",
  fronts: "Defensive fronts",
  coverage: "Defensive coverage",
  pressure: "Pressure",
  qb: "Quarterback responsibilities",
  rb: "Running back / fullback responsibilities",
  wr: "Wide receiver responsibilities",
  te: "Tight end / H responsibilities",
  ol: "Offensive line responsibilities",
  center: "Center responsibilities",
  guard: "Guard responsibilities",
  tackle: "Tackle responsibilities",
  dl: "Defensive line / edge responsibilities",
  lb: "Linebacker responsibilities",
  cb: "Cornerback responsibilities",
  safety: "Safety / nickel / star responsibilities",
  special_teams: "Special teams",
};

export const FOOTBALL_POSITION_LABELS: Record<FootballPositionId, string> = {
  qb: "Quarterback",
  rb: "Running back",
  fb: "Fullback",
  wr: "Wide receiver",
  te: "Tight end",
  h: "H-back",
  ol: "Offensive line",
  c: "Center",
  g: "Guard",
  t: "Tackle",
  dl: "Defensive line",
  edge: "Edge",
  lb: "Linebacker",
  cb: "Cornerback",
  s: "Safety",
  nickel: "Nickel",
  star: "Star",
  k: "Kicker",
  p: "Punter",
  ls: "Long snapper",
  holder: "Holder",
  st: "Special teams",
};

const POSITION_ALIASES: Record<string, FootballPositionId> = {
  qb: "qb",
  quarterback: "qb",
  rb: "rb",
  runningback: "rb",
  running_back: "rb",
  hb: "rb",
  tb: "rb",
  fb: "fb",
  fullback: "fb",
  wr: "wr",
  receiver: "wr",
  wideout: "wr",
  wide_receiver: "wr",
  te: "te",
  tightend: "te",
  tight_end: "te",
  h: "h",
  hback: "h",
  h_back: "h",
  ol: "ol",
  offensive_line: "ol",
  oline: "ol",
  c: "c",
  oc: "c",
  center: "c",
  g: "g",
  og: "g",
  guard: "g",
  t: "t",
  ot: "t",
  tackle: "t",
  dl: "dl",
  dt: "dl",
  nt: "dl",
  defensive_line: "dl",
  edge: "edge",
  de: "edge",
  rush: "edge",
  lb: "lb",
  ilb: "lb",
  olb: "lb",
  mike: "lb",
  will: "lb",
  sam: "lb",
  linebacker: "lb",
  cb: "cb",
  corner: "cb",
  cornerback: "cb",
  s: "s",
  safety: "s",
  fs: "s",
  ss: "s",
  nickel: "nickel",
  star: "star",
  k: "k",
  kicker: "k",
  pk: "k",
  p: "p",
  punter: "p",
  ls: "ls",
  longsnapper: "ls",
  long_snapper: "ls",
  holder: "holder",
  st: "st",
  special_teams: "st",
  specialteams: "st",
};

export function isFootballTaxonomyKey(value: unknown): value is string {
  return typeof value === "string" && FOOTBALL_TAXONOMY_BY_KEY.has(value);
}

export function getFootballTaxonomyConcept(key: string): FootballTaxonomyConcept | null {
  return FOOTBALL_TAXONOMY_BY_KEY.get(key) ?? null;
}

export function parseFootballPositionId(value: unknown): FootballPositionId | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return POSITION_ALIASES[normalized] ?? null;
}

export function isFootballPositionId(value: unknown): value is FootballPositionId {
  return parseFootballPositionId(value) !== null;
}

export function sideForPosition(position: FootballPositionId): FootballSide {
  if (position === "st" || position === "k" || position === "p" || position === "ls" || position === "holder") {
    return "special_teams";
  }
  if (
    position === "dl" ||
    position === "edge" ||
    position === "lb" ||
    position === "cb" ||
    position === "s" ||
    position === "nickel" ||
    position === "star"
  ) {
    return "defense";
  }
  return "offense";
}

export function positionSpecificPhases(position: FootballPositionId): FootballPhaseCategory[] {
  switch (position) {
    case "qb":
      return ["qb"];
    case "rb":
    case "fb":
      return ["rb"];
    case "wr":
      return ["wr"];
    case "te":
    case "h":
      return ["te"];
    case "ol":
      return ["ol"];
    case "c":
      return ["ol", "center"];
    case "g":
      return ["ol", "guard"];
    case "t":
      return ["ol", "tackle"];
    case "dl":
    case "edge":
      return ["dl"];
    case "lb":
      return ["lb"];
    case "cb":
      return ["cb"];
    case "s":
    case "nickel":
    case "star":
      return ["safety"];
    case "k":
    case "p":
    case "ls":
    case "holder":
    case "st":
      return ["special_teams"];
  }
}

export function conceptsForPhases(
  phases: readonly FootballPhaseCategory[],
): FootballTaxonomyConcept[] {
  const wanted = new Set(phases);
  return FOOTBALL_TAXONOMY_CONCEPTS.filter((concept) => wanted.has(concept.phaseCategory));
}
