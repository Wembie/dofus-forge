export { DOFUS_GAME_VERSION } from './gameVersion.ts'

export type ChangelogEntry = {
  version: string
  date:    string
  /** Headline for a big release, shown above its notes. */
  title?:  string
  notes:   string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  { version: '0.4.65', date: '2026-12-23', notes: [
    "Heals added to the Forger now start at a minimum of 50 instead of 75.",
    "The Forger's final result tries changing two pieces at once: after the last tempering, the three best builds of each engine thread pair their most promising single changes (two pieces of another set, say), which a piece-by-piece polish never reaches when neither change pays off alone. The new build is added next to the one it came from, so the final rune placement keeps the better of the two. On 79 bench orders × 3 seeds, 7 results came out higher (up to +2.1%, on 5 orders) and none lower, for about 20 ms more at the end (60 ms at worst). The search itself is unchanged",
  ] },
  { version: '0.4.64', date: '2026-12-22', notes: [
    "The Forger searches a little faster with the same results: its memory of builds it already scored no longer empties all at once when full (it drops only the older half), and the generations' children, which rarely repeat, get a small memory of their own instead of pushing out the polishing's builds. On 79 bench orders the builds and scores came out identical and every order scored fewer builds from scratch (0.5 to 8.3% fewer, 5.5% on average), for about 1 MB more per engine thread",
  ] },
  { version: '0.4.63', date: '2026-12-22', notes: [
    "Rebuilt the fourteenth-face male Cra pointing arm and female Enutrof/Ouginak hand gestures after user review. The approved female Huppermage correction is preserved, along with original artwork, exact prompts and all rejected attempts",
    "Each class guide says what changed for the class in the current patch: every spell whose AP cost, range, casts per turn, critical chance, damage or heals changed since the previous patch, before and after, and the spells added or removed, with a question in its FAQ. In 3.8 no spell changed its numbers since 3.7.14.18; Bellaphone is new. It updates with every game data refresh",
    "Each class guide now has its gear by level, computed by the Forger: for every element the class has damage spells in, a build at levels 20, 50, 80, 110, 140, 170 and 200 and a PvP one at 200, with its items, the sets they complete and its AP, MP, characteristic and HP. Below 200 they go without exos, transcendence runes or Dracorunes, and each one loads in the planner with its runes and characteristic points. They are forged again when the game data changes",
    "Each class guide is now a full guide built from the game's own data: how Ankama presents the class (its roles out of 10 and its complexity), which element its damage spells favour at levels 20 to 200 with their best damage per AP, every spell next to its variant with the level each one unlocks, and answers to the usual questions (best element, element while levelling, role, difficulty, variants, set at level 100). It is regenerated with every game patch, and notes signed by a player of the class can be added to it",
    "Thirty-eight profile portraits add the fourteenth in-game face for 19 classes, male and female: 552 portraits in total. Bellaphone keeps its ten available faces, and New highlights the fourteenth-face collection. Earlier portraits, banners and saved choices are preserved",
    "Every first image and exact prompt is retained with individual native, enlarged-hand and circular observations for user choice; specific anatomy/fidelity issues remain documented and are edited only on request",
    "The Forger's final result places runes better: once the search ends, each item of the builds it hands out tries every rune and pro exo it may take, the others kept and points re-decided, and keeps a change only when the build scores more without meeting fewer minimums (on an order no build can fully meet, a higher score that drops a minimum is not better). On 79 bench orders \u00d7 3 seeds, 60 of 237 results came out higher (up to +6.7%, most +0.1 to 1%) and none lower, for about 10 ms more at the end. The search itself is unchanged",
    "When you add a stat to the Forger it now starts with a usual minimum you can change: 4500 HP, 1250 in each characteristic, 300 Wisdom, 6 Range and 6 Summons, 75% Critical, 150 elemental and Critical damage, 40 fixed and 30% resistances, 100 Critical and Pushback resistance, 2000 Initiative, 200 Prospecting, 100 Lock and Dodge, 85 AP/MP Parry and Reduction, 75 Heals, 300 Pushback damage and 5000 Pods. Power and general Damage still start at 0, with a warning: a minimum there usually makes the result worse, and they are better used with Max",
    "5 more hats/capes/shields now draw on the animated character (Billreola, Portal de los viajeros, Hoplon mellado, Alas de Elil, Pelta de Elil); 22 others introduced since the last pass stay undrawn rather than show the wrong shape",
  ] },
  { version: '0.4.62', date: '2026-12-21', notes: [
    'Sign in with Discord, next to Google on the sign-in form. An account that signed up with it is asked to choose a username the same way a Google account is, and the account page now also shows "Signed in with Discord" when it applies',
  ] },
  { version: '0.4.61', date: '2026-12-20', notes: [
    "Corrected missing fingers on the thirteenth-face male Pandawa, female Ouginak, male Forgelance and female Feca portraits, and rebuilt the male Cra compass grip with a natural opposed thumb. Original artwork, rejected attempts and exact edit prompts remain archived",
    "Thirty-eight profile portraits add the thirteenth in-game face for 19 classes, male and female: 514 portraits in total. Bellaphone keeps its ten available faces, and New highlights the thirteenth-face collection. Earlier portraits, banners and saved choices are preserved",
    "Every first portrait, exact prompt and individual enlarged/circular review observation is retained for user selection; further edits are made only on request",
    'The Forger has a Turbo switch, below the intensity: on a computer with a core to spare it adds one more thread that keeps polishing the best builds while the search goes on, for about 90 MB more memory. On 15 hard orders, 80% of searches met every minimum after 3 seconds instead of 66%, and the slowest ones found their first such build in 3.3 s instead of 6.1 s. The search itself is the same with or without it, and the polisher only adds builds that meet as many minimums, so nothing gets worse. It is off by default and unavailable on phones, tablets and computers without a free core',
  ] },
  { version: '0.4.60', date: '2026-12-20', notes: [
    'The item sheet shows a Dracorunas section when a piece has one applied: each stat the conversion actually changed, with its old value crossed out next to the new one, right below Forjamagia. A forged stat the conversion left untouched (a flat spell damage % bonus, for example) no longer also repeats itself in Effects as if it were the item\'s own',
    'The same Dracorunas section now also shows on the item\'s hover card: on an equipped slot, on a published build and on the Forger\'s result pieces',
  ] },
  { version: '0.4.59', date: '2026-12-20', notes: [
    'The Forger searches up to about 10% faster and its engine starts about 10% sooner (up to 22% with pro exos), with exactly the same builds: the results shown during the search are only recomputed when a new build enters them, the engine no longer copies every set for each result, and browsers that support it (Chrome, Firefox, Safari 16.4 and later) run a SIMD build of the engine',
  ] },
  { version: '0.4.58', date: '2026-12-20', notes: [
    'Pin or veto a piece on the anvil while the Forger is still searching: the search rearranges the build around it right away, starting from the builds it had already found, instead of waiting for the next forge. Several clicks in a row cost one restart, and with Dracorunes the prepared catalog is reused, also when you veto a piece and forge again',
    'The damage guide is now also a damage calculator guide: a new section shows how to calculate the damage of your spells in the planner, and its button opens the planner directly on Spells and weapon (it opens as soon as you pick a class if you have none yet). The guide\'s title mentions the formula and the calculator, with the current Dofus patch',
    'When two pieces give your order the same result, the Forger now keeps the one without maluses on stats you did not ask for: for example the Vulbis Dofus over the Voyager trophy (−30 dodge and lock) or a Prysmaradite with a malus, for the same MP. Your order never scores lower for it',
  ] },
  { version: '0.4.57', date: '2026-12-19', notes: [
    'The forge now has a small burning brazier and faint rising heat waves. Tempering stops the hammer, releases a short one-off puff of steam and cools the piece from orange to steel grey while the brazier stays lit. The transition finishes within the quick run and respects reduced motion',
    'The forge feels more alive: impact sparks now mix small chips and short trails, with extra sparks when a better build is found. Three faint embers rise from the hot piece, which briefly brightens and reflects warm light on the anvil at each strike. All effects respect tempering and reduced motion',
    'The existing Forger animation now lifts the hammer slowly, accelerates the downward strike and adds a short rebound, with exact contact against the piece. Sparks share its timeline and start at the impact point, so changing heat or finding a better build no longer throws them out of sync. The anvil stays rigid; hammer strikes stop while tempering and all effects respect reduced motion',
    "Refined the twelfth-face female Steamer, Osamodas, Pandawa, Sacrier and Xelor hand details on request. The revised Osamodas uses a compact feather grip; first originals, rejected variants and exact edit prompts remain archived",
    "Thirty-eight new profile portraits add the twelfth in-game face for 19 classes, male and female, bringing the gallery to 476. Bellaphone keeps its ten available faces; New highlights the twelfth-face collection. Earlier portraits, banners and saved choices are preserved",
    "Portrait originals, exact prompts and individual enlarged/circular review observations are retained for your selection. The first twelfth-face female Eniripsa remains selected as requested; further edits are made only when requested",
    'The Forger has a new score chart beneath the furnace: a solid step line, gain since the first build, goal milestones, and pointer or keyboard exploration. The chart follows elapsed time through plateaus, handles negative scores and adapts to mobile and both themes, using the existing typography without decorative cards, gradients or effects',
    'The pieces of each Forger result now work like your worn pieces in the order: click one to pin it for the next search, right click to veto it, and click again to undo. A vetoed piece is greyed out with the veto mark',
    'The Forger is sturdier and starts sooner on phones: every engine thread starts loading while the Dracorunes are prepared instead of after, the time limit counts only the search (no longer the preparation), the page redraws the search four times a second instead of on every report, and a thread that stops (a phone closing it for memory, a failed engine) no longer stops or freezes the whole forge: the others go on and what it found is kept',
  ] },
  { version: '0.4.56', date: '2026-12-18', notes: [
    'The Forger starts much sooner: its engine now reserves the memory it needs in one go instead of growing it bit by bit while it reads the item catalog, which could copy that memory over and over. With Dracorunes and pro exos the engine took 9.5 s to build on a PC and now takes 0.5 s; other orders start about a third sooner. The builds found are exactly the same',
  ] },
  { version: '0.4.55', date: '2026-12-18', notes: [
    'New Rune weights page in all four languages: the weight of every rune, the 101 limit per line and per item, what still fits after an AP, MP, Range or Summons exo, the three ranks of every transcendence rune, and what each of the six Dracorunes converts (with their official names and icons), with common questions. Linked from the footer, the menu and the home',
    'Class guides now answer which element to play with real data: the class\'s damage spells by element and the community builds by element. In Spanish and Portuguese they also give the class\'s French and English name (Yopuka is the Iop)',
    'Class guide, set and sets list titles name the current game patch (Dofus 3.8) and follow it automatically. The home title adds "builder" in English and "simulateur de stuff" in French, the names players search for',
    'The damage, Forger and how-to-use guides show who wrote them, when they last changed and which game data they describe, with a breadcrumb back to the home; search engines get the same details as article data',
    'Set pages without community builds no longer show an empty builds section (the Try in the planner button stays at the top), and item icons reserve their size while loading',
    'The text about Dofus Forge at the end of the planner is now folded into a single line that opens on click, and was rewritten: how to make a build, exos, Dracorunes, The Forger, the damage simulator and seven common questions',
  ] },
  { version: '0.4.54', date: '2026-12-17', notes: [
    "Adjusted the eleventh male Sacrier V-sign orientation: the back of the hand faces outward and the palm faces his chest, keeping the wrist aligned with the forearm. Previous palm-facing versions and their exact prompts remain archived",
    "Refined the eleventh-face Enutrof key pinch and both male Steamer hands. The female Forgelance thumb is now hidden behind the cup to match its perspective; all replaced artwork and exact edit prompts are preserved",
    "Corrected the eleventh-face hands for male Eliotrope, male Ouginak and female Forgelance, the rear hairstyles for female Eliotrope and Steamer, and the male Iop eyes; the unrequested floating Eliotrope prop is removed. Original artwork and exact edit prompts are archived",
    'Pages no longer fail to start for some visitors and search engine crawlers: a hidden link that Cloudflare adds for unverified bots clashed with the page\'s own first link and made the site rebuild itself from scratch',
    'Clearer search results in all four languages: the home, class guides, set pages, the sets list and the guides have new titles and descriptions that fit in Google\'s snippet, and set pages summarise their three main bonuses',
    'Class guide headings now read "Feca build Strength" (and the equivalent in each language) instead of running the class and element together',
    'The planner page keeps a single class picker and equipment grid once it loads, so each section heading appears once; the logo links to the clean home address until you pick a class',
    'The footer links to the same page in Español, English, Français and Português, so every language version can be reached with a plain link',
    'Structured data now follows the page language: the home describes the app with its localized description and share image, and every page names itself, its language and the site it belongs to',
    'Visitors without an account no longer download the sign-in library or check for cosmetic drops on every page: the planner and set pages load lighter. Drop popups and the gift button are for signed-in players; Events still lists every campaign, and claiming asks you to sign in',
    "Thirty-eight new profile portraits add the eleventh face for 19 classes, male and female, bringing the gallery to 438. Bellaphone keeps its ten available faces; New highlights this batch",
    "Twenty new location banners bring the landscape gallery to 88, with game-client references, individual compositions, zoom previews and labels in all four languages. Existing portraits, banners and saved choices stay unchanged",
    'The home now explains what Dofus Forge is under the planner, with its features, links to all 20 class guides, the sets and the guides, and the frequently asked questions (previously only on About). In French it is introduced as a "stuffeur"',
  ] },
  { version: '0.4.53', date: '2026-12-17', notes: [
    'The Forger starts much sooner with Dracorunes on: preparing every forged piece is about 4 times faster, runs once instead of once per thread and shows its progress. Forging the same order again skips it',
  ] },
  { version: '0.4.52', date: '2026-12-14', notes: [
    'Set and class link previews refresh again after a game data update: the nightly card job stopped on the new class crest folder since 0.4.51',
    'Choose your main is a permanent event in Events: pick one complete class portrait, banner and frame set, once per account, with no initial popup. All 20 classes have reference-based artwork and bespoke frames, including the lance vessel, cosmic core and draconic spirit for Forgelance, Huppermage and Bellaphone',
    'The reviewed twenty-class portraits and matching frames now replace the main event artwork. Rogue and Masqueraider banners match their supplied references; previous artwork and exact prompts are archived, and existing class choices stay unchanged',
    'Preview every portrait, banner and equipped frame before confirming your choice. Admins can configure permanent campaigns, complete reward sets and options on hold; existing seasonal claims and rewards are preserved',
    "Iop's divine portrait now has the canonical full red face and its two upper eyes, with no second human face underneath. Earlier Iop and Cra variants, exact prompts and individual review observations are preserved",
    "Forty new profile portraits add the tenth face and hairstyle for all 20 classes, male and female, bringing the gallery to 400. Preview this batch under New; earlier portraits remain available. Bellaphone now has all ten faces for both genders",
    "The tenth female Steamer portrait has a corrected right hand: both crossed gloves show four long fingers over the opposite arm, with the thumbs behind. Its original artwork and edit prompt are preserved",
    "Admin rank history now shows each member's exclusive portrait too: members wearing an emblematic reward appeared with just their initial",
    "Corrected the ninth-face hands for male Sadida, female Ouginak, male Masqueraider and male Feca: missing fingers are restored and the scroll grip no longer looks like six digits. Their faces, poses and framing are preserved",
    "Forty more profile portraits add the ninth face and hairstyle for all 20 classes, male and female. Eighth and ninth faces share this release and appear under New; previous portraits remain available",
    "Forty new profile portraits add the eighth face and hairstyle for every class, male and female, with the usual outfit and a distinct Forge ink-and-watercolor composition. Preview them under New; previous portraits stay available",
    "The Security tab in Your Account now shows \"Signed in with Google\" next to your sign-in email when that's how you joined, so it's clear which method unlocks your account",
  ] },
  { version: '0.4.51', date: '2026-12-13', notes: [
    "The sixth female Bellaphone portrait has a corrected back: a rounded clothing fold looked like an extra chest. The original face, hairstyle and over-the-shoulder pose are preserved",
    "New Year 2027 brings exclusive Bakara and Percedal portraits, two new scenic banners and a Midnight frame with 2027 engraved on it. Claim one portrait and one banner independently on December 31 and January 1 (UTC), and keep your rewards permanently",
    "Fourteen new Bellaphone profile portraits: male and female versions of faces 1 through 7, with the usual outfit and the Forge ink-and-watercolor style. Find all of them under New in the profile style gallery",
    "Bellaphone now has its own animated 3D character model in La Forjadora and the build view, matching every other class, instead of the flat fallback",
    "Two new poses previewable per class: the battle-entrance transition and the combat stance (en garde), selectable independently alongside idle, walk and run",
    "Character asset pipeline (looks, gear, animations) can now be resynced with one command after a game patch, and a scheduled task checks for new Dofus client versions automatically",
    "Fixed a bug where a single class failing to load its 3D model (as Bellaphone briefly did) would silently drop every other class to its flat portrait too, until the page was reloaded",
    "Each class now shows its own faint crest behind its character in La Forjadora and the build view (crossed arrows for Cra, a dragon for Belíade, and so on)",
  ] },
  { version: '0.4.50', date: '2026-12-13', notes: [
    "Sign in or create your account with Google: \"Continue with Google\" sits at the top of the sign-in window. The first time, you choose the username other players will see; it is never taken from your email. If you already have an account with that email, Google signs you into it and your name stays the same",
    "The Privacy Policy now says what Google sends when you sign in with Google (your email, name and profile picture; the name and picture are not shown on your profile). Signed-in accounts are asked to accept the updated policy once",
    "The profile style gallery scrolls as a whole on computers too: on a laptop-sized window the search and filters filled the space and only a thin strip of portraits could scroll",
  ] },
  { version: '0.4.49', date: '2026-12-12', notes: [
    "Sharing a public profile link (/u/name) now shows a preview card in Discord, WhatsApp and other apps, like a shared build does: the profile's banner, its portrait in its frame, name, rank, bio, public builds, likes received, followers and best streak. The link's title and description use the profile's name and bio",
    "La Forjadora picks exos better: the build it hands out tries every allowed combination of AP, MP, Range and Summons exos and keeps the best one, so an exo goes to the minimum that counts most (or the one it completes) instead of always to AP first. It also adds an exo when a piece you wear needs it, such as a weapon that asks for one more MP",
    "La Forjadora: a pro exo that would pass the 101 limit at its full value now takes the biggest value that fits (+3% where +5% would not) instead of being dropped",
    "The forge guide explains how La Forjadora works inside (Rust compiled to WebAssembly, how it searches and scores a build, the final polish and the bench it is held to) and how to compare it fairly (same order, same rules, the final stats rather than each tool's score) with 14 other community optimizers, linked with their logos",
    "The site's text no longer uses long dashes: sentences read as plain sentences in all four languages, and page titles end in \"| Dofus Forge\"",
    "Security updates for the site's routing and build tools",
    "The \"Explore builds\" button on a profile that doesn't exist is readable again: its text had the same color as the button",
  ] },
  { version: '0.4.48', date: '2026-12-11', notes: [
    "On phones, the item search and the sets catalogue scroll as a whole: with the filters open, the search and filters move out of the way so the results get the screen, instead of a thin strip at the bottom",
    "Build cards in Explore and on profiles show every tag the author picked (up to five), not just the first three",
    "The sign-in button no longer goes missing when the saved session check never answers: after a few seconds the header shows \"Sign in\", or your account while its profile finishes loading",
  ] },
  { version: '0.4.47', date: '2026-12-11', notes: [
    "On phones, the profile style gallery (portraits, banners and frames) scrolls as a whole: the search and filters move out of the way so the pictures get the screen, and the tabs stay on top. Opening a portrait starts at its top, and going back returns you to where you were",
    "Creating an account, resetting or changing your password lists what the password needs (length, a lowercase and an uppercase letter, a number and a symbol) and ticks each one off as you type, in your language. Before, a missing symbol only showed up after submitting, as the server's error in English",
    "Changing or resetting your password tells you under the second field whether both passwords match as you type, instead of only after you submit",
    "The profile style gallery opens faster, most of all on phones: it shows the first pictures right away and adds the rest as you scroll, or with \"Show more\"",
  ] },
  { version: '0.4.46', date: '2026-12-10', notes: [
    "A build's page, its card in Explore and My builds, the compare view and its share image now apply the build's own Dracorunes. Before, they showed the stats without them (or with the ones open in the planner), so characteristics, elemental damage and resistances could differ from the planner",
  ] },
  { version: '0.4.45', date: '2026-12-10', notes: [
    "La Forjadora no longer freezes the page when you light the forge with Dracorunes on: the optimizer's workers now prepare every forgeable piece themselves, and that preparation is also up to ten times faster, with the same results",
    "La Forjadora can add a Summons exo (+1 Summons on a piece that has none) where it completes a Summons minimum. It is off by default; turn it on next to the AP, MP and Range exos",
    "La Forjadora: the smith's scale shows its ten heaviest stats and a \"Show all\" toggle for the rest of a long order",
    "La Forjadora: right click a piece under \"From your gear\" to veto it, and again to lift the veto; left click still pins it",
    "Opening a build from Explore (or any new page) starts at the top of the page, and going back returns to where you were",
  ] },
  { version: '0.4.44', date: '2026-12-08', notes: [
    "La Forjadora applies the result's Dracorunes when you load a build, so the planner and its share link include the conversions in the displayed stats. Dracorunes on kept items are preserved.",
    "The Forge skips Dracorune conversions for items marked incompatible in Dofus 3.8. The planner also clears those conversions when opening older builds and keeps the items and their regular forgemagic.",
    "La Forjadora: after a forge, visitors without an account see a small \"Keep this build\" note under the masterpiece. \"Create account\" loads the result into the planner and opens the access window on sign-up, so the build can be saved to My builds and shared. \"Not now\" hides it until the browser closes; the Forge itself never asks for an account",
    "Guides: The Forger's guide has a new Dracorunes (Dofus 3.8) section: what the four elemental runes, Ivory and Ebony change, and how to use them in the planner and in the Forge's search. How to use mentions the new Dracorunes tab, and the Forge option no longer says it turns itself off before the 3.8 launch",
    "Bellaphone: the spells panel now says what is not simulated yet for the new class (auras, lineages, unlocks, turns and the ultimates' reactive damage) and that healing and shields keep their base values; its spells still show their damage with your stats",
  ] },
  { version: '0.4.43', date: '2026-12-08', notes: [
    "Some new Dofus 3.8 items (the Guira Hammer, for one) had a broken icon: DofusDude only has their small 64 px image. The site now falls back to that one when the large icon is missing",
  ] },
  { version: '0.4.42', date: '2026-12-08', notes: [
    "Dofus 3.8: the six Dracorunes now show their icons and descriptions in the planner's Dracorunes tab, on the piece's slot and in item cards. They are resources in the game data, not equipment, so they were never downloaded; they now come in with every data update",
    "La Forjadora: a piece the search converted with a Dracorune now shows on the result card, with its icon, its hover card and the rune on it. Before, it was missing from the card (\"Load this build\" already applied it correctly)",
    "Dofus 3.8 passives: the Crimson and Turquoise Dofus stack up to 10 times again (+1% final damage each), as their text says. The new game data had capped them at 1. The new Source Dofus can be switched on in the passives panel (+30% resistances below 50% HP)",
  ] },
  { version: '0.4.41', date: '2026-12-05', notes: [
    "La Forjadora: hovering a piece of a forged build now shows its full item card, the same one the planner uses — effects, weapon attack, conditions and the magesmithy the result puts on it (AP/MP/Range exo, transcendence rune or pro exo), or your own runes on a kept slot, plus the chosen legendary bonus on the companion. Before, the icon only showed the item's name",
    "Game data is up to date again (Dofus 3.7.14.18). The hourly refresh had been failing at the class-allowlist sync since that step was added: the script passed the database URL to psql in a way it doesn't read as a connection string, so it tried a local socket instead. It now hands the connection details to psql one by one. Pushing the refreshed data to main also needed the admin bypass on the review ruleset widened from pull requests only to always",
    "Production deploys now retry on their own when Cloudflare's asset upload rejects some batches, which is what kept the 3.7.14.18 data from going live: pnpm run deploy:worker re-runs wrangler deploy up to three times, and each retry uploads only the files still missing",
  ] },
  { version: '0.4.40', date: '2026-12-04', notes: [
    "The hourly game-data refresh pipeline's commit step had been silently broken since 2026-10-29, when two branch rulesets were added to main with no bypass covering the automated bot identity — every hourly run since then either skipped its push (nothing new to commit) or failed outright. It now pushes with a repo-admin PAT instead of the default bot token, which the rulesets' existing admin-role exemption covers",
    "scripts/sync-game-classes.ts now logs the real underlying error (and any captured psql stderr) on failure instead of one generic message, so the next occurrence shows the actual cause instead of being swallowed",
    "Fixed a false positive in the new unmapped-effects safety net (scripts/check-unmapped-effects.ts, shipped in 0.4.39): a weapon's own attack-range effects (\"Water steal\", \"Neutral heals\") were flagged as unrecognized stats even though the engine already excludes them correctly from passive stat totals. No stats computation changed — only the audit script's own blind spot",
    "Community events support scheduled gifts, permanent cosmetic ownership and independent reward choices. Existing streak rewards and profile choices are preserved.",
    "Christmas 2026: on December 24 UTC, choose one Kerub or Evangelyne portrait and independently one banner, plus a shared holly frame. Kerub has a distinct laughing portrait and snowy outdoor shop scene. Thanks to Mejor Amiguita ~ Isa (isasslita) for the reward-choice idea.",
    "Choose portraits, banners and frames in a dedicated Appearance tab with independent save and discard. Filter cosmetics by streak or event origin, preview unlocked designs and keep identity edits separate. Event names and artwork metadata come from the translations saved in administration.",
    "Administration now creates, duplicates, schedules, pauses and archives cosmetic events. Configure reward groups and audiences, preview the claim experience, register published artwork and grant cosmetics directly with a private audit history.",
    "Find current, upcoming and claimed campaigns in Events. Active unclaimed drops can open from any page; inspect full reward illustrations without changing your choices, then review the selected gifts before claiming.",
  ] },
  { version: '0.4.39', date: '2026-12-03', notes: [
    "Ground work for Dofus 3.8's live launch (expected 2026-12-08): the AP/MP/Range/Summons caps, primordial-set mechanics and Dracorunas engine logic now live in the main codebase, gated behind a single version check (src/data/versionGate.ts) that stays closed until the game catalog itself reaches 3.8. Fully inert today — verified byte-identical to the previous engine behavior; nothing changes for players until Ankama's own data update flips the gate automatically",
    "New safety net in the hourly data-refresh pipeline: scripts/check-unmapped-effects.ts flags any item/set effect stat the engine doesn't recognize yet, so a future game update shows up as a visible warning instead of being silently miscalculated",
    "Rust optimizer (La Forjadora): the catalog wire types (CatalogItem, CatalogSet) now carry the Dofus 3.8 fields (identity_id, forge_runes, forge_pro_runes, forge_locked, stat_caps, dofus_id) alongside the existing ones, all optional and unused by the engine for now",
    "Rust optimizer (La Forjadora): the Dofus 3.8 hard caps (AP/MP/Range/Summons) and primordial-set mechanics are now fused directly into the single production crate's search and final-result paths (evaluate_worn, to_result), mirroring the already-validated src/engine/statCaps.ts/primordial.ts logic. Still fully inert — nothing sends the stat_caps/dofus_id wire fields until the version gate opens, so every existing test (82 Rust tests, including 5 new ones covering item/set-tier caps and primordial non-stacking with real set/Dofus ids) and the wasm release build are byte-identical to before. Dracorunas-specific equality (identity_id) and forging overrides remain beta-only, deferred to a later step",
    "Rust optimizer (La Forjadora): Dracorunas forging fused into the same crate — a forged item is matched by identity_id instead of ankama_id everywhere equality mattered (banned items, required-item and ring-slot dedup, set membership, primordial-set ownership checks), so the search automatically treats two forged copies of the same base item as one. A forged item can carry its own fixed rune/pro-exo menu (forge_runes, forge_pro_runes) or be locked out of forgemagic entirely (forge_locked), and a \"required\" item now reopens to the search when a stronger forged sibling of it exists (required_identity), so the optimizer can pick the best forged variant instead of the literal one named. Also fixes a latent correctness gap from the caps fusion above: domination pruning is now skipped whenever any item carries per-item stat caps, since it reasoned only about raw stat totals. Still fully inert — nothing sends identity_id/forge_runes/forge_pro_runes/forge_locked until the gate opens — verified with 7 new Rust tests (88 total) plus the full wasm release build",
    "The magesmithy modal gets a new Dracorunas tab on every forgeable slot (hat, cape, amulet, rings, belt, boots, weapon, shield): pick one of the 6 forging conversions, preview the piece's stats before/after, and apply or remove it. Weapon pieces that can also take the existing elemental transform keep that control available from the same tab. Still fully inert and invisible today — the tab, its store state (useDracorunes) and the gated recompute()/rune-editing guards in buildStore.ts only activate once versionGate.ts opens at Dofus 3.8; until then every build behaves exactly as before",
    "La Forjadora's automatic search can now pick forging conversions on its own: before sending the catalog to the Rust optimizer, every eligible item is expanded with its possible forged variants, and whatever the search returns is mapped back to the real item plus which conversion produced it. Locked slots with a manually-applied conversion (the Dracorunas tab above) stay forced to it; free slots are free to pick whichever variant scores best. Still fully inert — this expansion only runs once the version gate opens, so every forge run behaves exactly as before until then",
    "Dracorunas UI polish and a real persistence fix: a converted piece now shows a small \"applied\" badge (with the actual Dracorune's icon) in its equipment-grid tile, its hover card, its click-to-open sheet, the magesmithy modal header and the read-only published-build view — matching the existing forgemagie indicator pattern. Fixed a casing mismatch in real item data (\"Air damage\" vs \"Air Damage\") that silently dropped elemental-damage lines from Ebony and element conversions on some items. La Forjadora's automatic Dracorune search now has its own on/off checkbox in the optimizer panel. Most importantly: an applied Dracorune now survives saving a build, sharing its link, and undo/redo — previously it was silently dropped on all three, while every other customization (runes, forgemagie name, weapon transform) already persisted correctly through the same paths. Still fully inert until the version gate opens",
  ] },
  { version: '0.4.38', date: '2026-12-03', notes: [
    "Builds now show their Dofus creation version under the title and on community and library cards, using the 0.4.0 visual system in all four languages. The detail distinguishes a later save, and publishing shows the game data version that will be used",
    "New publications retain their original game version through edits and restores with a server-protected field; remixes receive their own origin. Existing builds without a recorded origin are initialized to Dofus 3.7.12.12, the current game catalog version, as requested. The one-time baseline preserves recorded origins, last-save versions, equipment, dates, counters and history. Requires the build_game_origin and backfill_build_game_origin migrations; reads remain compatible until they are applied",
  ] },
  { version: '0.4.37', date: '2026-12-03', notes: [
    "A charged spell's notes (Flecha de Expiación and the like) are now collapsed behind a small arrow and broken into one line per charge tier (\"Carga 1: …\", \"Carga 2: …\") instead of a single collapsed \"up to X\" range",
  ] },
  { version: '0.4.36', date: '2026-12-02', notes: [
    "Fixed Explore: the build list only ever showed the snapshot baked in at the last deploy, so new builds created since then never appeared until the next release. It now refreshes against live data as soon as the page loads, silently, with no loading flash",
    "The Forger's damage mode spell list: the Neutral element's icon now shows (it was missing a PNG mapping), each spell's AP cost and critical chance now carry their own icons, and clicking an element under \"Marcar\" filters the list down to that element's spells with the rest tucked under a \"show more\" toggle. A spell's extra notes (delayed hits, poison, charged tiers…) are now collapsed behind a small arrow instead of always shown inline",
  ] },
  { version: '0.4.35', date: '2026-12-01', notes: [
    "The Forger: new damage mode. Pick the spells you hit with (a Spells tab lists all of your class's, hardest hitting first with your build, and ticks the ones your build plays) and the Forger finds the piece that deals the most with them once every minimum is met. Characteristic points, transcendence runes and the pro exos you allow are chosen for the damage",
    "Damage mode counts the sure hit of each cast: delayed hits (Persecuting Arrow out of sight), poison, splash on other cells and state-only branches are shown apart, random hits (Topkaj) count their average and charge spells count uncharged. Normal, critical, or both by your real critical chance; each result shows every spell's hits next to your current build",
    "Spells sheet: delayed hits (Persecuting Arrow, Sword of Judgement, Xelor's Sandglass…) show under their own label and are no longer added to the spell total",
    "Damage mode travels with shared orders; the stats search runs exactly as before",
    "The Forger: pet legendary bonuses are now searched like everything else. All 11 bonuses with a stat are listed under Pets/Petsmounts passives; the Forger can put a pet or petsmount in the mount slot itself (none needs to be worn), tries every bonus ticked there on each such build and keeps the best, Kanig and Boowolf % final damage included in damage mode. A build without a pet or petsmount takes no bonus, and with nothing ticked none is tried. This replaces the one-full-forge-per-bonus sweep",
    "The Forger: characteristic points no goal or spell can use any more (say 1 point left while Agility costs 4) now go to Vitality instead of staying unspent",
  ] },
  { version: '0.4.34', date: '2026-11-30', notes: [
    'Updated the website share preview in all four languages with the selected Cra build, real Dofus equipment, The Forger, magesmithy and streak rewards. New image URLs refresh previews when social crawlers revisit the page',
    'The Forger: pro smithmagic caps for melee/ranged resistance and spell, weapon, melee and ranged damage now offer 1–5%, with 2% selected by default. Custom caps are saved and shared with the order',
  ] },
  { version: '0.4.33', date: '2026-11-29', notes: [
    'Equipment changes are easier to follow: icons settle into place when equipped, fade between replacements and fade out when removed. A copper outline and soft tint briefly mark the changed slot while its size and labels stay steady',
    'Equipment transitions follow the Tinta and Mineral themes on desktop and mobile, respect reduced-motion preferences and handle rapid changes without replaying outdated effects',
  ] },
  { version: '0.4.32', date: '2026-11-28', notes: ["Fixed the build workshop randomly losing the ability to scroll (most noticeable on the equipment panel) until the page was reloaded. Two separate dialogs (the item picker modal and \"La Forjadora\") each saved and restored the page's scroll-lock independently; with two dialogs open at once, closing them in certain orders left scrolling permanently disabled. Both now share one scroll-lock counter"] },
  { version: '0.4.31', date: '2026-11-27', notes: ["Removed empty-banner gradients from the account card and gallery preview, and restored the gallery search field to its normal height when the two side filters are stacked. The existing profile card, copy, buttons and gallery are preserved"] },
  {
    version: '0.4.30',
    date: '2026-11-27',
    notes: [
      "Fixed exclusive profile banners not rendering on public profile pages because the banner component rejected registered exclusive artwork URLs",
    ],
  },
  {
    version: '0.4.29',
    date: '2026-11-27',
    notes: [
      "Administrators can select every exclusive portrait and scene immediately, with eligibility enforced by the server and no invented streak record",
      "Every five active streak days adds one saved-build slot to the base or finite rank allowance; unlimited ranks remain unlimited, and expired streaks never delete existing builds or stop edits",
      "Account shows the current saved-build allowance, active-streak bonus and days until the next slot; the daily check refreshes the displayed streak immediately, and publishing no longer claims every account is limited to 50 builds",
      "The server checks actual build rows under a profile lock so bulk requests cannot bypass capacity",
      "Fixed exclusive portraits sometimes showing as an initial instead of the chosen artwork in the header, account page and public profile, plus on build cards, comments, notifications and follower lists",
    ],
  },
  {
    version: '0.4.28',
    date: '2026-11-27',
    notes: [
      "Expanded the exclusive collection to 16 portrait-and-scene pairs, adding Joris, Atcham, Bakara, Jahash, Otomai, Dathura, Djaul and Jiva with verified animated designs where available",
      "All four tipsy Bakara alternatives are preserved and unlock at days 90/120/180/240, with normal Bakara at day 45; Otomai also unlocks at day 90, and both next rewards are shown together",
      "Browse three chronological reward chapters or the five-piece Bakara collection, with keyboard tabs, mobile layouts and all four languages; existing rewards and frame milestones stay unchanged",
      "Daily login streak: visiting on a new calendar day (UTC) with a session open updates your active streak and permanent best record automatically",
      "Streaks have a dedicated Account section for the active streak, permanent record and next reward, while public profiles show their record beside builds, likes and comments; the original flame icon is preserved",
      "Preview every milestone portrait, matching scene and frame in a dedicated rewards window, then open eligible artwork in the existing gallery; choosing, applying and saving remain explicit steps",
      "Avatar frames use matte metal, engraved SVG details and a forge stamp, with responsive layouts, keyboard navigation and all four languages matching the 0.4.0 design",
      "The same 7/30/100/365-day milestones unlock an exclusive profile portrait and matching scene (Kerubim Crepin, Julith, Goultard, young Ogrest); the server checks eligibility itself, not just the picker",
      "A public profile now shows every admin-assigned rank it has, not just one",
      "Missing a day resets the active streak to zero on purpose, with no streak freeze or recovery, but every frame and exclusive already earned stays unlocked forever",
      "Closed a server-side gap where your permanent streak record and exclusive-reward eligibility could have been set directly instead of earned; reloading the app no longer repeats the daily check once it has already run that day",
    ],
  },

  {
    version: '0.4.27',
    date: '2026-11-27',
    notes: [
      "Exclusive emblematic-character artwork prepared: Goultard, Kerub Crepin, Julith and small Ogrest, each with a distinct profile portrait and a related panoramic scene in Forge's established ink-and-watercolor style",
      "The collection records exact prompts, verified client or official Ankama cross-media references, native PNG and web-export hashes, production progress and individual review observations. Every image keeps its first generation for user review; corrections require a specific user request",
      "Artwork stays separate from the standard 266-avatar and 68-banner gallery. Unlock milestones, server entitlement checks and account integration remain with the rewards implementation; existing artwork, profile selections and catalogs are unchanged",
    ],
  },
  {
    version: '0.4.26',
    date: '2026-11-27',
    notes: [
      "38 new profile portraits: the seventh in-game face and hairstyle for all 19 classes, male and female, with usual outfits and individual ink-and-watercolor poses. Choose from 266 avatars; 266 of 600 faces are complete, with alternate outfits reserved for later",
      "Eight new DOFUS 3.7 landscapes: Bworker's Cave, Kimbo's Canopy, Tynril Lab, Temple of the Great Ougaa, Royal Mastogob's Greenhouse, The Obsidemon's Hypogeum, Bethel's Tower and Turtelonia's Sanctuary. Choose from 68 banners, with names in all four languages",
      "Previous 228 portraits and 60 banners stay unchanged. Seventh-face male Eniripsa hands were corrected on request and the preferred first female Xelor image was restored. New choices keep exact-path validation and need the additive catalog migration before deployment",
    ],
  },
  {
    version: '0.4.25',
    date: '2026-11-26',
    notes: [
      "Profile customization: browse avatars and banners together in one gallery, with a live profile preview, class and face filters, compact all/male/female gender buttons, landscape categories, accent-insensitive search and a latest-additions filter",
      "Try combinations before committing: inspect full illustrations without selecting them, apply both choices together, or cancel the preview. Your changes publish only when you save the profile. Mobile has a two-column gallery and an expandable preview; keyboard focus and browsing position return after inspecting artwork",
      "38 new profile portraits: the sixth in-game face and hairstyle for all 19 classes, male and female, with usual outfits and distinct ink-and-watercolor poses. Choose from 228 avatars; progress tracks 228 of 600 faces complete, with alternate outfits reserved for later",
      "Eight new DOFUS 3.7 landscapes: Crocuzko, Lord Crow's Library, Lair of the Giant Kralove, Dopple Village, Breeder Village, Dantinea's Palace, Solar's Tower and Cemetery of the Tortured. Choose from 60 banners, with localized names, exact prompts, current-client references and individual crop reviews",
      "Sixth-face anatomy refinements include the female Pandawa leaf grip and male Ouginak harness grip. Previous 190 portraits and 52 landscapes remain unchanged; new choices retain exact-path database validation and require the additive catalog migration before deployment",
    ],
  },
  {
    version: '0.4.24',
    date: '2026-11-26',
    notes: [
      "38 new profile portraits: the fifth in-game face and hairstyle for all 19 classes, male and female, with their usual outfit and distinct ink-and-watercolor poses. Choose from 190 avatars; the checklist records 190 of 600 faces complete, with alternate outfits reserved for later",
      "Eight more DOFUS 3.7 profile landscapes: Harebourg's Castle, Nolifis Island, Sakai Island, Petrified Forest, Kanig Village, Merkator's Aquadome, Dramak's Theatre and Lost Dimension. Choose from 52 banners; exact prompts, current-client references and individual crop reviews are saved",
      "Portrait refinements: restored the preferred first female Xelor image and corrected the male Pandawa hand, male Ecaflip cup grip and both male Sram hands. The previous 152 portraits and 44 banners keep their files; the new choices use the same exact-path catalog checks",
    ],
  },
  {
    version: '0.4.23',
    date: '2026-11-25',
    notes: [
      "The Forger: smarter characteristic points with an Initiative goal. It used to cover a missing Initiative with the element that was cheapest at that moment (Strength at 1 point while Agility already cost 2), even when the Agility points still to come would cover it anyway, leaving points stranded where they only fed Initiative. Those points now move to where they count, for example to Agility, keeping the Initiative goal met. Lock, Dodge, Prospecting, Pods and AP/MP Reduction and Parry already stopped taking points at their cap",
    ],
  },
  {
    version: '0.4.22',
    date: '2026-11-24',
    notes: [
      "Fix: the companion legendary bonus picker only shows up for a Pet or Petsmount companion now — a Dragoturkey, Seemyool or Rhineetle mount can't go legendary at all and no longer offers it. Any of the 32 bonuses is still open to any eligible companion (a croquette's own name is flavor text, not a restriction to that one species)",
    ],
  },
  {
    version: '0.4.21',
    date: '2026-11-24',
    notes: [
      "The Forger: share an order with friends. \"Share order\" copies a link (or a short code for chat) that opens The Forger with the same goals, rules, required and banned items and passives; tick \"Include my character\" and it also carries your level, gear, runes and locked pieces, so they forge exactly what you did. \"Import order\" takes a pasted link or code, replaces the current order and can be undone. Every shared order goes through the same checks as a saved one",
    ],
  },
  {
    version: '0.4.20',
    date: '2026-11-24',
    notes: [
      "The Forger now lists all 14 Dofus with configurable combat passives, including Crimson, Turquoise, Dofzzbz, Cloudy, Sparkling Silver and both Vulbis cases. Full passive previews include final damage and vulnerability instead of hiding combat-only effects. Loading a result preserves those settings and clears disabled or excluded effects; the search still compares the order stat goals, as explained in all four languages",
      "The Forger: each Dofus, Prysmaradite, legendary item and pet passive can now be adjusted right inside the forge: open its gear in the passive list and set its stacks, its case (for example the Ochre Dofus counting +20 Dodge instead of +1 AP) or its turn, or switch it off. The adjustment sits on top of \"At their best\" or \"As in the planner\", shows as adjusted, can be cleared, and goes to the planner with a loaded build",
      'The Forger: redesigned passive adjustments with expandable category cards, readable stat labels and aligned icons, explicit Adjust buttons, a dedicated combat-effect editor, custom-setting indicators and individual or bulk resets. Excluded items explain why their controls are disabled; the layout supports mobile, keyboard focus and both themes in all four languages',
      'Companion legendary bonus: clicking an equipped pet or mount now opens a picker for its 32 possible "Croquette infusée" bonuses (four families, in Spanish/English/French/Portuguese) — the player crafts and feeds the exact one they want, it\'s not random. Shows right on the companion\'s own tooltip and item sheet, same spot the game shows it. The numeric ones (AP, MP, Range, Lock, Dodge, melee/ranged/final damage) count in the planner\'s stats, The Forger and the Gear/In combat switch; the rest (shields, heals, ally buffs) show as text only. A new pet keeps its own bonus — picking a different one clears it, same as its runes. Family icons and the croquette\'s own art come from the game; names, families and effect values are fetched from the game\'s own data and verified, and auto-update with the hourly game-data refresh same as item passives. Saved in builds and share links',
      "Pages that never show a companion (class guides, sets, about) no longer download the companion legendary bonus data",
    ],
  },
  {
    version: '0.4.19',
    date: '2026-11-24',
    notes: [
      'Development tooling: an isolated local beta workshop with separate game data, local test builds, spell and passive snapshots, a catalog change report and an experimental Dracorune laboratory. Includes four languages, undo/redo, JSON import/export and validation; remaining game mechanics are tracked for testing before release',
      'Local beta testing: The Forger can now search Dracorune conversions, preserve converted items, show the chosen runes and load results with the same totals. Conversion respects prior smithmagic, pinned and banned item identities, set-ring uniqueness and allowed rune families; Ebony stays optional while its edge cases await verification',
      'Local beta: equipment and active set tiers now enforce AP, MP, Range and Summons caps in build totals, passive previews and Forger scoring; official calculations remain unchanged',
      'Fixed the "New collection" dialog: the name field\'s focus ring no longer looks broken, a confusing duplicate of the title was removed, and the dialog box no longer has fields and buttons touching its edges',
      'Local beta: Bellaphone now has Bellaura scenarios, six lineage ultimates and optional self bonuses. Damage branches respect size, target position, states and poison timing instead of adding exclusive attacks; scenarios survive undo, reload and export',
      'Separated beta experiments from production sources: the stable Forger, native optimizer, build store and spell panel are restored to their pre-beta implementation. Dracorunes, beta caps and Bellaphone previews now use dedicated local sources and a separate native crate',
      '38 new profile portraits: the fourth in-game face and hairstyle for all 19 classes, male and female, with the usual outfit and distinct ink-and-watercolor poses. Choose from 152 avatars; the verified checklist now records 152 of 600 faces complete, with alternate outfits reserved for later',
      'Eight more Dofus 3.7 profile landscapes: Evil Forest, Cania Lake, Gisgoul, Bwork Village, Zoth Village, Mount Scauldron, Snowbound Village and Castaway Island. The banner catalog now has 44 choices, with exact prompts and current-client references saved and all earlier profile choices retained',
      'Corrected hands and finger readability in 11 profile portraits, restored the third male Ecaflip hand fur from the game model, and fixed the first male Cra bowstring connection. All 13 edits were reviewed enlarged and in circular profile crops, with exact prompts and review history retained; existing avatar choices and saved profiles are preserved',
      'Fixed the extra arm-shaped outline behind the first female Sram shoulder and removed its duplicate sleeve cuff, preserving the chosen knife-toss hand gesture, face and outfit. Native PNG, profile image, previews and exact edit history are updated',
      'Added a Spanish-language video walkthrough of the site to the "How to use" page, covering everything since version 0.4.4',
      'Hardened two internal spots (the rune engine and the local beta Forger) that CodeQL flagged as writing to an object property named from user/build data, closing a theoretical prototype-pollution path; no change in behavior',
    ],
  },
  {
    version: '0.4.18',
    date: '2026-11-23',
    notes: [
      '38 new profile portraits: the third in-game face and hairstyle for every class, male and female, with the default outfit and individual poses in the approved ink-and-watercolor style. The avatar gallery now offers 114 portraits; earlier choices and saved pictures are retained',
      'Eight more profile banners from the Dofus 3.7 client: Amakna Castle, Trool Fair, the Dreggons Sanctuary, Nimaltopia, Akwadala, Feudala, Terrdala and Aerdala. Choose from 36 landscapes; exact prompts, game models, source maps and progress are preserved for future additions',
    ],
  },
  {
    version: '0.4.17',
    date: '2026-11-23',
    notes: [
      '16 new profile banners based on the installed Dofus 3.7 client: Moon, Wabbits, Otomai, Vulkania, Tainela, Koalaks, Treechnid Forest, Minotoror, Osavora, the Cursed Pyramid and Sarakech Port, Albuera, Ereboria, Kwismas, Fleaster and Dragon Pig. Choose from 28 landscapes in the same ink-and-watercolor style',
      'Exact prompts, client patch, source maps and image hashes are preserved for future artwork. Existing profile covers and all previous choices are retained',
    ],
  },
  {
    version: '0.4.16',
    date: '2026-11-23',
    notes: [
      '38 new class portraits: the second in-game face and hairstyle for every class, male and female, with the original outfit, distinct poses and the same ink-and-watercolor finish. Choose between faces 1 and 2 in the avatar gallery',
      'Portrait production is tracked by class, gender and exact game model: 76 of 600 faces completed. All remaining faces and 38 alternate outfits are mapped, with outfits scheduled after the face collection',
    ],
  },
  {
    version: '0.4.15',
    date: '2026-11-23',
    notes: [
      'Faster first load: the site fonts are now about a third of their previous size (552 KB to 185 KB) and stay cached between visits, along with the logo, share images and interface text',
    ],
  },
  {
    version: '0.4.14',
    date: '2026-11-23',
    notes: [
      'Pages that do not exist (mistyped links, deleted builds and profiles) now answer as not found, so search engines stop treating them as copies of the home page',
    ],
  },
  {
    version: '0.4.13',
    date: '2026-11-23',
    notes: [
      'Build ratings now accept half stars from 0.5 to 5: choose the left or right half of a star, or use the keyboard. Your score is shown precisely and existing votes, averages and vote counts are preserved',
      'A saved rating refreshes the build average from the server. If saving fails, your previous vote is restored and you can retry',
    ],
  },
  {
    version: '0.4.12',
    date: '2026-11-23',
    notes: [
      'Faster, steadier pages: ads and analytics now load after the page is ready, so the page no longer rebuilds itself and jumps a second after opening on desktop',
    ],
  },
  {
    version: '0.4.11',
    date: '2026-11-23',
    notes: [
      'Profile banners: choose from 12 original Dofus landscapes and divine dimensions in Account, search by place, inspect the full illustration and preview it with your avatar before choosing. Save, discard or remove your banner with the rest of your profile changes',
      'Public profiles now display the saved banner above the avatar. Click the landscape to see it enlarged; pictures stay unobstructed, with a zoom cursor on hover',
    ],
  },
  {
    version: '0.4.10',
    date: '2026-11-22',
    notes: [
      'New artwork: 12 panoramic ink-and-watercolor banners of Dofus 3.7 locations and divine dimensions, including Enutrosor, Srambad, Ecaflipus and Xelorium, with optimized images and exact prompts saved for future additions',
      'Public profiles: click a profile picture to view the complete illustration at a larger size; close with Escape, the close button or the backdrop. Pictures and avatar-picker thumbnails use a zoom cursor on hover, with no icons covering the artwork',
    ],
  },
  {
    version: '0.4.9',
    date: '2026-11-22',
    notes: [
      'Fixed: database checks skip the unused test-mail server, avoiding a port conflict before SQL tests start',
      'Fixed: profile pictures accept only the Forge portrait catalog or the default initial. A database constraint rejects external URLs even through modified requests; applying the migration resets older custom images to initials',
      'New: 38 original ink-and-watercolor profile portraits, with a distinct male and female pose for every class. Choose a portrait or return to your initial from Account, preview the circular avatar and save it with your profile. The exact prompts and a reusable art template are preserved for future classes',
      'Account: larger portrait cards, class search and a magnifying glass that opens the full illustration beside its circular profile crop. Inspecting a portrait leaves your selection unchanged; choose "Use this portrait" when ready. Returning to the gallery preserves your search, scroll position and keyboard focus',
      'Fixed: Escape closes the set window while it is loading as well as after it opens, keeping the item catalogue open until Escape is pressed again',
    ],
  },
  {
    version: '0.4.8',
    date: '2026-11-22',
    notes: [
      "New: a page explaining exactly how damage is calculated in Dofus 3, step by step. The real formula with worked numeric examples (how much a characteristic point is actually worth, how % Spell Damage and resistance apply, critical hits, push damage), linked from the footer and the navigation menu",
    ],
  },
  {
    version: '0.4.7',
    date: '2026-11-22',
    notes: [
      "The Forger: turning on AP or MP now fills in its usual minimum right away (12 AP, 6 MP, capped there); a new order still starts with every goal closed",
      "The Forger: an AP, MP or Range exo no longer lands on an item that already has that line (a ring with +1 Range taking another +1 Range): two Range weigh 102, past the game's 101 limit, so that forge was impossible. The exo now goes on an item without the line, and a pro exo never pushes a line past 101 either",
      "The Forger: new \"Exos with regular runes (pro)\" option for the real pros: it adds a % resistance or % damage exo (weight 30, the most regular runes reach in practice: up to 5% resistance or 2% damage; you choose which lines it may use and can cap each one lower, e.g. 3% resistance) to the items where it pays off most among those with an AP, MP, Range or Summons line (the heavy line forgemasters knock down for the well and raise again, so the item keeps it), on as many items per build as you allow (2 by default). Never on an item with a transcendence rune or an AP/MP/range exo, always within the game's 101 weight limit, and off by default",
      "The Forger: the Magesmithy section now comes in two blocks, Runes (transcendence runes and pro exos) and AP / MP / Range exos, with every option explained in plain sight. A pro exo loads into the item's normal forgemagie in the planner, since it is made with regular runes, not as a transcendence rune",
      "Magesmithy window: impossible forges are now greyed out, like an unavailable transcendence rank. A line never goes past 101 weight (a second +1 Range on a ring that already has it would weigh 102), an item carries at most 101 of exo and over weight, and a transcendence rune and regular exos or overs never share an item. The window says how much more fits and why a rune cannot go, and runes already on a piece that the game would not allow are marked in red",
      "The Forger is faster again with the same results: with transcendence runes it checks 20 to 30% more builds per second on orders with many goals, since the value of each rune is now remembered while they are placed",
      "The Forger stops sooner when it is done: it now tempers after some seconds without a real gain (15 s Quick, 30 s Standard, 60 s Master, half as long again while a minimum is missing) instead of a fixed minimum time, and an order that cannot meet every minimum no longer runs to the time limit. Measured on 8 orders: the same quality in 29 of 30 runs, in a fraction of the time",
      "The Forger: new Advanced settings under the intensity: threads, time limit and how many seconds without a gain end the forge. Changing them switches to a Custom intensity",
      'Still to come for The Forger, measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals. Remembering builds whatever the order of the Dofus was tried and dropped: it saved only 2 to 3%',
    ],
  },
  {
    version: '0.4.6',
    date: '2026-11-21',
    notes: [
      'Fixed the equipment catalogue (mounts, pets, companions and every other slot with a type filter): once you picked a category like Mulagua, searching by name used to show every category again instead of just that one',
      'The Forger: new "Artifacts and Dofus" filter: untick Trophies, Prysmaradites or Dofus and it leaves them out of the Dofus slots, no need to ban them one by one. All ticked by default; pinned and kept items still count',
      `The Forger: new "Use legendary items" box under Items: untick it if you don't own them and no result uses one. On by default; a pinned or kept legendary still counts`,
      'The Forger is faster with exactly the same results: about a third more builds checked per second without runes and 13% more with runes, and polishing is 25% faster (7.5% with runes), so in the same time it explores more. The 12,000-build test suite proves no result changed',
      'Spanish: Prysmaradites were spelled "Prismadita" as an item type',
      'The Forger: elemental damage and steal goals now read Neutral, Earth, Fire, Water, Air, the same order as resistances, in the picker and in the results',
      'Still to come for The Forger: cheaper runes (only if results stay identical); then, measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals. Remembering builds whatever the order of the Dofus was tried and dropped: it saved only 2 to 3%',
    ],
  },
  {
    version: '0.4.5',
    date: '2026-11-21',
    notes: [
      'Hats, capes and shields: 42 more pieces drawn (803 in total), among them the colourable sets like the Gar, Tic-tac and Labrita capes and the Piezo, Diapa and Locado hats',
      'Fixed the Count Kontatrás hat and the Mori Arty cape, which showed the wrong look',
      "Colourable pieces take your character's own colours, exactly like in the game; invisible ones stay invisible",
      'Mounts: the 54 newest Seemyools (amber, coral, azure, aquamarine and their pairs) and the Armoured Dragoturkey, helmet included, now show up when ridden',
      "The character's look data now refreshes with every release, so a corrected hat or mount shows right away instead of an old copy kept by the browser",
      'Build cards in Explore and My builds draw the character exactly like the planner (the Armoured Dragoturkey had its plain harness there)',
      'The Forger: a full test suite now pins down exactly what it finds today (12,000 builds across 8 different orders and 5 complete forges, checked against the stats engine), so every upcoming speed-up has to prove it changes no result',
      "The What's New window: a release headline no longer pushes its notes into the narrow date column",
      'The Forger: the "Full guide" link opened a page that no longer exists; it now opens the Forger guide in your language',
      'Coming next for The Forger: faster searching with identical results (no memory reserved per build, remembering builds whatever the order of the Dofus, incremental polishing, cheaper runes), each in its own update; after that, measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals',
    ],
  },
  {
    version: '0.4.4',
    date: '2026-11-20',
    notes: [
      "Fix: the PvP arena (Simulate combat) showed no spells at all until you'd already opened the Spells tool — it never asked for the class's spell data itself, only Spells did. The arena now requests it on its own, same as Spells",
    ],
  },
  {
    version: '0.4.3',
    date: '2026-11-20',
    notes: [
      "Removed the last piece of 0.4.2's tinted decoration: the colored top-border stripe that single-element sets got on their card and hero header (multi-element sets never had it, which is why it looked inconsistent) — every set card now has the same plain border regardless of element, matching class guide pages too",
    ],
  },
  {
    version: '0.4.2',
    date: '2026-11-20',
    notes: [
      'Set cards and set pages now label a set by its dominant characteristic (Strength, Intelligence, Chance, Agility) instead of the element name (Earth, Fire, Water, Air) it was standing in for — same icon, clearer word',
      "Removed the tinted pill behind that label and the radial glow behind a set page's header: just the plain icon and text, no background fill. Same fix on the active element filter button and on the matching badges in class guides (same tinted pill, same bug)",
      "The class guide's own element/build badges (class guide page) now say the characteristic too, not the element name",
      "The workshop header's class tag and both set/class share-card images (what shows up when a link is pasted elsewhere) say the characteristic too",
      'Hat, cape and shield now show on the character preview in Explore and My Builds, not only on the animated character in the workshop',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-11-20',
    notes: [
      'Your animated character now wears its hat, cape and shield: 761 pieces drawn exactly as in the game, also when riding a mount',
      'Hair, ears and braids hide under a hat the way the game does it, class by class (Iop hair, Ecaflip ears, Sram and Sacrier hoods…)',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-19',
    title: "REFORGED · The 0.4.0 mega design update",
    notes: [
      "A brand-new Dofus Forge. Every screen redesigned from scratch: flat, calm and built on the game's own art. Same features, same names you know, a lot more to love",
      "Dark theme by default, with light still one click away in Settings. No glows, no gradients, no noise: just your build",
      "Workshop: choose your class from clean tiles, then change class, gender and level right under your animated character",
      "Equipment slots show your runes at a glance. Click a piece to open its sheet: effects, runes, conditions, and change it, forge it, pin it or remove it",
      "Keyboard power: C change item, R magesmithy, P pin, Del remove, double click to swap; F The Forger, H spells, S combat, 1–6 your Dofus, / to search",
      "Stats: characteristics now include Power, a live \"points left\" counter and a \"+\" on each one to allocate on the spot; hover any value for its full breakdown",
      "Items: one clean hover card everywhere, the catalog shows what a pick will replace, and equip toasts show the actual item",
      "Sets: equip a missing piece straight from Active Sets (it asks before replacing), see only the bonus in force, open any set in its own window",
      "Prysmaradites follow the game: first Dofus slot only, The Forger included",
      "The Forger, redesigned: clearer order, live forging, readable results, a proper locked screen, and it closes when you click outside",
      "Spells and weapon open in their own window, with grades, element filters and damage worked out from your gear",
      "Simulate a fight against an animated Poutch Ingball, straight from the game: click an attack, watch it take the hit and the damage pop up. One cast never adds up alternative damage lines",
      "Explore: shareable filters in the URL and new build cards with HP, AP, MP, range, crit and summons, magesmithy included",
      "Build pages, publishing, your library and collections, profiles, every set page, class guides and help pages: all redesigned",
      "Sign in, sign up, password reset and your account page: redesigned, with the same accounts and data",
      "Builds without a name now get a smart one: class, main characteristic, AP/MP/range and level, like \"Cra Chance-Agility 11/6/6\"",
      "New sounds: an anvil strike when The Forger finishes, a sparkle on a new set bonus, a tap on every rune",
      "Flat rank badges on profiles, new link previews when you share, new install screenshots, and dark account emails with the logo",
      "Analytics with consent mode and an updated privacy policy in all four languages",
      "Under the hood: 967 old translation keys and about 1,000 lines of retired code removed, 483 tests passing",
    ],
  },
  {
    version: '0.3.153',
    date: '2026-11-13',
    notes: [
      'Removed: the "What\'s Missing?" panel (gap checklist, community comparison, next-upgrade suggestions) — it didn\'t add anything you couldn\'t already see on screen',
    ],
  },
  {
    version: '0.3.152',
    date: '2026-11-13',
    notes: [
      'Fix: "Next upgrade" no longer recommends trading away AP or MP, never shows a stat that got worse as the reason for a suggestion, and no longer suggests the same Dofus for multiple slots at once',
    ],
  },
  {
    version: '0.3.151',
    date: '2026-11-13',
    notes: [
      'New: a "Next upgrade" section in the "What\'s Missing?" panel — for each gear slot, scans the catalog and names the single item (and the stat it would change) that improves your build the most, with everything else held fixed',
    ],
  },
  {
    version: '0.3.150',
    date: '2026-11-13',
    notes: [
      'Fix: spell damage totals (Σ) no longer add numbers that never land at the same time — a poison tick, a charge/discharge tier, or a dice/card draw are no longer summed into one wrong total',
      'New: spells with a condition (only on a shielded target, only below a target-HP threshold, or a named combat state) now show each as its own clearly labeled group instead of silently mixing them together',
    ],
  },
  {
    version: '0.3.149',
    date: '2026-11-12',
    notes: [
      'New: a collapsed "What\'s Missing?" row in Stats — click to expand a gap check (empty gear slots, low AP/MP for your level, negative resistances, 0% Crit Chance, low HP) so you know what to upgrade next',
      'New: a "Compare with the Community" button in that same panel shows what percentile your HP/AP/MP/Crit land in against real public builds of your class and level — only fetches when you click it',
    ],
  },
  {
    version: '0.3.148',
    date: '2026-11-11',
    notes: [
      'Improved: the build comparator (⚖ Compare) replaces its plain number table with a radar chart snapshot and a two-sided "tug of war" bar for every stat, so you can see which build wins at a glance instead of reading a column of deltas',
    ],
  },
  {
    version: '0.3.147',
    date: '2026-11-09',
    notes: [
      'New: a new logo, The Core: a flat gold Dofus forged from three plates around a molten ◆ core, with one spark leaving the crown. New favicon, app icons, share cards and social art',
      'Improved: the mark in the header is drawn inline, so it follows the light theme and the page paints a little sooner',
    ],
  },
  {
    version: '0.3.146',
    date: '2026-11-09',
    notes: [
      'New: creating an account now asks you to accept the Terms of Service and the Privacy Policy, each with its own checkbox',
      'New: rewritten Terms of Service and Privacy Policy, in all 4 languages: who runs the site, what data is used and why, who it is shared with, cookies and ads, how long data is kept, and how to exercise your rights',
      'Existing accounts are asked once to accept the new documents (and again only when one of them changes)',
    ],
  },
  {
    version: '0.3.145',
    date: '2026-11-09',
    notes: [
      'Fixed: the spell damage breakdown tooltip could get cut off at the edge of the screen on mobile (reported by FabryGreen)',
      'Improved: the spell list on mobile is now a single column (spell, its variant, next spell…) instead of two squeezed side-by-side columns, with a small "Variant" tag so it stays clear which is which',
    ],
  },
  {
    version: '0.3.144',
    date: '2026-11-08',
    notes: [
      'Fixed: link previews (the image shown when a build, set or class guide is shared on Discord, WhatsApp, X…) were broken since the last update',
      'Improved: link preview images are now prepared ahead of time and load faster',
    ],
  },
  {
    version: '0.3.143',
    date: '2026-11-06',
    notes: [
      'Fix: patched a moderate security advisory in the library that renders share-card images',
      'Improved: game data loads faster on repeat visits thanks to better browser caching',
      'Changed: a build\'s version history now keeps the last 3 saves instead of 20',
    ],
  },
  {
    version: '0.3.142',
    date: '2026-11-06',
    notes: [
      'Improved: Dofus Forge is easier to find in search engines when you look for a Dofus planner, builder, stuff creator or simulator, in all four languages',
    ],
  },
  {
    version: '0.3.141',
    date: '2026-11-01',
    notes: [
      'New: a new Dofus Forge logo — a forged Dofus cracked open by the four elements, with a white-hot anvil at its heart',
      'New: the new logo in the header, browser tab, home-screen app icon, Discord and link previews; the site name in the header keeps its gold lettering',
      'New: empty equipment slots have their own icons, in the same style as the logo, on the planner, build pages, Compare and the item and set windows',
      'New: links to a set or a class guide now show their own preview card (set items and stats, class portrait), in your language',
      'New: the installed app has shortcuts to the planner, The Forger, sets and Explore',
      'New: the footer shows the copyright, the date Dofus Forge was founded, and how many days it has been online',
    ],
  },
  {
    version: '0.3.140',
    date: '2026-10-31',
    notes: [
      'Perf: the planner shows its content right away on load, instead of a loading placeholder for about two seconds',
      'Perf: guides, set pages and the about page show their text immediately instead of fading it in',
      'Perf: Explore no longer jumps when its tag filters load',
      'Perf: repeat visits load faster: the app files are cached instead of re-checked every time',
      'Fix: search engines now see one canonical address per page (some pages also pointed at the home page)',
      'Accessibility: bigger footer links and more readable element chips',
      'Perf: the About page loads about 1 MB less data',
    ],
  },
  {
    version: '0.3.139',
    date: '2026-10-31',
    notes: [
      'Feat: a page for every set — bonuses for each number of pieces, full-set stats, every item, similar sets and a button to try it in the planner',
      'Feat: new Sets page with all 521 sets by level, searchable and filterable by element',
      'Feat: class guides now show the best sets for each element at every level, the sets made for that class and its community builds',
      "Feat: the planner's set window links to the set's page",
    ],
  },
  {
    version: '0.3.138',
    date: '2026-10-30',
    notes: [
      'Fix: search engines now see the real content of every page — the live site was showing them empty pages',
      'Feat: spell guides for all 19 classes, in all 4 languages, linked from the About page',
      'Deps: React Router 7 — first step toward rendering every page as real HTML for search engines',
      'Deps: React 19',
      'Perf: every public page now arrives as real HTML and becomes usable on top of it instead of being redrawn — on a slow phone, content shows up about 3× sooner and class guides no longer jump around while loading',
      'Feat: community builds, profiles and Explore now arrive with their content — a shared build shows its stats and equipment right away instead of waiting for the item catalog',
    ],
  },
  {
    version: '0.3.137',
    date: '2026-10-29',
    notes: [
      'Feat: La Forjadora can now count the combat passives of Dofus, Prysmaradites and legendary items — tick "Count item passives" in the order and choose at their best or as set in the planner. Pieces show "with passives" and the items whose passive counted',
      'Engine: passives are folded into each item once when the forge starts, so counting them does not slow the search down',
      'Feat: passives come in sections (Dofus, Prysmaradites, legendary items) — switch a whole section off, or open its gear to leave out only the passives that make no sense for how you play',
    ],
  },
  {
    version: '0.3.136',
    date: '2026-10-28',
    notes: [
      "Feat: new /shortcuts page (linked from the footer, header menu, planner menu and command palette, in all 4 languages) listing every control — dragging rings/Dofus to swap them, right-click to pin an item for La Forjadora, Ctrl+Z/Y undo-redo, Ctrl+K command palette, and the mobile-friendly equivalents (tap to open a slot's catalog, the Pin button inside La Forjadora instead of right-click; drag-and-drop swap is called out as desktop-only for now)",
    ],
  },
  {
    version: '0.3.135',
    date: '2026-10-27',
    notes: [
      'Security: link-preview images are rendered once per build version (an arbitrary query string no longer forces a new render), non-GET requests are refused, and an image stops being served as soon as its build turns private, is hidden by a moderator or is deleted',
      'Security: the item-icon fallback only serves real PNG/JPEG/WebP images from the third-party API, never HTML or SVG',
      'Security: every page and Worker response now sends HSTS, Permissions-Policy and a Content-Security-Policy in report-only mode, alongside the existing headers',
      'Security (database, run migration 20261027000000_security_audit_fixes.sql): new comments, builds and reports can no longer set likes, dates or review fields; revoking a rank assignment that was closed ahead of time now works and errors when nothing matched; anonymous build views and Forge runs are deduplicated per visitor IP; avatar uploads are limited to PNG/JPEG/WebP up to 2 MB on the server',
      'Security: the hourly game-data update validates the game version before using it in download URLs, extracts only plain files from downloaded archives, and keeps the write token out of the steps that process third-party data; wrangler is pinned',
      'Docs: new docs/security/ with the access-control matrix, Cloudflare hardening checklist, budget alerts runbook, testing authorization template and incident response; Dependabot and an opt-in daily Workers usage watch',
      'Accessibility: dialogs move focus in, trap Tab, close on Escape and return focus; every form field has a label and errors are announced; icon-only buttons are named in all 4 languages; skip link, labelled navs and <html lang> following the language; reduced-motion respected by the animated character; contrast fixes in the dark and light themes; an automated axe check of the public pages and builder dialogs now runs with the end-to-end tests',
      'Deps: react-router-dom 6.30.6 (open-redirect advisory fix)',
    ],
  },
  {
    version: '0.3.134',
    date: '2026-10-25',
    notes: [
      'Polish: special spell effects on item cards and tooltips now keep the selected language and appear in compact, readable rows with matching stat icons',
    ],
  },
  {
    version: '0.3.133',
    date: '2026-10-30',
    notes: [
      'Fix: item-specific spell effects are now visible in equipment cards, tooltips, set details and matching spell cards; supported equipped effects update AP, range, critical, damage and casts per turn, with regressions for the Prince of Thieves Set and all 19 class spell catalogs. Thanks to josegf for reporting this issue',
    ],
  },
  {
    version: '0.3.132',
    date: '2026-10-25',
    notes: [
      'Feat: right-clicking an equipped planner item toggles its La Forjadora pin without opening the browser context menu',
      'Tests: confirmed that six pinned or locked Dofus still leave other equipment slots available to forge',
    ],
  },
  {
    version: '0.3.131',
    date: '2026-10-24',
    notes: [
      'Fix: the rune/forgemagic window now opens at the top of the screen instead of being vertically centered inside the equipment section, and its rune list scrolls within the window',
    ],
  },
  {
    version: '0.3.130',
    date: '2026-10-24',
    notes: [
      'Polish: the item effect filter is now organized like La Forjadora — Main effects (with Power next to the characteristics), Damage (flat, percent, steal), Resistances (flat, percent) and Combat, in the same order',
    ],
  },
  {
    version: '0.3.129',
    date: '2026-10-24',
    notes: [
      'Feat: new page, The Forger guide (link at the bottom of every page and in the order screen), explaining every part of the optimizer: minimums, purity and caps, intensity, pinned and banned items, forgemagic, the forging screen, the results and an FAQ',
    ],
  },
  {
    version: '0.3.128',
    date: '2026-10-24',
    notes: [
      'Feat: La Forjadora now lets you pin items every build must wear (📌) and ban items it must never use (⛔), as many as you want. Search any item or set in the new Items section, pin your planner gear in one tap, or use the 📌 on any equipped slot of the planner and on forged results',
      'Engine: pinned items are fixed before the search starts, so La Forjadora only searches the other slots (faster, not slower) and still forgemages the pinned ones; sets of pinned pieces are tried first',
    ],
  },
  {
    version: '0.3.127',
    date: '2026-10-24',
    notes: [
      "Fix: La Forjadora's anvil animation had a stray diagonal line and the strike wasn't synced with the spark burst — fixed, the hit, the flash and the sparks now land on the same beat",
      'Feat: the item picker now has a "Legendary" filter for slots that have one of the game\'s legendary items',
    ],
  },
  {
    version: '0.3.126',
    date: '2026-10-24',
    notes: [
      "Polish: La Forjadora's anvil animation got a premium pass — the hammer strike now flashes and compresses the anvil on impact, sparks cool from white-hot to ember red as they fly, and steam rises from the piece (more of it while it cools). Purely visual, no change to forging itself",
    ],
  },
  {
    version: '0.3.125',
    date: '2026-10-24',
    notes: [
      'Fix: a tab the browser restored after turning the computer back on (or a tab left open across an update) could show a completely black page. It now reloads itself once and opens the current version',
    ],
  },
  {
    version: '0.3.124',
    date: '2026-10-22',
    notes: [
      'Fix: the preview image shown when sharing a build link (Discord, WhatsApp, X...) failed to generate and showed nothing. It works again, with every equipped item icon',
    ],
  },
  {
    version: '0.3.123',
    date: '2026-10-22',
    notes: [
      'Perf: live notifications moved from Postgres Changes to a private Realtime Broadcast channel. The old mechanism kept the database polling for changes around the clock (~68% of all database time); now it costs nothing while idle. The bell only holds a live connection while the tab is visible, stops polling while connected, and refetches the unread count on every reconnect so nothing is missed',
      'Perf: switching back to the tab (or the hourly session refresh) no longer refetches your profile and reloads the data of the page you are on; each page load also asks for your profile once instead of twice',
      'Perf: build cards (Explore, profiles, remixes, bookmarks, collections) download only the equipment they draw instead of the whole build, and the version history lists versions without downloading each full build — a version is loaded when you hover, open or restore it',
      'Perf: uploaded avatars are resized to 256px webp in the browser before upload (they display at most at 72px) and cached for a year; re-uploading in another format no longer leaves the old file behind',
      'Perf: link previews (Discord, WhatsApp...) of a build are no longer regenerated every time someone views, likes or rates it, only when the build itself changes',
      'Perf: new database indexes for Explore (also without a class filter), version history, ratings and deletions, and every access rule now checks who you are once per query instead of once per row; the Explore "Load more" button no longer recounts every matching build',
      'Perf: saving a build is now a single request (the database keeps the version history by itself), opening a build loads your like, bookmark, rating and comment likes in one request instead of four, and a public profile loads its numbers, membership and rank in one request instead of four',
      'Perf: views are counted once per visitor per hour also for visitors who are not signed in (refreshing the page no longer adds a view), and old view records are cleaned up automatically. Explore community stats are refreshed every 5 minutes instead of being recomputed on every visit',
      'Perf: shared build links fetch only what their preview needs and are cached at the edge for a minute',
      'Perf: the check for a new site version runs at most once a minute (switching tabs quickly fired one request each), never while the tab is hidden, and stops once an update is found',
      'Perf: item icons and the animated character can load straight from the Cloudflare cache (assets.dofusforge.com) instead of going through the site server for every file, so the first visit loads them faster',
      'Privacy policy: explains how views are counted without counting the same visitor twice (an irreversible hash of IP and browser, never the IP itself, deleted after an hour)',
    ],
  },
  {
    version: '0.3.122',
    date: '2026-10-22',
    notes: [
      'Perf: equipping an item, applying a rune, toggling a weapon elemental transform, or allocating a characteristic point could block the UI for 400–1000ms before the next frame painted — each one recomputes the whole build\'s stats and re-renders every panel synchronously. Those updates now run as a React transition so the click\'s own visual feedback paints immediately instead of waiting on that cascade',
    ],
  },
  {
    version: '0.3.121',
    date: '2026-10-21',
    notes: [
      'Fix: the date on a build card could get silently clipped (e.g. "30 sept 2026" showing as "30 sept 20") when a longer localized month name combined with wide stat counts overflowed the footer row — it now wraps instead of cutting content off',
    ],
  },
  {
    version: '0.3.120',
    date: '2026-10-21',
    notes: [
      'Fix: the elemental transform (Forgemagie) couldn\'t be applied to weapons whose neutral attack is a steal line instead of a plain damage line — e.g. Pandamonium Wand (Neutral Steal) and 37 other weapons showed "cannot transform" despite genuinely dealing neutral damage. Now recognizes both forms and keeps the result as a steal line when transforming a steal-based weapon',
    ],
  },
  {
    version: '0.3.119',
    date: '2026-10-21',
    notes: [
      'Fix: crawlable pages (home, About, How to Use, Explore, Privacy, Terms, the Cra class guide — all 4 languages) now ship with their real rendered content baked into the static HTML instead of an empty root shell, fixing an AdSense "low value content" rejection — real visitors still get the exact same interactive app',
    ],
  },
  {
    version: '0.3.118',
    date: '2026-10-20',
    notes: [
      'New: combat passives of Dofus, Prysmaradites and legendary items, with stacks, cases and turns',
      'Active passives count in spell and weapon damage and in the PvP arena',
      'New: % final damage, applied last in the damage formula',
      'Passive settings are saved with the build and shown on the build page',
      'Passive values come from the game data and update automatically with each game update',
      'Stats sheet: a With passives switch shows combat stats and what each passive adds',
      'Damage the targets suffer is its own multiplier after final damage, as in game',
      'Characteristics panel also shows passives (e.g. Dofusteuse +400 Strength) with the shared With passives switch',
      'Show stats: Gear or In combat, a selector above characteristics and stats',
    ],
  },
  {
    version: '0.3.117',
    date: '2026-10-20',
    notes: [
      'Fix: generic Damage from gear is no longer counted twice in spell and weapon damage',
    ],
  },
  {
    version: '0.3.116',
    date: '2026-10-20',
    notes: [
      'New: the build page shows the animated character of the build',
    ],
  },
  {
    version: '0.3.115',
    date: '2026-10-20',
    notes: [
      'Unlisted builds are link-only: the API can no longer list them',
      'Collections show unlisted builds you added from their link, only to you',
      'Moderators can restore hidden builds and comments; admins can feature builds',
      'A remix published later notifies the original author',
    ],
  },
  {
    version: '0.3.114',
    date: '2026-10-20',
    notes: [
      'Fix: spell and weapon damage follow the game formula, with % spell, weapon, ranged and melee damage as separate multipliers',
      'Fix: PvP arena resistances truncate like the game',
      'New: hover a spell or weapon damage value to see its full breakdown',
      'Fix: updating a published build works again',
      'Fix: rating a build works again',
      'Fix: version history no longer fills with copies from failed updates',
    ],
  },
  {
    version: '0.3.113',
    date: '2026-10-20',
    notes: [
      'Fix: Redo works from the header buttons, and undo no longer unlinks a build from its published version',
      'Fix: broken share links or stored builds no longer blank the page',
      'Fix: one copy of a set ring and one Prysmaradite at a time; re-picking an item keeps its forgemagie',
      'Fix: no stray unknown stats from spell-modifier lines; runes on empty slots and long emoji names handled',
      'Fix: female builds get the female portrait in share previews',
      'Fix: editing a build from another profile saves your own remix instead of failing to overwrite theirs',
      'Fix: password recovery links always open the new-password form',
      'Fix: Follow button shows the right state after a page refresh',
      'Fix: community pages no longer repeat or skip builds',
      'New: notifications arrive in real time',
      'Fix: follower, following and build counts on profiles update again',
      'Fix: database hardening for counters, likes, comments and views',
      'Fix: La Forjadora respects the character level and places exos without stealing rune slots',
      'Fix: La Forjadora caps, ley 0 minimums and level field behave as expected',
      'Fix: loading a La Forjadora result is a single undo step and never hangs',
      'Fix: best-element weapons count in the PvP arena; no NaN damage on weapons with AP-cost lines',
      'Fix: Equip all puts both set rings in different slots; catalog marks rings and Prysmaradite already worn',
      'Fix: catalog stat filter, no-cap max level, Escape and infinite scroll',
      'Fix: switching language during loading keeps the right language and spells',
      'Security: crafted share links can no longer inject special keys into build data',
    ],
  },
  {
    version: '0.3.112',
    date: '2026-10-19',
    notes: [
      'Fix: public collections no longer count private builds visitors cannot see; your private builds in them are marked "Only you see it"',
      'UI: the Update button in the header now matches the other header buttons',
      'Fix: closed a hole that let signed-in users send fake notifications',
      'Fix: builds hidden by moderators stay hidden, and moderators can still open them',
      'Fix: Remix and collections only for public builds; unlisted builds stay unlisted',
      'Fix: updating a build no longer risks erasing its tags',
      'Fix: no leftover data from the previous build when moving between build pages; faster filter changes in Explore show the right results',
      'Fix: Explore tag links no longer hang if tags fail to load; 1 build is no longer shown as 1 builds',
    ],
  },
  {
    version: '0.3.111',
    date: '2026-10-19',
    notes: [
      'UI: the Publish button reads Update when the build is already published',
    ],
  },
  {
    version: '0.3.110',
    date: '2026-10-19',
    notes: [
      'Feature: collections — group builds (yours or others\') into folders, public ones show on your profile',
      'Feature: report builds and comments from a form; moderators review the queue and hide or delete content',
      'Feature: notification bell — likes, comments, ratings, remixes, comment likes and new followers',
    ],
  },
  {
    version: '0.3.109',
    date: '2026-10-19',
    notes: [
      'Fix: the animated character now has the same hair, skin and clothes colors as in the game (they came out duller and darker)',
      'Fix: Snailmate, Snickermite, Bulbutting and Karmeleon colors match their icons',
      'Feature: Remix someone else\'s public build — your copy stays linked to the original and credits its author; builds show their remixes',
      'Feature: tag your builds (up to 5) and filter Explore by tag',
      'Feature: like comments on build pages',
      'Feature: version history for published builds — open or restore any of the last 20 versions',
    ],
  },
  {
    version: '0.3.108',
    date: '2026-10-19',
    notes: [
      'Feature: search box in the rune picker (Magesmithy) to find a stat by name instead of scrolling through all 51 — hides empty sections and shows a no-results message when nothing matches',
    ],
  },
  {
    version: '0.3.107',
    date: '2026-10-19',
    notes: [
      'Feature: 53 more pets walk beside the animated character (120 of 122), each with its real model and colors',
      'Feature: the Tortikoli petsmount can now be ridden',
      'Fix: pets with only an idle pose no longer disappear when the character walks or runs',
    ],
  },
  {
    version: '0.3.106',
    date: '2026-10-19',
    notes: [
      'Fix: if an open tab requests a JavaScript chunk removed by a newer deploy, the app reloads once instead of staying blank; missing assets now return 404 rather than the SPA HTML fallback',
    ],
  },
  {
    version: '0.3.105',
    date: '2026-10-19',
    notes: [
      'Fix: internal home links, language redirects and shared builder URLs now use canonical no-trailing-slash paths, avoiding Cloudflare redirect round-trips',
    ],
  },
  {
    version: '0.3.104',
    date: '2026-10-19',
    notes: [
      'Fix: a failed load of the sign-in / cloud library no longer leaves the account button or any page stuck loading; the next request retries it',
      'Perf: the Sets catalog opens and filters much faster (loads sets as you scroll)',
      'Perf: fewer needless re-renders in build cards, the rune window, Compare and The Forger',
      'Accessibility: closing a dialog returns focus where you were; the active menu item is announced as current',
      'Build: no public source maps in production; class icons served as WebP',
    ],
  },
  {
    version: '0.3.103',
    date: '2026-10-19',
    notes: [
      'Perf: pages now canonicalize to no-trailing-slash URLs (/explore instead of /explore/) across SEO tags, the sitemap, and Cloudflare\'s static asset serving — the previous convention forced a 307 redirect round-trip on any visit arriving via a bare URL (the common case), measured live at 86ms P75 in Cloudflare\'s Web Vitals',
    ],
  },
  {
    version: '0.3.102',
    date: '2026-10-19',
    notes: [
      'Fix: Srams, Xelors and Eliotropes riding a mount no longer hide their face under an oversized hood or hat',
      'Fix: the Snailmate pet shows its real colors',
    ],
  },
  {
    version: '0.3.101',
    date: '2026-10-19',
    notes: [
      'Performance: a reusable Grafana k6 baseline now covers smoke and browser checks for the real public routes, with configurable workload budgets',
      'CI: a dedicated PR performance workflow builds the app, serves a preview, runs the k6 smoke suite, and fails on latency/error thresholds',
      'Documentation: the repository now includes a performance-testing guide describing architecture, risks, and capacity-discovery procedures',
    ],
  },
  {
    version: '0.3.100',
    date: '2026-10-18',
    notes: [
      'Customization: the custom-rank catalog now offers 140 icons and 76 badge finishes in the admin editor, with all finishes rendered on public profile badges',
      'Admin: the custom-rank route checks the session and admin role, and gives localized feedback before redirecting unauthorized visitors',
      'Database: ordered migrations expand the icon and badge-finish catalogs; the canonical schema and database guide are updated',
    ],
  },
  {
    version: '0.3.99',
    date: '2026-10-18',
    notes: [
      'Customization: custom ranks support any hex color, 54 icons, 24 badge finishes, and an unlimited saved-build quota',
      'UI: the rank editor now separates identity, appearance, preview, benefits and visibility in a responsive layout with clear spacing and persistent save actions',
      'Database: the custom-rank extensions are consolidated into one migration after the original custom-ranks migration',
    ],
  },
  {
    version: '0.3.98',
    date: '2026-10-18',
    notes: [
      'UX: equipped Dofus are marked in the catalog with a check and their slot number; selecting one again no longer moves it from its current slot',
      'Admin: a centralized admin workspace brings tools together under one Admin entry, with Custom Ranks as its first section',
    ],
  },
  {
    version: '0.3.97',
    date: '2026-10-18',
    notes: [
      'Feature: Dofus Forge can now be installed as a standalone app on supported desktop and mobile browsers',
      'UI: crisp, full-bleed app icons for desktop, Android and iPhone, with no white or transparent corners',
      'Compatibility: the web app manifest uses relative paths for both the custom domain and GitHub Pages',
      'The installed app still needs an internet connection; no offline cache is enabled',
    ],
  },
  {
    version: '0.3.96',
    date: '2026-10-18',
    notes: [
      'Feature: private custom-rank studio for admins — create and archive ranks, preview safe badge icons/colors/styles, assign by username with optional dates and private notes, and retain revocation history',
      'Feature: active public custom ranks appear beside membership badges on profiles; custom ranks stay separate from account roles and membership plans',
      'Feature: admins can set a saved-build quota for each custom rank; the database enforces it and keeps the higher limit from the rank or membership',
      'UI: public profiles show a person’s bio under their name when they have one',
      'Security: admin-only row policies and server-checked assignment RPCs protect rank management; the public profile lookup returns badge fields only',
      'Database: apply supabase/migrations/20261018_custom_ranks.sql once before using the rank studio',
    ],
  },
  {
    version: '0.3.95',
    date: '2026-10-18',
    notes: [
      'UI: the footer now carries a Colombian signature with the flag, a 100% Colombian label, coffee and mountain icons, and a multicolored macaw; hovering the flag reveals a Colombian pride message',
    ],
  },
  {
    version: '0.3.94',
    date: '2026-10-18',
    notes: [
      'Fix: item icons are now mirrored into Dofus Forge\'s own storage instead of hotlinking DofusDude\'s live CDN — a future outage there (like the one that broke every equipped-item image on the site) no longer takes the catalog down with it',
      'Change: any item not yet mirrored still falls back to the live CDN automatically, and an hourly job keeps the mirror in sync with new items as the game updates',
      'Feature: public profiles now show a tier badge (Aprendiz/Artesano/Forjador/Maestro) for the upcoming supporter membership — first database groundwork only, no checkout exists yet so nobody has a paid tier today',
    ],
  },
  {
    version: '0.3.93',
    date: '2026-10-18',
    notes: [
      'Change: the animated 3D character is enabled by default; a saved 2D or 3D preference is still respected',
      'Feature: new releases can be announced automatically on X, with the first changelog note and a link to Dofus Forge',
      'Change: the footer now links to the Dofus Forge X account',
    ],
  },
  {
    version: '0.3.92',
    date: '2026-10-16',
    notes: [
      'Feature: equip a dragoturkey, seemyool, rhineetle or petsmount and the animated character rides it — walking, running and turning along',
      'Change: pets walk at the spot the game reserves for them, and the view zooms to fit a pet or a mount',
      'Fix: pets and mounts are drawn at their real size next to each class',
    ],
  },
  {
    version: '0.3.91',
    date: '2026-10-16',
    notes: [
      'Feature: the animated character shows your equipped pet beside it, walking, running and turning along (67 pets for now; the rest and petsmounts are coming)',
    ],
  },
  {
    version: '0.3.90',
    date: '2026-10-16',
    notes: [
      'Fix: The Forger can now be asked for Trap Damage, Trap Power, Reflected Damage, Pushback Resistance, % Melee / Ranged Resistance and MP Steal; Pushback Damage is easy to find',
      'UI: order form regrouped — Summons and Critical in Essentials, one Damage group and one Resistances group with clear sub-sections',
    ],
  },
  {
    version: '0.3.89',
    date: '2026-10-16',
    notes: [
      'Feature: animated character — Settings → Character switches the builder portrait between 2D and an animated character of your class and gender',
      'Feature: rotate the character through 8 facings and switch between standing, walking and running',
      'Feature: on mobile the animated character shows above the equipment slots',
    ],
  },
  {
    version: '0.3.88',
    date: '2026-10-15',
    notes: [
      'Change: the second magesmithy tab is now Transcendence and only offers transcendence runes; AP / MP / Range are back in the normal Runes grid',
    ],
  },
  {
    version: '0.3.87',
    date: '2026-10-15',
    notes: [
      'Feature: magesmithy now has a Runes tab and an Exotic tab — each item takes one exotic: an exo +1 AP / MP / Range or a transcendence rune, combined freely with normal runes',
      'Feature: transcendence runes apply the highest rank the item takes; ranks that do not fit are shown disabled with the reason',
      'UI: exotics show in gold in tooltips, slot badges and the active runes list',
      'UI: transcendence runes now use their own official rune art',
    ],
  },
  {
    version: '0.3.86',
    date: '2026-10-15',
    notes: [
      'Fix: Explore now counts every use of The Forger (each time the forge is lit), not only finished forges, and shows pieces forged separately',
      'Change: The Forger starts fully scrolled and with up to 3 exos by default',
    ],
  },
  {
    version: '0.3.85',
    date: '2026-10-15',
    notes: [
      'Fix: the new DMG tooltip broke the DMG column\'s alignment — fixed',
      'Fix: AP/MP/Range no longer disappear or go unflagged when a penalty pushes them negative — shown in red whenever non-zero',
    ],
  },
  {
    version: '0.3.84',
    date: '2026-10-15',
    notes: [
      'Feature: hovering the DMG number in Elements now shows a tooltip breaking down the element\'s own value vs. the flat "Damage" bonus shared across all elements',
    ],
  },
  {
    version: '0.3.83',
    date: '2026-10-15',
    notes: [
      'Feature: Explore now shows how many pieces have been forged with The Forger',
    ],
  },
  {
    version: '0.3.82',
    date: '2026-10-14',
    notes: [
      'Fix: the default forge now finds the best piece every time in validation — each thread keeps 24 islands and Standard / Quick use at least 4 threads (8/8 with runes in about 6 s, 8/8 without in about 2 s)',
      'Fix: The Forger now reaches the best piece far more reliably on demanding orders — on a real 11-minimum order with runes it finds the best build 15 of 16 times within 40 s (was 5–7 of 8)',
      'Performance: piece evaluation is about 3× faster',
      'Improvement: the forge systematically polishes hundreds of set combinations and tries every top set on the best piece',
      'Fix: Standard no longer tempers itself after only 30 s; minimum times are 15 s / 45 s / 2 min',
    ],
  },
  {
    version: '0.3.81',
    date: '2026-10-14',
    notes: [
      'Fix: The Forger now tempers itself once the piece stops improving noticeably — with transcendence runes it used to run to its 3-minute limit chasing +1/+2 rune swaps (same order: 180 s → ~34 s)',
      'Feature: order surplus — each piece shows how far it goes past every minimum and what that surplus is worth in purity',
      'Feature: the Eternal forge tells you when the piece looks finished',
      'UI: the header no longer wraps on narrower desktop screens',
    ],
  },
  {
    version: '0.3.80',
    date: '2026-10-14',
    notes: [
      'Fix: The Forger no longer settles into a decent build on demanding orders — Workers stop pulling each other into the first good result, stalled islands restart sooner, and on a real order the best build is now found 8/8 times with 8 threads (was 3/8)',
      'Fix: Quick / Standard / Master now forge for a minimum time (15 s / 60 s / 2½ min) before tempering on their own',
      'Improvement: smarter set handling (ranking by real gain per slot, starting "alloys" of 2–4 top sets), pruning of items beaten on every stat, and targeted repairs when a minimum is a few points short',
      'Feature: a Prysmaradite always goes in the first Dofus slot',
      'i18n: the tool name and the per-point value word are now consistent in every language',
      'UI: "New" badge on The Forger button; Explore and My Builds moved to the left, next to the version',
    ],
  },
  {
    version: '0.3.79',
    date: '2026-10-14',
    notes: [
      'Feature: exact purity values are back — minimum (≥), purity ⚖ (exact value per point) and soft or strict cap (≤) per stat; ◆ shortcuts fill the purity, and a warning shows when a minimum has purity 0',
      'Feature: the Smith\'s scale shows what each stat is worth next to the others ("1 AP ≈ 500 HP")',
      'Feature: Eternal forge that never goes out on its own, and a bellows button to stoke a stalled forge without losing the best piece',
      'Feature: Reforge starts from the current pieces, so the result never gets worse',
      'Improvement: far more consistent results — no cooling while minimums are missing, polishing during the whole run and a deeper final tempering (spread between runs on the hardest test: 26% → 1.4%)',
      'UI: animated forge (hammer, ember, sparks), smith\'s log with live events, hammer-strike counter, masterpiece ribbon with shine and staggered reveal',
    ],
  },
  {
    version: '0.3.78',
    date: '2026-10-14',
    notes: [
      'Feature: The Forger adds official transcendence runes (Tra / Pa / Ra) to the items it picks, one per forgeable item, sized by the line the item already has; loading a piece applies them',
      'Feature: characteristic points now also cover the chosen items\' own equip conditions (e.g. "Agility > 300")',
      'Feature: new forging flow — place an order (minimum, importance ◆ 1–5, soft or strict cap), pick Quick / Standard / Master, light the forge; it cools and tempers the result on its own, with a live checklist of minimums',
      'Improvement: wider and deeper search with ring migration between Workers and a final tempering pass over the best pieces',
      'Fix: alternatives that only differed in filler items are no longer listed separately',
      'Validated on the real catalog: 12 of 12 test runs meet every minimum, including the 11-requirement case',
    ],
  },
  {
    version: '0.3.77',
    date: '2026-10-14',
    notes: [
      'Architecture: The Forger runs on a new island-model engine that keeps its state between steps; several Workers (threads 1–8) search in parallel and share their best build',
      'Feature: conditions are now Goal / Weight / Max per stat — negative score while any goal is missing, weighted surplus once all are met; soft or absolute max; Power counts toward characteristic goals',
      'Feature: The Forger distributes characteristic points for every build and adds exo AP/MP/Range runes only where they close a goal; loading a build applies both',
      'Feature: real Start / Pause / Resume / Restart with a generation counter, score delta, score sparkline and the top 10 builds as alternatives; configurable threads and generation limit',
      'Feature: ban items from a result card; the ban list is editable under Advanced',
      'Fix: stopping the search early now really interrupts it (the old engine could not read the stop message until it had finished)',
      'Fix: item conditions on multi-word stats such as "% Critical" were always read as 0',
      'Real-catalog benchmark: the 11-requirement case reaches 10 of 11 in under a second (previous engine: 8 of 11 in 70–90 s)',
    ],
  },
  {
    version: '0.3.76',
    date: '2026-10-14',
    notes: [
      'Fix: flat Damage now amplifies whichever elemental damage stat is prioritized, same as Power already did',
      'Architecture: the optimizer now runs exclusively on the Rust/WASM engine, no more silent TypeScript fallback',
      'Architecture: replaced the bounded-exhaustive search with a genetic/memetic search engine (an evolving population of builds, refined each generation by the existing hill-climbing) — fixes very similar results across different priority weights, confirmed on the real catalog: builds now differ on 16-17 of 17 slots and strongly maximize whichever stat is weighted',
      'Fix: the search\'s scoring now rewards fully meeting a requirement, not just averaging how close each one is — closed a real gap against the previous engine on the hardest tested case (8 of 11 vs 11 requirements, matching the old engine) and improved every other benchmark',
      'Fix: "Exo AP/MP/Range" now actually credits the assumed forged bonus (a flat +1, only when a ring is equipped) instead of only raising the required minimum — closer to what the feature already described',
      'Feature: the optimizer shows live progress during the search (requirements met, a live preview of the best build found) and a "Use this result now" button to stop early instead of waiting for the full time budget',
      'Footer now includes a short disclaimer: Dofus Forge is not affiliated with Ankama Games',
    ],
  },
  {
    version: '0.3.75',
    date: '2026-10-13',
    notes: [
      'Fix: loading a recommended build now applies its scrolled state and clears stale forged runes on changed slots',
      "Fix: targeting HP alone now invests characteristic points in Vitality too, not just items",
      'Fix: targeting two different hard-minimum characteristics at once (e.g. Strength and Vitality together) could leave both unmet — the point allocator now reserves what each one needs first, before spending the rest as before',
      'Feature: the search is meaningfully deeper by default, now finding fully-satisfying combinations for tight multi-requirement requests; very demanding ones can take a few minutes',
      'Feature: redesigned loading screen with rotating status messages and an elapsed-time counter',
    ],
  },
  {
    version: '0.3.74',
    date: '2026-10-13',
    notes: [
      'Fix: the Rust/WASM engine could return an illegal build (a Trophy conflicting with an active set bonus) as its best result — fixed with a dedicated repair phase, mirrored in the TypeScript fallback',
      'Feature: the Rust engine now also searches exhaustive combinations of 4 different sets at once, not just up to 3',
      'Fix: the result card only showed up to 6 stats, silently hiding required stats past the 6th — now all required stats always show',
      'Feature: the result card shows a badge on items that carry forged runes from a locked slot',
    ],
  },
  {
    version: '0.3.73',
    date: '2026-10-13',
    notes: [
      'Feature: new Privacy Policy and Terms of Service pages, in all 4 languages',
      'Added ads.txt, Report link on comments, and footer contact/legal links — AdSense policy compliance fixes',
    ],
  },
  {
    version: '0.3.72',
    date: '2026-10-12',
    notes: [
      'Feature: Explore now shows a community stats bar — registered forgers, public builds, total builds created, total views, builds created this week, and total likes given',
      'Also shows catalog size (total items & sets catalogued), read directly from already-loaded game data',
    ],
  },
  {
    version: '0.3.71',
    date: '2026-10-10',
    notes: [
      'Feature: the Rust/WASM optimizer engine is now live — the Forge tries it first, falling back to the TypeScript engine automatically if WASM fails for any reason. Works in every locale. Also searches exhaustive triples of sets, finding legal builds the old engine could not reach',
      'No build-pipeline changes: the compiled WASM ships as a static asset, same as the existing game data JSON',
    ],
  },
  {
    version: '0.3.70',
    date: '2026-10-10',
    notes: [
      'Feature: the optimizer now also decides characteristic point allocation, not just equipment — previously a fresh build with zero points got evaluated with zero points spent anywhere. Uses a provably optimal greedy algorithm against each characteristic\'s real cost curve; leaves existing points untouched if none are prioritized',
      'Confirmed via real-catalog diffing that the 5 returned results are genuinely different builds (4-12 slots differing between most pairs), even for very demanding requests',
    ],
  },
  {
    version: '0.3.69',
    date: '2026-10-10',
    notes: [
      'Fix (major): a GM test item (+300 to every characteristic) leaked through the "non-obtainable" filter for every non-English player, because the filter matched English marker text and the translated item name drops that marker entirely in Spanish/French/Portuguese. Now matched by ankama_id (locale-proof) — two more items with the same leak are caught too',
      "Fix: forged rune (forgemagie) bonuses on kept/locked gear were never included in the optimizer's calculations — now included for locked slots",
      'Fix: Power (Potencia) now rides along with whichever elemental damage stat has the highest priority, instead of only counting when "Power" itself was explicitly weighted',
      'Change: removed the "I have a Dofus subscription" checkbox — subscription-gated items are no longer excluded at all',
      'Feature: the optimizer now shows a summary of the build it\'s calculating from (level, allocated points, scrolled characteristics)',
    ],
  },
  {
    version: '0.3.68',
    date: '2026-10-10',
    notes: [
      'Fix: the optimizer could look stuck on the same picks regardless of target — hard constraints (including Exo AP/MP/Range) only gave an all-or-nothing ranking bonus with no gradient toward feasibility. Replaced with a continuous satisfaction measure so the search can actually climb toward requirements instead of only falling off a cliff',
      'Fix: equip conditions beyond simple stat checks were ignored — character-level gates, subscription-only items (now excluded by default, opt-in checkbox added), and Trophy "no active set bonus" conditions are now all validated',
      'Feature: "Assume fully scrolled" checkbox for the optimizer',
      'Fix: clearing a stat\'s minimum now also resets its priority weight instead of leaving the card active with no visible reason',
    ],
  },
  {
    version: '0.3.67',
    date: '2026-10-10',
    notes: [
      'Fix: the optimizer never validated items\' own equip conditions (e.g. "Strength > 100") — it could recommend gear the character doesn\'t actually qualify to wear. Now treated as a hard constraint, same as an unmet stat minimum',
      'Feature: the Forge now requires a class first — opening it with none selected shows a locked gate with the class picker embedded, auto-advancing once chosen',
      'Change: the Exo AP/MP/Range checkboxes moved into their own labeled "Forgemagic" section, with a hint pointing to the Combat stat group for Summons and similar stats',
    ],
  },
  {
    version: '0.3.66',
    date: '2026-10-10',
    notes: [
      'Fix: the optimizer could silently cap results below what\'s achievable — its polish phase was skipped entirely whenever set search ran long, now it always runs',
    ],
  },
  {
    version: '0.3.65',
    date: '2026-10-09',
    notes: [
      'Rewrite: the build optimizer now exhaustively tries every set and every pair of sets (not a sample), then polishes the best candidates against the real stat engine — the old search could never "see" set bonuses while deciding which items to keep',
      'Fix: a few Game Master/QA-only items with absurd stats could be equipped by the optimizer — the obtainable-item filter only matched a French marker, not the English one actually in the data',
      'Fix: the "Exo AP/MP/Range" checkboxes did nothing — now apply a real 12/6/6 hard floor',
      'Feature: stats can be prioritized (0-5) independently of any hard minimum, instead of every active stat forcing an all-or-nothing requirement',
      'Feature: 5 results instead of 3, picked to be genuinely different builds',
    ],
  },
  {
    version: '0.3.64',
    date: '2026-10-09',
    notes: [
      'Change: account menu no longer repeats your name — just Edit Profile and Sign Out',
      'Feature: Account page username links to your public profile, shows member-since date, builds/followers/following are clickable',
    ],
  },
  {
    version: '0.3.63',
    date: '2026-10-09',
    notes: [
      'Feature: forgot-password flow — reset link by email, then set a new password',
      'Feature: change password from the new Account page',
      'Feature: show/hide toggle on every password field',
      'Change: "Edit Profile" is now its own page (/account) instead of a popup',
      'Security: avatar preview on the Account page now sanitized where it enters state, not just at render',
    ],
  },
  {
    version: '0.3.62',
    date: '2026-10-09',
    notes: [
      'Fix: the Level input couldn\'t be cleared to type a new number — same fix as the earlier rune-value inputs, buffers locally while focused and commits on blur',
      'Fix: equipping a set from the Sets catalog (card click or "Equip All" in the detail view) left the catalog open instead of returning to the planner',
    ],
  },
  {
    version: '0.3.61',
    date: '2026-10-08',
    notes: [
      'Fix: a build\'s shared image could stay stale after an edit since Discord/WhatsApp cache previews by image URL — now versioned with ?v=<updated_at> so it changes automatically',
    ],
  },
  {
    version: '0.3.60',
    date: '2026-10-08',
    notes: [
      'Fix: build-share image showed wrong stats for builds viewed in a non-English locale — localized item data was fed into the stat engine, which only recognizes English stat names; now always computes from English data like the planner does',
    ],
  },
  {
    version: '0.3.59',
    date: '2026-10-08',
    notes: [
      'Fix: build-share image ignored Magesmithy rune bonuses — now included in AP/MP/HP/Range and characteristics',
      'Fix: build-share image showed stale/wrong icons for 6 characteristics — regenerated from the real app icons',
      'Fix: build-share image cut off the equipment list past 11 items — now shows all equipped slots in 2 columns',
      'Fix: the Discord release-notes CI step crashed on its first run because the changelog body\'s backticks got interpreted as shell command substitution — now passed through a file, never shell-interpolated',
    ],
  },
  {
    version: '0.3.58',
    date: '2026-10-08',
    notes: [
      'Fix: GitHub Releases now post a real Discord embed (version + changelog) instead of Discord\'s bare one-line webhook message',
      'Fix: social-share image (og-preview) showed the old wembie.github.io URL and stale item/set counts — now shows dofusforge.com and real counts (4,095 items · 940 sets)',
      'Perf: social-share image converted from 489KB PNG to ~64KB JPEG, same quality',
      'Security: removed a debug fallback that could leak a private build\'s name in the OG-image route',
      'Security: error responses no longer expose raw stack traces',
      'Security: added X-Content-Type-Options, X-Frame-Options, and Referrer-Policy headers',
      'Change: updated the Discord invite link in the footer',
    ],
  },
  {
    version: '0.3.57',
    date: '2026-10-08',
    notes: [
      'Change: added a Discord link to the site footer, on its own line below the credits row',
    ],
  },
  {
    version: '0.3.56',
    date: '2026-10-08',
    notes: [
      "Fix: Compare panel's Build B field now also accepts a build's short link/id, not just the long encoded one",
      'Feature: Compare panel can load Build B from your real saved builds, not just an old local-only list',
    ],
  },
  {
    version: '0.3.55',
    date: '2026-10-08',
    notes: [
      'Feature: added Cloudflare Turnstile captcha to sign-up and sign-in to block bots',
    ],
  },
  {
    version: '0.3.54',
    date: '2026-10-07',
    notes: [
      'Change: build detail page now shows its creation date',
      'Change: comments now show date + time instead of nothing',
    ],
  },
  {
    version: '0.3.53',
    date: '2026-10-07',
    notes: [
      'Change: build cards in Explore and My Builds now show the creation date',
    ],
  },
  {
    version: '0.3.52',
    date: '2026-10-07',
    notes: [
      'Fix: "Equip All" from the item catalog left the catalog open behind the closed set modal',
      'Fix: set bonus tiers no longer all show "Active" at once — only the highest reached tier is',
    ],
  },
  {
    version: '0.3.51',
    date: '2026-10-07',
    notes: [
      'Change: "Equip All" in the set detail modal now closes it and returns to the planner',
      'Change: moved the "Equip All" button next to the Items section',
      'Design review by Living-Legend',
    ],
  },
  {
    version: '0.3.50',
    date: '2026-10-07',
    notes: [
      'Design: removed the default gold top-border accent from panel cards across the app',
      'Fix: Normal/Crítico damage columns in the spell panel no longer have a big gap between them',
      'Design review by Mila',
    ],
  },
  {
    version: '0.3.49',
    date: '2026-10-07',
    notes: [
      "Fix: rune value input couldn't be cleared to type a new number — Add is now disabled while empty/0",
      'Change: "% Critical" moved to the Primary section in the rune panel',
    ],
  },
  {
    version: '0.3.48',
    date: '2026-10-07',
    notes: [
      "Fix: loading a build into the planner could show the placeholder instead of its real name",
      'Fix: loading a build and refreshing before re-publishing could silently create a duplicate instead of updating it',
    ],
  },
  {
    version: '0.3.47',
    date: '2026-10-07',
    notes: [
      'Feature: shared build links now show a real preview image (name, class, equipped items, stats) when posted on Discord/WhatsApp/X/Facebook',
      'Fix: shared build page title now includes the build\'s own name when set',
      "Fix: the build name typed in the Publish modal wasn't synced back to the planner header after publishing/updating",
    ],
  },
  {
    version: '0.3.46',
    date: '2026-10-06',
    notes: [
      'Fix: some items showed raw unresolved text markup in their special ability description instead of a clean name',
    ],
  },
  {
    version: '0.3.45',
    date: '2026-10-06',
    notes: [
      'Fix: the equipment catalog is finally updated to Dofus 3.7.1.0 with correct stats - the game data provider fixed the outage on their end',
    ],
  },
  {
    version: '0.3.44',
    date: '2026-10-06',
    notes: [
      'Fix: items showed no stats at all - a bug on the game data provider\'s side with the 3.7 rollout. Rolled the equipment catalog back to the last working version while we wait for it to be fixed upstream',
    ],
  },
  {
    version: '0.3.43',
    date: '2026-10-06',
    notes: [
      'Chore: game data refreshed to Dofus 3.7.1.0 - equipment and sets catalog updated',
      'Fix: trap and glyph spells (Sram, Sadida, Feca...) were showing no damage numbers after the 3.7 update - fixed',
    ],
  },
  {
    version: '0.3.42',
    date: '2026-10-05',
    notes: [
      'Fix: your username is now always the primary name shown - on your profile page and account menu too, not just builds and comments',
      'Chore: game data refreshed to the latest Dofus version (3.6.12.16)',
    ],
  },
  {
    version: '0.3.41',
    date: '2026-10-05',
    notes: [
      'Fix: the account menu now always shows your username too, even when you have a display name set',
    ],
  },
  {
    version: '0.3.40',
    date: '2026-10-05',
    notes: [
      'Fix: builds and comments now always show your username as the author, never your optional display name',
      'Polish: the profile "display name" field was renamed to "Name (optional)" with a clearer explanation of where it shows up',
    ],
  },
  {
    version: '0.3.39',
    date: '2026-10-03',
    notes: [
      'Feat: new Settings option to move the characteristics sidebar to the left side of the planner (desktop)',
    ],
  },
  {
    version: '0.3.38',
    date: '2026-10-03',
    notes: [
      'Perf: the item picker no longer freezes on slower PCs - it now loads items gradually as you scroll instead of all at once',
      'Perf: equipping or tweaking a build now triggers fewer unnecessary re-renders across the page',
    ],
  },
  {
    version: '0.3.37',
    date: '2026-10-03',
    notes: [
      'Feat: a public total-builds counter now shows on the About page',
      'Feat: accounts are now limited to 50 builds each, enforced server-side',
      'Feat: publishing a build now defaults to public instead of private',
    ],
  },
  {
    version: '0.3.36',
    date: '2026-10-03',
    notes: [
      'Feat: the app now detects a newer deploy and shows a dismissible "update available" banner with a reload button',
      'Fix: the redirect page no longer leaves you stuck forever - a manual link appears if it does not navigate within 2.5s',
    ],
  },
  {
    version: '0.3.35',
    date: '2026-10-03',
    notes: [
      'Fix: translation files now cache-bust on app version - a new deploy no longer risks showing raw i18n keys from a stale cached copy',
    ],
  },
  {
    version: '0.3.34',
    date: '2026-10-03',
    notes: [
      'Fix: build detail page now correctly adds Power into Strength/Intelligence/Chance/Agility, same as the planner does - shown as a single total with the breakdown in a hover tooltip',
    ],
  },
  {
    version: '0.3.33',
    date: '2026-10-03',
    notes: [
      'Feat: build detail page now shows which characteristics were scrolled, like the planner already does',
    ],
  },
  {
    version: '0.3.32',
    date: '2026-10-03',
    notes: [
      'Feat: M52 - bookmark builds (save/unsave), with a new "Bookmarked" tab on My Builds',
    ],
  },
  {
    version: '0.3.31',
    date: '2026-10-02',
    notes: [
      'Feat: M51 - follow/unfollow users on their profile page',
      'Fix: Explore search now matches word prefixes ("Emp" finds "Empujes"), not just whole words',
    ],
  },
  {
    version: '0.3.30',
    date: '2026-10-02',
    notes: [
      'Feat: M50 - full-text search in Explore, using the existing indexed search_vector column, debounced 350ms',
    ],
  },
  {
    version: '0.3.29',
    date: '2026-10-02',
    notes: [
      'Fix: build card owner name no longer triggers the whole card\'s hover glow - has its own distinct hover style now',
      'Fix: comment author name now actually visibly reacts on hover (was blocked by a leftover inline style)',
    ],
  },
  {
    version: '0.3.28',
    date: '2026-10-02',
    notes: [
      'Feat: build card owner names (Explore, My Builds, profile page) are now clickable links to their profile too',
    ],
  },
  {
    version: '0.3.27',
    date: '2026-10-02',
    notes: [
      'Feat: new public profile page at /u/:username - public builds, likes received, comments posted, join date',
      'Feat: build owner and commenter names are now clickable links to their profile',
      'Perf: profile stats use a lightweight query instead of fetching full build rows just to count them',
    ],
  },
  {
    version: '0.3.26',
    date: '2026-10-02',
    notes: [
      'Fix: switching language from Settings no longer bounces you back to the planner - stays on the page you were on',
      'Polish: class spell guide cards now have labeled stats and more breathing room instead of cramped icon-only badges',
    ],
  },
  {
    version: '0.3.25',
    date: '2026-10-02',
    notes: [
      'Fix: About page\'s class list now shows the real per-language class name instead of always English',
      'Feat: new /classes/:id spell guide page (pilot: Cra only) - read-only spell data, no build needed',
      'Fix: invalid class page had the wrong "not found" message',
    ],
  },
  {
    version: '0.3.24',
    date: '2026-10-02',
    notes: [
      'Fix: homepage no longer has any marketing content below the planner - class list and FAQ moved into /about, joining the features grid that moved there last version',
    ],
  },
  {
    version: '0.3.23',
    date: '2026-10-02',
    notes: [
      'Fix: ShareBar\'s duplicate "My Builds" link removed - was showing twice next to BuilderPage\'s own nav',
      'Feat: added PNG favicon fallbacks and a WebSite/Organization logo schema for better branding in Google search results',
      'Polish: homepage content trimmed (features grid and how-it-works moved/removed, now live on /about and /how-to-use instead of duplicated on the planner)',
    ],
  },
  {
    version: '0.3.22',
    date: '2026-10-02',
    notes: [
      'Feat: new /about and /how-to-use pages in all 4 languages, with real content, their own SEO meta and a sitemap entry',
      'Feat: shared SiteFooter with Home/About/How to Use/Explore/My Builds links on every page',
      'Fix: SiteHeader brand mark was a duplicate <h1> on every page it\'s used on - now a <span>',
      'Fix: returning visitors with a saved language got bounced to the bare language root from any sub-route instead of their actual page',
      'Chore: removed the Ankama affiliation disclaimer/attribution',
    ],
  },
  {
    version: '0.3.21',
    date: '2026-10-02',
    notes: [
      'Fix: every page (Explore, My Builds, build detail) now sets its own title/description/canonical instead of inheriting the homepage\'s',
      'Fix: /explore and /my-builds now have real static pages on GitHub Pages (previously 404\'d on direct load/crawl, blocking indexing)',
      'Feat: added SEO content section on the homepage (what it does, features, classes, how it works, FAQ) in all 4 languages',
      'Feat: ?class=<id> deep link preselects a class on load - used by the new classes section, not just decorative text',
      'Fix: primary language in social preview metadata is now English, matching the actual homepage',
      'Chore: /explore added to sitemap.xml for all 4 languages',
      'Chore: expanded keywords/featureList (index.html) across all 4 languages',
      'Feat: /en is now reachable too, matching /es /fr /pt - / stays the canonical English URL, internal nav unchanged',
      'Chore: /en/* now gets real static pages on GitHub Pages, each self-canonicalizing back to the no-prefix URL',
    ],
  },
  {
    version: '0.3.20',
    date: '2026-10-02',
    notes: [
      'Fix: My Builds cards now open the build detail page on click, same as Explore - loading into the planner moved to its own "Edit" button',
    ],
  },
  {
    version: '0.3.19',
    date: '2026-10-01',
    notes: [
      'Feat: new Settings panel (gear icon) - language, theme, sound, magic cursor and particles all in one place',
      'Feat: magic cursor and particles can now be turned off individually, not just via reduced-motion',
      'Fix: sound, magic cursor and particles are now off by default - turn them on in Settings if you want them',
    ],
  },
  {
    version: '0.3.18',
    date: '2026-10-01',
    notes: [
      'Feat: equipped items that belong to a set now show a distinct gold/blue glow instead of the same look as any other item',
      'Feat: Dofus slots now have their own ambient glow when equipped ("Dofus Sanctum")',
      'Fix: stats now visibly flash when they change after equipping/unequipping gear',
      'Feat: the item picker opens as a bottom sheet on mobile instead of a floating panel',
      'Feat: command palette (Ctrl/Cmd+K) - search and run any major action without hunting through menus',
      'Feat: a small magic cursor glow now follows your mouse and reacts to buttons (desktop only, respects reduced-motion)',
      'Feat: subtle ambient gold particles drift in the background',
      'Feat: equipping gear and selecting a class now play a short sound - mute toggle in the header',
    ],
  },
  {
    version: '0.3.17',
    date: '2026-10-01',
    notes: [
      'Fix: comments/likes/ratings/bookmarks/follows from anyone other than a build\'s owner silently failed to update its counters — a comment from someone else would show up but comment_count stayed at 0, same for likes and average rating from non-owners',
      'Fix: on mobile/tablet, Explore/My Builds/Publish/Optimizer/Sets/Compare/Undo/Redo were hidden with no way to reach them — added a menu button for everything that disappears at each breakpoint',
      'Fix: header nav now highlights whichever page (Explore/My Builds) you\'re actually on',
      'Fix: My Builds\' visibility button now shows all 3 options (private/unlisted/public) instead of blindly cycling through them',
      'Fix: the delete button on My Builds cards is now visibly red, and all icon-only buttons have proper accessible labels',
      'Polish: build cards (Explore and My Builds) now use the same gold-bordered, glowing style as the rest of the app instead of a plain flat box, with the build name in bold gold',
      'Fix: your rating and the build\'s average rating are now shown together instead of split across the page',
      'Fix: posting a comment now shows "Posting..." instead of giving no feedback',
    ],
  },
  {
    version: '0.3.16',
    date: '2026-10-01',
    notes: [
      'Fix: header nav said just "Builds" — now says "My Builds" in every language',
      'Feat: each card in My Builds now has a comment icon that jumps straight to that build\'s detail page (ratings/comments/likes) — clicking the card itself still loads it into the planner like before',
      'Feat: My Builds and Explore cards now also show how many comments each build has, so you know at a glance if there\'s something new to check before opening it',
    ],
  },
  {
    version: '0.3.15',
    date: '2026-09-30',
    notes: [
      'Fix: Explore, My Builds and the build detail page each had their own bare "back to planner" header — now they share the same header as the builder (logo, Explore/My Builds nav, language switcher, theme toggle, account menu)',
    ],
  },
  {
    version: '0.3.14',
    date: '2026-09-30',
    notes: [
      'Feat: build detail page equipment now shows the real character layout (portrait in the middle, gear arranged around it, dofus row below) instead of a plain item list — same arrangement as the planner itself',
      'Feat: active sets now show on the build detail page (piece count, active tier bonuses), just like in the planner',
    ],
  },
  {
    version: '0.3.13',
    date: '2026-09-30',
    notes: [
      'Feat: build detail page — equipped items now show as full rows (image, name, level, stats) like the set-detail view, hovering one shows its complete tooltip including magesmithy runes and who crafted it',
      'Feat: build detail page now also shows the 6 base characteristics (Vitality, Wisdom, Strength, Intelligence, Chance, Agility), which were missing from the stats view',
    ],
  },
  {
    version: '0.3.12',
    date: '2026-09-30',
    notes: [
      'Polish: equipment icons on build cards/detail pages now match the real planner\'s look (gold glow, gradient, bigger) instead of flat cramped squares',
      'Feat: the build detail page now shows the full stat sheet (elemental damage/resistance table, crit, initiative, dodge/lock, magesmithy totals, everything) — the exact same panel as the real planner, not just a handful of numbers',
    ],
  },
  {
    version: '0.3.11',
    date: '2026-09-30',
    notes: [
      'Fix: publishing an already-published build created a duplicate instead of updating it (e.g. changing visibility). Re-publishing a build you loaded from My Builds, or your own build\'s page, now updates that same one instead',
    ],
  },
  {
    version: '0.3.10',
    date: '2026-09-30',
    notes: [
      'Fix: rating a build failed with a 500 error — an unaliased subquery in the database\'s "builds update" security policy accidentally matched every build instead of one, tripped by the rating system\'s own background update',
      'Feat: Explore cards and the build detail page now show the actual equipped items (icons) instead of just text — a build is its gear, not just a name and a level',
      'Feat: build detail page now shows real computed stats (HP/AP/MP/Range + the 6 characteristics) next to the equipment',
      'Feat: "My Builds" is now its own page (from the header) — bigger cards with item icons, click a visibility badge to cycle private/unlisted/public, copy link, delete',
    ],
  },
  {
    version: '0.3.9',
    date: '2026-09-30',
    notes: [
      '"My Builds" is now cloud-only — shows exactly the builds you own in the database (any visibility), no more separate local-only list. Sign in to see it',
    ],
  },
  {
    version: '0.3.8',
    date: '2026-09-30',
    notes: [
      'Feat: "My Builds" (ShareBar) now also shows your published cloud builds, with a badge for each one\'s visibility (private/unlisted/public) — click to load, trash icon to delete',
    ],
  },
  {
    version: '0.3.7',
    date: '2026-09-30',
    notes: [
      'Fix: Explore and build detail pages failed to load ("this build does not exist or is private") right after publishing — a Supabase query ambiguity (builds/build_comments link to profiles through more than one relationship), now fixed by naming the exact one to use',
    ],
  },
  {
    version: '0.3.6',
    date: '2026-09-30',
    notes: [
      'Feat: publish your build to the cloud — pick a name and visibility (private/unlisted/public) from the new "Publish" button',
      'Feat: Explore page — browse public builds by class, sorted by rating/likes/recent/views',
      'Feat: build detail page — like, rate (1-5 stars) and comment on public builds, or load one straight into your own planner',
    ],
  },
  {
    version: '0.3.5',
    date: '2026-09-30',
    notes: [
      'Fix: some accounts got "permission denied for table profiles" (and would have on every other table) — the database was missing basic Postgres GRANTs beneath the RLS policies, which is a separate, more fundamental permission layer that Supabase normally sets up automatically on a new project',
    ],
  },
  {
    version: '0.3.4',
    date: '2026-09-30',
    notes: [
      'Feat: full profile page (from the account menu) — edit your username, display name and bio in one place, plus your builds/followers/following counts',
      'Fix: a failed profile fetch (e.g. a missing profiles row) silently fell back to showing your raw email in the header with no way to diagnose it — now logs the real error to the console',
      'Fix: the profile page could open with blank fields even when you already had a username/display name/bio set, if it loaded before your profile data finished fetching',
    ],
  },
  {
    version: '0.3.3',
    date: '2026-09-30',
    notes: [
      'Feat: pick your own username at signup instead of getting an auto-generated one from your email — required field, checked for availability before creating the account',
    ],
  },
  {
    version: '0.3.2',
    date: '2026-09-30',
    notes: [
      'Fix: confirming a new account landed on the site but never logged you in automatically if you had a saved language preference — the redirect that bounces you to your language\'s URL was dropping the #access_token from the confirmation link',
      'Feat: change your username from the account menu (top-right) — display_name/username was already shown instead of your email everywhere, this lets you pick your own instead of the auto-generated one',
      'Polish: the account confirmation email is now in English (Supabase only allows one template, not one per language)',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-09-30',
    notes: [
      'Fix: account confirmation emails redirected to http://localhost:3000 (Supabase\'s default "Site URL") instead of the real site. Sign-up now explicitly passes emailRedirectTo pointing at the current origin',
      'Polish: redesigned the login/sign-up window — branded header with icon, mail/lock icons in the inputs, nicer success screen after signing up, and a note to check the spam folder if the confirmation email doesn\'t show up',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-09-30',
    notes: [
      'Feat: cloud accounts, powered by Supabase — the first step towards saved/shareable builds in the cloud (see docs/DATABASE.md for the full roadmap: profiles, likes, comments, follows, Explore...)',
      'Feat: M47 — sign up / sign in / sign out with email+password. New account button in the header (top-right, next to the language switcher)',
      'Chore: full Postgres schema designed and validated against the real app data model (19 tables, RLS, triggers) — see docs/DATABASE.md and the ready-to-run supabase/schema.sql',
    ],
  },
  {
    version: '0.2.138',
    date: '2026-09-17',
    notes: [
      'Fix (data): "Cire Momore\'s Curse" set showed 3 unlabeled "+19/+23/+26 Max." bonuses per tier with no name and the wrong number. Confirmed a bug in the upstream dofusdude API itself: that effect type has no real name ("Max.") and its min/max fields are swapped — the "value" shown was actually the Ankama characteristic id (Range/MP/Summons), not the real number. Fixed at the source: now shows "Range Max.", "MP Max." and "Summons Max." with the correct value',
    ],
  },
  {
    version: '0.2.137',
    date: '2026-09-15',
    notes: [
      'Fix (data): trap/glyph spells (Sram, Cra) showed only a "Places a trap" badge with no damage numbers — the trap\'s real damage lives on a completely separate hidden spell, triggered when it activates, that the ETL never followed. Reverse-engineered the link (a dedicated effectId whose values are the hidden spell\'s id + grade) and merged its real damage/steal/poison/push/charge effects into the placement spell. 172 trap/glyph spell levels across all classes now show their actual damage instead of just the trap-placement icon',
    ],
  },
  {
    version: '0.2.136',
    date: '2026-09-15',
    notes: [
      'Fix (big one): 82 spells with a fixed (non-range) damage/steal/poison value stored max=0 in the data — calcEffects() fed that 0 straight into the damage formula instead of falling back to min, showing a broken range like "104–0" instead of just "104" (e.g. Reprisal, Reflex, Misfortune, Bravado, and many more, across every class). Same fix applies everywhere calcEffects() is used: base damage, crit damage, and charge levels',
    ],
  },
  {
    version: '0.2.135',
    date: '2026-09-15',
    notes: [
      'Fix: charge-based spells (e.g. "Ojo por Ojo") showed a LOWER critical hit at charge 1+ than the base uncharged crit — the charge-set crit calc was missing the +critDamage flat bonus that the base crit row already included. Empirically re-verified every charge-having spell/grade/level across all classes (75 total): after the fix, none regress — each charge level\'s normal and crit damage both scale up monotonically as expected',
    ],
  },
  {
    version: '0.2.134',
    date: '2026-09-11',
    notes: [
      'Polish: PvP arena attack picker now groups spells into "Spells", "Variants" and "Common" (same categories as the main spell list) instead of one flat row, and wraps to multiple lines instead of hiding extras behind a horizontal scrollbar — much more usable on narrow/mobile widths',
    ],
  },
  {
    version: '0.2.133',
    date: '2026-09-11',
    notes: [
      'Fix: header buttons (undo/redo, The Forger, Sets, Compare, version badge) showed at 640px wide while the 2-column desktop layout only kicked in at 1024px — between those widths the header looked fully desktop but Characteristics/Stats were hidden behind mobile tabs. Both now switch at the same width',
      'Feat: PvP simulator arena is now collapsed by default — click its header to reveal the resistance inputs and attack picker',
    ],
  },
  {
    version: '0.2.132',
    date: '2026-09-11',
    notes: [
      'Redesign: M40 PvP simulator is now its own dedicated arena instead of extra lines scattered on every spell/weapon row — pick one spell or the weapon attack (shown with its real icon), type the dummy\'s resistances, and click the attack to "fire" a random hit at a target with a punch animation and a floating damage number',
    ],
  },
  {
    version: '0.2.131',
    date: '2026-09-10',
    notes: [
      'Feat: M40 — PvP dummy simulator. New collapsible panel at the top of the Spells section lets you type a target\'s fixed + % resistance per element; when enabled, every spell damage line (and its Σ total) and every weapon damage/steal row (and its Total) shows an extra 🎯 line with the real damage after those resistances',
    ],
  },
  {
    version: '0.2.130',
    date: '2026-09-09',
    notes: [
      'Feat: item, set, and stat search boxes now ignore accents — searching "ambar" finds "Ámbar", in any language',
    ],
  },
  {
    version: '0.2.129',
    date: '2026-09-09',
    notes: [
      'Fix: several other places still showed the 🥚 egg emoji instead of the real Dofus icon — item catalog fallback thumbnail (item with no image), set detail modal thumbnails/slot badges, equip toasts, and the compare panel\'s slot column',
    ],
  },
  {
    version: '0.2.128',
    date: '2026-09-08',
    notes: [
      'Fix: weapon attack panel showed "NaN–NaN" as the total and an untranslated "elem_mp" row for weapons that remove MP on hit (e.g. Espada diablina) — that effect is not elemental damage and was wrongly fed into the damage-mastery formula; now shown as its own "Retira PM" row with the correct icon, excluded from the damage total',
      'Feat: "Attracts by N cell" spell buffs now show an icon (pull.png) instead of a plain triangle, across all 4 languages',
    ],
  },
  {
    version: '0.2.127',
    date: '2026-09-08',
    notes: [
      'Fix: spell buff icons missing for several stats due to accented-word regex gaps — "% Crítico" (es/pt), Portuguese "Inteligência"/"Sorte" (Intelligence/Chance), and "vida" (life-transfer buffs) now show their correct icon instead of falling back to a plain triangle',
      'Fix: "best-element steal/damage" spell buffs (all 4 languages) now show the same icon used for that stat everywhere else in the app',
    ],
  },
  {
    version: '0.2.126',
    date: '2026-09-08',
    notes: [
      'Fix: Dofus slot icon was a hand-drawn SVG egg shape — now uses the real Dofus icon image',
      'Fix: Erosion spell effect used the wrong placeholder icon (damage reflect) — now uses the correct erosion icon',
    ],
  },
  {
    version: '0.2.125',
    date: '2026-09-08',
    notes: [
      'Fix: opening a shared compare link (?c=...) loaded Build B and activated compare mode, but never scrolled to the panel — now scrolls into view automatically, same as clicking Compare manually',
    ],
  },
  {
    version: '0.2.124',
    date: '2026-09-08',
    notes: [
      'Fix: Compare mode "load build from URL" rejected every current-format link (…/es/?b=...) as invalid — the parser only understood the old #/?b=... hash format. Now handles both',
      'Fix: Compare mode\'s "share comparison" button still generated the old #/?b=... hash link — now builds the correct per-language path',
    ],
  },
  {
    version: '0.2.123',
    date: '2026-09-07',
    notes: [
      'Fix: generic "Damage" (all elements) bonus was computed but never added to each elemental damage total in the stats panel — now correctly sums into Earth/Fire/Water/Air/Neutral Damage',
    ],
  },
  {
    version: '0.2.122',
    date: '2026-09-07',
    notes: [
      'Fix: elemental weapon transform rounded damage UP instead of DOWN (e.g. 45-53 Neutral at 85% showed as 39-46 instead of the correct 38-45)',
    ],
  },
  {
    version: '0.2.121',
    date: '2026-09-07',
    notes: [
      'Feat: new Magesmithy section in the stats panel (below Combat) — shows the combined total of every rune stat across all equipped items, since one stat can be boosted by runes on several different items',
    ],
  },
  {
    version: '0.2.120',
    date: '2026-09-07',
    notes: [
      'Fix: clicking the "Dofus Forge" logo reset the build but left the old encoded ?b= URL stuck in the address bar — now clears the URL to the clean language path',
    ],
  },
  {
    version: '0.2.119',
    date: '2026-09-07',
    notes: [
      'Fix: class names now show the real Ankama-localized name per language (e.g. Huppermage -> Hipermago in Spanish, Sacrier -> Sacrieur in French, Rogue -> Tymador/Ladino in Spanish/Portuguese) instead of always English — extracted directly from official game data',
    ],
  },
  {
    version: '0.2.118',
    date: '2026-09-07',
    notes: [
      'Feat: name your build — editable field in the class card, carried in shared build URLs',
      'Fix: class element (e.g. "multi" for Huppermage) was shown untranslated — now uses elem_* i18n keys',
    ],
  },
  {
    version: '0.2.117',
    date: '2026-09-06',
    notes: [
      'Chore: added Range, Summons, and % Critical to the "Main Effects" section of the stat filter dropdown',
    ],
  },
  {
    version: '0.2.116',
    date: '2026-09-06',
    notes: [
      'Fix: item stat filter matched items with a negative value for the filtered stat (e.g. searching "Range" showed a hat with -1 Range) — now only matches real bonuses',
      'Fix: stat filter dropdown mixed damages, fixed resistances, and % resistances into one generic "secondary" bucket — now split into Damage, Damage %, Resistance, and Resistance % sections',
    ],
  },
  {
    version: '0.2.115',
    date: '2026-09-06',
    notes: [
      'Feat: Sets Catalog cards now equip the full set in one click — a new eye icon opens the detailed view (individual items, all tier bonuses) instead',
      'Feat: hovering an item thumbnail in the Sets Catalog shows the full item tooltip (effects, weapon attack, conditions, lore) — thumbnails also made bigger',
      'Refactor: extracted the item hover tooltip into a shared component used by both SetDetailModal and the Sets Catalog',
    ],
  },
  {
    version: '0.2.114',
    date: '2026-09-06',
    notes: [
      'Feat: new Sets Catalog — browse every set in the game, search by name, filter by level range and piece count, sort by level/name/pieces; each card shows item thumbnails, top-tier bonus icons, and your equip progress; click to open the full set detail',
    ],
  },
  {
    version: '0.2.113',
    date: '2026-09-06',
    notes: [
      'Fix: rune_picker i18n key was missing from all 4 locales — RuneModal showed the raw key name instead of translated text',
    ],
  },
  {
    version: '0.2.112',
    date: '2026-09-06',
    notes: [
      'Fix: "Equip All" on a set with multiple items of the same slot type (e.g. 2 rings) only undid the last item on a single Undo — each item was equipped as a separate history step. Now equips all items in one atomic update, so Undo reverts the whole action at once',
    ],
  },
  {
    version: '0.2.111',
    date: '2026-09-03',
    notes: [
      'Perf: main JS bundle 676KB -> 376KB (-44%) — removed motion/framer-motion (replaced sliding tab indicator and modal/toast animations with CSS transitions), removed cross-fetch polyfill (native fetch backend for i18next), lazy-loaded ItemCatalog/RuneModal/SetDetailModal/SpellsPanel/ComparePanel/ExportCard',
      'Perf: fixed render-blocking Google Fonts (CSS @import chain -> non-blocking preload+swap link), est. 380-1650ms saved on first paint',
      'Perf: split DOFUS_GAME_VERSION out of changelog.ts so the eager bundle no longer carries the full changelog text just for one constant',
      'Fix: accessibility — ink-faint color token now meets WCAG AA contrast (4.5:1) in both themes; added missing aria-label on characteristic point input',
      'Fix: ShareBar share-URL still built the old #/?b= hash link — same bug as brandHref, now uses the correct language path',
    ],
  },
  {
    version: '0.2.110',
    date: '2026-09-02',
    notes: [
      'Fix: clicking EN in the language switcher looped back to the previous language — RootRoute was reading the stored language preference, which i18next itself keeps overwriting, so it always bounced back',
    ],
  },
  {
    version: '0.2.109',
    date: '2026-09-02',
    notes: [
      'Feat: real multi-language URLs (/es/ /fr/ /pt/ + / for English) — each is a genuine static file with its own title, description, canonical and hreflang, indexable and rankable per language in search engines',
      'Feat: switched HashRouter to BrowserRouter; language switcher and build-sharing links now preserve the language path',
      'Fix: build-sharing URL sync no longer force-navigates to "/" on every stat change (was silently dropping the language path)',
      'Chore: legacy hash-based shared links (#/?b=...) still resolve correctly via a compatibility redirect',
    ],
  },
  {
    version: '0.2.108',
    date: '2026-09-02',
    notes: [
      'Chore: added Google Search Console verification file',
    ],
  },
  {
    version: '0.2.107',
    date: '2026-09-02',
    notes: [
      'Add: og-preview.png social share image — anvil & hammer forge emblem, 1200x630',
    ],
  },
  {
    version: '0.2.106',
    date: '2026-09-02',
    notes: [
      'SEO: full meta tag suite (description, keywords, canonical, Open Graph, Twitter Card, JSON-LD schema)',
      'SEO: added robots.txt and sitemap.xml for search engine indexing',
    ],
  },
  {
    version: '0.2.105',
    date: '2026-09-02',
    notes: [
      'Polish: removed "unofficial" label from footer, export card, and all locales',
      'Docs: rewrote README with full feature list and clean presentation',
    ],
  },
  {
    version: '0.2.104',
    date: '2026-09-02',
    notes: [
      'Fix: weapon steals (Steals MP id=233, MP-steal-on-attack id=238, Fire heals id=261) now correctly shown under "WEAPON ATTACK" instead of EFFECTS',
      'Fix: item tooltip and SetDetailModal tooltip now have max-height (82vh) + scroll — all effects visible even on tall items near viewport bottom',
    ],
  },
  {
    version: '0.2.103',
    date: '2026-09-02',
    notes: [
      'Redesign: RuneModal add-controls always visible (fixed panel above scroll)',
      'Add: "Clear all runes" button in RuneModal active runes header',
    ],
  },
  {
    version: '0.2.102',
    date: '2026-09-02',
    notes: [
      'Fix: Range badge shows ▲N overcap indicator when range > 6 (cap), same as AP/MP badges',
    ],
  },
  {
    version: '0.2.101',
    date: '2026-09-02',
    notes: [
      "Fix: Range (Alcance) badge in StatsPanel now shows '+' prefix — it's a pure item bonus, not a base stat total like AP/MP",
    ],
  },
  {
    version: '0.2.100',
    date: '2026-09-02',
    notes: [
      'Feat: item tooltips now show a CONDITIONS section with stat requirements (e.g. Strength > 249) — icon, color, operator, and value per condition',
      'Fix: stat values now display "+" prefix for positives — "+1 Range", "+1 MP", "+351–400 Vitality" etc. in both slot tooltip and set modal hover tooltip',
    ],
  },
  {
    version: '0.2.99',
    date: '2026-09-01',
    notes: [
      'Feat: ItemCatalog "Ver Set" now opens the full SetDetailModal — replaced old basic local set modal with the proper component (progress bar, equip-all, tier bonuses, hover item tooltips)',
    ],
  },
  {
    version: '0.2.98',
    date: '2026-09-01',
    notes: [
      'UX: set name in slot tooltip is now a clickable link — clicking "X\'s Set" in the item hover tooltip opens SetDetailModal; removed separate Eye button',
    ],
  },
  {
    version: '0.2.97',
    date: '2026-09-01',
    notes: [
      'Feat: hover tooltip in SetDetailModal — hovering any item row shows full item tooltip (name, level, ability, all stats, lore) via portal with fixed positioning to escape modal overflow clipping',
    ],
  },
  {
    version: '0.2.96',
    date: '2026-09-01',
    notes: [
      'UX: CharacteristicsPanel split into two visual groups — Vitality/Wisdom at top (unaffected by Power), then a Power divider, then elemental stats (Strength/Intelligence/Chance/Agility) showing base | +power | =effective when Power > 0',
    ],
  },
  {
    version: '0.2.95',
    date: '2026-09-01',
    notes: [
      'Feat: drag & drop between compatible slots — drag an equipped item to any slot of the same type (ring1↔ring2, dofus1–dofus6) to swap or move it; runes, forjamago name and weapon transform travel with the item',
    ],
  },
  {
    version: '0.2.94',
    date: '2026-08-31',
    notes: [
      'Fix: rune badge (mini rune icons on slot) repositioned to inside the slot top-right corner — was placed at a fixed pixel offset to the right of the slot, which misaligned or clipped in grid layouts where cells are wider than the button',
    ],
  },
  {
    version: '0.2.93',
    date: '2026-08-31',
    notes: [
      'Fix: equipping or unequipping an item clears its slot\'s runes, forjamago name and weapon transform — rune data no longer leaks from a previous item',
    ],
  },
  {
    version: '0.2.92',
    date: '2026-08-31',
    notes: [
      'UX: Resistance section split into "Resistance" (flat: elemental + Crit + Push) and "% Resistance" (% elemental + % Melee + % Ranged) — clear flat vs % visual separation',
    ],
  },
  {
    version: '0.2.91',
    date: '2026-08-31',
    notes: [
      'Fix: Summons moved to Primary section in RuneModal (was incorrectly in Secondary)',
      'UX: RuneModal wider (640px) with auto-fill grid — desktop shows ~8 runes per row, mobile keeps ~5 columns',
    ],
  },
  {
    version: '0.2.90',
    date: '2026-08-31',
    notes: [
      'Feat: 15 missing runes added — AP/MP Parry, % Spell/Weapon/Melee/Ranged Damage, % Melee/Ranged Resistance, Pushback Damage/Resistance, Trap Damage, Power (traps), Summons, Pod, reflected damage',
      'Feat: RuneModal picker reorganized into 4 labeled sections: Primary / Damage / Resistance / Secondary; 5-column grid per section',
      'Fix: % damage runes (Spell/Weapon/Melee/Ranged) and % Critical now use [1,2,3,4,5] quick-value presets',
    ],
  },
  {
    version: '0.2.89',
    date: '2026-08-31',
    notes: [
      'Feat: full mobile responsiveness — flat 5-column equipment grid without character center, compact dofus row, icon-only ShareBar on small screens',
      'Fix: unequip × and active rune button now always visible on touch devices (were hover-only)',
      'Fix: viewport minimum-scale=1 + overflow-x:hidden prevent browser zoom-out; iOS input auto-zoom suppressed',
      'UX: undo/redo/optimizer/compare hidden on mobile header to prevent overflow',
    ],
  },
  {
    version: '0.2.88',
    date: '2026-08-31',
    notes: [
      'Feat: "All" button in ScrollToggles — one click activates or deactivates all 6 characteristic scrolls at once',
      'Fix: allocation input no longer commits mid-type — value only applies on blur or Enter, preventing double-step jumps',
    ],
  },
  {
    version: '0.2.87',
    date: '2026-08-28',
    notes: [
      'Fix: weapon AP cost (effect_id=179) excluded from character stats — was incorrectly reducing player AP on weapons like Mekstagob Spade',
      'Fix: AP/MP overcap badge no longer shows MAX at cap — only ▲N when truly above cap',
    ],
  },
  {
    version: '0.2.86',
    date: '2026-08-28',
    notes: [
      'CharacteristicsPanel: allocation grid always visible — removed hover-to-reveal; +/- controls permanently shown',
    ],
  },
  {
    version: '0.2.85',
    date: '2026-08-28',
    notes: [
      'RuneModal: smart quick-value presets per rune type — % Resistance runes show [1,2,3,4,5]; AP/MP/Range show [1]; others keep [1,5,10,25,50,100]; switching rune type resets value to first preset',
    ],
  },
  {
    version: '0.2.84',
    date: '2026-08-28',
    notes: [
      'Fix: RES% and AP/MP overcap badges now correctly show excess — stats were being capped before display; raw pre-cap values now stored in StatBlock for accurate ▲N calculation',
      'Cleanup: removed unused *ResPercentRune fields from StatBlock (rune-only RES% tracking was never used in display)',
    ],
  },
  {
    version: '0.2.83',
    date: '2026-08-28',
    notes: [
      'StatsPanel: RES% overcap badge (▲N) is now hover-only — table stays clean; hover a gold value above 50% to see wasted excess',
    ],
  },
  {
    version: '0.2.82',
    date: '2026-08-28',
    notes: [
      'StatsPanel: RES% shows MAX badge at exactly the 50% cap — previously only changed color; ▲N still appears when above cap',
    ],
  },
  {
    version: '0.2.81',
    date: '2026-08-28',
    notes: [
      'StatsPanel: AP and MP badges show overcap indicator — gold ▲N pill when value exceeds in-game cap (AP≥12, MP≥6)',
    ],
  },
  {
    version: '0.2.80',
    date: '2026-08-27',
    notes: [
      'StatsPanel: RES% now shows overcap — value appears in gold with a ▲N badge when it exceeds the 50% cap, indicating how many resistance points don\'t apply in-game',
    ],
  },
  {
    version: '0.2.79',
    date: '2026-08-27',
    notes: [
      'StatsPanel: elemental table gains a ✦ % column — shows in blue the % resistance contributed only by magesmithy runes, separate from the item-based RES%',
      'RuneModal: adds elemental % Resistance runes (Neutral, Earth, Fire, Water, Air)',
    ],
  },
  {
    version: '0.2.78',
    date: '2026-08-18',
    notes: [
      'Optimizer repair: expanded candidate pool per constrained stat (top-60 by that stat, not just score rank) — finds items that satisfy constraints even if they rank low in overall score',
      'Repair now tries all violated constraints each pass, not just the worst — makes progress on secondary constraints when primary is stuck',
      'Increased repair passes (10→25) and builds-to-repair (12→20)',
    ],
  },
  {
    version: '0.2.77',
    date: '2026-08-18',
    notes: [
      'Optimizer config persists across sessions — stat minimums, exo, max level, and locked slots are saved to localStorage',
      'Reopening the optimizer restores the last search; groups with active stats auto-expand; Clear resets everything',
    ],
  },
  {
    version: '0.2.76',
    date: '2026-08-18',
    notes: [
      'Optimizer: items with "(MJ)" in name are excluded — GM/test items no longer appear in results',
    ],
  },
  {
    version: '0.2.75',
    date: '2026-08-18',
    notes: [
      'Optimizer: hover tooltip on all stat cards explains what each stat does (53 stats, 4 locales)',
      'Clarifies confusing stats: PV vs Vitalidad, DMG Mejor Elem (virtual), Potencia (%), etc.',
    ],
  },
  {
    version: '0.2.74',
    date: '2026-08-18',
    notes: [
      'Fix: stat inputs accept continuous typing — Modal focus trap was re-stealing focus on every render due to unstable onClose ref',
      'Fix: "Exo Rango" → "Exo Alcance" in Spanish to match official Dofus stat name',
    ],
  },
  {
    version: '0.2.73',
    date: '2026-08-18',
    notes: [
      'Optimizer modal enlarged to max-w-4xl (896px) — stat grid fully visible without cut-off cards',
      'Validation: shows error if all slots are locked before running optimizer',
    ],
  },
  {
    version: '0.2.72',
    date: '2026-08-18',
    notes: [
      'Optimizer: greedy repair phase guarantees constraint satisfaction — if beam search misses, top builds are repaired slot-by-slot toward each violated constraint',
      'Repair uses character base stats (scrolled + allocated) to know exactly how much more items must contribute',
    ],
  },
  {
    version: '0.2.71',
    date: '2026-08-18',
    notes: [
      'Optimizer redesign: all stats visible in 9 collapsible groups — no more add/remove stat flow',
      'Slots panel collapsible; max level + exo inline; "Clear all" button resets everything',
      'Algorithm: pre-initialized stats at weight=0 use BASE_WEIGHT; active stats auto-weight=5',
    ],
  },
  {
    version: '0.2.70',
    date: '2026-08-18',
    notes: [
      'Optimizer: dual beam search — constraint beam (6× weight boost on minVal stats) runs alongside primary beam to guarantee constraint-satisfying builds are found',
      'Pre-filter merges normal top-50 + constraint-biased top-30 per slot — items critical for hard constraints survive pruning',
      'Results: constraint-meeting builds always rank first, then best-score builds',
    ],
  },
  {
    version: '0.2.69',
    date: '2026-08-18',
    notes: [
      'Fix: optimizer minimum input uses type="text" — fixes browser quirks preventing continuous number typing',
    ],
  },
  {
    version: '0.2.68',
    date: '2026-08-18',
    notes: [
      'Optimizer redesign: combined weight + minimum into single stat row — no more duplicate additions',
      'Fix: ring, dofus, companion, sidekick slots now find correct items (were returning empty)',
      'Algorithm: all stats score with BASE_WEIGHT so high-level diverse items rank correctly',
      'Algorithm: level bonus prevents low-level items beating high-level equivalents',
      'Increased TOP_K to 50 and BEAM_WIDTH to 120 for better result coverage',
      'UX: min value input keeps focus while typing (local string state)',
      '⚡ "Equip best build" button instantly loads top result',
    ],
  },
  {
    version: '0.2.67',
    date: '2026-08-18',
    notes: [
      'Fix: rune badge now appears outside and to the right of the slot (was overlapping inside)',
    ],
  },
  {
    version: '0.2.66',
    date: '2026-08-18',
    notes: [
      'M42 — The Forger (Build Optimizer): header button opens the "The Forger" modal',
      'Configure soft weights (sliders) to maximize any build stat',
      'Configure hard requirements (≥ minimum) — builds that don\'t meet them are dropped',
      'Exo AP/MP/Range checkboxes for future forged-item integration',
      'Max level selection and per-slot checkboxes for which slots to optimize',
      'Beam search algorithm (width=50) with a greedy top-25-per-slot pre-filter',
      'Web Worker doesn\'t block the UI — real-time % progress bar',
      'Top-3 results with item images, key stats, and a "Load this build" button',
      'Full i18n: ES (The Forger) / EN (The Forger) / FR (La Forgeuse) / PT (A Forjadora)',
    ],
  },
  {
    version: '0.2.65',
    date: '2026-08-18',
    notes: [
      'WeaponCard: transformation potion icon now appears in the weapon\'s corner when a transform is active',
    ],
  },
  {
    version: '0.2.64',
    date: '2026-08-18',
    notes: [
      'Fix: transformation badge no longer appears on weapons with no Neutral damage (stale store)',
      'Fix: pushback effects excluded from WeaponCard\'s damage rows — was causing NaN in totals',
    ],
  },
  {
    version: '0.2.63',
    date: '2026-08-17',
    notes: [
      'Feat: weapon magesmithy — transforms Neutral damage into an element (Fire/Earth/Water/Air) at 85%, 68%, or 50%',
      'RuneModal: "Elemental Transformation" section with potion icons (Wildfire/Earthquake/Tsunami/Hurricane)',
      'WeaponCard: Neutral damage replaced by the transformed element — scales with the correct element\'s mastery',
      'WeaponCard: element+% badge in the header when a transformation is active',
      'URL share: wt field preserves the transformation when sharing a build',
    ],
  },
  {
    version: '0.2.62',
    date: '2026-08-17',
    notes: [
      'UI: hardcoded effects (AP/MP steal, AP/MP gain, pushback, erosion, heal mod, spell buff) now shown as colored chips with a stat icon',
      'UI: correct icon per effect — ap_reduction, mp_reduction, ap, mp, push_damage, damage_reflect, heals',
      'UI: heal row (steal) replaces ♥ with the heals.webp icon in SpellCard, WeaponCard and Σ rows',
    ],
  },
  {
    version: '0.2.61',
    date: '2026-08-17',
    notes: [
      'Fix: spell buffs and description now appear in the selected language (the lang overlay only copied the name)',
      'Fix: ETL filters out buffs with unresolved placeholders (#3, #4) — "Disparos Lejanos" no longer generates 70+ status entries',
      'Fix: ETL filters out buffs with 5+ digit status IDs embedded in the text',
      'Fix: ETL deduplicates identical buffs by text at each spell level',
      'UI: buffs shown as colored chips with stat icons — red for debuffs, blue for buffs, gold for neutral',
    ],
  },
  {
    version: '0.2.60',
    date: '2026-08-17',
    notes: [
      'Feat: ETL extracts generic buffs/debuffs (range, crit, heals, etc.) via effects.json + per-language templates',
      'Feat: spell description now shown at the bottom of SpellCard',
      'Feat: renderEffectLabel template engine converts effectId+values into a localized string',
    ],
  },
  {
    version: '0.2.59',
    date: '2026-08-17',
    notes: [
      'Fix: Flecha de Expiación — Charge 2 = double the Charge 1 bonus (scales by stack/baseStack when every buff.min is equal)',
      'Fix: element:mixed spells (Bumerán Pérfido) — no Σ total; each hit is a random element, not additive',
    ],
  },
  {
    version: '0.2.58',
    date: '2026-08-17',
    notes: [
      'Fix: corrected pushback damage coefficient — floor(level/6) per cell (was ×3/20); at level 200: 33/cell × 3 cells = 99, matching the game exactly',
    ],
  },
  {
    version: '0.2.57',
    date: '2026-08-17',
    notes: [
      'Fix: pushback (collision) damage uses a deterministic formula — floor(level×3/20 + pushbackDamage/4)/cell, no dice rolls — matches the game (~30/cell at level 200)',
      'Fix: Σ↷ crit no longer double-counts critDamage (already included in critTotalMin via calcEffects)',
      'Fix: bestElemDamage included in flatBonus — "best-element damage" wasn\'t being applied to the formula',
    ],
  },
  {
    version: '0.2.56',
    date: '2026-08-16',
    notes: [
      'Fix: critDamage stat added as a flat bonus in spell critical effect calculations',
      'Fix: Σ↷ crit now includes critDamage in pushback collision damage',
    ],
  },
  {
    version: '0.2.55',
    date: '2026-08-16',
    notes: [
      'SpellCard: pushback shows "(on collision: min–max)" per cell — formula (8+1d8×level/50+stat×0.25) × cells',
      'Σ↷: second Σ row that sums elemental + total collision damage (all-cells-blocked scenario)',
      'Normal Σ no longer includes push — pushback damage only occurs on collision, not on a free push',
    ],
  },
  {
    version: '0.2.54',
    date: '2026-08-16',
    notes: [
      'Fix: pushback damage formula — 25% of the stat per cell (was /3 ≈ 33% — incorrect)',
    ],
  },
  {
    version: '0.2.53',
    date: '2026-08-16',
    notes: [
      'Fix: Discharge spells no longer show a Σ total — damage rows are per charge level (alternative, not additive)',
    ],
  },
  {
    version: '0.2.52',
    date: '2026-08-16',
    notes: [
      'Fix: Σ for Discharge spells no longer sums steal (charge) + discharge — now only shows the discharge total',
      'Heal Σ (♥) removed from the Σ block for Discharge spells — each steal heals separately',
    ],
  },
  {
    version: '0.2.51',
    date: '2026-08-16',
    notes: [
      'Poison (DoT): effects with triggers=TE and effectTriggerDuration>0 now detected as kind:poison in the ETL',
      'SpellCard: "Poison (Xt)" label shown before the first DoT effect when normal damage is also present',
      'Flecha Tiránica / similar: normal damage + Poison (2t) separator + DoT damage, clearly distinguished',
      'Damage formula applied to poison — amplified by mastery just like damage',
    ],
  },
  {
    version: '0.2.50',
    date: '2026-08-16',
    notes: [
      'SpellCard: deduplicates identical effects (64 spells across all classes)',
      'Tyrannical Arrow / similar: duplicate collapsed — 3 fire effects → 2 correct rows',
      'Discharge: separator between the steal phase (charge) and the damage phase on spells like Devouring Arrow',
    ],
  },
  {
    version: '0.2.49',
    date: '2026-08-16',
    notes: [
      'Charge spells: damage now calculated per charge level (Charge 1, Charge 2…) in SpellCard',
      'Explicit charges (e.g. Flecha Castigadora): rows per stack with normal and crit damage',
      'Stacking charges (e.g. Flecha Helada): shows up to min(turns, 3) rows with bonus × N',
      'Charge bonus is added to the base RAW value before the formula — scales with character mastery',
    ],
  },
  {
    version: '0.2.48',
    date: '2026-08-16',
    notes: [
      'Compare: full redesign — hero cards with portrait + badges (AP/MP/HP/Range/Crit)',
      'Equipment diff: aligned per-slot rows, matching items dimmed, differing ones highlighted',
      'Stats table: grouped sections with green/red coloring per comparison',
      'Share button: encodes both builds into the URL as #/?b=A&c=B',
      'Auto-loads Build B from the URL\'s c= parameter',
      'Modal overlay to switch Build B',
    ],
  },
  {
    version: '0.2.47',
    date: '2026-08-16',
    notes: [
      'Catalog: weapons now show a "Weapon Attack" section separate from "Effects" (like the slot tooltip)',
      'Classification by effect_id, same as the tooltip — consistent across the whole UI',
    ],
  },
  {
    version: '0.2.46',
    date: '2026-08-16',
    notes: [
      'Brand "Dofus Forge": right-click / middle-click opens a new tab with the current build',
      'Left-click still resets the build',
    ],
  },
  {
    version: '0.2.45',
    date: '2026-08-16',
    notes: [
      'Compare: clicking ⚖ now auto-scrolls to the compare panel',
      'Compare: field to paste a shared URL — loads Build B without saving it locally',
    ],
  },
  {
    version: '0.2.44',
    date: '2026-08-16',
    notes: [
      'Fix: Mount/Companion now shows items in every language (ES/FR/PT/DE)',
      'Cause: the ETL stored the localized type ("Dragopavo", "Mascota") instead of the canonical EN name',
      'Fix: ETL now fetches EN types first and applies them as the canonical type+slot across every language',
    ],
  },
  {
    version: '0.2.43',
    date: '2026-08-16',
    notes: [
      'Compare mode: ⚖ header button activates side-by-side comparison of two builds',
      'Panel shows Build A vs Build B equipment side by side with icons and names',
      'A vs B stats table with a Δ column — green = B better, red = A better',
      'Build B loads from saved builds, stats recalculated with the same engine',
    ],
  },
  {
    version: '0.2.42',
    date: '2026-08-16',
    notes: [
      'Spells validated: AP/MP steal vs gain correctly distinguished (effectIds 84/111/127/128/169)',
      'New effects rendered: +AP gained, +MP gained, % Erosion, Heals ×%, stackable spell buffs (⭐ Spell: +N base)',
      'ETL regenerated: 19 classes + common spells with correct effectId mappings in ES/EN/FR/PT',
    ],
  },
  {
    version: '0.2.41',
    date: '2026-08-15',
    notes: [
      'Equipped tooltip: special ability (gold box) + lore description on hover',
      'i18n ability/description: ability and lore text now respects the selected language',
      'Noise effects filtered: "-special spell-" and "Attitude" no longer show up in the tooltip',
    ],
  },
  {
    version: '0.2.40',
    date: '2026-08-15',
    notes: [
      'Full-width layout: no more empty side margins on large screens',
      'Right sidebar widened from 300px to 360px — more room for stats and characteristics',
    ],
  },
  {
    version: '0.2.39',
    date: '2026-08-15',
    notes: [
      'Fix: "Weapon Attack" now only shows the weapon\'s real damage — passive stats go to "Effects"',
      'The same "Air damage" stat had two IDs: 189 = weapon attack, 47 = passive bonus — now distinguished by ID',
      'Stats panel: passive damage bonuses on weapons are no longer excluded from the calculation',
    ],
  },
  {
    version: '0.2.38',
    date: '2026-08-15',
    notes: [
      'Magesmithy disabled for Dofus (1–6) and Mount — the ✦ button no longer appears on those slots',
    ],
  },
  {
    version: '0.2.37',
    date: '2026-08-15',
    notes: [
      'Equip toast: a "Slot: Item" notification appears bottom-right for 2.8s',
      'No duplicate Dofus: equipping one already equipped in another slot moves it automatically',
      'Numbered slot labels: "Dofus 1"–"Dofus 6", "Ring 1"/"Ring 2" in every language',
    ],
  },
  {
    version: '0.2.36',
    date: '2026-08-15',
    notes: [
      'Fix: weapon attack effects (Arco, Espada, etc.) now correctly appear under "Weapon Attack" in every language',
      'ETL normalizeItem uses the API\'s is_weapon flag to assign slot:weapon — no longer depends on the type name, which varies per language',
    ],
  },
  {
    version: '0.2.35',
    date: '2026-08-15',
    notes: [
      'Set modal: items split into "You Have" and "Still Need" with distinct colors',
      'Missing items show a slot badge (e.g. 🎩 Hat) so you know what to free up',
      'Set bonuses now use the same colors and icons as the active-sets panel',
    ],
  },
  {
    version: '0.2.34',
    date: '2026-08-15',
    notes: [
      'Active sets: 3 columns for 3+ sets, 2 columns for 2 sets',
      'Stats panel: "Elementos" and "Combate" titles made larger',
    ],
  },
  {
    version: '0.2.33',
    date: '2026-08-15',
    notes: [
      'Spells panel enlarged: 52px icon, larger name/stat/damage text',
      'Active sets panel enlarged: bigger dots, text, tier badge and grid',
    ],
  },
  {
    version: '0.2.32',
    date: '2026-08-15',
    notes: [
      'Stats panel — combat section in a single column: full names visible without truncation',
    ],
  },
  {
    version: '0.2.31',
    date: '2026-08-15',
    notes: [
      'Stats panel — larger element icons and combat rows',
    ],
  },
  {
    version: '0.2.30',
    date: '2026-08-15',
    notes: [
      'HP badge: removed the truncate that showed "4,..." — number now fully visible',
    ],
  },
  {
    version: '0.2.29',
    date: '2026-08-14',
    notes: [
      'Desktop layout: 3 columns → 2 columns (equipment + spells on the left, right sidebar with class + characteristics + stats)',
      'HP badge: removed overflow clip, numbers scale down better in tight spaces',
    ],
  },
  {
    version: '0.2.27',
    date: '2026-08-14',
    notes: [
      'Full i18n: every string translated in EN / ES / FR / PT',
      'Undo/Redo, modal close, sort labels, SpellsPanel, LanguageSwitcher — all localized',
    ],
  },
  {
    version: '0.2.26',
    date: '2026-08-14',
    notes: [
      'i18n: Modal, ClassPicker, CharacteristicsPanel, SetDetailModal, ItemCatalog, EquipmentGrid',
      'Forjamago signature now saved in the URL when sharing',
    ],
  },
  {
    version: '0.2.25',
    date: '2026-08-13',
    notes: [
      'Tooltip: weapon attack effects separated from item stats',
    ],
  },
  {
    version: '0.2.24',
    date: '2026-08-13',
    notes: [
      'Catalog: multi-select stat filter across all equipment',
      'Dofus keeps the catalog open to equip the next slot automatically',
    ],
  },
  {
    version: '0.2.23',
    date: '2026-08-12',
    notes: [
      'Reusable StatFilter component with categorized stat groups',
      'Stat filter includes every non-ignored stat',
    ],
  },
  {
    version: '0.2.22',
    date: '2026-08-11',
    notes: [
      'Active sets: panel with per-tier set bonuses',
      'Weapon tooltip shows a damage table with/without crit',
    ],
  },
  {
    version: '0.2.20',
    date: '2026-08-10',
    notes: [
      'Export build as a PNG image',
      'Share build via URL',
    ],
  },
  {
    version: '0.2.15',
    date: '2026-08-05',
    notes: [
      'Magesmithy: add runes to equipped items',
      'Spells panel with damage calculation based on character stats',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-07-20',
    notes: [
      'Item catalog with search, filters and sorting',
      'Stats panel with full character calculation',
      'Multi-language support: ES / EN / FR / PT',
    ],
  },
  {
    version: '0.1.97',
    date: '2026-08-11',
    notes: ['Fix: prospecting/summons base, air damage, HP display'],
  },
  {
    version: '0.1.96',
    date: '2026-08-10',
    notes: ['M16 - full visual overhaul: JetBrains Mono font, dominant badges, bigger slots'],
  },
  {
    version: '0.1.95',
    date: '2026-08-10',
    notes: ['Single hover panel for the 6 characteristic allocators, removed the steal column'],
  },
  {
    version: '0.1.94',
    date: '2026-08-10',
    notes: ['Fix: instant popover close + unified scroll toggles'],
  },
  {
    version: '0.1.93',
    date: '2026-08-10',
    notes: ['Hover popover for allocation controls + fixed HP badge font'],
  },
  {
    version: '0.1.92',
    date: '2026-08-10',
    notes: ['Fix: removed the 100% cap on effective crit display - crit can exceed 100% in Dofus 3'],
  },
  {
    version: '0.1.91',
    date: '2026-08-10',
    notes: ['Fix: removed the critChance cap - crit% has no official limit in Dofus 3'],
  },
  {
    version: '0.1.90',
    date: '2026-08-10',
    notes: ['Fix: apply Dofus 3 official stat caps in computeStats'],
  },
  {
    version: '0.1.89',
    date: '2026-08-10',
    notes: ['Fix: row overflow - two-row layout for stat rows'],
  },
  {
    version: '0.1.88',
    date: '2026-08-10',
    notes: ['M17 - steal/heal rows, shield condition group, fixed Σ total'],
  },
  {
    version: '0.1.87',
    date: '2026-08-10',
    notes: ['Fix: corrected the pushback damage formula - floor(pushbackDamage/3) × cells'],
  },
  {
    version: '0.1.86',
    date: '2026-08-10',
    notes: ['Fix: match critical effects by index, not by element'],
  },
  {
    version: '0.1.85',
    date: '2026-08-10',
    notes: ['Fix: apply weapon crit_bonus as base damage amplified by the mastery formula'],
  },
  {
    version: '0.1.84',
    date: '2026-08-10',
    notes: ['Weapon Mastery - checkbox with separate normal/crit values'],
  },
  {
    version: '0.1.83',
    date: '2026-08-10',
    notes: ['Fix: use meleeDamagePercent for weapons/spells with maxRange <= 1'],
  },
  {
    version: '0.1.82',
    date: '2026-08-10',
    notes: ['Fix: include weapon crit_bonus in the critical damage calculation'],
  },
  {
    version: '0.1.81',
    date: '2026-08-10',
    notes: ['Redesigned WeaponCard - table layout, steal/heal split, Weapon Mastery'],
  },
  {
    version: '0.1.80',
    date: '2026-08-09',
    notes: ['Fix: show the equipment bonus delta per characteristic'],
  },
  {
    version: '0.1.79',
    date: '2026-08-09',
    notes: ['Fix: widen the right stats panel from 240px to 300px'],
  },
  {
    version: '0.1.78',
    date: '2026-08-09',
    notes: ['Fix: fixed all broken Tailwind opacity-modifier classes in catalog/modal'],
  },
  {
    version: '0.1.77',
    date: '2026-08-09',
    notes: ['Fix: replaced all broken Tailwind opacity-modifier classes across the visible UI'],
  },
  {
    version: '0.1.76',
    date: '2026-08-09',
    notes: ['Spells visual polish - element left border, gold-accented section labels'],
  },
  {
    version: '0.1.75',
    date: '2026-08-09',
    notes: ['Compact selected-class header with progressive disclosure'],
  },
  {
    version: '0.1.74',
    date: '2026-08-09',
    notes: ['Removed duplicate stat display between the left/right panels'],
  },
  {
    version: '0.1.73',
    date: '2026-08-09',
    notes: ['Phase 3 - visual overhaul: TopBadge, SectionHeader, Crucible, parchment'],
  },
  {
    version: '0.1.72',
    date: '2026-08-09',
    notes: ['Phase 3 - Grimoire & Forge visual identity: The Crucible and materiality'],
  },
  {
    version: '0.1.71',
    date: '2026-08-09',
    notes: ['Phase 2 - migrated ItemCatalog and RuneModal to CSS variable tokens'],
  },
  {
    version: '0.1.70',
    date: '2026-08-09',
    notes: ['Design system Phase 1 - core UI primitives (Grimoire & Forge)'],
  },
  {
    version: '0.1.69',
    date: '2026-08-09',
    notes: ['Design system Phase 0 - token consolidation (Grimoire & Forge)'],
  },
  {
    version: '0.1.68',
    date: '2026-08-09',
    notes: ['Fix: weapon crit damage now uses stats.critDamage, not crit_bonus'],
  },
  {
    version: '0.1.67',
    date: '2026-08-09',
    notes: ['Fix: load spell names in the selected language'],
  },
  {
    version: '0.1.66',
    date: '2026-08-09',
    notes: ['Fix: show the pushback damage value in the spell card'],
  },
  {
    version: '0.1.65',
    date: '2026-08-09',
    notes: ['Fix: +1 AP bonus at level 100 (Dofus 2 mechanic)'],
  },
  {
    version: '0.1.64',
    date: '2026-08-09',
    notes: ['Fix: weapon attack damage excluded from the passive stat block; per-slot forjamago name; tooltip hover timer'],
  },
  {
    version: '0.1.63',
    date: '2026-08-09',
    notes: ['View-set button, equip all, forjamago signature, i18n name fixes'],
  },
  {
    version: '0.1.62',
    date: '2026-08-09',
    notes: ['Fix: Wisdom also derives AP/MP Removal'],
  },
  {
    version: '0.1.61',
    date: '2026-08-09',
    notes: ['Fix: add Chance → Prospecting derivation (+1 per 10 Chance)'],
  },
  {
    version: '0.1.60',
    date: '2026-08-09',
    notes: ['Fix: remove Power double-counting; derive secondary stats from characteristics'],
  },
  {
    version: '0.1.59',
    date: '2026-08-09',
    notes: ['Fix: apply the % melee/ranged damage bonus in spell and weapon calculations'],
  },
  {
    version: '0.1.58',
    date: '2026-08-09',
    notes: ['Fix: correct the damage formula - multiplicative, not additive'],
  },
  {
    version: '0.1.57',
    date: '2026-08-09',
    notes: ['Redesigned element rows - CSS grid chips with per-column icons'],
  },
  {
    version: '0.1.56',
    date: '2026-08-09',
    notes: ['Element rows with three icons: mastery, damage and resistance per column'],
  },
  {
    version: '0.1.55',
    date: '2026-08-09',
    notes: ['Fix: show melee/ranged resistance % in CharacteristicsPanel modifiers'],
  },
  {
    version: '0.1.54',
    date: '2026-08-09',
    notes: ['Fix: use statIconUrl() in CharacteristicsPanel, StatsPanel and ExportCard'],
  },
  {
    version: '0.1.53',
    date: '2026-08-09',
    notes: ['Fix: add Water steal mapping and i18n keys, audit all stat names'],
  },
  {
    version: '0.1.52',
    date: '2026-08-09',
    notes: ['Fix: add % Spell/Weapon Resistance entries with placeholder icons'],
  },
  {
    version: '0.1.51',
    date: '2026-08-09',
    notes: ['Fix: use dedicated element damage icons for damage/steal stats'],
  },
  {
    version: '0.1.50',
    date: '2026-08-09',
    notes: ['Fix: wire new webp stat icons, fix broken icon mappings'],
  },
  {
    version: '0.1.49',
    date: '2026-08-09',
    notes: ['M30 - critical damage display in SpellCard and WeaponCard'],
  },
  {
    version: '0.1.48',
    date: '2026-08-09',
    notes: ['M29 - rune images throughout the Magesmithy UI'],
  },
  {
    version: '0.1.47',
    date: '2026-08-09',
    notes: ['M27+M28 - weapon attack card + common spells panel'],
  },
  {
    version: '0.1.46',
    date: '2026-08-09',
    notes: ['Pushback/AP/MP effects + Support badge for utility spells'],
  },
  {
    version: '0.1.45',
    date: '2026-08-09',
    notes: ['Fix: rewrite image_url to include BASE_URL at fetch time'],
  },
  {
    version: '0.1.44',
    date: '2026-08-09',
    notes: ['Two-column spell redesign with images and variants'],
  },
  {
    version: '0.1.43',
    date: '2026-08-09',
    notes: ['Set modal stays open on equip/unequip, added an unequip button'],
  },
  {
    version: '0.1.42',
    date: '2026-08-09',
    notes: ['Fix: negative range separator i18n via the range_sep_neg key'],
  },
  {
    version: '0.1.41',
    date: '2026-08-09',
    notes: ['Fix: negative ranges now show the smaller absolute value first'],
  },
  {
    version: '0.1.40',
    date: '2026-08-09',
    notes: ['Fix: equip any set item from the set modal, not just the current slot'],
  },
  {
    version: '0.1.39',
    date: '2026-08-08',
    notes: ['Set detail modal - click the set name to view its items, bonuses and equip'],
  },
  {
    version: '0.1.38',
    date: '2026-08-08',
    notes: ['Fix: version-based cache busting for all JSON data files'],
  },
  {
    version: '0.1.37',
    date: '2026-08-08',
    notes: ['Fix: description/ability visibility - colors were too dark to read'],
  },
  {
    version: '0.1.36',
    date: '2026-08-08',
    notes: ['Item description, passive ability and lore now shown in catalog cards'],
  },
  {
    version: '0.1.35',
    date: '2026-08-08',
    notes: ['Auto type-filter tabs for all multi-type slots'],
  },
  {
    version: '0.1.34',
    date: '2026-08-08',
    notes: ['Fix: renamed companion slot label to Mount in every language'],
  },
  {
    version: '0.1.33',
    date: '2026-08-08',
    notes: ['Merged pet/petsmount/mount into a single companion slot with type-filter tabs'],
  },
  {
    version: '0.1.32',
    date: '2026-08-08',
    notes: ['M23 - card grid catalog layout with every stat visible'],
  },
  {
    version: '0.1.31',
    date: '2026-08-08',
    notes: ['Petsmount, Mount and Sidekick slots added to the equipment grid'],
  },
  {
    version: '0.1.30',
    date: '2026-08-08',
    notes: ['Fix: translate item stat labels in tooltips, stat filter and rune modal'],
  },
  {
    version: '0.1.29',
    date: '2026-08-08',
    notes: ['Footer credits added: server Tal Kasha, creator Juan/Wembie, in-game Raik-Luck'],
  },
  {
    version: '0.1.28',
    date: '2026-08-08',
    notes: ['M22 - mobile responsive layout with bottom tab navigation'],
  },
  {
    version: '0.1.27',
    date: '2026-08-08',
    notes: ['Fix: full i18n pass - all hardcoded EN/ES strings replaced with t()'],
  },
  {
    version: '0.1.26',
    date: '2026-08-08',
    notes: ['M18 - export build as a PNG image'],
  },
  {
    version: '0.1.25',
    date: '2026-08-08',
    notes: ['Fix: multilingual data - English base with a translated-names overlay'],
  },
  {
    version: '0.1.24',
    date: '2026-08-08',
    notes: ['Fix: always load EN data as the base; persist runes in the URL snapshot'],
  },
  {
    version: '0.1.23',
    date: '2026-08-08',
    notes: ['Fix: set bonuses apply only at the highest tier; Power now displays without %'],
  },
  {
    version: '0.1.22',
    date: '2026-08-08',
    notes: ['M15 polish - Magesmithy UX redesign + game-faithful tooltip'],
  },
  {
    version: '0.1.21',
    date: '2026-08-08',
    notes: ['Fix: Power distributes flat to elemental stats, not as a percentage multiplier'],
  },
  {
    version: '0.1.20',
    date: '2026-08-08',
    notes: ['M15 - Magesmithy rune system: per-slot rune management integrated into the stat engine'],
  },
  {
    version: '0.1.19',
    date: '2026-08-08',
    notes: [
      'Fix: tooltip now shows every stat, side positioning (right/left/top) avoids overflow-hidden clipping',
      'Fix: use the max value for ranged item stats in the computation',
    ],
  },
  {
    version: '0.1.18',
    date: '2026-08-08',
    notes: ["Fix: fmtValue uses a dash instead of the French 'à'; SetBonusesPanel redesigned with tier cards, dots and a modal button"],
  },
  {
    version: '0.1.17',
    date: '2026-08-08',
    notes: [
      'M14 - item favorites (star toggle + favorites-only filter)',
      'M20+M21 - grade selector (1-6) + damage calculated from build stats',
    ],
  },
  {
    version: '0.1.16',
    date: '2026-08-07',
    notes: ['Fix: removed unused ALL_SLOTS import, static codec import in useHistory'],
  },
  {
    version: '0.1.15',
    date: '2026-08-06',
    notes: [
      'M08+M09+M10 - set badge, set filter, set detail modal',
      'M24 - set name and progress in the slot tooltip',
      'M12 - stat filter with icon dropdown in the catalog',
      'M17 - undo/redo (Ctrl+Z/Y) with header buttons, 40-state history',
      'M11 - improved comparison delta (icons + color + label)',
    ],
  },
  {
    version: '0.1.14',
    date: '2026-08-06',
    notes: ['Version bump only - no associated code change in this commit'],
  },
  {
    version: '0.1.13',
    date: '2026-08-05',
    notes: ['Game-faithful stats panel + item stat icons + element filters'],
  },
  {
    version: '0.1.12',
    date: '2026-08-05',
    notes: ['Corrected stat icons + full combat stats panel'],
  },
  {
    version: '0.1.11',
    date: '2026-08-05',
    notes: ['Gender toggle, real female portraits, spell element filter with expand'],
  },
  {
    version: '0.1.10',
    date: '2026-08-05',
    notes: ['Dofus-faithful redesign: real game icons, direct stat input, bigger equipment slots'],
  },
  {
    version: '0.1.9',
    date: '2026-08-05',
    notes: ['Dofus-style characteristic icons + dynamic point allocation (hold to repeat, shift/ctrl click)'],
  },
  {
    version: '0.1.8',
    date: '2026-08-05',
    notes: [
      'Fix: resolve class slugs from en.json instead of the current language',
      'Dofus-faithful character screen layout (left/center/right columns like the real game)',
    ],
  },
  {
    version: '0.1.7',
    date: '2026-08-05',
    notes: ['M7 - spell viewer with per-class lazy loading'],
  },
  {
    version: '0.1.6',
    date: '2026-08-05',
    notes: ['M6 - set bonuses panel, element filter, stat delta, virtual list, keyboard navigation'],
  },
  {
    version: '0.1.5',
    date: '2026-08-05',
    notes: ['M5 - i18n (ES/EN/FR/PT), light/dark theme, accessibility and reduced-motion support'],
  },
  {
    version: '0.1.4',
    date: '2026-08-05',
    notes: ['M4 - share build via URL and builds saved in localStorage'],
  },
  {
    version: '0.1.3',
    date: '2026-08-05',
    notes: ['M3 - builder UI core: class picker, equipment grid, characteristics panel, stats panel'],
  },
  {
    version: '0.1.2',
    date: '2026-08-05',
    notes: ['M2 - pure stat engine with 27 Vitest tests (characteristics, stat map, computeStats)'],
  },
  {
    version: '0.1.1',
    date: '2026-08-05',
    notes: ['M1 - ETL pipeline fetching live DofusDude data (equipment, sets, mounts, consumables for ES/EN/FR/PT/DE)'],
  },
  {
    version: '0.1.0',
    date: '2026-08-05',
    notes: [
      'M0 - initial scaffold: Vite 6 + React 18 + TypeScript, TailwindCSS with the forge color palette, Zustand/i18next/react-router, GitHub Actions CI (deploy + weekly data update), ETL skeleton',
      'App version injected from the VERSION file via Vite define',
    ],
  },
]
