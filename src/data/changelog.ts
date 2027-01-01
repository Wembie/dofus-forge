export { DOFUS_GAME_VERSION } from './gameVersion.ts'

export type ChangelogEntry = {
  version: string
  date:    string
  /** Headline for a big release, shown above its notes. */
  title?:  string
  notes:   string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  { version: '0.4.71', date: '2027-01-01', notes: [
    "The Forger's damage mode takes how many times you cast each spell: set 2× Destructive Sword and 1× Cleaver and it looks for the gear that hits hardest with that whole combo. Each spell stops at its casts per turn, the list shows the combo's total casts, AP and damage, and a note tells you when the combo costs more AP than your build has.",
    "After a damage forge, open \"Best rotation for your AP\" under the result: The Forger lists the rotation of your class's spells and your weapon that deals the most with the forged gear, and two alternatives with how much they lose. It respects each spell's casts per turn, puts Weapon Skill before the weapon hits it boosts, and counts spells that grow with each cast. Buffs the game only describes in text are not counted yet and show up as a note.",
    "New in The Forger's damage mode, in Beta: Automatic combo. Turn it on and The Forger also looks for your class's best turn with the gear it finds: which spells, boosts and weapon hits to cast, and in what order. It forges, works out that rotation, then forges again for it, up to 3 times, and keeps the strongest, so the search takes longer. Weapon hits now count with the weapon of each build it tries. It counts a single turn, assumes class buffs target you, and does not count yet how many enemies an area spell hits or Weapon Skill's critical bonus.",
    "Two game rules fixed, both checked in game. Wearing two or more pieces of a primordial set together with its own Dofus now adds both: 2 pieces of Guira's Ashes with the Crimson Dofus give 160 Power, while the Dofus's combat effect still counts once. And Dracorunes never convert Neutral anymore: the Ivory Dracorune only moves resistance between Earth, Fire, Water and Air, in the planner and in The Forger.",
    "The Forger finds stronger gear in damage mode. Once it has a build that meets your order, it now also tries every combination of a few slots at a time around its best builds, skipping the ones that can't beat what it already has. On the 38 searches of a public optimizer benchmark it now reaches the best possible gear in 27 of them, up from 10. This works when the order counts spells only, without transcendence runes, pro exos or passives; other orders search as before.",
    "The Forger: you can now choose which runes it uses. With Dracorunes on, tick or untick each of the six (Emerald, Ochre, Crimson, Turquoise, Ivory, Ebony); with transcendence runes on, open the list and keep only the ones you want. Everything is ticked by default, so your orders work as before. Your choice is saved with the order, in shared order links and in your recent forges.",
    "The Forger, damage mode: a new \"What the damage counts\" block lets you choose whether the damage counts Dofus and trophy passives, buffs between casts, and enemy resistances (fixed and percent for each element). \"Benchmark rules\" turns all three off in one click. Orders you already had work as before, and the choice is saved with the order and in shared links.",
  ] },
  { version: '0.4.70', date: '2026-12-30', notes: [
    "Your unsaved build is safer. Clicking the logo twice no longer loses it: Undo still brings it back. Opening a shared link or a class guide's planner button no longer replaces or deletes the draft saved on your device, and a class link now offers to resume it.",
    "Undo after opening another build no longer brings the previous one back under the new build's link, where Update could overwrite the wrong published build. The first change to a build you open can now be undone too.",
    "Editing one of your builds from a collection opens it complete. Before, its passives, weapon element, signatures and pet bonus were left out, and updating it lost them.",
    "Player profiles opened from a link show their current public builds again. They were showing the ones from the last site update.",
    "Explore and build pages open more smoothly: a build published near midnight no longer forces the whole page to redraw from scratch while it loads, so it no longer flickers.",
    "Undo and redo work as they should: Ctrl+Shift+Z redoes, Caps Lock no longer gets in the way, and the keys no longer change your build behind The Forger, Publish or Share. Typing a build name now counts as one step, so your gear changes stay within reach.",
    "Undoing an imported Forger order brings back your build still linked to its published version, so updating it no longer creates a copy. The Undo button on the reset and recommended build notices now disappears once you make another change, instead of undoing the wrong thing.",
    "Refreshing with a slow or failed connection no longer makes your build look gone. Its class, level and points show right away, your gear appears once the items load, and changing something before that no longer erases it.",
    "A comparison link keeps the compared build after you change yours, so you can refresh or copy the address. The very first share links, from early August 2026, load their Dofus in the right slots again.",
    "If you lower your level and have spent too many characteristic points for it, the planner now tells you how many are too many instead of saying everything is assigned. The points field also always shows what was really assigned.",
    "On mobile, the HP, AP, MP and Range strip now says \"In combat\" when it counts your active passives.",
    "Publishing is more reliable. A slow connection no longer sends you back to the planner instead of your build's page, the window no longer gets stuck if the published build was deleted, and you can publish a remix even if its original is gone. Your own build is no longer published as a remix of itself when you open it from Bookmarks or sign in halfway.",
    "If you rename a build in the planner and then update it, the new name is kept, as long as you don't reload the page in between. If the tags can't be saved you now get a notice, and the old ones are not lost. The publish window can't be cancelled while it is saving, and a build you open in the meantime no longer gets linked to the published one.",
    "On a build's page, the restore window closes when you move to another build, so a version can't end up on the wrong one. Your private build appears as soon as you sign in and disappears when you sign out. The version history now says how many versions it really keeps: the last 3.",
    "On a collection's page, changing a build's visibility, deleting it or removing several in a row now shows at once. The Collections tab includes the ones you create from a card. If your collections can't be loaded when you save a build, you see an error with a retry instead of a message saying you have none.",
    "In your public collections, your own unlisted builds now carry a note saying visitors don't see them there. Who can see them has not changed: people still need the build's link.",
    "A build you pinned to your profile no longer says it is pinned after you make it private and then public again. Making it private removes the pin, so pin it again if you want it back.",
    "The item catalog behaves better: starring an item no longer sends you back to the top, the preview stays right if you equip another piece meanwhile, and \"Continue to the next empty slot\" only opens slots that are really empty. Pinning a Prysmaradite now locks the slot it takes, and Game Master pets and rings are no longer offered.",
    "Searches ignore extra spaces, like the one phone keyboards add after a suggestion, and in French \"chaloeil\" finds Chalœil. The catalog's stat filter now works with the keyboard, and Escape closes only that list.",
    "Equipping a whole set no longer replaces a piece of that same set you were already wearing, and the bonus it announces is the one you get. The window of the primordial sets shows the combat passive they grant, and the full set stats on each set's page add up only pieces you can wear together.",
    "The comparator accepts the site's short links and always loads the build inside the link you paste. The same rings or Dofus in another order no longer count as different, trap stats, reflected damage and pods are compared too, and if your account builds fail to load you can retry.",
    "Favorites are no longer lost when you have the site open in two tabs. If your browser cannot save data, favorites, the 2D or 3D character, sound, sidebar side and theme still change until you reload the page.",
    "Item conditions such as \"Set bonus < 2\" now appear in your language. Pieces that lower your maximum AP or MP no longer show up as unknown stats, and the stats panel marks what you lose over that lower limit. The Transcendence tab now says that rune cannot share an item with normal runes, and Pandasiman Training Shield shows its real penalty, 0 to -10.",
    "Spells now use the grade your character has really learnt at its level, and the ones you have not learnt yet are marked. Spells you can also cast on your own cell, such as Sword of Iop, now count % Ranged Damage when they reach 2 cells or more, and your Range bonus no longer stretches spells with a fixed range.",
    "Spell cards are more accurate. Heals and stat removals no longer pass as damage, totals only add hits that land together (Misfortune's base damage reads 41 to 45 instead of 72 to 78), and each hit shows its own critical. Feca's glyphs now show their damage, charges stop at the limit the game states, and descriptions no longer show raw code.",
    "Best element spells such as Intimidation, Vajra or Heroic Charge now hit in your build's strongest element instead of always using Strength. Cataract, Ember, Telluric Lances, Celestial Wave and Boomerang Daggers now count both of their hits. You will see it in the spell cards, against the training dummy and in The Forger's damage mode, which searches with the strongest element of your order.",
    "Item bonuses to a spell, such as the +6 base damage Robbie Hoodie Cap gives Slow-Down Arrow, now also count against the training dummy and in the spell figures The Forger shows. The Forger's damage mode also counts Devouring Arrow by its first hit, 11 to 13 base damage, and not by its charged payout.",
    "The weapon panel now also lists the AP and MP an attack takes and its heals (base value), and heals have their proper name in every language. Item cards say when a weapon pushes, attracts or advances. With no weapon equipped, the panel shows your bare hands as in the game: 3 AP and 6 to 7 base Neutral damage, 9 to 10 on a critical.",
    "A weapon changed to another element now shows its new attack in the item sheet and in saved and shared builds, with the percentage used.",
    "The Forger: Reforge, and pinning or vetoing a piece during the search, now start from the builds already found. Before, pinning a ring or a Dofus could throw them away, and a forge reopened from Recent forges lost its Dracorunes when you reforged it. If the engine stops right after that, you keep the builds you had and it tells you. It also tells you when Reforge can't start because the pinned pieces don't fit together.",
    "The Forger: loading a recent forge now sets the level it was made for, and tells you first when that changes yours. If you have since swapped a piece it kept, forges made from now on bring that piece back with its own magesmithy instead of the new piece's. Candidates that differ only by a Dracorune no longer disappear, and the loaded mark stays on the right one.",
    "The Forger, damage mode: None now leaves the spell list empty so you can start from scratch. Your picks are kept for each class, and pressing the active element again shows every spell without changing what you had ticked.",
    "Loading a build from The Forger with a different pet no longer keeps the old pet's legendary bonus, which added stats the new companion did not have. One undo takes the whole load back.",
    "The Forger: when the best build breaks a piece's condition or a strict cap, it now tells you which one instead of asking you to lower a minimum.",
    "The Forger: minimums above 10,000 are kept when you save or share the order, a number that was not accepted no longer stays on screen, and a strict cap below its minimum shows a warning that the search will go for the minimum.",
    "Share images and link previews now count your build's Dracorunes and the Dofus 3.8 rules, so their stats and main element match the build page.",
    "Build share images are tidier: full builds and long names fit inside the image, every label is in the language of the link, and emoji in a build's name no longer show as empty boxes.",
    "The share image of your profile now shows the class frames from the Choose your main event.",
    "After you rename a build or change its class or level, its link preview shows the current details instead of the old ones.",
    "Links to the Events page now show its own title and description in your language when you share them.",
    "Unlisted builds now ask search engines not to list them, and set pages and class guides refresh their community builds when you open them.",
    "Explore and Sets: Clear filters now clears everything on the first press, a filter you pick right after typing is no longer lost, and clicking Explore or Sets in the header empties the old search. If the tags cannot be loaded, Explore tells you the tag filter is not applied.",
    "Bellaphone builds can now be downloaded as an image. If an icon fails to load, the image is still made with that icon left blank, and downloading it again asks for the icon once more without reloading the page.",
    "Several stats now have the game's own names, so you can search for them: Tacle, Fuite and Poussée in French, and Fuga, Potência and Empurrão in Portuguese. Dracorruna is also spelled as in the game in Spanish and Portuguese, and item cards show the item type in your language.",
    "Opening a link in another language no longer replaces the language you chose. Switching language from the footer keeps your filters, and it also works from pages under /en. If the site is stuck in the wrong language for you, choose yours once and it will stay.",
    "The Forger's log and counters, the passive bonuses and the ratings on builds, set pages and class guides now write their numbers in the language of the site and not the one of your browser.",
    "The Iop, Eniripsa, Osamodas, Pandawa and Sacrier guides no longer show a role as 12/10. Role values appear as the game gives them, and the bars compare them with the highest value of any class.",
    "If you leave the site open overnight, your daily streak now counts the new day when you come back to that tab, without reloading. A device clock that is a few minutes off no longer makes you miss a day you visited.",
    "Signing in and out is clearer: signing out only closes the account in that browser and no longer brings the sign-in window back, an expired email link or unfinished sign-in now says so and lets you try again, the security check can be retried if it does not load, and changing your password from the email link shows its confirmation.",
    "If your new username is saved but the rest of your profile is not, the bio and name you typed stay in the form so you can save them again.",
    "Load more no longer skips builds on a profile when a page fails: it tells you and lets you retry. Explore, profiles and the player list no longer show the same card twice when something new is added while you browse.",
    "After a slow or failed connection, the like, save and follow buttons now check again and show what is really saved. Following someone also updates your own count right away.",
    "The notification counter keeps its number when the connection fails and tries again by itself. Notifications about unlisted builds no longer show empty quotes.",
    "The command palette (Ctrl+K) behaves better. Escape closes only the palette and leaves the window underneath open, so a search in The Forger is not lost. Enter runs the highlighted action, the list follows the arrows, and screen readers can announce the selection.",
    "If you use the keyboard, closing the item catalog, Publish and other windows that open on a text field takes you back to where you were, instead of to the top of the page.",
    "On Android, in Chrome and other browsers that support it, the Back gesture closes the open window instead of leaving the page. If there are two, it closes the one on top first. On iPhone, Back still works as before.",
    "The new version notice no longer covers the buttons of The Forger on phones. It waits behind the open window and you see it again when you close it. The language and event cards do the same.",
    "If the 3D character cannot load, you see the class portrait and the page keeps working. If the item catalog, the magesmithy window or a set's window cannot load, a notice tells you, where before the whole page could turn into an error screen. The character also tries to come back by itself when the browser drops its graphics, and a brief connection drop while turning it no longer switches it to 2D.",
    "Small fixes to the drawn characters: a build card whose hat, cape or pet failed to download is drawn again the next time you see it, the Poutch should no longer blink when hit, and with reduced motion on, resizing the window no longer stretches the character.",
    "After a game update or a data fix, the site now loads the new items, sets and spells on your next visit. Before, if you had visited recently, you could keep seeing the old ones for a day or more.",
    "If you leave the site open while the game data is updated, you now get the notice to reload. Before, it only appeared for new versions of the site.",
    "If your connection drops while the planner loads in Spanish, French or Portuguese, pressing Retry once is enough when it comes back. Before, it could take up to four tries.",
    "If the signal drops halfway through loading a list of builds, the page now stops waiting after about 15 seconds and shows an error, so you can try again. Before, it could stay loading forever.",
    "Automatic game updates are safer: if the new items or sets arrive incomplete, the site keeps the previous ones and tries again about an hour later. Class guides now update in all languages at once, and the builds they show are redone when item data is corrected.",
    "The Forger now reads equip conditions the way the game does. Items that ask for \"AP < 12 or MP < 6\" need only one of the two, and trophies that ask for a set bonus below 2 can go with one full set. Item cards now show the \"or\".",
    "The Forger no longer suggests gear you cannot really wear, like Jiva Necklace or swords that only work during a quest. Khardboard pieces only go with their own set, so they appear only when you pin or keep one. If you keep a piece no player can equip, the result tells you. Item cards show these rules, and the catalog hides the 19 items nobody can equip.",
    "201 pieces of gear cannot be magesmithed in the game. The rune window now says so, and The Forger no longer puts runes, exos or Dracorunes on them. If a saved build already has runes there, they stay with a warning until you remove them.",
    "Builds that wore the same set ring twice now load with just one. Moving a set ring to the other slot also takes its runes off the old one, where The Forger could still count them if you kept that empty slot.",
    "Dracorunes that move a weapon's flat damage out of Air no longer lose that damage (92 weapons), and Ebony Dracorunes now count your Air Damage runes.",
    "The Forger now respects the AP, MP, Range and summon caps of Dofus 3.8 when you turn off the search for Dracorune conversions. Before, it could promise 12 AP on a build whose set caps it at 7. It also counts primordial sets the way the planner does, and the Dracorune already on a piece you keep.",
    "The Forger now counts the general Damage rune toward your Earth, Fire, Water, Air and Neutral damage goals, and that rune no longer goes missing when you load the build. In damage mode, pieces with a Dracorune can now carry damage runes, so some builds hit harder. Transcendence runes are also accepted when the item and the rune add up to exactly 101 density, both in The Forger and in the planner.",
    "Your minimums now come first in The Forger. A build that meets all of them always ranks above one that misses any, and a minimum counts even if its purity is 0. A stat you ask for without a minimum no longer acts as if it had a minimum of 0. If a build meets everything and its quality is still negative, the result tells you why.",
    "The Forger finds gear again when you limit items to a level well below your character's, for example items up to level 50 on a level 200 character.",
    "The Forger now compares every pet bonus you ticked, and no bonus at all, on the final builds. Before, it could pick Strength when the MP bonus was the one that met your minimum. If a build does better without a bonus, loading it also removes the one your pet had in the planner.",
    "AP, MP and Range from combat passives now go past the 12 AP, 6 MP and 6 Range gear caps, as in the game. A build with 12 AP from gear shows 13 in combat with the Ochre Dofus passive on. When The Forger counts passives, you can now ask it for 13 AP. A maximum you set on a goal still applies to the total, so raise it if you want more than 12. The Forger also checks what each item asks for without combat passives.",
    "The planner now counts one AP, one MP and one Range exo per character, as the game does. If you add a second one, the rune window tells you which piece already has it and that the new one adds nothing. Your runes stay where they are. The Forger no longer adds an exo that a piece you keep already has.",
    "Two pieces of the Guira, Ninma, Tiama or Eresh set grant their Dofus passive without wearing the Dofus. You can now turn that passive on in the planner. It counts in combat, and it stays on when you load a build from The Forger made with passives counted.",
    "Small rule fixes. The Ebony Dracorune no longer gives 1 Power too few on some exact values, such as a best characteristic of 90. Thousand-League Boots no longer offer a -1 MP case the game never applies. With passives at their best, The Forger no longer counts Rykke Errel's Bravery at its worst.",
    "The level 200 builds in the class guides now keep all their Dracorunes when you load them in the planner. Before, 19 of the 43 were lost and most of those builds came out weaker than the page promised.",
    "Explore, set pages and class guides now load their community builds when you open the page, so the builds you see listed are up to date. On set pages and class guides, the element icons on each build come from the tags its author chose.",
    "Explore now finds builds by names with slashes, hyphens or apostrophes, like \"Iop Strength 12/6/3\", the kind of name the site gives by default.",
    "A build you saved as private or unlisted and publish later now shows up as new in Explore and shows the day you published it. Hiding it and publishing it again does not move it back to the top.",
    "The weekly creators board now counts every day you signed in this week. Missing a day no longer erases the earlier ones: Monday to Friday plus Sunday is 6 points, not 1.",
    "Players can now hold several special ranks at once. Getting a second one no longer takes away the first, with its badge and its extra build slots, and cancelling a scheduled rank no longer ends the current one.",
    "On a build's page, hovering a piece now shows which set it belongs to and how many of its pieces the build wears, like in the planner.",
    "The Forger searches better, above all with Dracorunes on. It skips the versions of a piece that can never win, tries changing two Dracorunes at once, and can let go of a whole set when loose pieces do better together. Many orders end with a stronger build. The builds in the class guides were forged again with it.",
  ] },
  { version: '0.4.69', date: '2026-12-28', notes: [
    "Stoke the fire to squeeze the bellows, bend the flame toward the anvil and brighten the coals. A copper reflection fades from the anvil as the tongs lift the billet. With reduced motion, the bellows stay still and the reflection clears immediately.",
    "In under a second, the tongs grip the hot metal, dip it in water and lift it out again. The glow recedes from the submerged tip as water and steam rise. One last drop falls from the cooled steel and leaves a small ripple. With reduced motion, you see the finished piece right away.",
    "After the quench, every piece of the build leaps out of the water and lines up above the anvil. While The Forger finishes, a polish runs from piece to piece with a hop, a shine and a few sparks. When the results open, the pieces drop into place on the best build. The results take no longer to appear, and with reduced motion the pieces show up already in place.",
    "Settings now opens right away the first time, the header no longer squeezes Sets into the buttons on mid-size screens, and a profile with a pinned build shows up faster: the dressed character is drawn once the rest of the page has loaded.",
    "Portuguese: builds are no longer called \"conjunto\", the word the site uses for sets, so it is always clear which is which.",
    "On phones, the planner no longer opens wider than the screen for a few seconds while the page loads, and the Dofus row fits small 320px screens.",
    "The Forger: pinning or vetoing a piece during a search no longer freezes the page for half a second on phones, and the animated character behind the window rests while The Forger is open.",
    "Every page loads less code at startup (13 to 26 kB less depending on the page), so the site opens a bit faster, especially on phones.",
    "The site copes better with a bad connection: a part that fails to load shows a Reload notice instead of breaking the page, going offline no longer drops you on the browser's error page, missing translations retry by themselves, pages stop waiting forever on a stuck server, and The Forger tells you why it can't start.",
    "Explore on phones: the build list no longer jumps up while the page finishes loading.",
    "The item catalog reacts faster: hovering, selecting or starring a piece only redraws that card, and typing in the search no longer stutters. On phones, switching between Equipment and Stats is instant after the first visit, and the animated character pauses while it is out of sight.",
    "Pages load more smoothly on phones: the item catalog is prepared in small steps instead of one long freeze, Explore shows its builds first and fills in their stats a moment later, and the About page no longer jumps when the build count appears.",
    "The site holds up better when something behind it is slow: build and profile pages no longer hang if the database stalls, a mistyped profile link shows the normal not-found page, and item icons and character art reload faster and without errors.",
    "Explore opens faster on phones: builds further down the page are only laid out as you scroll to them, and their stats fill in without freezing the page.",
    "Loading game data is sturdier: a download that stalls on a weak connection now ends with a retry option instead of loading forever, spells update right away after a game patch, and switching languages no longer piles up memory on your phone.",
    "Build, profile and library pages are lighter and more reliable: typing a comment no longer slows the page, a failed load keeps what you had and offers a retry, follower lists load in pages, the follow button cannot double fire, switching between profiles never flashes the previous player's builds, and searching your library stays smooth.",
    "The planner reacts faster to every change: equipping, scrolling stats or renaming your build no longer redraws the whole page, slots only redraw the piece that changed, item tooltips load when you hover them, and a broken item picture now shows the slot icon instead.",
    "Guides and set pages load steadier on phones: text no longer jumps when the site's fonts arrive, small icons further down wait their turn instead of slowing the top of the page, set pages download less code, and the search palette and mobile menu load the first time you open them.",
    "The banner galleries open much faster: each card now loads a small preview (about 2 MB for all banners instead of 48 MB), while the inspect view and your profile still show the banner at full size.",
    "Damage and power breakdowns now open with a tap or the keyboard (Enter), not only with the mouse. Esc or tapping elsewhere closes them, and they fit on small phone screens.",
    "On very narrow phones (320 px) the sixth Dofus slot is no longer cut off at the edge of the workshop.",
    "When you sign in to publish a build or save a Forger result, the window now shows which build you are working on and makes clear it stays open while you sign in.",
    "On phones, inspecting an item now shows what it changes in your build right under its name, without scrolling down.",
    "Panels that load on demand (spells, PvP, sharing, compare) show a short \"Loading…\" line when they take a moment, and no longer flash it when they open instantly.",
    "On phones the workshop no longer repeats Forge, Compare and Publish at the top and bottom: they stay in the bottom bar, and your equipment starts higher on the screen.",
    "In Spanish, French and Portuguese, the item catalog is ready sooner: the translated items now download at the same time as the base data instead of after it.",
    "On very wide screens the workshop no longer stretches edge to edge: equipment and stats stay centered, so each stat's name sits close to its number.",
    "The Forger now keeps your last 3 forges: from Recent forges you can go back to their candidates without forging again, even after loading one into the planner. The results also compare better: pick a candidate and you see only the pieces that change from the masterpiece and how much each goal goes up or down.",
    "The Forger now shows up to 10 candidates instead of 5, each with how far its quality is from the masterpiece. On phones they slide sideways above the detail, so you can compare them without scrolling down.",
    "When you compare Forger candidates, every piece now shows clearly (only the ones that change are outlined), and the pieces drop into place each time you pick a candidate.",
    "The Forger's results now open with a short summary: quality, goals met, how long the search took, how many builds it tried and how many candidates it left. Each candidate shows a bar comparing its quality with the masterpiece, and \"Load this build\" is the one main button. Your recent forges show their items, quality and goals at a glance, and if you delete one by mistake you have 5 seconds to undo it. You can also choose how many candidates The Forger shows, from 1, 3, 5, 10 or 20 (5 by default).",
    "Recent forges take less room: the box starts folded every time you open the order (the heading shows how many you have), it keeps your last 3 forges, and running the same order again with the same candidates no longer adds a copy: the forge moves to the top with a ×2, ×3. When a candidate swaps a piece with a Dracorune, you now see which one and its conversion (for example Emerald Dracorune: Earth → Air), not just \"Dracorune\". A piece's rune badge no longer stays black if its image fails: it shows the generic rune, and transcendence runes show their own art.",
    "The Forger's forge scene is now centered: the anvil and hammer sit in the middle of the card instead of a little to the right.",
    "The Forger now shows its candidates one at a time. Pick a number to see each build: number 1, with the crown, is the masterpiece, and for the others a short line says how many pieces change and how much quality they give up, with the swaps one click away.",
    "While The Forger searches, if it has not found anything better for a while, a short line now suggests tempering: tempering reshuffles every piece against the others and often finds a better build than waiting. It goes away on its own as soon as something better shows up.",
  ] },
  { version: '0.4.68', date: '2026-12-27', notes: [
    "When you pin or veto a piece while The Forger is searching, the progress chart now starts from the build already on the anvil instead of saying it is waiting for the first build.",
    "The Forger keeps the build with the best quality on top (one that meets every goal always wins), and the top build no longer disappears and comes back while the search runs.",
    "In My builds, each of your builds now has Rename and Duplicate in its menu. A duplicate shows how many build slots you have left before you save it. Screen readers now read the numbers on each card with their meaning, like \"12 likes\".",
    "On a build page you can now delete your own comments; if a comment has replies, you are warned that they go too. A new Compare with my build button opens the planner comparing that build with the one you are working on.",
    "On phones, the item details that open from your equipment slots in the planner now stay inside the screen, including the Dofus row and the sidekick. Item details in the sets catalog, on build pages and in The Forger no longer get cut off on narrow screens either.",
    "The sets page opens and responds faster on phones: it is ready about 3 seconds sooner on a slow phone, and searching for a set is now almost instant instead of taking over 2 seconds.",
    "When you edit a build and share it right away, the link preview now shows the new numbers and image instead of a generic text. Pages that don't exist now show the \"not found\" message right away in your language, instead of a blank screen for a few seconds.",
    "Pages that take a moment to open now show a loading message instead of a blank screen, and so do the Spells, PvP and Share windows. If a page fails to load, you can now retry it or report the problem on Discord. Confirming your email or resetting your password now brings you back to the page and language you were on.",
    "New players get a head start: after you pick a class in an empty planner, you can load a full build forged by The Forger in one tap, choosing its element and level. You can undo it right away if you prefer to start from scratch.",
    "Links to a section of a page, like the slots on the streaks page, now open with that section in view instead of hidden under the top bar. When you pin or veto a piece and none of the builds found so far fit anymore, the Forger now says it starts over with your picks. Shared links to builds and profiles tell other sites which language the page is in.",
    "You can now pin one of your public or unlisted builds to your profile, where visitors see it first. You also get a fixed link, dofusforge.com/u/your-name/stuff, that always opens your pinned build: handy for a !stuff command in your stream chat. Private builds can't be pinned.",
    "Explore has a new \"People I follow\" tab: the latest public builds from the creators you follow, newest first. You need to be signed in to see it.",
    "The daily Almanax is now on Dofus Forge. The planner shows today's offering under your equipment: the item, how many to bring, the bonus and how long until it changes. The new Almanax page lists the next 30 days by week. You can search an item or a bonus type, copy an item's name for the marketplace, and copy a shopping list of everything you need for the next 7, 14 or 30 days. The offering changes every day at midnight Paris time, and the page shows when that is in your own time.",
    "Every public or unlisted build now has a short link like dofusforge.com/b/aB3dE9xQ that opens it in the reader's language. The Share menu lets you copy it as a plain link, as a forum post with the build card as a picture, or as a Reddit or Discord message, and shows exactly what will be pasted before you copy. Private builds have no short link, and the menu tells you why.",
    "Settings has a new \"Offers and panels\" section: you can turn off the recommended build, \"Resume your last build\", today's Almanax in the planner, the language suggestion and event announcements. Everything stays on until you turn it off, and your choice is saved on this device.",
    "The Almanax is now in the top menu, next to Events.",
    "Your pinned build now stands out on your profile: its equipment next to its main stats, characteristics and resistances, with \"Open build\", \"Open in my workshop\" and the streamer link. Its place is kept while it loads, so the page no longer jumps.",
    "Build cards in Explore, profiles and collections now count Dracorunes in their stats, so they match the build page.",
    "The site now keeps a daily count of Forger runs instead of storing every run forever: totals since launch stay exact, and old run details and notifications you already read are cleaned up automatically (unread ones after 30 days).",
  ] },
  { version: '0.4.67', date: '2026-12-27', notes: [
    "Visiting in a language other than your browser's? The first time you come, a small notice in your own language offers to switch, and it stays on the same page. Close it and it won't come back.",
    "Build pages have a Share button. On your phone it opens the share menu so you can send the build to WhatsApp, Discord or anywhere else; on a computer it copies the link.",
    "Mistyped or old links now show a \"This page does not exist\" page with links to the planner, Explore and Community, instead of opening the planner or sending you to the home page without a word.",
    "Discord update posts now show the notes in plain words and take you straight to What's New on the site, open at that version.",
    "Admins can see how many builds exist (public, unlisted and private), who creates them, and how many come in each day and per class. Figures only: nobody can open a private build through it.",
    "The Forger's result cards now open with how many of your goals are met, like \"Goals met · 3/3\". Tap Quality to read what the score means. A Quality of 0 with every goal met is now marked \"Right on target\": it means each minimum is hit exactly, not that something failed. \"Load this build\" is now the most visible button on the card, ahead of the account invite.",
    "The planner now remembers your last build on this device. If you close the tab without publishing, the next time you open the planner a small notice offers to resume it, with its class and level. It never loads on its own and never replaces a build link someone shared with you. Emptying the planner or dismissing the notice forgets it.",
    "A small dot next to What's New now tells you when there is a release you have not read yet; opening the window clears it. If the item catalog fails to load, a Retry button appears next to the error and reloads it without touching your build.",
    "Sign-in and account errors now appear in your language with a clear next step (wrong email or password, email not confirmed yet, too many attempts, connection lost) instead of the server's raw English message.",
    "Small fixes: the item catalog names The Forger instead of showing a placeholder and explains the pin button on touch screens; the comparison panel tells you exactly what is missing; wide tables on the runes page and class guides can be scrolled with the keyboard; the footer's Discord and X links are easier to tap.",
    "Links to your builds now show real numbers in their preview on Discord, WhatsApp and other apps: AP, MP, range, HP, the main elements and the main set, in the language of the link.",
    "When you edit one of your published builds, you can now choose between updating it or saving your changes as a new build, leaving the original as it was. The new build counts toward your build limit.",
    "Explore now remembers where you were: after opening a build, going back (or using its Explore link) brings you to the same filters, the same number of loaded builds and the same spot on the page. You can also filter builds by level, from 1 to 200, and every card now shows the build name first, then the author, class and level.",
    "New streaks guide: it explains how each day counts (00:00 UTC, shown in your local time), when a streak breaks, how many build slots it adds (50 to start and 1 more every 5 days, no cap) in a table, which frames and portraits your record unlocks, and what you keep if the streak breaks. Find it in the footer, the menu, your account and your profile.",
    "Admins get much deeper site analytics: growth, retention, engagement, the Forger and moderation over 7, 30 or 90 days.",
    "Special portraits, scenes and frames now load with the site itself instead of being requested again on every visit and every time you return to the tab. What you have unlocked or claimed is still checked live, though switching back and forth between the game and the site no longer asks again if less than five minutes have passed.",
    "If Explore can't load the builds, for example because of a connection problem, the ones already on screen stay there, with a notice and a Try again button. The notice also tells you when they belong to your previous search.",
    "Only public builds earn Community points now. Private and unlisted builds still use a slot but never add to the weekly board, and anything that happened on a build before you published it doesn't count either. If you switch a build back to private or unlisted it stops counting, and when you publish it again only what happens from then on counts. Your profile shows how many of your builds aren't public yet. A remix only gives its original author points if the remix is public too.",
    "On phones and tablets, keep a finger on a piece in the Forger to veto it, and tap it to pin it. Before, vetoing needed a right click, which iPhones can't do, and the hint still talked about right clicking.",
    "Every build now says which language it was written in. When you publish, the language you use the site in is picked for you, and you can change it. Cards and build pages show a small ES, EN, FR or PT badge, and Explore lets you filter builds by language. Builds published before this have no language and appear under Any language. When publishing you also see how many build slots you have used and how many are left.",
    "When you publish or update a build, the slot count and the Cancel and Publish buttons now stay at the bottom of the window, so you no longer have to scroll down to find them.",
  ] },
  { version: '0.4.66', date: '2026-12-25', notes: [
    "The Community podium highlights first place in copper. On a phone you see the leader first, and you can expand the activity behind the top three creators’ scores. Each visit shows the podium in front of a different Dofus location, picked at random from the 88 profile banners.",
    "What's New now reads in your language: Spanish, French and Portuguese join English, and every note since 0.1.0 was rewritten in plain words, without code names. A note that is not translated yet shows in English.",
    "French: the Magesmithy tab is called Forgemagie, as in the game, instead of Forgesort.",
    "French and Portuguese: the mount filters in the catalog and the Forger show the right names (Muldo and Volkorne were swapped in French; Portuguese now says Dragoperu, Marmula and Vulkórnio).",
    "Clicking the logo or Reset build no longer loses your build for good: a notice lets you undo it for 8 seconds, and Ctrl+Z brings it back too, still linked to your published build.",
    "Event dates now show in your own time zone instead of UTC, with a countdown to when an event closes or opens. On its last day the countdown stands out.",
    "If you are not signed in, a small notice now tells you when an event is on, how long it lasts and that a free account is needed to claim its reward. You can hide it, and it stays hidden for that event.",
    "After you claim an event gift, its button now takes you straight to the Appearance section of your profile, with the portrait you received open, instead of the events list.",
    "Your streak panel now says at what time, in your own time zone, the streak day changes.",
    "When a build, profile, collection or library list fails to load (a connection problem, for example), the page now says so and offers Try again, instead of claiming it doesn't exist or is empty. A comment that fails to post shows an error and keeps your text, and opening or restoring a version that fails now tells you.",
    "New Community page: see who the community followed this week on a podium, check the longest active streaks, browse every player as a card (public builds, likes received and streak; sorted by builds, streak, newest or name) and find anyone by name. Your public builds earn points when other players view (1), comment (2), like (3), rate (1) or remix them (5), plus 1 for each day you visit that week, up to 7. Your own actions never count, and the week restarts every Monday at 00:00 UTC. You'll find it next to Explore in the menu, and Explore and Community now link to each other.",
    "Player cards in Community now show a player's rank, when they have one, right under their name.",
    "Player profiles now show the views and remixes their public builds received. On your own profile, a card only you can see counts all your builds (public, unlisted and private) and how many of your build slots you are using.",
    "A player's profile now lists their public builds newest first, so you see what they are working on right now. A new Sort menu also orders them by most liked, top rated or most viewed.",
    "Admins can now open the analytics of each event: how many players could claim it, who claimed it and who never did, what they chose and how many claims came in each day.",
    "Top rated now takes into account how many players rated a build: a build with a single 5-star rating no longer jumps ahead of builds that many players rated 4.9, and builds with the same rating show the one with more votes first. The stars you see are still the real average.",
  ] },
  { version: '0.4.65', date: '2026-12-23', notes: [
    "Heals you add to the Forger now start at a minimum of 50 instead of 75.",
    "The Forger's final result now tries changing two pieces at once. After the last tempering, the three best builds of each engine thread pair up their most promising single changes (two pieces of another set, for example). A piece-by-piece polish never finds these when neither change pays off on its own. The new build sits next to the one it came from, so the final rune placement keeps whichever of the two is better. On 79 bench orders × 3 seeds, 7 results came out higher (up to +2.1%, on 5 orders) and none lower, at a cost of about 20 ms at the end (60 ms at worst). The search itself hasn't changed",
  ] },
  { version: '0.4.64', date: '2026-12-22', notes: [
    "The Forger searches a little faster and finds the same results. Its memory of builds it has already scored no longer empties all at once when it fills up (it only drops the older half), and the children of each generation, which rarely repeat, get a small memory of their own so they stop pushing the polishing's builds out. On 79 bench orders the builds and scores were identical, and every order scored fewer builds from scratch (0.5 to 8.3% fewer, 5.5% on average). It costs about 1 MB more per engine thread",
  ] },
  { version: '0.4.63', date: '2026-12-22', notes: [
    "After user review, we redrew the pointing arm of the fourteenth-face male Cra and the hand gestures of the female Enutrof and Ouginak. The approved female Huppermage fix stays, and the original artwork, exact prompts and every rejected attempt are kept",
    "Each class guide tells you what changed for the class in the current patch: every spell whose AP cost, range, casts per turn, critical chance, damage or heals changed since the previous patch (before and after), plus the spells that were added or removed, with a matching question in the FAQ. In 3.8 no spell changed its numbers since 3.7.14.18, and Bellaphone is new. This updates with every game data refresh",
    "Class guides now list gear by level, worked out by the Forger. For every element the class has damage spells in, you get a build at levels 20, 50, 80, 110, 140, 170 and 200, plus a PvP one at 200, each with its items, the sets they complete and its AP, MP, characteristic and HP. Builds below 200 skip exos, transcendence runes and Dracorunes, and every one of them opens in the planner with its runes and characteristic points. They get forged again whenever the game data changes",
    "Class guides are now full guides built from the game's own data. They cover how Ankama presents the class (its roles out of 10 and its complexity), which element its damage spells favour from level 20 to 200 along with their best damage per AP, every spell next to its variant with the level each one unlocks at, and answers to the usual questions (best element, element while levelling, role, difficulty, variants, set at level 100). Each guide is regenerated with every game patch, and a player of the class can add signed notes to it",
    "Thirty-eight profile portraits add the fourteenth in-game face for 19 classes, male and female, for 552 portraits in total. Bellaphone keeps its ten available faces, and New highlights the fourteenth-face collection. Earlier portraits, banners and saved choices are kept",
    "Every first image and exact prompt is kept, each with its own native, enlarged-hand and circular-crop observations so the user can choose. Specific anatomy and fidelity issues stay documented and are only edited on request",
    "The Forger's final result places runes better. Once the search ends, each item in the builds it hands out tries every rune and pro exo it can take, with the other items kept and points re-decided, and a change is only kept when the build scores higher without meeting fewer minimums. (On an order no build can fully meet, a higher score that drops a minimum doesn't count as better.) On 79 bench orders × 3 seeds, 60 of 237 results came out higher (up to +6.7%, most by +0.1 to 1%) and none lower, for about 10 ms more at the end. The search itself hasn't changed",
    "Adding a stat to the Forger now gives it a usual minimum you can change: 4500 HP, 1250 in each characteristic, 300 Wisdom, 6 Range and 6 Summons, 75% Critical, 150 elemental and Critical damage, 40 fixed and 30% resistances, 100 Critical and Pushback resistance, 2000 Initiative, 200 Prospecting, 100 Lock and Dodge, 85 AP/MP Parry and Reduction, 75 Heals, 300 Pushback damage and 5000 Pods. Power and general Damage still start at 0 and show a warning: a minimum on them usually makes the result worse, so they work better with Max",
    "5 more hats, capes and shields now show on the animated character (Billalo, Voyager Portal, Chipped Hoplon, Elil Wings, Elil Escutcheon). 22 others added since the last pass stay undrawn so they don't show the wrong shape",
  ] },
  { version: '0.4.62', date: '2026-12-21', notes: [
    "You can sign in with Discord, next to Google on the sign-in form. An account created this way is asked to pick a username, just like a Google account, and the account page shows \"Signed in with Discord\" when that applies",
  ] },
  { version: '0.4.61', date: '2026-12-20', notes: [
    "Fixed missing fingers on the thirteenth-face male Pandawa, female Ouginak, male Forgelance and female Feca portraits, and redrew the male Cra's grip on the compass with a natural opposed thumb. The original artwork, rejected attempts and exact edit prompts stay archived",
    "Thirty-eight profile portraits add the thirteenth in-game face for 19 classes, male and female, for 514 portraits in total. Bellaphone keeps its ten available faces, and New highlights the thirteenth-face collection. Earlier portraits, banners and saved choices are kept",
    "Every first portrait, exact prompt and individual enlarged/circular review note is kept for the user to choose from. Further edits happen only on request",
    "The Forger has a Turbo switch below the intensity. On a computer with a spare core, it adds one more thread that keeps polishing the best builds while the search runs, using about 90 MB more memory. On 15 hard orders, 80% of searches met every minimum after 3 seconds (66% without it), and the slowest ones found their first such build in 3.3 s instead of 6.1 s. The search itself is the same either way, and the polisher only adds builds that meet as many minimums, so nothing gets worse. It's off by default and not available on phones, tablets or computers without a free core",
  ] },
  { version: '0.4.60', date: '2026-12-20', notes: [
    "When a piece has a Dracorune applied, its item sheet shows a Dracorunes section right below Magesmithy, listing each stat the conversion actually changed with the old value crossed out next to the new one. A forged stat the conversion didn't touch (a flat spell damage % bonus, for example) no longer shows up again in Effects as if it were part of the item",
    "That Dracorunes section also appears on the item's hover card: on an equipped slot, on a published build and on the Forger's result pieces",
  ] },
  { version: '0.4.59', date: '2026-12-20', notes: [
    "The Forger searches up to about 10% faster and its engine starts about 10% sooner (up to 22% with pro exos), with exactly the same builds. The results shown during the search are only recomputed when a new build gets in, the engine no longer copies every set for each result, and browsers that support it (Chrome, Firefox, Safari 16.4 and later) run a SIMD build of the engine",
  ] },
  { version: '0.4.58', date: '2026-12-20', notes: [
    "You can pin or veto a piece on the anvil while the Forger is still searching. The search rebuilds around it right away, starting from the builds it already found, instead of waiting for the next forge. Several clicks in a row cost a single restart, and with Dracorunes the prepared catalog is reused, including when you veto a piece and forge again",
    "The damage guide now doubles as a damage calculator guide. A new section shows how to calculate your spells' damage in the planner, and its button opens the planner straight on Spells and weapon (if you have no class yet, it opens as soon as you pick one). The guide's title mentions the formula and the calculator, along with the current Dofus patch",
    "When two pieces give your order the same result, the Forger now keeps the one without maluses on stats you didn't ask for: for example, the Vulbis Dofus over the Voyager trophy (−30 dodge and lock) or a Prysmaradite with a malus, for the same MP. Your order never scores lower because of it",
  ] },
  { version: '0.4.57', date: '2026-12-19', notes: [
    "The forge has a small burning brazier and faint heat waves rising from it. Tempering stops the hammer, lets out one short puff of steam and cools the piece from orange to steel grey while the brazier stays lit. The transition finishes within the quick run and respects reduced motion",
    "The forge feels more alive. Impact sparks mix small chips and short trails, with extra sparks when a better build turns up. Three faint embers rise from the hot piece, which glows brighter for a moment and casts warm light on the anvil at each strike. Every effect respects tempering and reduced motion",
    "The Forger's animation lifts the hammer slowly, speeds up on the way down and adds a short rebound, hitting the piece exactly. Sparks follow the same timing and start at the point of impact, so a change in heat or a better build no longer knocks them out of sync. The anvil stays rigid, the hammer stops while tempering, and every effect respects reduced motion",
    "On request, we refined the hands of the twelfth-face female Steamer, Osamodas, Pandawa, Sacrier and Xelor. The revised Osamodas holds the feather in a compact grip. The first originals, rejected variants and exact edit prompts stay archived",
    "Thirty-eight new profile portraits add the twelfth in-game face for 19 classes, male and female, bringing the gallery to 476. Bellaphone keeps its ten available faces, and New highlights the twelfth-face collection. Earlier portraits, banners and saved choices are kept",
    "The portrait originals, exact prompts and individual enlarged/circular review notes are kept for you to choose from. The first twelfth-face female Eniripsa stays selected as requested, and further edits only happen on request",
    "The Forger has a new score chart under the furnace: a solid step line, the gain since the first build, goal milestones, and exploration with the pointer or keyboard. The chart keeps following the elapsed time through plateaus, handles negative scores, and fits mobile and both themes, using the existing typography with no decorative cards, gradients or effects",
    "The pieces in each Forger result now work like your worn pieces in the order: click one to pin it for the next search, right click to veto it, and click again to undo. A vetoed piece is greyed out and shows the veto mark",
    "The Forger is sturdier and starts sooner on phones. Every engine thread starts loading while the Dracorunes are being prepared instead of afterwards, and the time limit only counts the search, not the preparation. The page redraws the search four times a second instead of on every report. If a thread stops (a phone closing it to free memory, or a failed engine), the whole forge no longer stops or freezes: the other threads carry on and whatever it found is kept",
  ] },
  { version: '0.4.56', date: '2026-12-18', notes: [
    "The Forger starts much sooner. Its engine now reserves the memory it needs in one go instead of growing it bit by bit while reading the item catalog, which could copy that memory over and over. With Dracorunes and pro exos, building the engine took 9.5 s on a PC and now takes 0.5 s, and other orders start about a third sooner. The builds it finds are exactly the same",
  ] },
  { version: '0.4.55', date: '2026-12-18', notes: [
    "New Rune weights page in all four languages. It covers the weight of every rune, the 101 limit per line and per item, what still fits after an AP, MP, Range or Summons exo, the three ranks of every transcendence rune and what each of the six Dracorunes converts (with their official names and icons), plus common questions. You'll find it linked from the footer, the menu and the home",
    "Class guides now answer which element to play using real data: the class's damage spells by element and the community builds by element. In Spanish and Portuguese they also give the class's French and English name (Yopuka is the Iop)",
    "Titles of class guides, set pages and the sets list name the current game patch (Dofus 3.8) and follow it automatically. The home title adds \"builder\" in English and \"simulateur de stuff\" in French, since those are the names players search for",
    "The damage, Forger and how-to-use guides show who wrote them, when they last changed and which game data they describe, with a breadcrumb back to the home. Search engines get the same details as article data",
    "Set pages without community builds no longer show an empty builds section (the Try in the planner button stays at the top), and item icons keep their space while they load",
    "The text about Dofus Forge at the bottom of the planner is folded into a single line that opens when you click it. It was also rewritten: how to make a build, exos, Dracorunes, The Forger, the damage simulator and seven common questions",
  ] },
  { version: '0.4.54', date: '2026-12-17', notes: [
    "Adjusted the hand in the eleventh male Sacrier's V-sign: the back of the hand now faces outward and the palm faces his chest, with the wrist in line with the forearm. The earlier palm-out versions and their exact prompts stay archived",
    "Refined the eleventh-face Enutrof's key pinch and both of the male Steamer's hands. The female Forgelance's thumb is now hidden behind the cup to match the perspective. All replaced artwork and exact edit prompts are kept",
    "Fixed the eleventh-face hands of the male Eliotrope, male Ouginak and female Forgelance, the back of the hair on the female Eliotrope and Steamer, and the male Iop's eyes. The floating Eliotrope prop nobody asked for is gone. Original artwork and exact edit prompts are archived",
    "Pages no longer fail to start for some visitors and search engine crawlers. Cloudflare adds a hidden link for unverified bots, and it clashed with the page's own first link, which made the site rebuild itself from scratch",
    "Search results read better in all four languages. The home, class guides, set pages, the sets list and the guides have new titles and descriptions that fit in Google's snippet, and set pages sum up their three main bonuses",
    "Class guide headings read \"Feca build Strength\" (or the equivalent in each language) instead of running the class and the element together",
    "Once the planner page loads, it keeps a single class picker and equipment grid, so each section heading shows up only once. Until you pick a class, the logo links to the clean home address",
    "The footer links to the same page in Español, English, Français and Português, so every language version can be reached with a plain link",
    "Structured data follows the page language. The home describes the app with its localized description and share image, and every page states its name, its language and the site it belongs to",
    "If you don't have an account, pages no longer download the sign-in library or check for cosmetic drops, so the planner and set pages load lighter. Drop popups and the gift button are for signed-in players. Events still lists every campaign, and claiming asks you to sign in",
    "Thirty-eight new profile portraits add the eleventh face for 19 classes, male and female, bringing the gallery to 438. Bellaphone keeps its ten available faces, and New highlights this batch",
    "Twenty new location banners take the landscape gallery to 88, with game-client references, individual compositions, zoom previews and labels in all four languages. Existing portraits, banners and saved choices don't change",
    "Under the planner, the home now explains what Dofus Forge is: its features, links to all 20 class guides, the sets and the guides, and the frequently asked questions (which used to be only on About). In French it's introduced as a \"stuffeur\"",
  ] },
  { version: '0.4.53', date: '2026-12-17', notes: [
    "The Forger starts much sooner with Dracorunes on. Preparing every forged piece is about 4 times faster, happens once instead of once per thread, and shows its progress. Forging the same order again skips it",
  ] },
  { version: '0.4.52', date: '2026-12-14', notes: [
    "Set and class link previews refresh again after a game data update. Since 0.4.51, the nightly card job had been stopping on the new class crest folder",
    "Choose your main is a permanent event in Events: pick one complete class set of portrait, banner and frame, once per account, with no popup at the start. All 20 classes have artwork based on references and their own frames, including the lance vessel, cosmic core and draconic spirit for Forgelance, Huppermage and Bellaphone",
    "The reviewed portraits and matching frames for all twenty classes now replace the main event artwork. The Rogue and Masqueraider banners match the references they were given. Previous artwork and exact prompts are archived, and class choices already made stay as they are",
    "You can preview every portrait, banner and equipped frame before confirming your choice. Admins can set up permanent campaigns, complete reward sets and options on hold. Existing seasonal claims and rewards are kept",
    "Iop's divine portrait now has the canonical fully red face with its two upper eyes, and no second human face underneath. Earlier Iop and Cra variants, exact prompts and individual review notes are kept",
    "Forty new profile portraits add the tenth face and hairstyle for all 20 classes, male and female, bringing the gallery to 400. You can preview this batch under New, and earlier portraits are still available. Bellaphone now has all ten faces for both genders",
    "Fixed the right hand on the tenth female Steamer portrait: both crossed gloves show four long fingers over the opposite arm, with the thumbs behind. Its original artwork and edit prompt are kept",
    "Admin rank history shows each member's exclusive portrait as well. Members wearing an emblematic reward used to appear with just their initial",
    "Fixed the ninth-face hands for the male Sadida, female Ouginak, male Masqueraider and male Feca: missing fingers are back and the scroll grip no longer looks like six digits. Their faces, poses and framing are unchanged",
    "Forty more profile portraits add the ninth face and hairstyle for all 20 classes, male and female. The eighth and ninth faces come in the same release and appear under New. Earlier portraits are still available",
    "Forty new profile portraits add the eighth face and hairstyle for every class, male and female, in the usual outfit and each with its own Forge ink-and-watercolor composition. Preview them under New. Earlier portraits are still available",
    "If you joined with Google, the Security tab in Your Account shows \"Signed in with Google\" next to your sign-in email, so you know which method unlocks your account",
  ] },
  { version: '0.4.51', date: '2026-12-13', notes: [
    "Fixed the back of the sixth female Bellaphone portrait: a rounded fold in the clothing looked like an extra chest. The original face, hairstyle and over-the-shoulder pose are kept",
    "New Year 2027 brings exclusive Bakara and Percedal portraits, two new scenic banners and a Midnight frame engraved with 2027. Claim one portrait and one banner separately on December 31 and January 1 (UTC), and the rewards are yours for good",
    "Fourteen new Bellaphone profile portraits: male and female versions of faces 1 through 7, in the usual outfit and the Forge ink-and-watercolor style. You'll find them all under New in the profile style gallery",
    "Bellaphone has its own animated 3D character model in The Forger and the build view, like every other class, instead of the flat fallback",
    "Two new poses you can preview for each class: the battle-entrance transition and the combat stance (en garde). You can pick them separately, alongside idle, walk and run",
    "After a game patch, the character assets (looks, gear, animations) can be resynced with a single command, and a scheduled task checks for new Dofus client versions on its own",
    "Fixed a bug where one class failing to load its 3D model (as Bellaphone briefly did) quietly sent every other class back to its flat portrait too, until the page was reloaded",
    "Each class shows its own faint crest behind its character in The Forger and the build view (crossed arrows for Cra, a dragon for Bellaphone, and so on)",
  ] },
  { version: '0.4.50', date: '2026-12-13', notes: [
    "You can sign in or create your account with Google: \"Continue with Google\" is at the top of the sign-in window. The first time, you pick the username other players will see, and it's never taken from your email. If you already have an account with that email, Google signs you into it and your name stays the same",
    "The Privacy Policy now says what Google sends when you sign in with Google: your email, name and profile picture (the name and picture aren't shown on your profile). Signed-in accounts are asked to accept the updated policy once",
    "The profile style gallery scrolls as a whole on computers too. On a laptop-sized window, the search and filters used to take up the space and only a thin strip of portraits could scroll",
  ] },
  { version: '0.4.49', date: '2026-12-12', notes: [
    "Sharing a public profile link (/u/name) shows a preview card in Discord, WhatsApp and other apps, the same way a shared build does. It shows the profile's banner, its portrait in its frame, name, rank, bio, public builds, likes received, followers and best streak. The link's title and description use the profile's name and bio",
    "The Forger picks exos better. The build it hands out tries every allowed combination of AP, MP, Range and Summons exos and keeps the best one, so an exo goes to the minimum that matters most (or the one it completes) instead of always going to AP first. It also adds an exo when a piece you wear needs one, such as a weapon that asks for one more MP",
    "The Forger: a pro exo that would go over the 101 limit at its full value now takes the biggest value that fits (+3% where +5% wouldn't) instead of being dropped",
    "The forge guide explains how The Forger works inside (Rust compiled to WebAssembly, how it searches and scores a build, the final polish and the bench it's measured against) and how to compare it fairly with 14 other community optimizers, linked with their logos: same order, same rules, and the final stats rather than each tool's score",
    "The site's text no longer uses long dashes, so sentences read as plain sentences in all four languages, and page titles end in \"| Dofus Forge\"",
    "Security updates for the site's routing and build tools",
    "The \"Explore builds\" button on a profile that doesn't exist is readable again. Its text was the same color as the button",
  ] },
  { version: '0.4.48', date: '2026-12-11', notes: [
    "On phones, the item search and the sets catalogue scroll as a whole. With the filters open, the search and filters move out of the way so the results get the screen, instead of a thin strip at the bottom",
    "Build cards in Explore and on profiles show every tag the author picked (up to five) instead of just the first three",
    "The sign-in button no longer goes missing when the saved session check never answers. After a few seconds the header shows \"Sign in\", or your account while its profile finishes loading",
  ] },
  { version: '0.4.47', date: '2026-12-11', notes: [
    "On phones, the profile style gallery (portraits, banners and frames) scrolls as a whole: the search and filters move out of the way so the pictures get the screen, and the tabs stay on top. Opening a portrait starts at its top, and going back takes you to where you were",
    "When you create an account, or reset or change your password, the form lists what the password needs (length, a lowercase and an uppercase letter, a number and a symbol) and ticks each one off as you type, in your language. Before, a missing symbol only showed up after you submitted, as the server's error in English",
    "When you change or reset your password, the second field tells you whether both passwords match as you type, instead of only after you submit",
    "The profile style gallery opens faster, especially on phones. It shows the first pictures right away and adds the rest as you scroll, or when you press \"Show more\"",
  ] },
  { version: '0.4.46', date: '2026-12-10', notes: [
    "A build's page, its card in Explore and My builds, the compare view and its share image now apply the build's own Dracorunes. Before, they showed the stats without them (or with the ones open in the planner), so characteristics, elemental damage and resistances could differ from the planner",
  ] },
  { version: '0.4.45', date: '2026-12-10', notes: [
    "The Forger no longer freezes the page when you light the forge with Dracorunes on. The optimizer's workers now prepare every forgeable piece themselves, and that preparation is also up to ten times faster, with the same results",
    "The Forger can add a Summons exo (+1 Summons on a piece that has none) where it completes a Summons minimum. It's off by default: turn it on next to the AP, MP and Range exos",
    "The Forger: the smith's scale shows its ten heaviest stats, with a \"Show all\" toggle for the rest of a long order",
    "The Forger: right click a piece under \"From your gear\" to veto it, and right click again to lift the veto. Left click still pins it",
    "Opening a build from Explore (or any new page) starts at the top of the page, and going back takes you to where you were",
  ] },
  { version: '0.4.44', date: '2026-12-08', notes: [
    "When you load a build, the Forger applies the result's Dracorunes, so the planner and its share link include the conversions in the displayed stats. Dracorunes on kept items stay in place.",
    "The Forge skips Dracorune conversions for items marked incompatible in Dofus 3.8. When you open an older build, the planner also clears those conversions and keeps the items and their regular forgemagic.",
    "The Forger: after a forge, visitors without an account see a small \"Keep this build\" note under the masterpiece. \"Create account\" loads the result into the planner and opens the access window on sign-up, so you can save the build to My builds and share it. \"Not now\" hides the note until the browser closes. The Forge itself never asks for an account",
    "Guides: The Forger's guide has a new Dracorunes (Dofus 3.8) section explaining what the four elemental runes, Ivory and Ebony change, and how to use them in the planner and in the Forge's search. How to use mentions the new Dracorunes tab, and the Forge option no longer says it switches itself off before the 3.8 launch",
    "Bellaphone: the spells panel says what isn't simulated yet for the new class (auras, lineages, unlocks, turns and the reactive damage of the ultimates) and that healing and shields keep their base values. Its spells still show their damage with your stats",
  ] },
  { version: '0.4.43', date: '2026-12-08', notes: [
    "Some new Dofus 3.8 items (the Guira Hammer, for one) had a broken icon because DofusDude only has their small 64 px image. When the large icon is missing, the site now uses that one instead",
  ] },
  { version: '0.4.42', date: '2026-12-08', notes: [
    "Dofus 3.8: the six Dracorunes show their icons and descriptions in the planner's Dracorunes tab, on the piece's slot and in item cards. In the game data they're resources, not equipment, so they were never downloaded. They now come in with every data update",
    "The Forger: a piece the search converted with a Dracorune now shows on the result card, with its icon, its hover card and the rune on it. Before, it was missing from the card (\"Load this build\" already applied it correctly)",
    "Dofus 3.8 passives: the Crimson and Turquoise Dofus stack up to 10 times again (+1% final damage each), as their text says. The new game data had capped them at 1. You can switch on the new Source Dofus in the passives panel (+30% resistances below 50% HP)",
  ] },
  { version: '0.4.41', date: '2026-12-05', notes: [
    "The Forger: hovering a piece of a forged build shows its full item card, the same one the planner uses. That includes effects, weapon attack, conditions and the magesmithy the result puts on it (AP/MP/Range exo, transcendence rune or pro exo), or your own runes on a kept slot, plus the chosen legendary bonus on the companion. Before, the icon only showed the item's name",
    "Game data is up to date again (Dofus 3.7.14.18). The hourly refresh had been failing at the class-allowlist sync ever since that step was added: the script passed the database URL to psql in a form it doesn't read as a connection string, so psql tried a local socket instead. It now passes the connection details to psql one by one. Pushing the refreshed data to main also needed the admin bypass on the review ruleset widened from pull requests only to always",
    "Production deploys now retry by themselves when Cloudflare's asset upload rejects some batches, which is what kept the 3.7.14.18 data from going live. The deploy re-runs up to three times, and each retry only uploads the files that are still missing",
  ] },
  { version: '0.4.40', date: '2026-12-04', notes: [
    "The commit step of the hourly game-data refresh had been quietly broken since 2026-10-29. That day, two branch rulesets were added to main with no bypass for the automated bot account, so every hourly run since then either skipped its push (nothing new to commit) or failed outright. It now pushes with a repo admin token instead of the default bot token, which the rulesets' existing admin exemption already covers",
    "The class sync script now logs the real underlying error (and any psql error output it captured) when it fails, instead of one generic message, so the next time it happens the actual cause shows up instead of being swallowed",
    "Fixed a false positive in the new unmapped-effects check that shipped in 0.4.39. A weapon's own attack effects (\"Water steal\", \"Neutral heals\") were flagged as unrecognized stats, even though the engine already leaves them out of passive stat totals correctly. No stat calculation changed: only the check's own blind spot was fixed",
    "Community events support scheduled gifts, permanent cosmetic ownership and reward choices made independently. Existing streak rewards and profile choices are kept.",
    "Christmas 2026: on December 24 UTC, choose one Kerub or Evangelyne portrait and, separately, one banner, plus a shared holly frame. Kerub gets his own laughing portrait and a snowy outdoor shop scene. Thanks to Mejor Amiguita ~ Isa (isasslita) for the reward-choice idea.",
    "Portraits, banners and frames have their own Appearance tab, which you save or discard on its own. You can filter cosmetics by streak or event origin, preview designs you've unlocked, and keep identity edits separate. Event names and artwork details come from the translations saved in administration.",
    "Administration can create, duplicate, schedule, pause and archive cosmetic events. Admins can set up reward groups and audiences, preview the claim experience, register published artwork, and grant cosmetics directly with a private audit history.",
    "Events lists current, upcoming and claimed campaigns. Active drops you haven't claimed can open from any page. You can look at the full reward illustrations without changing your choices, then check the gifts you picked before claiming.",
  ] },
  { version: '0.4.39', date: '2026-12-03', notes: [
    "Groundwork for the live launch of Dofus 3.8 (expected 2026-12-08): the AP/MP/Range/Summons caps, primordial-set mechanics and Dracorunes engine logic are now in the main codebase, behind a single version check that stays closed until the game catalog itself reaches 3.8. None of it is active yet, and the engine behaves byte for byte as before. Nothing changes for players until Ankama's own data update opens the check automatically",
    "A new check in the hourly data refresh flags any item or set effect stat the engine doesn't recognize yet, so a future game update shows up as a visible warning instead of being quietly miscalculated",
    "Rust optimizer (The Forger): the catalog data it receives for items and sets now carries the Dofus 3.8 fields next to the existing ones, all optional and not used by the engine yet",
    "Rust optimizer (The Forger): the Dofus 3.8 hard caps (AP/MP/Range/Summons) and primordial-set mechanics are now built into the production engine's search and final result, matching the logic already validated in the planner. They're still inactive: nothing sends the cap and Dofus fields until the version check opens, so every existing test (82 Rust tests, including 5 new ones covering item and set-tier caps and primordial non-stacking with real set and Dofus ids) and the wasm release build are byte-identical to before. Dracorune-specific matching and forging overrides stay in beta for a later step",
    "Rust optimizer (The Forger): Dracorune forging is built into the same engine. Wherever matching items mattered (banned items, removing duplicate required items and rings, set membership, primordial-set ownership checks), a forged item is now matched by its base identity instead of its own id, so the search treats two forged copies of the same base item as one. A forged item can have its own fixed menu of runes and pro exos or be locked out of forgemagic entirely, and a \"required\" item opens back up to the search when a stronger forged version of it exists, so the optimizer can pick the best forged variant instead of the exact one named. This also fixes a hidden gap left by the caps work above: domination pruning is now skipped whenever any item has its own stat caps, since it only looked at raw stat totals. Still inactive, since nothing sends the forging fields until the check opens. Verified with 7 new Rust tests (88 total) plus the full wasm release build",
    "The magesmithy window gets a new Dracorunes tab on every forgeable slot (hat, cape, amulet, rings, belt, boots, weapon, shield): pick one of the 6 forging conversions, preview the piece's stats before and after, and apply or remove it. Weapons that can also take the existing elemental transform keep that control in the same tab. It's all inactive and hidden for now: the tab and the logic behind it only switch on once the version check opens at Dofus 3.8, and until then every build behaves exactly as before",
    "The Forger's automatic search can pick forging conversions on its own. Before the catalog goes to the Rust optimizer, every eligible item is expanded with its possible forged variants, and whatever the search returns is mapped back to the real item plus the conversion that produced it. Locked slots where you applied a conversion by hand (in the Dracorunes tab above) stay forced to it, and free slots can take whichever variant scores best. Still inactive: this expansion only runs once the version check opens, so every forge behaves exactly as before until then",
    "Dracorunes interface polish and a real saving fix. A converted piece shows a small \"applied\" badge (with the actual Dracorune's icon) on its equipment-grid tile, its hover card, the sheet that opens on click, the magesmithy window header and the read-only published-build view, the same way the forgemagie indicator works. Fixed a capitalization mismatch in real item data (\"Air damage\" vs \"Air Damage\") that quietly dropped elemental damage lines from Ebony and element conversions on some items. The Forger's automatic Dracorune search has its own on/off checkbox in the optimizer panel. Most importantly, an applied Dracorune now survives saving a build, sharing its link, and undo/redo. Before, all three quietly lost it, while every other customization (runes, forgemagie name, weapon transform) already carried through the same paths. Still inactive until the version check opens",
  ] },
  { version: '0.4.38', date: '2026-12-03', notes: [
    "Builds show the Dofus version they were created in, under the title and on community and library cards, using the 0.4.0 visual style in all four languages. The detail view tells you if the build was saved later, and publishing shows the game data version that will be used",
    "New publications keep their original game version through edits and restores, in a field the server protects, and remixes get their own origin. As requested, existing builds without a recorded origin are set to Dofus 3.7.12.12, the current game catalog version. This one-time baseline keeps recorded origins, last-save versions, equipment, dates, counters and history. It needs two database updates (one adds the origin, the other fills it in for existing builds), and reading builds keeps working until they're applied",
  ] },
  { version: '0.4.37', date: '2026-12-03', notes: [
    "A charged spell's notes (Atonement Arrow and the like) are now folded behind a small arrow and split into one line per charge tier (\"Charge 1: …\", \"Charge 2: …\") instead of one folded \"up to X\" range",
  ] },
  { version: '0.4.36', date: '2026-12-02', notes: [
    "Fixed Explore: the build list only ever showed the snapshot taken at the last deploy, so builds created since then didn't appear until the next release. It now refreshes from live data as soon as the page loads, quietly and without a loading flash",
    "The spell list in the Forger's damage mode: the Neutral element's icon shows up (its PNG mapping was missing), each spell's AP cost and critical chance have their own icons, and clicking an element under \"Select\" filters the list to that element's spells, with the rest tucked under a \"show more\" toggle. A spell's extra notes (delayed hits, poison, charged tiers…) are folded behind a small arrow instead of always showing inline",
  ] },
  { version: '0.4.35', date: '2026-12-01', notes: [
    "The Forger: new damage mode. Pick the spells you hit with (a Spells tab lists all of your class's spells, hardest hitting first with your build, and ticks the ones your build plays) and the Forger finds the piece that deals the most damage with them once every minimum is met. Characteristic points, transcendence runes and the pro exos you allow are chosen for damage",
    "Damage mode counts the guaranteed hit of each cast. Delayed hits (Persecuting Arrow out of sight), poison, splash on other cells and branches that only apply a state are shown separately, random hits (Topkaj) count their average, and charge spells count uncharged. You can use normal, critical, or both weighted by your real critical chance, and each result shows every spell's hits next to your current build",
    "Spells sheet: delayed hits (Persecuting Arrow, Sword of Judgement, Xelor's Sandglass…) show under their own label and are no longer added to the spell total",
    "Damage mode is included in shared orders. The stats search works exactly as before",
    "The Forger: pet legendary bonuses are now searched like everything else. All 11 bonuses with a stat are listed under Pets/Petsmounts passives. The Forger can put a pet or petsmount in the mount slot itself (you don't need to wear one), tries every bonus you ticked there on each such build and keeps the best, including the Kanig and Boowolf % final damage in damage mode. A build without a pet or petsmount gets no bonus, and with nothing ticked none is tried. This replaces the old sweep that ran one full forge per bonus",
    "The Forger: characteristic points that no goal or spell can use anymore (say 1 point left while Agility costs 4) now go into Vitality instead of staying unspent",
  ] },
  { version: '0.4.34', date: '2026-11-30', notes: [
    "Updated the website's share preview in all four languages with the selected Cra build, real Dofus equipment, The Forger, magesmithy and streak rewards. New image URLs make previews refresh when social crawlers come back to the page",
    "The Forger: pro smithmagic caps for melee/ranged resistance and spell, weapon, melee and ranged damage now go from 1 to 5%, with 2% selected by default. Custom caps are saved and shared with the order",
  ] },
  { version: '0.4.33', date: '2026-11-29', notes: [
    "Equipment changes are easier to follow. Icons settle into place when equipped, fade between replacements and fade out when removed. A copper outline and soft tint briefly mark the slot that changed, while its size and labels stay put",
    "Equipment transitions follow the Tinta and Mineral themes on desktop and mobile, respect reduced-motion settings, and handle quick changes without replaying effects that are out of date",
  ] },
  { version: '0.4.32', date: '2026-11-28', notes: [
    "Fixed the build workshop randomly losing the ability to scroll (most noticeable on the equipment panel) until the page was reloaded. Two separate dialogs, the item picker and The Forger, each saved and restored the page's scroll lock on their own, and with both open, closing them in certain orders left scrolling disabled for good. They now share one scroll-lock counter",
  ] },
  { version: '0.4.31', date: '2026-11-27', notes: [
    "Removed the empty-banner gradients from the account card and gallery preview, and gave the gallery search field its normal height back when the two side filters are stacked. The existing profile card, text, buttons and gallery are unchanged",
  ] },
  { version: '0.4.30', date: '2026-11-27', notes: [
    "Fixed exclusive profile banners not showing on public profile pages: the banner component was rejecting registered exclusive artwork URLs",
  ] },
  { version: '0.4.29', date: '2026-11-27', notes: [
    "Administrators can pick any exclusive portrait and scene right away. The server enforces eligibility, and no fake streak record is created",
    "Every five active streak days add one saved-build slot to the base or limited rank allowance. Unlimited ranks stay unlimited, and an expired streak never deletes existing builds or blocks edits",
    "Account shows your current saved-build allowance, your active-streak bonus and the days until the next slot. The daily check updates the streak shown right away, and publishing no longer says every account is limited to 50 builds",
    "The server counts your actual builds while holding a lock on the profile, so bulk requests can't get around the limit",
    "Fixed exclusive portraits sometimes showing as an initial instead of the chosen artwork in the header, the account page and the public profile, as well as on build cards, comments, notifications and follower lists",
  ] },
  { version: '0.4.28', date: '2026-11-27', notes: [
    "The exclusive collection grows to 16 portrait-and-scene pairs, adding Joris, Atcham, Bakara, Jahash, Otomai, Dathura, Djaul and Jiva, using verified animated designs where they exist",
    "All four tipsy Bakara alternatives are kept and unlock at days 90/120/180/240, with the normal Bakara at day 45. Otomai also unlocks at day 90, and both next rewards are shown together",
    "Browse three reward chapters in chronological order or the five-piece Bakara collection, with keyboard tabs, mobile layouts and all four languages. Existing rewards and frame milestones don't change",
    "Daily login streak: visiting on a new calendar day (UTC) while signed in updates your active streak and your all-time best automatically",
    "Streaks have their own Account section showing the active streak, all-time record and next reward, and public profiles show the record next to builds, likes and comments. The original flame icon stays",
    "Preview every milestone portrait, its matching scene and frame in a dedicated rewards window, then open the artwork you're eligible for in the existing gallery. Choosing, applying and saving are still separate steps",
    "Avatar frames use matte metal, engraved SVG details and a forge stamp, with responsive layouts, keyboard navigation and all four languages, matching the 0.4.0 design",
    "The same 7/30/100/365-day milestones unlock an exclusive profile portrait and matching scene (Kerubim Crepin, Julith, Goultard, young Ogrest). The server checks eligibility itself, not only the picker",
    "A public profile shows every rank an admin has given it, not just one",
    "Missing a day resets the active streak to zero on purpose. There's no streak freeze or recovery, but every frame and exclusive you've earned stays unlocked forever",
    "Closed a gap on the server where your all-time streak record and exclusive-reward eligibility could have been set directly instead of earned. Reloading the app no longer runs the daily check again once it has already run that day",
  ] },
  { version: '0.4.27', date: '2026-11-27', notes: [
    "Exclusive artwork for emblematic characters is ready: Goultard, Kerubim Crepin, Julith and small Ogrest each get their own profile portrait and a matching panoramic scene, in the Forge's usual ink-and-watercolor style",
    "For each image the collection keeps the exact prompt, the verified game-client or official Ankama cross-media references, the native PNG and web-export hashes, production progress and individual review notes. Every image stays as its first generation for the user to review, and corrections only happen on a specific user request",
    "This artwork is kept apart from the standard gallery of 266 avatars and 68 banners. Unlock milestones, server entitlement checks and account integration are left for the rewards implementation. Existing artwork, profile choices and catalogs don't change",
  ] },
  { version: '0.4.26', date: '2026-11-27', notes: [
    "38 new profile portraits: the seventh in-game face and hairstyle for all 19 classes, male and female, in their usual outfits, each with its own ink-and-watercolor pose. You can pick from 266 avatars. That makes 266 of 600 faces done, with alternate outfits saved for later",
    "Eight new DOFUS 3.7 landscapes: Bworker's Cave, Kimbo's Canopy, Tynril Lab, Temple of the Great Ougaa, Royal Mastogob's Greenhouse, The Obsidemon's Hypogeum, Bethel's Tower and Turtelonia's Sanctuary. There are now 68 banners to choose from, named in all four languages",
    "The 228 earlier portraits and 60 banners are unchanged. On request, the hands of the seventh-face male Eniripsa were fixed, and the preferred first female Xelor image is back. New choices still go through exact-path validation and need the additive catalog migration before deployment",
  ] },
  { version: '0.4.25', date: '2026-11-26', notes: [
    "Profile customization: avatars and banners now share one gallery with a live preview of your profile. Filter by class and face, use the compact all/male/female gender buttons, browse landscape categories, search without worrying about accents, or show only the latest additions",
    "Try combinations before you commit: open a full illustration without selecting it, apply both choices at once, or cancel the preview. Nothing is published until you save your profile. On mobile the gallery has two columns and the preview expands; after you inspect artwork, keyboard focus and your place in the gallery come back",
    "38 new profile portraits: the sixth in-game face and hairstyle for all 19 classes, male and female, in their usual outfits and with distinct ink-and-watercolor poses. You can pick from 228 avatars, and progress stands at 228 of 600 faces, with alternate outfits saved for later",
    "Eight new DOFUS 3.7 landscapes: Crocuzko, Lord Crow's Library, Lair of the Giant Kralove, Dopple Village, Breeder Village, Dantinea's Palace, Solar's Tower and Cemetery of the Tortured. There are now 60 banners, with localized names, exact prompts, references from the current client and a crop review for each one",
    "Anatomy fixes on the sixth faces include the female Pandawa's grip on the leaf and the male Ouginak's grip on the harness. The previous 190 portraits and 52 landscapes are unchanged. New choices keep the exact-path database validation and need the additive catalog migration before deployment",
  ] },
  { version: '0.4.24', date: '2026-11-26', notes: [
    "38 new profile portraits: the fifth in-game face and hairstyle for all 19 classes, male and female, in their usual outfit with distinct ink-and-watercolor poses. You can pick from 190 avatars, and the checklist shows 190 of 600 faces done, with alternate outfits saved for later",
    "Eight more DOFUS 3.7 profile landscapes: Harebourg's Castle, Nolifis Island, Sakai Island, Petrified Forest, Kanig Village, Merkator's Aquadome, Dramak's Theatre and Lost Dimension. There are now 52 banners, and the exact prompts, current-client references and the crop review of each one are saved",
    "Portrait fixes: the preferred first female Xelor image is back, and the male Pandawa's hand, the male Ecaflip's grip on his cup and both of the male Sram's hands were corrected. The previous 152 portraits and 44 banners keep their files, and the new choices go through the same exact-path catalog checks",
  ] },
  { version: '0.4.23', date: '2026-11-25', notes: [
    "The Forger spends characteristic points more wisely when you set an Initiative goal. Before, it covered missing Initiative with whichever element was cheapest at that moment (Strength at 1 point while Agility already cost 2), even when the Agility points still to come would have covered it anyway. That left points stuck where they only fed Initiative. Those points now go where they count, for example to Agility, and the Initiative goal is still met. Lock, Dodge, Prospecting, Pods, AP/MP Reduction and Parry already stopped taking points once they reached their cap",
  ] },
  { version: '0.4.22', date: '2026-11-24', notes: [
    "Fixed: the companion legendary bonus picker now only appears for a Pet or Petsmount companion. A Dragoturkey, Seemyool or Rhineetle mount can't be legendary at all, so it no longer offers one. Any eligible companion can still take any of the 32 bonuses (a croquette's name is just flavor text and doesn't tie it to one species)",
  ] },
  { version: '0.4.21', date: '2026-11-24', notes: [
    "Share a Forger order with friends. \"Share order\" copies a link (or a short code for chat) that opens The Forger with the same goals, rules, required and banned items and passives. Tick \"Include my character\" and it also carries your level, gear, runes and locked pieces, so your friends forge exactly what you did. \"Import order\" takes a pasted link or code and replaces the current order, and you can undo it. Every shared order goes through the same checks as a saved one",
  ] },
  { version: '0.4.20', date: '2026-11-24', notes: [
    "The Forger now lists all 14 Dofus with combat passives you can configure, including Crimson, Turquoise, Dofzzbz, Cloudy, Sparkling Silver and both Vulbis cases. Full passive previews include final damage and vulnerability instead of hiding effects that only apply in combat. Loading a result keeps those settings and clears disabled or excluded effects. The search still compares the order's stat goals, and this is explained in all four languages",
    "In The Forger you can now adjust each Dofus, Prysmaradite, legendary item and pet passive without leaving the forge. Open its gear in the passive list to set its stacks, its case (for example the Ochre Dofus counting +20 Dodge instead of +1 AP) or its turn, or switch it off. The adjustment applies on top of \"At their best\" or \"As in the planner\", is marked as adjusted, can be cleared, and goes to the planner when you load a build",
    "Passive adjustments in The Forger were redesigned: category cards that expand, readable stat labels with aligned icons, clear Adjust buttons, a separate editor for combat effects, markers for custom settings, and resets one by one or all at once. Excluded items explain why their controls are disabled. The layout works on mobile, with keyboard focus and in both themes, in all four languages",
    "Companion legendary bonus: click an equipped pet or mount to open a picker with its 32 possible \"Croquette infusée\" bonuses (four families, in Spanish, English, French and Portuguese). Players craft and feed the exact one they want, so it isn't random. The bonus shows on the companion's own tooltip and item sheet, in the same spot as in the game. The numeric ones (AP, MP, Range, Lock, Dodge, melee/ranged/final damage) count in the planner's stats, in The Forger and in the Gear/In combat switch; the rest (shields, heals, ally buffs) are shown as text only. A new pet keeps its own bonus, and picking a different one clears it, the same as its runes. Family icons and the croquette's art come from the game. Names, families and effect values are read from the game's own data, verified, and update on their own with the hourly game-data refresh, like item passives. The bonus is saved in builds and share links",
    "Pages that never show a companion (class guides, sets, about) no longer download the companion legendary bonus data",
  ] },
  { version: '0.4.19', date: '2026-11-24', notes: [
    "Development tools: an isolated local beta workshop with its own game data, local test builds, spell and passive snapshots, a report of catalog changes and an experimental Dracorune lab. It comes in four languages with undo/redo, JSON import/export and validation, and the game mechanics still missing are tracked for testing before release",
    "Local beta testing: The Forger can search Dracorune conversions, keep converted items, show the runes it picked and load results with the same totals. Conversions respect earlier smithmagic, pinned and banned item identities, set ring uniqueness and the allowed rune families. Ebony stays optional until its edge cases are verified",
    "Local beta: equipment and active set tiers now enforce the AP, MP, Range and Summons caps in build totals, passive previews and Forger scoring. Official calculations don't change",
    "Fixed the \"New collection\" dialog: the name field's focus ring no longer looks broken, a confusing duplicate of the title is gone, and fields and buttons no longer touch the edges of the box",
    "Local beta: Bellaphone gets Bellaura scenarios, six lineage ultimates and optional self bonuses. Damage branches follow size, target position, states and poison timing instead of adding up attacks that exclude each other. Scenarios survive undo, reload and export",
    "Beta experiments are now separate from production code: the stable Forger, native optimizer, build store and spell panel are back to their pre-beta versions. Dracorunes, beta caps and Bellaphone previews use their own local sources and a separate native crate",
    "38 new profile portraits: the fourth in-game face and hairstyle for all 19 classes, male and female, in the usual outfit with distinct ink-and-watercolor poses. You can pick from 152 avatars, and the verified checklist shows 152 of 600 faces done, with alternate outfits saved for later",
    "Eight more Dofus 3.7 profile landscapes: Evil Forest, Cania Lake, Gisgoul, Bwork Village, Zoth Village, Mount Scauldron, Snowbound Village and Castaway Island. The banner catalog has 44 choices now. Exact prompts and current-client references are saved, and every earlier profile choice is kept",
    "Hands and finger readability were fixed in 11 profile portraits, the hand fur on the third male Ecaflip was restored from the game model, and the first male Cra's bowstring now connects properly. All 13 edits were checked enlarged and in the round profile crop, with exact prompts and review history kept. Existing avatar choices and saved profiles stay as they were",
    "Fixed the extra arm-shaped outline behind the first female Sram's shoulder and removed her duplicate sleeve cuff, keeping the chosen knife-toss hand gesture, face and outfit. The native PNG, profile image, previews and exact edit history are updated",
    "The \"How to use\" page now has a Spanish video walkthrough of the site, covering everything since version 0.4.4",
    "Two internal spots (the rune engine and the local beta Forger) that CodeQL flagged for writing to an object property named from user or build data were hardened. This closes a theoretical prototype-pollution path and changes nothing in behavior",
  ] },
  { version: '0.4.18', date: '2026-11-23', notes: [
    "38 new profile portraits: the third in-game face and hairstyle for every class, male and female, in the default outfit and with individual poses in the approved ink-and-watercolor style. The avatar gallery now has 114 portraits, and earlier choices and saved pictures are kept",
    "Eight more profile banners from the Dofus 3.7 client: Amakna Castle, Trool Fair, the Dreggons Sanctuary, Nimaltopia, Akwadala, Feudala, Terrdala and Aerdala. There are 36 landscapes to choose from, and the exact prompts, game models, source maps and progress are kept for future additions",
  ] },
  { version: '0.4.17', date: '2026-11-23', notes: [
    "16 new profile banners based on the installed Dofus 3.7 client: Moon, Wabbits, Otomai, Vulkania, Tainela, Koalaks, Treechnid Forest, Minotoror, Osavora, the Cursed Pyramid and Sarakech Port, Albuera, Ereboria, Kwismas, Fleaster and Dragon Pig. You can choose from 28 landscapes, all in the same ink-and-watercolor style",
    "Exact prompts, the client patch, source maps and image hashes are kept for future artwork. Existing profile covers and all your previous choices stay",
  ] },
  { version: '0.4.16', date: '2026-11-23', notes: [
    "38 new class portraits: the second in-game face and hairstyle for every class, male and female, with the original outfit, distinct poses and the same ink-and-watercolor finish. The avatar gallery lets you choose between faces 1 and 2",
    "Portrait production is tracked by class, gender and exact game model: 76 of 600 faces are done. Every remaining face and 38 alternate outfits are mapped out, and the outfits come after the face collection",
  ] },
  { version: '0.4.15', date: '2026-11-23', notes: [
    "Faster first load: the site fonts are about a third of their old size (552 KB down to 185 KB) and stay cached between visits, like the logo, share images and interface text",
  ] },
  { version: '0.4.14', date: '2026-11-23', notes: [
    "Pages that don't exist (mistyped links, deleted builds and profiles) now answer as not found, so search engines no longer treat them as copies of the home page",
  ] },
  { version: '0.4.13', date: '2026-11-23', notes: [
    "You can now rate builds in half stars, from 0.5 to 5: click the left or right half of a star, or use the keyboard. Your exact score is shown, and existing votes, averages and vote counts are kept",
    "Once your rating is saved, the build's average is refreshed from the server. If saving fails, your previous vote comes back and you can try again",
  ] },
  { version: '0.4.12', date: '2026-11-23', notes: [
    "Pages are faster and steadier: ads and analytics load once the page is ready, so on desktop the page no longer rebuilds itself and jumps a second after it opens",
  ] },
  { version: '0.4.11', date: '2026-11-23', notes: [
    "Profile banners: in Account, pick one of 12 original Dofus landscapes and divine dimensions. Search by place, look at the full illustration and preview it with your avatar before choosing. Your banner is saved, discarded or removed along with the rest of your profile changes",
    "Public profiles now show the saved banner above the avatar. Click the landscape to see it bigger. Nothing covers the pictures, and you get a zoom cursor on hover",
  ] },
  { version: '0.4.10', date: '2026-11-22', notes: [
    "New artwork: 12 panoramic ink-and-watercolor banners of Dofus 3.7 locations and divine dimensions, including Enutrosor, Srambad, Ecaflipus and Xelorium. Images are optimized, and the exact prompts are saved for future additions",
    "Public profiles: click a profile picture to see the whole illustration in a larger size. Close it with Escape, the close button or by clicking the backdrop. Pictures and thumbnails in the avatar picker show a zoom cursor on hover, with no icons covering the artwork",
  ] },
  { version: '0.4.9', date: '2026-11-22', notes: [
    "Fixed: database checks skip the unused test mail server, which avoids a port conflict before the SQL tests start",
    "Fixed: profile pictures only accept the Forge portrait catalog or the default initial. A database constraint rejects outside URLs, even through modified requests. Applying the migration turns older custom images back into initials",
    "New: 38 original ink-and-watercolor profile portraits, with a different male and female pose for every class. In Account, pick a portrait or go back to your initial, preview the round avatar and save it with your profile. The exact prompts and a reusable art template are kept for future classes",
    "Account: bigger portrait cards, a class search, and a magnifying glass that opens the full illustration next to its round profile crop. Looking at a portrait doesn't change your selection; click \"Use this portrait\" when you're ready. Going back to the gallery keeps your search, scroll position and keyboard focus",
    "Fixed: Escape now closes the set window while it is loading as well as after it opens, and the item catalogue stays open until you press Escape again",
  ] },
  { version: '0.4.8', date: '2026-11-22', notes: [
    "New: a page that explains step by step how damage is calculated in Dofus 3. It has the real formula with worked examples in numbers (what a characteristic point is actually worth, how % Spell Damage and resistance apply, critical hits, push damage), and it's linked from the footer and the navigation menu",
  ] },
  { version: '0.4.7', date: '2026-11-22', notes: [
    "The Forger: turning on AP or MP now fills in its usual minimum straight away (12 AP, 6 MP, capped there). A new order still starts with every goal closed",
    "The Forger no longer puts an AP, MP or Range exo on an item that already has that line (say, a ring with +1 Range getting another +1 Range). Two Range lines weigh 102, over the game's 101 limit, so that forge couldn't be done. The exo now goes on an item without the line, and a pro exo never pushes a line past 101 either",
    "The Forger: a new \"Exos with regular runes (pro)\" option for real pros. It adds a % resistance or % damage exo (weight 30, about the most regular runes reach in practice: up to 5% resistance or 2% damage; you choose which lines it can use and can cap each one lower, e.g. 3% resistance). It goes on the items where it pays off most among those with an AP, MP, Range or Summons line (the heavy line forgemasters knock down for the well and then raise again, so the item keeps it), on as many items per build as you allow (2 by default). It never goes on an item with a transcendence rune or an AP/MP/Range exo, always stays within the game's 101 weight limit, and is off by default",
    "The Forger: the Magesmithy section is split into two blocks, Runes (transcendence runes and pro exos) and AP / MP / Range exos, and every option is explained right there. A pro exo loads into the item's normal forgemagie in the planner, since it's made with regular runes, rather than as a transcendence rune",
    "Magesmithy window: forges that can't be done are greyed out, like a transcendence rank that isn't available. A line never goes past 101 weight (a second +1 Range on a ring that already has one would weigh 102), an item holds at most 101 of exo and over weight, and a transcendence rune never shares an item with regular exos or overs. The window tells you how much more fits and why a rune can't go on, and runes already on a piece that the game wouldn't allow are marked in red",
    "The Forger is faster again, with the same results: with transcendence runes it checks 20 to 30% more builds per second on orders with many goals, because it now remembers the value of each rune while placing them",
    "The Forger stops sooner once it's done. Instead of a fixed minimum time, it now tempers after some seconds without a real gain (15 s on Quick, 30 s on Standard, 60 s on Master, and half as long again while a minimum is missing), and an order that can't meet every minimum no longer runs until the time limit. Measured on 8 orders: the same quality in 29 of 30 runs, in a fraction of the time",
    "The Forger: new Advanced settings under the intensity let you set threads, the time limit and how many seconds without a gain end the forge. Changing them switches the intensity to Custom",
    "Still to come for The Forger, each measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals. Remembering builds regardless of the order of the Dofus was tried and dropped, since it only saved 2 to 3%",
  ] },
  { version: '0.4.6', date: '2026-11-21', notes: [
    "Fixed the equipment catalogue (mounts, pets, companions and every other slot with a type filter): after you picked a category like Seemyool, searching by name showed every category again instead of only that one",
    "The Forger: a new \"Artifacts and Dofus\" filter. Untick Trophies, Prysmaradites or Dofus and it keeps them out of the Dofus slots, without banning them one by one. Everything is ticked by default, and pinned or kept items still count",
    "The Forger: a new \"Use legendary items\" box under Items. Untick it if you don't own them and no result will use one. It's on by default, and a pinned or kept legendary still counts",
    "The Forger is faster with exactly the same results: about a third more builds checked per second without runes and 13% more with runes, and polishing is 25% faster (7.5% with runes), so it explores more in the same time. The 12,000-build test suite shows no result changed",
    "Spanish: Prysmaradites were misspelled \"Prismadita\" as an item type",
    "The Forger: elemental damage and steal goals now go Neutral, Earth, Fire, Water, Air, the same order as resistances, both in the picker and in the results",
    "Still to come for The Forger: cheaper runes (only if the results stay identical), then, each measured separately, smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals. Remembering builds regardless of the order of the Dofus was tried and dropped, since it only saved 2 to 3%",
  ] },
  { version: '0.4.5', date: '2026-11-21', notes: [
    "Hats, capes and shields: 42 more pieces are drawn (803 in all), including colourable sets like the Gar, Tic-tac and Labrita capes and the Piezo, Diapa and Locado hats",
    "Fixed the Count Kontatrás hat and the Mori Arty cape, which had the wrong look",
    "Colourable pieces use your character's own colours, exactly like in the game, and invisible ones stay invisible",
    "Mounts: the 54 newest Seemyools (amber, coral, azure, aquamarine and their pairs) and the Armoured Dragoturkey, helmet included, now appear when you ride them",
    "The data for your character's look is refreshed with every release, so a fixed hat or mount shows up right away instead of an old copy the browser kept",
    "Build cards in Explore and My builds draw the character exactly like the planner does (the Armoured Dragoturkey used to wear its plain harness there)",
    "The Forger: a full test suite now records exactly what it finds today (12,000 builds across 8 different orders and 5 complete forges, checked against the stats engine), so every upcoming speed-up has to prove it doesn't change any result",
    "What's New window: a release headline no longer pushes its notes into the narrow date column",
    "The Forger: the \"Full guide\" link went to a page that no longer exists. It now opens the Forger guide in your language",
    "Next for The Forger: faster searches with identical results (no memory reserved per build, remembering builds regardless of the order of the Dofus, incremental polishing, cheaper runes), each in its own update. After that, each measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals",
  ] },
  { version: '0.4.4', date: '2026-11-20', notes: [
    "Fixed: the PvP arena (Simulate combat) showed no spells at all until you had opened the Spells tool, because it never asked for the class's spell data itself; only Spells did. The arena now requests that data on its own, the same way Spells does",
  ] },
  { version: '0.4.3', date: '2026-11-20', notes: [
    "Removed the last bit of 0.4.2's tinted decoration: the colored stripe on the top border that single-element sets had on their card and page header. Multi-element sets never had it, which is why it looked inconsistent. Every set card now has the same plain border whatever its element, matching the class guide pages too",
  ] },
  { version: '0.4.2', date: '2026-11-20', notes: [
    "Set cards and set pages now label a set by its main characteristic (Strength, Intelligence, Chance, Agility) instead of the element it stood for (Earth, Fire, Water, Air). Same icon, clearer word",
    "Removed the tinted pill behind that label and the radial glow behind a set page's header, leaving the plain icon and text with no background fill. The same fix applies to the active element filter button and the matching badges in class guides, which had the same tinted pill and the same bug",
    "The element/build badges on the class guide page now name the characteristic too, instead of the element",
    "The class tag in the workshop header and both share-card images for sets and classes (what appears when a link is pasted elsewhere) also use the characteristic",
    "Hat, cape and shield now appear on the character preview in Explore and My Builds, as well as on the animated character in the workshop",
  ] },
  { version: '0.4.1', date: '2026-11-20', notes: [
    "Your animated character now wears its hat, cape and shield: 761 pieces drawn exactly as in the game, mounted too",
    "Hair, ears and braids hide under a hat class by class, the way the game does it (Iop hair, Ecaflip ears, Sram and Sacrier hoods…)",
  ] },
  { version: '0.4.0', date: '2026-11-19', title: "REFORGED · The big 0.4.0 design update", notes: [
    "A brand-new Dofus Forge. Every screen was redesigned from scratch: flat, calm and built on the game's own art. The features and names you know are all still there, and there's a lot more to like",
    "The dark theme is the default, and light is still one click away in Settings. No glows, no gradients, no noise, only your build",
    "Workshop: pick your class from clean tiles, then change class, gender and level right under your animated character",
    "Equipment slots show your runes at a glance. Click a piece to open its sheet with effects, runes and conditions, and from there change it, forge it, pin it or remove it",
    "Keyboard shortcuts: C change item, R magesmithy, P pin, Del remove, double click to swap; F The Forger, H spells, S combat, 1-6 your Dofus, / to search",
    "Stats: characteristics now include Power, a live \"points left\" counter and a \"+\" on each one to spend points on the spot. Hover any value to see its full breakdown",
    "Items: the same clean hover card everywhere, the catalog shows what a pick will replace, and equip toasts show the actual item",
    "Sets: equip a missing piece right from Active Sets (it asks before replacing anything), see only the bonus currently in force, and open any set in its own window",
    "Prysmaradites follow the game rule: first Dofus slot only, in The Forger as well",
    "The Forger, redesigned: a clearer order, live forging, readable results and a proper locked screen. It closes when you click outside",
    "Spells and weapon open in their own window, with grades, element filters and damage calculated from your gear",
    "Simulate a fight against an animated Poutch Ingball taken straight from the game: click an attack, watch it take the hit and see the damage pop up. A single cast never adds up alternative damage lines",
    "Explore: filters live in the URL so you can share them, and the new build cards show HP, AP, MP, range, crit and summons, magesmithy included",
    "Build pages, publishing, your library and collections, profiles, every set page, class guides and help pages were all redesigned",
    "Sign in, sign up, password reset and your account page are redesigned, with the same accounts and data",
    "Builds without a name get a smart one from the class, main characteristic, AP/MP/range and level, like \"Cra Chance-Agility 11/6/6\"",
    "New sounds: an anvil strike when The Forger finishes, a sparkle when you get a new set bonus, and a tap on every rune",
    "Flat rank badges on profiles, new link previews when you share, new install screenshots, and dark account emails with the logo",
    "Analytics with consent mode, and an updated privacy policy in all four languages",
    "Behind the scenes: 967 old translation keys and about 1,000 lines of retired code removed, and 483 tests passing",
  ] },
  { version: '0.3.153', date: '2026-11-13', notes: [
    "Removed the \"What's Missing?\" panel (gap checklist, community comparison, next-upgrade suggestions). It didn't show anything you couldn't already see on screen",
  ] },
  { version: '0.3.152', date: '2026-11-13', notes: [
    "Fixed: \"Next upgrade\" no longer suggests giving up AP or MP, never gives a stat that got worse as the reason for a suggestion, and stops suggesting the same Dofus for several slots at once",
  ] },
  { version: '0.3.151', date: '2026-11-13', notes: [
    "New \"Next upgrade\" section in the \"What's Missing?\" panel: for each gear slot, it scans the catalog and names the one item (and the stat it would change) that improves your build the most, with everything else left as is",
  ] },
  { version: '0.3.150', date: '2026-11-13', notes: [
    "Fixed: spell damage totals (Σ) no longer add up numbers that never land at the same time. A poison tick, a charge/discharge tier or a dice/card draw is no longer summed into one wrong total",
    "New: spells with a condition (only on a shielded target, only below a target HP threshold, or a named combat state) now show each case as its own clearly labeled group instead of quietly mixing them together",
  ] },
  { version: '0.3.149', date: '2026-11-12', notes: [
    "New collapsed \"What's Missing?\" row in Stats. Click to expand a gap check (empty gear slots, low AP/MP for your level, negative resistances, 0% Crit Chance, low HP) so you know what to upgrade next",
    "New \"Compare with the Community\" button in the same panel: it shows which percentile your HP/AP/MP/Crit fall into compared with real public builds of your class and level. It only fetches data when you click it",
  ] },
  { version: '0.3.148', date: '2026-11-11', notes: [
    "The build comparator (⚖ Compare) swaps its plain table of numbers for a radar chart snapshot and a two-sided \"tug of war\" bar for every stat, so you can tell which build wins at a glance instead of reading a column of differences",
  ] },
  { version: '0.3.147', date: '2026-11-09', notes: [
    "New logo, The Core: a flat gold Dofus forged from three plates around a molten ◆ core, with one spark flying off the crown. The favicon, app icons, share cards and social art are new too",
    "The mark in the header is now drawn inline, so it follows the light theme and the page paints a little sooner",
  ] },
  { version: '0.3.146', date: '2026-11-09', notes: [
    "Creating an account now asks you to accept the Terms of Service and the Privacy Policy, each with its own checkbox",
    "The Terms of Service and Privacy Policy were rewritten in all 4 languages: who runs the site, what data is used and why, who it's shared with, cookies and ads, how long data is kept, and how to exercise your rights",
    "Existing accounts are asked once to accept the new documents, and again only if one of them changes",
  ] },
  { version: '0.3.145', date: '2026-11-09', notes: [
    "Fixed: on mobile, the spell damage breakdown tooltip could get cut off at the edge of the screen (reported by FabryGreen)",
    "On mobile the spell list is now a single column (spell, its variant, next spell…) instead of two cramped columns side by side, and a small \"Variant\" tag makes it clear which is which",
  ] },
  { version: '0.3.144', date: '2026-11-08', notes: [
    "Fixed: link previews (the image you see when a build, set or class guide is shared on Discord, WhatsApp, X…) had been broken since the last update",
    "Link preview images are now prepared in advance and load faster",
  ] },
  { version: '0.3.143', date: '2026-11-06', notes: [
    "Fixed a moderate security advisory in the library that draws share-card images",
    "Game data loads faster on repeat visits thanks to better browser caching",
    "A build's version history now keeps the last 3 saves instead of 20",
  ] },
  { version: '0.3.142', date: '2026-11-06', notes: [
    "Dofus Forge is easier to find in search engines when you look for a Dofus planner, builder, stuff creator or simulator, in all four languages",
  ] },
  { version: '0.3.141', date: '2026-11-01', notes: [
    "New Dofus Forge logo: a forged Dofus cracked open by the four elements, with a white-hot anvil at its heart",
    "The new logo appears in the header, the browser tab, the home-screen app icon, Discord and link previews. The site name in the header keeps its gold lettering",
    "Empty equipment slots have their own icons, in the same style as the logo, in the planner, build pages, Compare and the item and set windows",
    "Links to a set or a class guide now get their own preview card (set items and stats, class portrait), in your language",
    "The installed app has shortcuts to the planner, The Forger, sets and Explore",
    "The footer shows the copyright, the date Dofus Forge was founded and how many days it has been online",
  ] },
  { version: '0.3.140', date: '2026-10-31', notes: [
    "The planner shows its content as soon as it loads, instead of a loading placeholder for about two seconds",
    "Guides, set pages and the about page show their text immediately instead of fading it in",
    "Explore no longer jumps when its tag filters load",
    "Repeat visits are faster: the app files are cached instead of being checked again every time",
    "Fixed: search engines now see one canonical address per page (some pages were also pointing at the home page)",
    "Accessibility: bigger footer links and easier-to-read element chips",
    "The About page loads about 1 MB less data",
  ] },
  { version: '0.3.139', date: '2026-10-31', notes: [
    "Every set now has its own page: bonuses for each number of pieces, full-set stats, every item, similar sets and a button to try it in the planner",
    "New Sets page listing all 521 sets by level, with search and an element filter",
    "Class guides now show the best sets for each element at every level, the sets made for that class and its community builds",
    "The planner's set window links to the set's page",
  ] },
  { version: '0.3.138', date: '2026-10-30', notes: [
    "Fixed: search engines now see the real content of every page. The live site had been showing them empty pages",
    "Spell guides for all 19 classes, in all 4 languages, linked from the About page",
    "Updated to React Router 7, a first step toward rendering every page as real HTML for search engines",
    "Updated to React 19",
    "Every public page now arrives as real HTML and becomes interactive on top of it instead of being redrawn. On a slow phone, content shows up about 3x sooner, and class guides no longer jump around while loading",
    "Community builds, profiles and Explore now arrive with their content: a shared build shows its stats and equipment right away instead of waiting for the item catalog",
  ] },
  { version: '0.3.137', date: '2026-10-29', notes: [
    "The Forger can now count the combat passives of Dofus, Prysmaradites and legendary items. Tick \"Count item passives\" in the order and choose at their best or as set in the planner. Pieces show \"with passives\" and which items had their passive counted",
    "Passives are folded into each item once when the forge starts, so counting them doesn't slow down the search",
    "Passives are grouped in sections (Dofus, Prysmaradites, legendary items). Switch a whole section off, or open its gear to leave out only the passives that don't make sense for how you play",
  ] },
  { version: '0.3.136', date: '2026-10-28', notes: [
    "New /shortcuts page (linked from the footer, header menu, planner menu and command palette, in all 4 languages) listing every control: dragging rings/Dofus to swap them, right-click to pin an item for The Forger, Ctrl+Z/Y to undo and redo, Ctrl+K for the command palette, and the mobile-friendly equivalents (tap a slot to open its catalog, the Pin button inside The Forger instead of right-click). Drag-and-drop swapping is marked as desktop-only for now",
  ] },
  { version: '0.3.135', date: '2026-10-27', notes: [
    "Security: link-preview images are rendered once per build version (an arbitrary query string no longer forces a new render), non-GET requests are refused, and an image stops being served as soon as its build goes private, is hidden by a moderator or is deleted",
    "Security: the item-icon fallback only serves real PNG/JPEG/WebP images from the third-party API, never HTML or SVG",
    "Security: every page and Worker response now sends HSTS, Permissions-Policy and a Content-Security-Policy in report-only mode, along with the existing headers",
    "Security (requires a database update): new comments, builds and reports can no longer set likes, dates or review fields. Revoking a rank assignment that was closed early now works, and it errors when nothing matched. Anonymous build views and Forge runs are deduplicated per visitor IP. Avatar uploads are limited on the server to PNG/JPEG/WebP up to 2 MB",
    "Security: the hourly game-data update checks the game version before using it in download URLs, extracts only plain files from downloaded archives, and keeps the write token out of the steps that handle third-party data. Wrangler is pinned",
    "Docs: a new docs/security/ folder with the access-control matrix, a Cloudflare hardening checklist, a budget alerts runbook, a testing authorization template and incident response. Also Dependabot and an opt-in daily watch on Workers usage",
    "Accessibility: dialogs move focus inside, trap Tab, close on Escape and give focus back. Every form field has a label and errors are announced. Icon-only buttons have names in all 4 languages. There's a skip link, labelled navs and an <html lang> that follows the language. The animated character respects reduced motion, contrast was fixed in the dark and light themes, and an automated axe check of the public pages and builder dialogs now runs with the end-to-end tests",
    "Dependencies: react-router-dom 6.30.6 (fixes an open-redirect advisory)",
  ] },
  { version: '0.3.134', date: '2026-10-25', notes: [
    "Special spell effects on item cards and tooltips now stay in the selected language and show in compact, readable rows with matching stat icons",
  ] },
  { version: '0.3.133', date: '2026-10-30', notes: [
    "Fixed: item-specific spell effects now show in equipment cards, tooltips, set details and the matching spell cards. Supported equipped effects update AP, range, critical, damage and casts per turn, with regression tests for the Prince of Thieves Set and all 19 class spell catalogs. Thanks to josegf for reporting this",
  ] },
  { version: '0.3.132', date: '2026-10-25', notes: [
    "Right-clicking an equipped item in the planner pins or unpins it for The Forger, without opening the browser's context menu",
    "Tests: confirmed that six pinned or locked Dofus still leave the other equipment slots free to forge",
  ] },
  { version: '0.3.131', date: '2026-10-24', notes: [
    "Fixed: the rune/forgemagic window now opens at the top of the screen instead of centered vertically inside the equipment section, and its rune list scrolls inside the window",
  ] },
  { version: '0.3.130', date: '2026-10-24', notes: [
    "The item effect filter is now organized like The Forger: Main effects (with Power next to the characteristics), Damage (flat, percent, steal), Resistances (flat, percent) and Combat, in the same order",
  ] },
  { version: '0.3.129', date: '2026-10-24', notes: [
    "New page: The Forger guide (linked at the bottom of every page and on the order screen). It explains every part of the optimizer: minimums, purity and caps, intensity, pinned and banned items, forgemagic, the forging screen, the results, plus an FAQ",
  ] },
  { version: '0.3.128', date: '2026-10-24', notes: [
    "The Forger now lets you pin items every build has to wear (📌) and ban items it must never use (⛔), as many as you like. Search any item or set in the new Items section, pin your planner gear in one tap, or use the 📌 on any equipped planner slot and on forged results",
    "Pinned items are fixed before the search starts, so The Forger only searches the other slots (faster, not slower) and still forgemages the pinned ones. Sets that include pinned pieces are tried first",
  ] },
  { version: '0.3.127', date: '2026-10-24', notes: [
    "Fixed The Forger's anvil animation: it had a stray diagonal line and the strike wasn't in sync with the burst of sparks. The hit, the flash and the sparks now land on the same beat",
    "The item picker has a new \"Legendary\" filter for slots that have one of the game's legendary items",
  ] },
  { version: '0.3.126', date: '2026-10-24', notes: [
    "The Forger's anvil animation got a polish pass: the hammer strike now flashes and squashes the anvil on impact, sparks cool from white-hot to ember red as they fly, and steam rises from the piece (more of it while it cools). It's purely visual and doesn't change forging",
  ] },
  { version: '0.3.125', date: '2026-10-24', notes: [
    "Fixed: a tab the browser restored after you turned the computer back on (or one left open through an update) could show a completely black page. It now reloads itself once and opens the current version",
  ] },
  { version: '0.3.124', date: '2026-10-22', notes: [
    "Fixed: the preview image for a shared build link (Discord, WhatsApp, X...) failed to generate and showed nothing. It works again, with every equipped item icon",
  ] },
  { version: '0.3.123', date: '2026-10-22', notes: [
    "Live notifications moved from Postgres Changes to a private Realtime Broadcast channel. The old setup kept the database polling for changes around the clock (~68% of all database time); now it costs nothing while idle. The bell keeps a live connection only while the tab is visible, stops polling while connected, and fetches the unread count again on every reconnect so nothing is missed",
    "Switching back to the tab (or the hourly session refresh) no longer fetches your profile again and reloads the data of the page you're on. Each page load also asks for your profile once instead of twice",
    "Build cards (Explore, profiles, remixes, bookmarks, collections) download only the equipment they draw instead of the whole build, and the version history lists versions without downloading each full build. A version loads when you hover, open or restore it",
    "Uploaded avatars are resized in the browser to 256px webp before upload (they're displayed at 72px at most) and cached for a year. Re-uploading in another format no longer leaves the old file behind",
    "Link previews (Discord, WhatsApp...) of a build are no longer regenerated every time someone views, likes or rates it, only when the build itself changes",
    "New database indexes for Explore (also without a class filter), version history, ratings and deletions, and every access rule now checks who you are once per query instead of once per row. The Explore \"Load more\" button no longer recounts every matching build",
    "Saving a build is now a single request (the database keeps the version history on its own). Opening a build loads your like, bookmark, rating and comment likes in one request instead of four, and a public profile loads its numbers, membership and rank in one request instead of four",
    "Views are counted once per visitor per hour, now for signed-out visitors too (refreshing the page no longer adds a view), and old view records are cleaned up automatically. Explore community stats refresh every 5 minutes instead of being recalculated on every visit",
    "Shared build links fetch only what their preview needs and are cached at the edge for a minute",
    "The check for a new site version runs at most once a minute (switching tabs quickly used to fire one request each time), never while the tab is hidden, and stops once an update is found",
    "Item icons and the animated character can load straight from the Cloudflare cache (assets.dofusforge.com) instead of going through the site server for every file, so they load faster on a first visit",
    "Privacy policy: it now explains how views are counted without counting the same visitor twice (an irreversible hash of IP and browser, never the IP itself, deleted after an hour)",
  ] },
  { version: '0.3.122', date: '2026-10-22', notes: [
    "Equipping an item, applying a rune, toggling a weapon's elemental transform or spending a characteristic point could freeze the UI for 400-1000ms before the next frame painted, since each one recalculates the whole build's stats and redraws every panel at once. These updates now run as a React transition, so the click's own visual feedback shows immediately instead of waiting for all of that",
  ] },
  { version: '0.3.121', date: '2026-10-21', notes: [
    "Fixed: the date on a build card could be cut off without warning (e.g. \"30 sept 2026\" showing as \"30 sept 20\") when a longer localized month name plus wide stat counts overflowed the footer row. It now wraps to a new line instead of losing text",
  ] },
  { version: '0.3.120', date: '2026-10-21', notes: [
    "Fixed: the elemental transform (Forgemagie) couldn't be applied to weapons whose neutral attack is a steal line rather than a plain damage line. Pandamonium Wand (Neutral Steal) and 37 other weapons showed \"cannot transform\" even though they really deal neutral damage. Both forms are now recognized, and transforming a steal-based weapon keeps the result as a steal line",
  ] },
  { version: '0.3.119', date: '2026-10-21', notes: [
    "Fixed: crawlable pages (home, About, How to Use, Explore, Privacy, Terms and the Cra class guide, in all 4 languages) now ship with their real content built into the static HTML instead of an empty root shell. This fixes an AdSense \"low value content\" rejection, and real visitors still get exactly the same interactive app",
  ] },
  { version: '0.3.118', date: '2026-10-20', notes: [
    "New: combat passives for Dofus, Prysmaradites and legendary items, with stacks, cases and turns",
    "Active passives count in spell and weapon damage and in the PvP arena",
    "New: % final damage, applied last in the damage formula",
    "Passive settings are saved with the build and shown on the build page",
    "Passive values come from the game data and update on their own with each game update",
    "Stats sheet: a With passives switch shows combat stats and what each passive adds",
    "Damage taken by targets is its own multiplier, applied after final damage, as in the game",
    "The characteristics panel also shows passives (e.g. Dofusteuse +400 Strength) with the shared With passives switch",
    "Show stats: Gear or In combat, picked with a selector above characteristics and stats",
  ] },
  { version: '0.3.117', date: '2026-10-20', notes: [
    "Fixed: generic Damage from gear was being counted twice in spell and weapon damage. It now counts once.",
  ] },
  { version: '0.3.116', date: '2026-10-20', notes: [
    "The build page now shows the build's character, animated.",
  ] },
  { version: '0.3.115', date: '2026-10-20', notes: [
    "Unlisted builds can only be reached through their link. The API no longer lists them.",
    "If you add an unlisted build to a collection from its link, it shows in that collection for you alone.",
    "Moderators can restore hidden builds and comments, and admins can feature builds.",
    "When someone publishes a remix later on, the original author gets a notification.",
  ] },
  { version: '0.3.114', date: '2026-10-20', notes: [
    "Fixed spell and weapon damage to follow the game's formula, with % spell, weapon, ranged and melee damage applied as separate multipliers.",
    "Fixed PvP arena resistances so they truncate the way the game does.",
    "Hover over a spell or weapon damage value to see how it breaks down.",
    "Updating a published build works again.",
    "Rating a build works again.",
    "Failed updates no longer fill the version history with copies.",
  ] },
  { version: '0.3.113', date: '2026-10-20', notes: [
    "Redo works from the header buttons, and undo no longer unlinks a build from its published version.",
    "A broken share link or stored build no longer leaves you with a blank page.",
    "You can wear only one copy of a set ring and one Prysmaradite at a time, and picking an item again keeps its forgemagie.",
    "Spell-modifier lines no longer create stray unknown stats. Runes on empty slots and long names with emoji are handled too.",
    "Female builds now get the female portrait in share previews.",
    "Editing a build from someone else's profile saves it as your own remix, instead of failing while trying to overwrite theirs.",
    "Password recovery links always open the new-password form.",
    "The Follow button shows the right state after you refresh the page.",
    "Community pages no longer repeat or skip builds.",
    "Notifications now arrive in real time.",
    "Follower, following and build counts on profiles update again.",
    "Hardened the database around counters, likes, comments and views.",
    "The Forger respects your character level and places exos without taking rune slots.",
    "The Forger's caps, minimums with purity 0 and level field behave as expected.",
    "Loading a result from The Forger is a single undo step and never hangs.",
    "Best-element weapons now count in the PvP arena, and weapons with AP-cost lines no longer show NaN damage.",
    "\"Equip all\" puts the two set rings in different slots, and the catalog marks rings and Prysmaradite you already wear.",
    "Fixed the catalog's stat filter, max level with no cap, Escape and infinite scroll.",
    "Switching language while the page loads keeps the right language and spells.",
    "Security: a crafted share link can no longer inject special keys into build data.",
  ] },
  { version: '0.3.112', date: '2026-10-19', notes: [
    "Public collections no longer count private builds that visitors can't see. Your own private builds in them are marked \"Only you see it\".",
    "The Update button in the header now looks like the other header buttons.",
    "Closed a hole that let signed-in users send fake notifications.",
    "Builds hidden by moderators stay hidden, and moderators can still open them.",
    "Remix and collections only work with public builds, so unlisted builds stay unlisted.",
    "Updating a build no longer risks erasing its tags.",
    "Moving from one build page to another no longer shows leftover data from the previous build, and changing filters quickly in Explore shows the right results.",
    "Tag links in Explore no longer hang when tags fail to load, and 1 build is no longer shown as \"1 builds\".",
  ] },
  { version: '0.3.111', date: '2026-10-19', notes: [
    "The Publish button reads \"Update\" when the build is already published.",
  ] },
  { version: '0.3.110', date: '2026-10-19', notes: [
    "Collections: group builds, yours or other people's, into folders. Public collections show on your profile.",
    "You can report builds and comments through a form. Moderators go through the queue and hide or delete content.",
    "A notification bell tells you about likes, comments, ratings, remixes, comment likes and new followers.",
  ] },
  { version: '0.3.109', date: '2026-10-19', notes: [
    "The animated character's hair, skin and clothes now use the same colors as in the game. They used to come out duller and darker.",
    "Snailmate, Snickermite, Bulbutting and Karmeleon colors now match their icons.",
    "Remix someone else's public build. Your copy stays linked to the original and credits its author, and each build lists its remixes.",
    "Tag your builds (up to 5) and filter Explore by tag.",
    "You can like comments on build pages.",
    "Published builds have a version history: open or restore any of the last 20 versions.",
  ] },
  { version: '0.3.108', date: '2026-10-19', notes: [
    "The rune picker (Magesmithy) has a search box, so you can find a stat by name instead of scrolling through all 51. Empty sections are hidden, and you get a message when nothing matches.",
  ] },
  { version: '0.3.107', date: '2026-10-19', notes: [
    "53 more pets walk beside the animated character (120 of 122 now), each with its real model and colors.",
    "You can now ride the Tortikoli petsmount.",
    "Pets that only have an idle pose no longer vanish when the character walks or runs.",
  ] },
  { version: '0.3.106', date: '2026-10-19', notes: [
    "If an open tab asks for a JavaScript chunk that a newer deploy removed, the app reloads once instead of staying blank. Missing assets now return a 404 instead of the SPA's HTML fallback.",
  ] },
  { version: '0.3.105', date: '2026-10-19', notes: [
    "Internal home links, language redirects and shared builder URLs now use the canonical paths without a trailing slash, which avoids extra Cloudflare redirects.",
  ] },
  { version: '0.3.104', date: '2026-10-19', notes: [
    "If the sign-in or cloud library fails to load, the account button and pages no longer get stuck loading. The next request tries again.",
    "The Sets catalog opens and filters much faster, since it loads sets as you scroll.",
    "Build cards, the rune window, Compare and The Forger re-render less often for no reason.",
    "Accessibility: closing a dialog puts focus back where you were, and the active menu item is announced as the current one.",
    "Production builds no longer ship public source maps, and class icons are served as WebP.",
  ] },
  { version: '0.3.103', date: '2026-10-19', notes: [
    "Pages now use URLs without a trailing slash (/explore instead of /explore/) everywhere: SEO tags, the sitemap and Cloudflare's static asset serving. The old convention forced a 307 redirect whenever someone arrived through a bare URL, which is the usual case, and Cloudflare's Web Vitals measured that at 86ms P75.",
  ] },
  { version: '0.3.102', date: '2026-10-19', notes: [
    "Srams, Xelors and Eliotropes on a mount no longer have their face hidden under an oversized hood or hat.",
    "The Snailmate pet shows its real colors.",
  ] },
  { version: '0.3.101', date: '2026-10-19', notes: [
    "Performance: a reusable Grafana k6 baseline now runs smoke and browser checks against the real public routes, with workload budgets you can configure.",
    "CI: a separate performance workflow on PRs builds the app, serves a preview, runs the k6 smoke suite and fails when latency or error thresholds are crossed.",
    "Documentation: the repository has a performance-testing guide covering the architecture, risks and how to find capacity limits.",
  ] },
  { version: '0.3.100', date: '2026-10-18', notes: [
    "The custom-rank catalog in the admin editor now has 140 icons and 76 badge finishes, and every finish renders on public profile badges.",
    "Admin: the custom-rank page checks your session and admin role, and tells unauthorized visitors why (in their language) before sending them away.",
    "Database: migrations, applied in order, expand the icon and badge-finish catalogs. The canonical schema and the database guide are updated.",
  ] },
  { version: '0.3.99', date: '2026-10-18', notes: [
    "Custom ranks accept any hex color, 54 icons, 24 badge finishes and an unlimited saved-build quota.",
    "The rank editor is reorganized into identity, appearance, preview, benefits and visibility, in a responsive layout with clear spacing and save buttons that stay in place.",
    "Database: the custom-rank additions are merged into one migration that runs after the original custom-ranks migration.",
  ] },
  { version: '0.3.98', date: '2026-10-18', notes: [
    "Equipped Dofus are marked in the catalog with a check and their slot number. Picking one again no longer moves it out of its current slot.",
    "Admin tools now live together in one workspace under a single Admin entry. Custom Ranks is its first section.",
  ] },
  { version: '0.3.97', date: '2026-10-18', notes: [
    "You can install Dofus Forge as a standalone app on supported desktop and mobile browsers.",
    "Sharp, edge-to-edge app icons for desktop, Android and iPhone, with no white or transparent corners.",
    "The web app manifest uses relative paths, so it works on both the custom domain and GitHub Pages.",
    "The installed app still needs an internet connection. There is no offline cache.",
  ] },
  { version: '0.3.96', date: '2026-10-18', notes: [
    "Admins get a private custom-rank studio: create and archive ranks, preview safe badge icons, colors and styles, assign ranks by username with optional dates and private notes, and keep a history of revocations.",
    "Active public custom ranks show next to membership badges on profiles. Custom ranks are kept separate from account roles and membership plans.",
    "Admins can set a saved-build quota per custom rank. The database enforces it and keeps whichever limit is higher, the rank's or the membership's.",
    "Public profiles show a person's bio under their name when they have one.",
    "Security: rank management is protected by admin-only row policies and assignment RPCs checked on the server. The public profile lookup only returns badge fields.",
    "Database: apply the custom ranks database update once before using the rank studio.",
  ] },
  { version: '0.3.95', date: '2026-10-18', notes: [
    "The footer has a Colombian signature: the flag, a 100% Colombian label, coffee and mountain icons and a multicolored macaw. Hover the flag for a message of Colombian pride.",
  ] },
  { version: '0.3.94', date: '2026-10-18', notes: [
    "Item icons are now copied to Dofus Forge's own storage instead of being loaded straight from DofusDude's live CDN. When that CDN went down, every equipped-item image on the site broke; a future outage there won't take the catalog down with it.",
    "Items that haven't been copied yet still fall back to the live CDN automatically, and an hourly job keeps the copy in sync with new items as the game updates.",
    "Public profiles show a tier badge (Aprendiz/Artesano/Forjador/Maestro) for the supporter membership that's on the way. This is only the first database groundwork: there's no checkout yet, so nobody has a paid tier today.",
  ] },
  { version: '0.3.93', date: '2026-10-18', notes: [
    "The animated 3D character is on by default. If you saved a 2D or 3D preference, it's still respected.",
    "New releases can be announced automatically on X, with the first changelog note and a link to Dofus Forge.",
    "The footer links to the Dofus Forge account on X.",
  ] },
  { version: '0.3.92', date: '2026-10-16', notes: [
    "Equip a dragoturkey, seemyool, rhineetle or petsmount and the animated character rides it, walking, running and turning with it.",
    "Pets walk in the spot the game reserves for them, and the view zooms out to fit a pet or a mount.",
    "Pets and mounts are drawn at their real size next to each class.",
  ] },
  { version: '0.3.91', date: '2026-10-16', notes: [
    "The animated character now has your equipped pet beside it, walking, running and turning along. 67 pets work for now; the rest, and petsmounts, are coming.",
  ] },
  { version: '0.3.90', date: '2026-10-16', notes: [
    "You can now ask The Forger for Trap Damage, Trap Power, Reflected Damage, Pushback Resistance, % Melee / Ranged Resistance and MP Steal, and Pushback Damage is easy to find.",
    "The order form is regrouped: Summons and Critical are in Essentials, and there's one Damage group and one Resistances group, each with clear sub-sections.",
  ] },
  { version: '0.3.89', date: '2026-10-16', notes: [
    "Animated character: in Settings → Character you can switch the builder portrait between 2D and an animated character of your class and gender.",
    "Turn the character to any of 8 directions and switch between standing, walking and running.",
    "On mobile, the animated character appears above the equipment slots.",
  ] },
  { version: '0.3.88', date: '2026-10-15', notes: [
    "The second magesmithy tab is now Transcendence and only offers transcendence runes. AP / MP / Range are back in the normal Runes grid.",
  ] },
  { version: '0.3.87', date: '2026-10-15', notes: [
    "Magesmithy now has a Runes tab and an Exotic tab. Each item takes one exotic, either an exo +1 AP / MP / Range or a transcendence rune, and you can combine it freely with normal runes.",
    "Transcendence runes apply the highest rank the item can take. Ranks that don't fit are shown disabled, with the reason.",
    "Exotics show in gold in tooltips, slot badges and the list of active runes.",
    "Transcendence runes use their own official rune art.",
  ] },
  { version: '0.3.86', date: '2026-10-15', notes: [
    "Explore now counts every use of The Forger (each time the forge is lit), not only the forges that finished, and shows the number of pieces forged separately.",
    "The Forger starts fully scrolled and allows up to 3 exos by default.",
  ] },
  { version: '0.3.85', date: '2026-10-15', notes: [
    "The new DMG tooltip had thrown off the alignment of the DMG column. That's fixed.",
    "AP/MP/Range no longer disappear or lose their warning when a penalty takes them below zero. They show in red whenever they aren't zero.",
  ] },
  { version: '0.3.84', date: '2026-10-15', notes: [
    "Hover the DMG number in Elements for a tooltip that splits the element's own value from the flat \"Damage\" bonus shared by all elements.",
  ] },
  { version: '0.3.83', date: '2026-10-15', notes: [
    "Explore shows how many pieces have been forged with The Forger.",
  ] },
  { version: '0.3.82', date: '2026-10-14', notes: [
    "In validation, the default forge now finds the best piece every time. Each thread keeps 24 islands, and Standard / Quick use at least 4 threads (8/8 with runes in about 6 s, 8/8 without in about 2 s).",
    "The Forger reaches the best piece much more reliably on demanding orders. On a real order with 11 minimums and runes, it finds the best build 15 times out of 16 within 40 s (it used to be 5-7 out of 8).",
    "Evaluating a piece is about 3× faster.",
    "The forge works through hundreds of set combinations one by one to polish them, and tries every top set on the best piece.",
    "Standard no longer tempers itself after only 30 s. Minimum times are now 15 s / 45 s / 2 min.",
  ] },
  { version: '0.3.81', date: '2026-10-14', notes: [
    "The Forger tempers itself once the piece stops getting noticeably better. With transcendence runes it used to run to its 3-minute limit chasing +1/+2 rune swaps (on the same order: 180 s → ~34 s).",
    "Order surplus: each piece shows how far it goes past every minimum and what that extra is worth in purity.",
    "The Eternal forge lets you know when the piece looks finished.",
    "The header no longer wraps onto two lines on narrower desktop screens.",
  ] },
  { version: '0.3.80', date: '2026-10-14', notes: [
    "The Forger no longer settles for a decent build on demanding orders. Workers stop dragging each other toward the first good result and stalled islands restart sooner. On a real order with 8 threads, it now finds the best build 8/8 times (it was 3/8).",
    "Quick / Standard / Master now forge for a minimum time (15 s / 60 s / 2½ min) before they temper on their own.",
    "Smarter handling of sets (ranked by the real gain per slot, starting with \"alloys\" of 2-4 top sets), items beaten on every stat are dropped, and targeted repairs kick in when a minimum is a few points short.",
    "A Prysmaradite always goes in the first Dofus slot.",
    "i18n: the tool's name and the word for the per-point value are now consistent in every language.",
    "The Forger button has a \"New\" badge, and Explore and My Builds moved to the left, next to the version.",
  ] },
  { version: '0.3.79', date: '2026-10-14', notes: [
    "Exact purity values are back. For each stat you set a minimum (≥), a purity ⚖ (the exact value per point) and a soft or strict cap (≤). The ◆ shortcuts fill in the purity, and you get a warning when a minimum has purity 0.",
    "The Smith's scale shows what each stat is worth compared to the others (\"1 AP ≈ 500 HP\").",
    "The Eternal forge never goes out on its own, and a bellows button stokes a stalled forge without losing the best piece.",
    "Reforge starts from the current pieces, so the result can never get worse.",
    "Results are far more consistent: no cooling while minimums are still missing, polishing for the whole run and a deeper final tempering. On the hardest test, the spread between runs went from 26% to 1.4%.",
    "The forge is animated (hammer, ember, sparks), with a smith's log of live events, a hammer-strike counter and a masterpiece ribbon that shines and reveals the result in steps.",
  ] },
  { version: '0.3.78', date: '2026-10-14', notes: [
    "The Forger adds official transcendence runes (Tra / Pa / Ra) to the items it picks, one per forgeable item, sized to the line the item already has. Loading a piece applies them.",
    "Characteristic points now also cover the equip conditions of the chosen items (for example \"Agility > 300\").",
    "New way to forge: place an order (minimum, importance ◆ 1-5, soft or strict cap), pick Quick / Standard / Master and light the forge. It cools and tempers the result by itself, with a live checklist of your minimums.",
    "The search goes wider and deeper, with rings migrating between Workers and a final tempering pass over the best pieces.",
    "Alternatives that only differ in filler items are no longer listed separately.",
    "Checked against the real catalog: 12 of 12 test runs meet every minimum, the 11-requirement case included.",
  ] },
  { version: '0.3.77', date: '2026-10-14', notes: [
    "The Forger runs on a new island-model engine that keeps its state between steps. Several Workers (1-8 threads) search in parallel and share their best build.",
    "Each stat now has a Goal, Weight and Max. The score is negative while any goal is missing, and once they're all met it counts the weighted surplus. Max can be soft or absolute, and Power counts toward characteristic goals.",
    "The Forger spreads characteristic points for every build and only adds exo AP/MP/Range runes where they close a goal. Loading a build applies both.",
    "Real Start / Pause / Resume / Restart controls, with a generation counter, score change, a small score chart and the top 10 builds as alternatives. Threads and the generation limit are configurable.",
    "Ban items straight from a result card. You can edit the ban list under Advanced.",
    "Stopping the search early really interrupts it now. The old engine couldn't read the stop message until it had finished.",
    "Item conditions on stats with several words, like \"% Critical\", were always read as 0. Fixed.",
    "Benchmark on the real catalog: the 11-requirement case reaches 10 of 11 in under a second (the previous engine got 8 of 11 in 70-90 s).",
  ] },
  { version: '0.3.76', date: '2026-10-14', notes: [
    "Flat Damage now boosts whichever elemental damage stat has priority, just like Power already did.",
    "The optimizer runs only on the Rust/WASM engine now, with no more silent fallback to TypeScript.",
    "The bounded exhaustive search is replaced by a genetic/memetic engine: a population of builds that evolves, with each generation refined by the existing hill-climbing. This fixes results that looked very similar across different priority weights. On the real catalog, builds now differ on 16-17 of 17 slots and push hard on whichever stat is weighted.",
    "Scoring now rewards fully meeting a requirement instead of just averaging how close each one gets. That closed a real gap with the previous engine on the hardest case tested (8 of 11 vs 11 requirements, now matching the old engine) and improved every other benchmark.",
    "\"Exo AP/MP/Range\" now really credits the assumed forged bonus (a flat +1, only when a ring is equipped) instead of only raising the required minimum. That's closer to what the option already said it did.",
    "The optimizer shows live progress during the search (requirements met, a live preview of the best build so far) and a \"Use this result now\" button so you can stop early instead of waiting out the full time budget.",
    "The footer now has a short disclaimer: Dofus Forge is not affiliated with Ankama Games.",
  ] },
  { version: '0.3.75', date: '2026-10-13', notes: [
    "Loading a recommended build applies its scrolled state and clears old forged runes from slots that changed.",
    "Targeting HP alone now puts characteristic points into Vitality as well, not just into items.",
    "Asking for hard minimums on two characteristics at once (Strength and Vitality, for example) could leave both short. The point allocator now sets aside what each one needs first, then spends the rest as before.",
    "The default search goes a good deal deeper and now finds combinations that fully meet tight multi-requirement requests. Very demanding ones can take a few minutes.",
    "Redesigned loading screen, with rotating status messages and a timer showing how long it's been running.",
  ] },
  { version: '0.3.74', date: '2026-10-13', notes: [
    "The Rust/WASM engine could return an illegal build as its best result (a Trophy clashing with an active set bonus). A dedicated repair step fixes that, and the TypeScript fallback does the same.",
    "The Rust engine also tries every combination of 4 different sets at once, not just up to 3.",
    "The result card only showed up to 6 stats, quietly hiding any required stat after the 6th. All required stats now always show.",
    "On the result card, items that carry forged runes from a locked slot get a badge.",
  ] },
  { version: '0.3.73', date: '2026-10-13', notes: [
    "New Privacy Policy and Terms of Service pages, in all 4 languages.",
    "Added ads.txt, a Report link on comments and contact/legal links in the footer, to comply with AdSense policy.",
  ] },
  { version: '0.3.72', date: '2026-10-12', notes: [
    "Explore has a community stats bar: registered forgers, public builds, total builds created, total views, builds created this week and total likes given.",
    "It also shows the size of the catalog (total items and sets), read straight from the game data that's already loaded.",
  ] },
  { version: '0.3.71', date: '2026-10-10', notes: [
    "The Rust/WASM optimizer engine is live. The Forge tries it first and falls back to the TypeScript engine automatically if WASM fails for any reason. It works in every language and also tries every combination of three sets, finding legal builds the old engine couldn't reach.",
    "The build pipeline didn't change: the compiled WASM ships as a static file, like the game data JSON.",
  ] },
  { version: '0.3.70', date: '2026-10-10', notes: [
    "The optimizer now decides how to spend characteristic points too, not just equipment. Before, a fresh build with zero points was evaluated with nothing spent anywhere. It uses a greedy algorithm that is provably optimal against each characteristic's real cost curve, and leaves your existing points alone if none are prioritized.",
    "Comparing results on the real catalog confirmed that the 5 builds returned really are different (4-12 slots differ between most pairs), even for very demanding requests.",
  ] },
  { version: '0.3.69', date: '2026-10-10', notes: [
    "Major fix: a GM test item (+300 to every characteristic) slipped through the \"non-obtainable\" filter for every player not using English. The filter looked for an English marker in the text, and the Spanish, French and Portuguese item names drop that marker entirely. Items are now matched by their in-game ID, which works in any language, and two more items with the same problem are caught too.",
    "Forged rune (forgemagie) bonuses on kept or locked gear were never included in the optimizer's calculations. They now are, for locked slots.",
    "Power (Potencia) now goes along with whichever elemental damage stat has the highest priority, instead of only counting when \"Power\" itself was weighted.",
    "The \"I have a Dofus subscription\" checkbox is gone. Subscription-gated items are no longer excluded at all.",
    "The optimizer shows a summary of the build it's working from (level, allocated points, scrolled characteristics).",
  ] },
  { version: '0.3.68', date: '2026-10-10', notes: [
    "The optimizer could look stuck on the same picks no matter the target. Hard constraints (Exo AP/MP/Range included) only gave an all-or-nothing ranking bonus, with nothing to steer the search toward a valid build. A continuous satisfaction measure replaces it, so the search can climb toward the requirements instead of falling off a cliff.",
    "Equip conditions other than simple stat checks were ignored. Character-level gates, subscription-only items (now excluded by default, with a checkbox to include them) and Trophy \"no active set bonus\" conditions are all checked now.",
    "New \"Assume fully scrolled\" checkbox for the optimizer.",
    "Clearing a stat's minimum also resets its priority weight, so the card no longer stays active for no visible reason.",
  ] },
  { version: '0.3.67', date: '2026-10-10', notes: [
    "The optimizer never checked items' own equip conditions (for example \"Strength > 100\"), so it could recommend gear your character can't actually wear. These are now hard constraints, like an unmet stat minimum.",
    "The Forge needs a class first. Opening it with no class selected shows a locked screen with the class picker inside, and it moves on by itself once you choose.",
    "The Exo AP/MP/Range checkboxes have their own \"Forgemagic\" section, with a hint pointing to the Combat stat group for Summons and similar stats.",
  ] },
  { version: '0.3.66', date: '2026-10-10', notes: [
    "The optimizer could quietly stop short of the best possible results: its polish step was skipped whenever the set search ran long. It always runs now.",
  ] },
  { version: '0.3.65', date: '2026-10-09', notes: [
    "Rewrite: the build optimizer now tries every set and every pair of sets (not a sample), then polishes the best candidates with the real stat engine. The old search could never \"see\" set bonuses while deciding which items to keep.",
    "The optimizer could equip a few Game Master/QA-only items with absurd stats. The obtainable-item filter only matched a French marker, not the English one that's actually in the data.",
    "The \"Exo AP/MP/Range\" checkboxes did nothing. They now set a real hard floor of 12/6/6.",
    "You can prioritize stats (0-5) separately from any hard minimum, so an active stat no longer forces an all-or-nothing requirement.",
    "You get 5 results instead of 3, chosen to be genuinely different builds.",
  ] },
  { version: '0.3.64', date: '2026-10-09', notes: [
    "The account menu no longer repeats your name. It just has Edit Profile and Sign Out.",
    "On the Account page, your username links to your public profile, your member-since date shows, and your builds, followers and following can be clicked.",
  ] },
  { version: '0.3.63', date: '2026-10-09', notes: [
    "Forgot your password? Get a reset link by email, then set a new one.",
    "Change your password from the new Account page.",
    "Every password field has a show/hide toggle.",
    "\"Edit Profile\" is its own page now (/account) instead of a popup.",
    "Security: the avatar preview on the Account page is now sanitized as soon as it's stored, not only when it's displayed.",
  ] },
  { version: '0.3.62', date: '2026-10-09', notes: [
    "You couldn't clear the Level field to type a new number. Same fix as the rune-value fields earlier: it holds what you type while focused and saves when you leave the field.",
    "Equipping a set from the Sets catalog (clicking the card or \"Equip All\" in the detail view) left the catalog open instead of taking you back to the planner.",
  ] },
  { version: '0.3.61', date: '2026-10-08', notes: [
    "A build's share image could stay out of date after an edit, because Discord/WhatsApp cache previews by image URL. The URL now carries the build's last edit time, so it changes automatically.",
  ] },
  { version: '0.3.60', date: '2026-10-08', notes: [
    "The build share image showed wrong stats when the build was viewed in a language other than English. Translated item data was being fed to the stat engine, which only understands English stat names. It now always calculates from the English data, like the planner does.",
  ] },
  { version: '0.3.59', date: '2026-10-08', notes: [
    "The build share image ignored Magesmithy rune bonuses. They're now included in AP/MP/HP/Range and characteristics.",
    "The build share image showed old or wrong icons for 6 characteristics. They're regenerated from the app's real icons.",
    "The build share image cut off the equipment list after 11 items. It now shows every equipped slot in 2 columns.",
    "The CI step that posts release notes to Discord crashed on its first run, because backticks in the changelog text were read as shell commands. The text now goes through a file and never touches the shell.",
  ] },
  { version: '0.3.58', date: '2026-10-08', notes: [
    "GitHub Releases now post a proper Discord embed (version and changelog) instead of Discord's bare one-line webhook message.",
    "The social share image (og-preview) showed the old wembie.github.io URL and outdated item/set counts. It now shows dofusforge.com and the real counts (4,095 items · 940 sets).",
    "The social share image went from a 489KB PNG to a ~64KB JPEG, with the same quality.",
    "Security: removed a debug fallback in the OG-image route that could leak the name of a private build.",
    "Security: error responses no longer show raw stack traces.",
    "Security: added the X-Content-Type-Options, X-Frame-Options and Referrer-Policy headers.",
    "Updated the Discord invite link in the footer.",
  ] },
  { version: '0.3.57', date: '2026-10-08', notes: [
    "The site footer has a Discord link, on its own line under the credits.",
  ] },
  { version: '0.3.56', date: '2026-10-08', notes: [
    "The Build B field in Compare also accepts a build's short link or id, not just the long encoded one.",
    "Compare can load Build B from your real saved builds, not just from an old list kept only on this device.",
  ] },
  { version: '0.3.55', date: '2026-10-08', notes: [
    "Sign-up and sign-in now use a Cloudflare Turnstile captcha to keep bots out.",
  ] },
  { version: '0.3.54', date: '2026-10-07', notes: [
    "The build detail page shows when the build was created.",
    "Comments show their date and time (before, they showed nothing).",
  ] },
  { version: '0.3.53', date: '2026-10-07', notes: [
    "Build cards in Explore and My Builds show the creation date.",
  ] },
  { version: '0.3.52', date: '2026-10-07', notes: [
    "\"Equip All\" from the item catalog left the catalog open behind the closed set window.",
    "Set bonus tiers no longer all show \"Active\" at the same time. Only the highest tier you've reached does.",
  ] },
  { version: '0.3.51', date: '2026-10-07', notes: [
    "\"Equip All\" in the set detail window now closes it and takes you back to the planner.",
    "The \"Equip All\" button moved next to the Items section.",
    "Design review by Living-Legend.",
  ] },
  { version: '0.3.50', date: '2026-10-07', notes: [
    "Removed the default gold accent along the top of panel cards throughout the app.",
    "The Normal and Crítico damage columns in the spell panel no longer have a big gap between them.",
    "Design review by Mila.",
  ] },
  { version: '0.3.49', date: '2026-10-07', notes: [
    "You couldn't clear the rune value field to type a new number. Now you can, and Add stays disabled while the field is empty or 0.",
    "\"% Critical\" moved to the Primary section of the rune panel.",
  ] },
  { version: '0.3.48', date: '2026-10-07', notes: [
    "Loading a build into the planner could show the placeholder instead of the build's real name.",
    "Loading a build and refreshing before publishing it again could quietly create a duplicate instead of updating it.",
  ] },
  { version: '0.3.47', date: '2026-10-07', notes: [
    "Shared build links now show a real preview image (name, class, equipped items, stats) when you post them on Discord/WhatsApp/X/Facebook.",
    "The page title of a shared build includes the build's name when it has one.",
    "The build name you typed in the Publish window wasn't copied back to the planner header after publishing or updating.",
  ] },
  { version: '0.3.46', date: '2026-10-06', notes: [
    "Some items showed raw markup in their special ability description instead of a clean name.",
  ] },
  { version: '0.3.45', date: '2026-10-06', notes: [
    "The equipment catalog is finally on Dofus 3.7.1.0 with the correct stats, now that the game data provider has fixed the outage on their side.",
  ] },
  { version: '0.3.44', date: '2026-10-06', notes: [
    "Items showed no stats at all because of a bug at the game data provider during the 3.7 rollout. We rolled the equipment catalog back to the last version that worked while we wait for them to fix it.",
  ] },
  { version: '0.3.43', date: '2026-10-06', notes: [
    "Game data refreshed to Dofus 3.7.1.0, with an updated equipment and sets catalog.",
    "Trap and glyph spells (Sram, Sadida, Feca...) showed no damage numbers after the 3.7 update. Fixed.",
  ] },
  { version: '0.3.42', date: '2026-10-05', notes: [
    "Your username is always the main name shown, now also on your profile page and in the account menu, not just on builds and comments.",
    "Game data refreshed to the latest Dofus version (3.6.12.16).",
  ] },
  { version: '0.3.41', date: '2026-10-05', notes: [
    "The account menu always shows your username too, even if you've set a display name.",
  ] },
  { version: '0.3.40', date: '2026-10-05', notes: [
    "Builds and comments always show your username as the author, never your optional display name.",
    "The profile's \"display name\" field is now called \"Name (optional)\", with a clearer explanation of where it appears.",
  ] },
  { version: '0.3.39', date: '2026-10-03', notes: [
    "A new option in Settings moves the characteristics sidebar to the left side of the planner (desktop).",
  ] },
  { version: '0.3.38', date: '2026-10-03', notes: [
    "The item picker no longer freezes on slower PCs. It loads items bit by bit as you scroll instead of all at once.",
    "Equipping or tweaking a build causes fewer pointless re-renders across the page.",
  ] },
  { version: '0.3.37', date: '2026-10-03', notes: [
    "The About page shows a public counter of total builds.",
    "Each account can have up to 50 builds, enforced on the server.",
    "Builds are now published as public by default instead of private.",
  ] },
  { version: '0.3.36', date: '2026-10-03', notes: [
    "When a newer version is deployed, the app shows an \"update available\" banner with a reload button. You can dismiss it.",
    "The redirect page no longer leaves you stuck: if it hasn't moved on within 2.5s, a link appears so you can continue yourself.",
  ] },
  { version: '0.3.35', date: '2026-10-03', notes: [
    "Translation files are now refreshed with each app version, so a new deploy no longer risks showing raw i18n keys from an old cached copy.",
  ] },
  { version: '0.3.34', date: '2026-10-03', notes: [
    "The build detail page now adds Power into Strength/Intelligence/Chance/Agility, like the planner does. It shows a single total, with the breakdown in a tooltip on hover.",
  ] },
  { version: '0.3.33', date: '2026-10-03', notes: [
    "The build detail page shows which characteristics were scrolled, as the planner already did.",
  ] },
  { version: '0.3.32', date: '2026-10-03', notes: [
    "M52: bookmark builds (save or unsave them), with a new \"Bookmarked\" tab in My Builds.",
  ] },
  { version: '0.3.31', date: '2026-10-02', notes: [
    "M51: follow or unfollow people from their profile page.",
    "Explore search now matches the start of words (\"Emp\" finds \"Empujes\"), not only whole words.",
  ] },
  { version: '0.3.30', date: '2026-10-02', notes: [
    "M50: full-text search in Explore, using the existing search index. It waits 350ms after you stop typing before searching.",
  ] },
  { version: '0.3.29', date: '2026-10-02', notes: [
    "Hovering the owner's name on a build card no longer lights up the whole card. The name has its own hover style.",
    "The comment author's name now visibly reacts on hover (a leftover inline style was blocking it).",
  ] },
  { version: '0.3.28', date: '2026-10-02', notes: [
    "Owner names on build cards (Explore, My Builds, profile page) also link to their profile.",
  ] },
  { version: '0.3.27', date: '2026-10-02', notes: [
    "New public profile page at /u/:username, with public builds, likes received, comments posted and join date.",
    "Build owner and commenter names link to their profile.",
    "Profile stats use a light query instead of loading whole build rows just to count them.",
  ] },
  { version: '0.3.26', date: '2026-10-02', notes: [
    "Changing the language in Settings no longer sends you back to the planner. You stay on the page you were on.",
    "Class spell guide cards have labeled stats and more room, instead of cramped badges with only icons.",
  ] },
  { version: '0.3.25', date: '2026-10-02', notes: [
    "The class list on the About page shows each class's name in your language instead of always in English.",
    "New spell guide page at /classes/:id (starting with Cra only): read-only spell data, no build needed.",
    "An invalid class page showed the wrong \"not found\" message.",
  ] },
  { version: '0.3.24', date: '2026-10-02', notes: [
    "The homepage no longer has marketing content under the planner. The class list and FAQ moved to /about, where the features grid already went in the last version.",
  ] },
  { version: '0.3.23', date: '2026-10-02', notes: [
    "Removed the second \"My Builds\" link in ShareBar, which showed up twice next to the builder page's own navigation.",
    "Added PNG favicon fallbacks and a WebSite/Organization logo schema, so the brand shows better in Google search results.",
    "Trimmed the homepage: the features grid and how-it-works section were moved or removed, and now live on /about and /how-to-use instead of being repeated on the planner.",
  ] },
  { version: '0.3.22', date: '2026-10-02', notes: [
    "New /about and /how-to-use pages in all 4 languages, with real content, their own SEO meta and a sitemap entry.",
    "A shared footer with Home/About/How to Use/Explore/My Builds links on every page.",
    "The header's brand mark was an extra <h1> on every page that used it. It's a <span> now.",
    "Returning visitors with a saved language were sent to the bare language root from any sub-page instead of the page they asked for.",
    "Removed the Ankama affiliation disclaimer/attribution.",
  ] },
  { version: '0.3.21', date: '2026-10-02', notes: [
    "Each page (Explore, My Builds, build detail) sets its own title, description and canonical URL instead of reusing the homepage's.",
    "/explore and /my-builds now have real static pages on GitHub Pages. Before, opening or crawling them directly gave a 404, which kept them out of search indexes.",
    "Added an SEO section to the homepage (what it does, features, classes, how it works, FAQ) in all 4 languages.",
    "A ?class=<id> link preselects a class on load. The new classes section uses it, so it's more than decorative text.",
    "The main language in social preview metadata is now English, which matches the actual homepage.",
    "Added /explore to sitemap.xml for all 4 languages.",
    "Expanded the keywords and feature list (index.html) in all 4 languages.",
    "/en now works too, like /es /fr /pt. / stays the canonical English URL, and internal navigation is unchanged.",
    "/en/* now gets real static pages on GitHub Pages, each pointing its canonical back to the URL without the prefix.",
  ] },
  { version: '0.3.20', date: '2026-10-02', notes: [
    "Clicking a My Builds card now opens the build detail page, the same as in Explore. Loading it into the planner moved to its own \"Edit\" button.",
  ] },
  { version: '0.3.19', date: '2026-10-01', notes: [
    "New Settings panel (gear icon) with language, theme, sound, magic cursor and particles in one place.",
    "You can turn off the magic cursor and the particles separately, not only through reduced motion.",
    "Sound, magic cursor and particles are now off by default. Turn them on in Settings if you want them.",
  ] },
  { version: '0.3.18', date: '2026-10-01', notes: [
    "Equipped items that belong to a set get their own gold/blue glow instead of looking like any other item.",
    "Equipped Dofus slots have their own ambient glow (\"Dofus Sanctum\").",
    "Stats briefly flash when they change after you equip or remove gear.",
    "On mobile, the item picker opens as a bottom sheet instead of a floating panel.",
    "Command palette (Ctrl/Cmd+K): search for any major action and run it without digging through menus.",
    "A small magic glow follows your mouse cursor and reacts to buttons (desktop only, and it respects reduced motion).",
    "Faint gold particles drift in the background.",
    "Equipping gear and choosing a class play a short sound. You can mute it from the header.",
  ] },
  { version: '0.3.17', date: '2026-10-01', notes: [
    "Comments, likes, ratings, bookmarks and follows from anyone but the build's owner quietly failed to update its counters. A comment from someone else would appear while the comment counter stayed at 0, and the same went for likes and the average rating from other people.",
    "On mobile and tablet, Explore/My Builds/Publish/Optimizer/Sets/Compare/Undo/Redo were hidden with no way to reach them. A menu button now holds everything that disappears at each screen size.",
    "The header navigation highlights the page you're actually on (Explore/My Builds).",
    "The visibility button in My Builds shows all 3 options (private/unlisted/public) instead of cycling through them blindly.",
    "The delete button on My Builds cards is clearly red, and every icon-only button has a proper accessible label.",
    "Build cards in Explore and My Builds use the same gold-bordered, glowing look as the rest of the app instead of a plain flat box, with the build name in bold gold.",
    "Your rating and the build's average rating are shown together instead of in different parts of the page.",
    "Posting a comment shows \"Posting...\" instead of giving no feedback.",
  ] },
  { version: '0.3.16', date: '2026-10-01', notes: [
    "The header link said just \"Builds\". It now says \"My Builds\" in every language.",
    "Each card in My Builds has a comment icon that takes you straight to that build's detail page (ratings/comments/likes). Clicking the card itself still loads the build into the planner, as before.",
    "Cards in My Builds and Explore also show how many comments each build has, so you can tell at a glance whether there's something new before opening it.",
  ] },
  { version: '0.3.15', date: '2026-09-30', notes: [
    "Explore, My Builds and the build detail page each had their own bare \"back to planner\" header. They now share the builder's header (logo, Explore/My Builds links, language switcher, theme toggle, account menu).",
  ] },
  { version: '0.3.14', date: '2026-09-30', notes: [
    "Equipment on the build detail page uses the real character layout (portrait in the middle, gear around it, Dofus row underneath) instead of a plain list of items, just like the planner.",
    "The build detail page shows active sets (piece count, active tier bonuses), as the planner does.",
  ] },
  { version: '0.3.13', date: '2026-09-30', notes: [
    "On the build detail page, equipped items are shown as full rows (image, name, level, stats) like the set detail view. Hover one to see its full tooltip, including magesmithy runes and who crafted it.",
    "The build detail page also shows the 6 base characteristics (Vitality, Wisdom, Strength, Intelligence, Chance, Agility), which were missing from the stats view.",
  ] },
  { version: '0.3.12', date: '2026-09-30', notes: [
    "Equipment icons on build cards and detail pages look like the real planner's (gold glow, gradient, bigger) instead of flat, cramped squares.",
    "The build detail page shows the full stat sheet (elemental damage/resistance table, crit, initiative, dodge/lock, magesmithy totals, all of it). It's the exact same panel as in the planner, not just a handful of numbers.",
  ] },
  { version: '0.3.11', date: '2026-09-30', notes: [
    "Publishing a build that was already published (to change its visibility, for example) created a duplicate instead of updating it. Publishing again a build you loaded from My Builds, or from your own build's page, now updates that same build.",
  ] },
  { version: '0.3.10', date: '2026-09-30', notes: [
    "Rating a build failed with a 500 error. A subquery without an alias in the database's \"builds update\" security policy matched every build instead of one, and the rating system's own background update set it off.",
    "Explore cards and the build detail page show the actual equipped items (icons) instead of only text. A build is its gear, not just a name and a level.",
    "The build detail page shows real calculated stats (HP/AP/MP/Range and the 6 characteristics) next to the equipment.",
    "\"My Builds\" is its own page now, opened from the header: bigger cards with item icons, a visibility badge you click to cycle private/unlisted/public, copy link and delete.",
  ] },
  { version: '0.3.9', date: '2026-09-30', notes: [
    "\"My Builds\" now lives only in the cloud. It shows exactly the builds you own in the database (any visibility), and the separate list stored only on your device is gone. Sign in to see it.",
  ] },
  { version: '0.3.8', date: '2026-09-30', notes: [
    "\"My Builds\" (in ShareBar) also shows the builds you've published to the cloud, each with a badge for its visibility (private/unlisted/public). Click one to load it, or use the trash icon to delete it.",
  ] },
  { version: '0.3.7', date: '2026-09-30', notes: [
    "Explore and build detail pages failed to load right after publishing (\"this build does not exist or is private\"). A Supabase query was ambiguous because builds and comments link to player profiles through more than one relationship; it now names the exact one to use.",
  ] },
  { version: '0.3.6', date: '2026-09-30', notes: [
    "Publish your build to the cloud: the new \"Publish\" button lets you pick a name and a visibility (private/unlisted/public).",
    "Explore page: browse public builds by class, sorted by rating, likes, most recent or views.",
    "Build detail page: like, rate (1-5 stars) and comment on public builds, or load one straight into your own planner.",
  ] },
  { version: '0.3.5', date: '2026-09-30', notes: [
    "Some accounts got \"permission denied for table profiles\" (and would have hit it on every other table too). The database was missing the basic Postgres GRANTs underneath the RLS policies. That's a separate, more basic permission layer that Supabase normally sets up on its own for a new project.",
  ] },
  { version: '0.3.4', date: '2026-09-30', notes: [
    "Full profile page, opened from the account menu: edit your username, display name and bio in one place, and see your builds/followers/following counts.",
    "When loading your profile failed (a missing profiles row, for example), the header quietly fell back to your raw email with no way to find out why. The real error is now logged to the console.",
    "The profile page could open with empty fields even though you already had a username, display name or bio, if it loaded before your profile data arrived.",
  ] },
  { version: '0.3.3', date: '2026-09-30', notes: [
    "You can pick your own username when you sign up instead of getting one generated from your email. The field is required, and we check that the name is free before creating the account.",
  ] },
  { version: '0.3.2', date: '2026-09-30', notes: [
    "Fixed: confirming a new account opened the site but didn't log you in if you had a saved language preference. The redirect that sends you to your language's URL was dropping the sign-in token from the confirmation link.",
    "You can change your username from the account menu (top-right). Your display name or username already replaced your email everywhere; this lets you choose it instead of keeping the auto-generated one.",
    "The account confirmation email is now in English, since Supabase only allows one template rather than one per language.",
  ] },
  { version: '0.3.1', date: '2026-09-30', notes: [
    "Fixed: account confirmation emails sent you to http://localhost:3000 (Supabase's default \"Site URL\") instead of the real site. Sign-up now tells the email to send you back to the site you signed up on.",
    "The login/sign-up window got a redesign: a branded header with an icon, mail and lock icons in the fields, a nicer screen after you sign up, and a reminder to check your spam folder if the confirmation email doesn't arrive.",
  ] },
  { version: '0.3.0', date: '2026-09-30', notes: [
    "Cloud accounts, powered by Supabase. This is the first step toward saving and sharing builds in the cloud (docs/DATABASE.md has the full roadmap: profiles, likes, comments, follows, Explore...).",
    "M47: sign up, sign in and sign out with email and password. There's a new account button in the header, top-right next to the language switcher.",
    "Behind the scenes: the full Postgres schema is designed and checked against the app's real data model (19 tables, RLS, triggers). The database documentation and a ready-to-run setup script are included.",
  ] },
  { version: '0.2.138', date: '2026-09-17', notes: [
    "Fixed (data): the \"Cire Momore's Curse\" set showed 3 unnamed \"+19/+23/+26 Max.\" bonuses per tier with the wrong numbers. The bug was in the upstream dofusdude API itself: that effect type has no real name (\"Max.\") and its min/max fields are swapped, so the \"value\" shown was really the Ankama characteristic id (Range/MP/Summons). Fixed at the source, it now reads \"Range Max.\", \"MP Max.\" and \"Summons Max.\" with the correct value.",
  ] },
  { version: '0.2.137', date: '2026-09-15', notes: [
    "Fixed (data): trap and glyph spells (Sram, Cra) only showed a \"Places a trap\" badge with no damage numbers. A trap's real damage sits on a separate hidden spell that fires when it triggers, and our data import never followed that link. We worked out the link (a dedicated effect whose values are the hidden spell's ID and grade) and merged its damage, steal, poison, push and charge effects into the placement spell. 172 trap/glyph spell levels across all classes now show their actual damage instead of just the trap icon.",
  ] },
  { version: '0.2.136', date: '2026-09-15', notes: [
    "Fixed a big one: 82 spells with a fixed (non-range) damage, steal or poison value were stored with a maximum of 0, and the damage calculation fed that 0 straight into the formula instead of falling back to the minimum. That showed broken ranges like \"104-0\" instead of just \"104\" (Reprisal, Reflex, Misfortune, Bravado and many more, in every class). The fix covers everywhere that calculation is used: base damage, crit damage and charge levels.",
  ] },
  { version: '0.2.135', date: '2026-09-15', notes: [
    "Fixed: charge spells (e.g. \"Eye for Eye\") showed a LOWER critical hit at charge 1+ than the uncharged crit, because the charged crit was missing the flat Critical Damage bonus the base crit row already had. We rechecked every spell, grade and level with charges across all classes (75 in total): after the fix none go backwards, and both normal and crit damage go up with each charge level as they should.",
  ] },
  { version: '0.2.134', date: '2026-09-11', notes: [
    "The PvP arena's attack picker groups spells into \"Spells\", \"Variants\" and \"Common\" (the same categories as the main spell list) instead of one flat row, and it wraps onto several lines instead of hiding the rest behind a horizontal scrollbar. Much easier to use on narrow screens and phones.",
  ] },
  { version: '0.2.133', date: '2026-09-11', notes: [
    "Fixed: header buttons (undo/redo, The Forger, Sets, Compare, version badge) appeared from 640px wide, but the 2-column desktop layout only started at 1024px. In between, the header looked like desktop while Characteristics and Stats were hidden behind mobile tabs. Both now switch at the same width.",
    "The PvP simulator arena starts collapsed. Click its header to show the resistance fields and the attack picker.",
  ] },
  { version: '0.2.132', date: '2026-09-11', notes: [
    "Redesign of the M40 PvP simulator: it's now its own arena instead of extra lines on every spell and weapon row. Pick one spell or the weapon attack (shown with its real icon), type the dummy's resistances, then click the attack to \"fire\" a random hit at a target, with a punch animation and a floating damage number.",
  ] },
  { version: '0.2.131', date: '2026-09-10', notes: [
    "M40: PvP dummy simulator. A new collapsible panel at the top of the Spells section lets you type a target's fixed and % resistance for each element. When it's on, every spell damage line (and its Σ total) and every weapon damage/steal row (and its Total) gets an extra 🎯 line with the real damage after those resistances.",
  ] },
  { version: '0.2.130', date: '2026-09-09', notes: [
    "Item, set and stat search boxes ignore accents, in every language: searching \"ambar\" finds \"Ámbar\".",
  ] },
  { version: '0.2.129', date: '2026-09-09', notes: [
    "Fixed: a few more places still showed the 🥚 egg emoji instead of the real Dofus icon: the item catalog's fallback thumbnail (items with no image), the set detail window's thumbnails and slot badges, equip toasts, and the slot column of the compare panel.",
  ] },
  { version: '0.2.128', date: '2026-09-08', notes: [
    "Fixed: for weapons that remove MP on hit (e.g. Imp Sword), the weapon attack panel showed \"NaN-NaN\" as the total plus a row showing an untranslated internal name. That effect isn't elemental damage and was wrongly going through the damage formula. It now has its own \"MP Removal\" row with the right icon and stays out of the damage total.",
    "\"Attracts by N cell\" spell buffs show an icon (pull.png) instead of a plain triangle, in all 4 languages.",
  ] },
  { version: '0.2.127', date: '2026-09-08', notes: [
    "Fixed: several stats had no icon on spell buffs because accented words slipped through the matching. \"% Crítico\" (es/pt), Portuguese \"Inteligência\"/\"Sorte\" (Intelligence/Chance) and \"vida\" (life-transfer buffs) now show their proper icon instead of a plain triangle.",
    "Fixed: \"best-element steal/damage\" spell buffs (all 4 languages) use the same icon that stat has everywhere else in the app.",
  ] },
  { version: '0.2.126', date: '2026-09-08', notes: [
    "Fixed: the Dofus slot icon was a hand-drawn SVG egg. It's now the real Dofus icon image.",
    "Fixed: the Erosion spell effect had the wrong placeholder icon (damage reflect). It now uses the erosion icon.",
  ] },
  { version: '0.2.125', date: '2026-09-08', notes: [
    "Fixed: opening a shared compare link (?c=...) loaded Build B and turned on compare mode but never scrolled to the panel. It now scrolls there on its own, just like clicking Compare.",
  ] },
  { version: '0.2.124', date: '2026-09-08', notes: [
    "Fixed: in Compare mode, \"load build from URL\" rejected every link in the current format (…/es/?b=...) as invalid, because it only understood the old #/?b=... hash format. It accepts both now.",
    "Fixed: the \"share comparison\" button in Compare mode still made the old #/?b=... hash link. It now builds the correct link for your language.",
  ] },
  { version: '0.2.123', date: '2026-09-07', notes: [
    "Fixed: the generic \"Damage\" bonus (all elements) was calculated but never added to each element's damage in the stats panel. It now counts toward Earth, Fire, Water, Air and Neutral Damage.",
  ] },
  { version: '0.2.122', date: '2026-09-07', notes: [
    "Fixed: the elemental weapon transform rounded damage up instead of down (45-53 Neutral at 85% showed 39-46 instead of the correct 38-45).",
  ] },
  { version: '0.2.121', date: '2026-09-07', notes: [
    "New Magesmithy section in the stats panel (below Combat). It shows the combined total of each rune stat across all your equipped items, since the same stat can be boosted by runes on several items.",
  ] },
  { version: '0.2.120', date: '2026-09-07', notes: [
    "Fixed: clicking the \"Dofus Forge\" logo reset the build but left the old encoded ?b= link in the address bar. The address now goes back to the clean language path.",
  ] },
  { version: '0.2.119', date: '2026-09-07', notes: [
    "Fixed: class names always appeared in English. They now use Ankama's real name for each language, taken straight from the official game data (e.g. Huppermage -> Hipermago in Spanish, Sacrier -> Sacrieur in French, Rogue -> Tymador/Ladino in Spanish/Portuguese).",
  ] },
  { version: '0.2.118', date: '2026-09-07', notes: [
    "Name your build: there's an editable field in the class card, and the name travels with shared build links.",
    "Fixed: the class element (e.g. \"multi\" for Huppermage) wasn't translated. It now uses the elem_* i18n keys.",
  ] },
  { version: '0.2.117', date: '2026-09-06', notes: [
    "Range, Summons and % Critical are now in the \"Main Effects\" section of the stat filter dropdown.",
  ] },
  { version: '0.2.116', date: '2026-09-06', notes: [
    "Fixed: the item stat filter also matched items with a negative value for that stat (searching \"Range\" showed a hat with -1 Range). It only matches real bonuses now.",
    "Fixed: the stat filter dropdown lumped damage, fixed resistances and % resistances into one \"secondary\" bucket. They're now split into Damage, Damage %, Resistance and Resistance % sections.",
  ] },
  { version: '0.2.115', date: '2026-09-06', notes: [
    "Cards in the Sets Catalog equip the whole set in one click. To see the details (single items, every tier bonus), use the new eye icon.",
    "Hovering an item thumbnail in the Sets Catalog shows the full item tooltip (effects, weapon attack, conditions, lore), and the thumbnails are bigger.",
    "Under the hood, the item hover tooltip is now one shared component used by both the set detail window and the Sets Catalog.",
  ] },
  { version: '0.2.114', date: '2026-09-06', notes: [
    "New Sets Catalog: browse every set in the game, search by name, filter by level range and number of pieces, and sort by level, name or pieces. Each card shows the item thumbnails, the top-tier bonus icons and how much of the set you have equipped. Click a card to open the full set detail.",
  ] },
  { version: '0.2.113', date: '2026-09-06', notes: [
    "Fixed: the rune window's text was missing from all 4 languages, so it showed an internal name instead of translated text.",
  ] },
  { version: '0.2.112', date: '2026-09-06', notes: [
    "Fixed: \"Equip All\" on a set with several items for the same slot type (e.g. 2 rings) saved each item as its own history step, so one Undo only removed the last item. All items are now equipped in a single step, and Undo reverts the whole action at once.",
  ] },
  { version: '0.2.111', date: '2026-09-03', notes: [
    "Faster loading: the main JS bundle went from 676KB to 376KB (-44%). We dropped motion/framer-motion (the sliding tab indicator and window/toast animations now use CSS transitions), removed the cross-fetch polyfill (i18next uses native fetch) and made the item catalog, rune window, set detail window, spells panel, compare panel and export card load only when needed.",
    "Google Fonts no longer block the page from drawing (a CSS @import chain became a non-blocking preload+swap link), saving an estimated 380-1650ms on first paint.",
    "The game version number now lives apart from the changelog, so the first download of the site no longer carries the whole changelog text for one value.",
    "Accessibility fixes: the faint text color now meets WCAG AA contrast (4.5:1) in both themes, and the characteristic point input has the aria-label it was missing.",
    "Fixed: the share link in the share bar still used the old #/?b= hash format (the same bug as the logo link). It now uses the correct language path.",
  ] },
  { version: '0.2.110', date: '2026-09-02', notes: [
    "Fixed: clicking EN in the language switcher bounced you back to the previous language. The page was reading the stored language preference, which i18next keeps overwriting, so it always went back.",
  ] },
  { version: '0.2.109', date: '2026-09-02', notes: [
    "Real URLs per language (/es/ /fr/ /pt/, plus / for English). Each one is an actual static file with its own title, description, canonical and hreflang, so search engines can index and rank each language separately.",
    "The site switched from HashRouter to BrowserRouter. The language switcher and shared build links keep your language path.",
    "Fixed: syncing the build into the URL no longer jumps to \"/\" on every stat change (it was quietly dropping the language path).",
    "Old hash-style shared links (#/?b=...) still open correctly through a compatibility redirect.",
  ] },
  { version: '0.2.108', date: '2026-09-02', notes: [
    "Added the Google Search Console verification file.",
  ] },
  { version: '0.2.107', date: '2026-09-02', notes: [
    "Added og-preview.png as the image shown when the site is shared: an anvil and hammer forge emblem, 1200x630.",
  ] },
  { version: '0.2.106', date: '2026-09-02', notes: [
    "SEO: a full set of meta tags (description, keywords, canonical, Open Graph, Twitter Card, JSON-LD schema).",
    "SEO: added robots.txt and sitemap.xml so search engines can index the site.",
  ] },
  { version: '0.2.105', date: '2026-09-02', notes: [
    "Removed the \"unofficial\" label from the footer, the export card and all languages.",
    "Docs: the README was rewritten with the full feature list and a cleaner layout.",
  ] },
  { version: '0.2.104', date: '2026-09-02', notes: [
    "Fixed: weapon steals (Steals MP id=233, MP steal on attack id=238, Fire heals id=261) now appear under \"WEAPON ATTACK\" instead of EFFECTS.",
    "Fixed: the item tooltip and the set window tooltip have a max height (82vh) and scroll, so you can see every effect even on tall items near the bottom of the screen.",
  ] },
  { version: '0.2.103', date: '2026-09-02', notes: [
    "Redesign: the rune window's add controls are always visible, in a fixed panel above the scrolling list.",
    "New \"Clear all runes\" button in the header of the rune window's active runes.",
  ] },
  { version: '0.2.102', date: '2026-09-02', notes: [
    "The Range badge shows a ▲N overcap marker when Range goes above 6 (the cap), like the AP and MP badges.",
  ] },
  { version: '0.2.101', date: '2026-09-02', notes: [
    "The Range badge in the stats panel now has a '+' in front. Range is purely an item bonus, not a base stat total like AP/MP.",
  ] },
  { version: '0.2.100', date: '2026-09-02', notes: [
    "Item tooltips have a CONDITIONS section listing stat requirements (e.g. Strength > 249), with the icon, color, operator and value for each one.",
    "Fixed: positive stat values now show a \"+\" in front (\"+1 Range\", \"+1 MP\", \"+351-400 Vitality\" and so on) in both the slot tooltip and the set window's hover tooltip.",
  ] },
  { version: '0.2.99', date: '2026-09-01', notes: [
    "\"View set\" in the item catalog opens the full set detail window (progress bar, equip all, tier bonuses, item tooltips on hover) instead of the old basic set window.",
  ] },
  { version: '0.2.98', date: '2026-09-01', notes: [
    "The set name in the slot tooltip is a link: clicking \"X's Set\" in the item tooltip opens the set detail window. The separate eye button is gone.",
  ] },
  { version: '0.2.97', date: '2026-09-01', notes: [
    "The set detail window has hover tooltips: point at any item row to see the full item tooltip (name, level, ability, all stats, lore). It's drawn on top of the window so it never gets cut off.",
  ] },
  { version: '0.2.96', date: '2026-09-01', notes: [
    "The characteristics panel is split in two groups: Vitality and Wisdom at the top (Power doesn't affect them), then a Power divider, then the elemental stats (Strength/Intelligence/Chance/Agility), which show base | +power | =effective when Power is above 0.",
  ] },
  { version: '0.2.95', date: '2026-09-01', notes: [
    "Drag & drop between matching slots: drag an equipped item onto another slot of the same type (ring1↔ring2, dofus1 to dofus6) to swap or move it. Runes, the forjamago name and the weapon transform go with the item.",
  ] },
  { version: '0.2.94', date: '2026-08-31', notes: [
    "Fixed: the rune badge (the small rune icons on a slot) now sits inside the slot's top-right corner. It used to be placed at a fixed pixel distance to the right, which misaligned or got cut off in grids where cells are wider than the button.",
  ] },
  { version: '0.2.93', date: '2026-08-31', notes: [
    "Fixed: equipping or removing an item clears that slot's runes, forjamago name and weapon transform, so rune data no longer carries over from the previous item.",
  ] },
  { version: '0.2.92', date: '2026-08-31', notes: [
    "The Resistance section is split into \"Resistance\" (flat: elemental + Crit + Push) and \"% Resistance\" (% elemental + % Melee + % Ranged), so flat and % values are clearly apart.",
  ] },
  { version: '0.2.91', date: '2026-08-31', notes: [
    "Fixed: Summons moved to the Primary section of the rune window (it was wrongly under Secondary).",
    "The rune window is wider (640px) with a grid that fills the space: about 8 runes per row on desktop, about 5 columns on mobile.",
  ] },
  { version: '0.2.90', date: '2026-08-31', notes: [
    "15 missing runes added: AP/MP Parry, % Spell/Weapon/Melee/Ranged Damage, % Melee/Ranged Resistance, Pushback Damage/Resistance, Trap Damage, Power (traps), Summons, Pod and reflected damage.",
    "The rune picker is organized into 4 labeled sections (Primary, Damage, Resistance, Secondary), each a 5-column grid.",
    "Fixed: % damage runes (Spell/Weapon/Melee/Ranged) and % Critical use the [1,2,3,4,5] quick values.",
  ] },
  { version: '0.2.89', date: '2026-08-31', notes: [
    "Works fully on mobile: a flat 5-column equipment grid without the character in the middle, a compact Dofus row and an icon-only share bar on small screens.",
    "Fixed: the unequip × and the active rune button are always visible on touch devices (they only showed on hover).",
    "Fixed: the page settings now stop the browser from zooming out, and iOS no longer auto-zooms into inputs.",
    "Undo/redo, the optimizer and compare are hidden from the mobile header so it doesn't overflow.",
  ] },
  { version: '0.2.88', date: '2026-08-31', notes: [
    "New \"All\" button next to the scroll toggles: one click turns all 6 characteristic scrolls on or off.",
    "Fixed: the allocation input no longer applies the value while you're still typing. It applies on blur or Enter, which stops the double jumps.",
  ] },
  { version: '0.2.87', date: '2026-08-28', notes: [
    "Fixed: a weapon's AP cost no longer counts as a character stat. It was lowering your AP with weapons like the Mekstagob Spade.",
    "Fixed: the AP/MP overcap badge no longer says MAX at the cap. It only shows ▲N when you're actually over.",
  ] },
  { version: '0.2.86', date: '2026-08-28', notes: [
    "Characteristics panel: the allocation grid is always visible. No more hovering to reveal it; the +/- controls are always there.",
  ] },
  { version: '0.2.85', date: '2026-08-28', notes: [
    "Rune window: quick values depend on the rune type. % Resistance runes offer [1,2,3,4,5], AP/MP/Range offer [1], and the rest keep [1,5,10,25,50,100]. Switching rune type resets the value to the first option.",
  ] },
  { version: '0.2.84', date: '2026-08-28', notes: [
    "Fixed: the RES% and AP/MP overcap badges now show the real excess. Stats were being capped before display; the raw values before the cap are now kept so ▲N is accurate.",
    "Cleanup: removed the unused *ResPercentRune fields from the stat data (the rune-only RES% tracking was never shown anywhere).",
  ] },
  { version: '0.2.83', date: '2026-08-28', notes: [
    "Stats panel: the RES% overcap badge (▲N) only shows on hover, so the table stays clean. Hover a gold value above 50% to see the wasted excess.",
  ] },
  { version: '0.2.82', date: '2026-08-28', notes: [
    "Stats panel: RES% shows a MAX badge when it's exactly at the 50% cap. Before, only the color changed. ▲N still appears above the cap.",
  ] },
  { version: '0.2.81', date: '2026-08-28', notes: [
    "Stats panel: the AP and MP badges show when you're over the cap, with a gold ▲N pill once the value goes past the in-game cap (AP≥12, MP≥6).",
  ] },
  { version: '0.2.80', date: '2026-08-27', notes: [
    "Stats panel: RES% shows overcap. The value turns gold with a ▲N badge when it goes past the 50% cap, telling you how many resistance points don't count in-game.",
  ] },
  { version: '0.2.79', date: '2026-08-27', notes: [
    "Stats panel: the elemental table has a new ✦ % column that shows, in blue, the % resistance coming only from magesmithy runes, apart from the item RES%.",
    "Rune window: added elemental % Resistance runes (Neutral, Earth, Fire, Water, Air).",
  ] },
  { version: '0.2.78', date: '2026-08-18', notes: [
    "Optimizer repair looks at more candidates for each required stat (the top-60 items for that stat, not only by overall score), so it finds items that meet your minimums even when they score low overall.",
    "Each repair pass now tries every unmet requirement instead of only the worst one, so it can make progress on other requirements when the main one is stuck.",
    "More repair passes (10→25) and more builds to repair (12→20).",
  ] },
  { version: '0.2.77', date: '2026-08-18', notes: [
    "The optimizer remembers your setup between sessions: stat minimums, exo, max level and locked slots are saved in your browser.",
    "Opening the optimizer again brings back your last search, groups with active stats open on their own, and Clear resets everything.",
  ] },
  { version: '0.2.76', date: '2026-08-18', notes: [
    "Optimizer: items with \"(MJ)\" in their name are left out, so GM/test items no longer show up in results.",
  ] },
  { version: '0.2.75', date: '2026-08-18', notes: [
    "Optimizer: every stat card has a hover tooltip explaining what the stat does (53 stats, 4 languages).",
    "It clears up the confusing ones: HP vs Vitality, best-element damage (a virtual stat), Power (%) and so on.",
  ] },
  { version: '0.2.74', date: '2026-08-18', notes: [
    "Fixed: you can type into the stat fields without interruption. The window kept taking focus back every time it refreshed, because of a bug in how it handled closing.",
    "Fixed: \"Exo Rango\" is now \"Exo Alcance\" in Spanish, matching the official Dofus stat name.",
  ] },
  { version: '0.2.73', date: '2026-08-18', notes: [
    "The optimizer window is bigger, max-w-4xl (896px), so the stat grid fits without cutting off cards.",
    "You get an error if every slot is locked when you start the optimizer.",
  ] },
  { version: '0.2.72', date: '2026-08-18', notes: [
    "Optimizer: a new greedy repair step makes sure your requirements are met. If the beam search misses, the top builds are fixed slot by slot toward each unmet requirement.",
    "The repair uses your character's base stats (scrolls + allocated points) to know exactly how much more the items need to add.",
  ] },
  { version: '0.2.71', date: '2026-08-18', notes: [
    "Optimizer redesign: every stat is visible in 9 collapsible groups, so there's no more adding and removing stats.",
    "The slots panel collapses, max level and exo sit on one line, and a \"Clear all\" button resets everything.",
    "Algorithm: stats left at weight=0 use BASE_WEIGHT, and stats you turn on get weight=5 automatically.",
  ] },
  { version: '0.2.70', date: '2026-08-18', notes: [
    "Optimizer: two beam searches run side by side. Besides the main one, a requirements beam (6× weight on stats with a minimum) makes sure builds that meet your minimums get found.",
    "The pre-filter keeps the normal top-50 plus the top-30 favoring your requirements for each slot, so items you need for hard minimums aren't cut early.",
    "Results: builds that meet your requirements always come first, then the best-scoring ones.",
  ] },
  { version: '0.2.69', date: '2026-08-18', notes: [
    "Fixed: the optimizer's minimum field uses type=\"text\", which gets around browser quirks that stopped you from typing numbers continuously.",
  ] },
  { version: '0.2.68', date: '2026-08-18', notes: [
    "Optimizer redesign: weight and minimum share one row per stat, so you don't add the same stat twice.",
    "Fixed: ring, Dofus, companion and sidekick slots find the right items now (they came back empty).",
    "Algorithm: every stat scores with BASE_WEIGHT, so high-level items with varied stats rank properly.",
    "Algorithm: a level bonus stops low-level items from beating their high-level equivalents.",
    "TOP_K raised to 50 and BEAM_WIDTH to 120 to cover more results.",
    "The minimum field keeps focus while you type (local string state).",
    "⚡ \"Equip best build\" button loads the top result instantly.",
  ] },
  { version: '0.2.67', date: '2026-08-18', notes: [
    "Fixed: the rune badge now sits outside the slot, to its right (it overlapped the inside).",
  ] },
  { version: '0.2.66', date: '2026-08-18', notes: [
    "M42, The Forger (build optimizer): a header button opens \"The Forger\" window.",
    "Set soft weights with sliders to push any build stat as high as possible.",
    "Set hard requirements (≥ minimum): builds that don't meet them are dropped.",
    "Exo AP/MP/Range checkboxes, ready for forged items later.",
    "Choose the max level and tick which slots to optimize.",
    "Beam search (width=50) with a greedy pre-filter that keeps the top-25 items per slot.",
    "It runs in a Web Worker, so the page doesn't freeze, and a live % progress bar shows how far along it is.",
    "Top-3 results with item images, the main stats and a \"Load this build\" button.",
    "Full i18n: ES (La Forjadora) / EN (The Forger) / FR (La Forgeuse) / PT (A Forjadora).",
  ] },
  { version: '0.2.65', date: '2026-08-18', notes: [
    "Weapon card: the transformation potion icon appears in the weapon's corner when a transform is active.",
  ] },
  { version: '0.2.64', date: '2026-08-18', notes: [
    "Fixed: the transformation badge no longer shows on weapons with no Neutral damage (leftover stored state).",
    "Fixed: pushback effects are left out of the weapon card's damage rows; they were causing NaN in the totals.",
  ] },
  { version: '0.2.63', date: '2026-08-17', notes: [
    "Weapon magesmithy: turn Neutral damage into an element (Fire/Earth/Water/Air) at 85%, 68% or 50%.",
    "Rune window: an \"Elemental Transformation\" section with potion icons (Wildfire/Earthquake/Tsunami/Hurricane).",
    "Weapon card: Neutral damage is replaced by the new element and scales with that element's mastery.",
    "Weapon card: an element + % badge in the header while a transformation is active.",
    "Shared links: the wt field keeps the transformation when you share a build.",
  ] },
  { version: '0.2.62', date: '2026-08-17', notes: [
    "Fixed spell effects (AP/MP steal, AP/MP gain, pushback, erosion, heal mod, spell buff) appear as colored chips with a stat icon.",
    "Each effect gets its proper icon: AP reduction, MP reduction, AP, MP, pushback damage, damage reflection, heals.",
    "The heal (steal) row uses the heals.webp icon instead of ♥ on spell cards, the weapon card and Σ rows.",
  ] },
  { version: '0.2.61', date: '2026-08-17', notes: [
    "Fixed: spell buffs and descriptions show in your chosen language (only the name was being translated before).",
    "Fixed: the data import skips buffs with unfilled placeholders (#3, #4), so \"Distant Shots\" no longer produces 70+ status entries.",
    "Fixed: the data import skips buffs with 5+ digit status IDs stuck in the text.",
    "Fixed: the data import removes duplicate buffs with identical text at each spell level.",
    "Buffs appear as colored chips with stat icons: red for debuffs, blue for buffs, gold for neutral.",
  ] },
  { version: '0.2.60', date: '2026-08-17', notes: [
    "The data import pulls general buffs and debuffs (range, crit, heals, etc.) through the game's effect list plus per-language templates.",
    "Spell descriptions appear at the bottom of each spell card.",
    "A template engine turns each effect and its values into a translated line of text.",
  ] },
  { version: '0.2.59', date: '2026-08-17', notes: [
    "Fixed Atonement Arrow: Charge 2 is double the Charge 1 bonus (it scales with the number of charges when every charge gives the same base bonus).",
    "Fixed mixed-element spells (Perfidious Boomerang): no Σ total, since each hit is a random element and they don't add up.",
  ] },
  { version: '0.2.58', date: '2026-08-17', notes: [
    "Fixed the pushback damage coefficient: floor(level/6) per cell (it was ×3/20). At level 200 that's 33/cell × 3 cells = 99, matching the game exactly.",
  ] },
  { version: '0.2.57', date: '2026-08-17', notes: [
    "Fixed: pushback (collision) damage uses a fixed formula, (level × 3/20 + Pushback Damage/4, rounded down) per cell, with no dice rolls. It matches the game (~30/cell at level 200).",
    "Fixed: the Σ↷ crit total no longer counts Critical Damage twice (it was already included in the minimum crit total).",
    "Fixed: \"best-element damage\" is now part of the flat bonus. It wasn't being applied in the formula.",
  ] },
  { version: '0.2.56', date: '2026-08-16', notes: [
    "Fixed: the Critical Damage stat is added as a flat bonus when calculating spell critical effects.",
    "Fixed: the Σ↷ crit total includes Critical Damage in pushback collision damage.",
  ] },
  { version: '0.2.55', date: '2026-08-16', notes: [
    "Spell card: pushback shows \"(on collision: min-max)\" per cell, using the formula (8+1d8×level/50+stat×0.25) × cells.",
    "Σ↷: a second Σ row that adds elemental damage and total collision damage (when every cell is blocked).",
    "The normal Σ no longer includes the push, because pushback damage only happens on a collision, not on a free push.",
  ] },
  { version: '0.2.54', date: '2026-08-16', notes: [
    "Fixed the pushback damage formula: 25% of the stat per cell (it was /3 ≈ 33%, which was wrong).",
  ] },
  { version: '0.2.53', date: '2026-08-16', notes: [
    "Fixed: Discharge spells no longer show a Σ total. Their damage rows are per charge level, so they're alternatives, not added together.",
  ] },
  { version: '0.2.52', date: '2026-08-16', notes: [
    "Fixed: for Discharge spells, Σ no longer adds the steal (charge) and the discharge together. It only shows the discharge total.",
    "The heal Σ (♥) is gone from the Σ block on Discharge spells, since each steal heals separately.",
  ] },
  { version: '0.2.51', date: '2026-08-16', notes: [
    "Poison (DoT): the data import treats effects that trigger every turn and have a duration above 0 as poison.",
    "Spell card: a \"Poison (Xt)\" label appears before the first DoT effect when the spell also has normal damage.",
    "Tyrannical Arrow and similar spells: normal damage, then a Poison (2t) separator, then the DoT damage, clearly apart.",
    "The damage formula also applies to poison, so mastery boosts it just like regular damage.",
  ] },
  { version: '0.2.50', date: '2026-08-16', notes: [
    "Spell card: identical effects are merged (64 spells across all classes).",
    "Tyrannical Arrow and similar: the duplicate is folded in, so 3 fire effects become the 2 correct rows.",
    "Discharge: a separator between the steal phase (charge) and the damage phase on spells like Devouring Arrow.",
  ] },
  { version: '0.2.49', date: '2026-08-16', notes: [
    "Charge spells: the spell card calculates damage for each charge level (Charge 1, Charge 2…).",
    "Explicit charges (e.g. Punitive Arrow): one row per stack with normal and crit damage.",
    "Stacking charges (e.g. Frozen Arrow): up to min(turns, 3) rows with bonus × N.",
    "The charge bonus is added to the base RAW value before the formula, so it scales with your mastery.",
  ] },
  { version: '0.2.48', date: '2026-08-16', notes: [
    "Compare got a full redesign: hero cards with portrait and badges (AP/MP/HP/Range/Crit).",
    "Equipment differences: rows lined up per slot, matching items dimmed and different ones highlighted.",
    "Stats table: grouped sections, colored green or red for each comparison.",
    "Share button: puts both builds in the URL as #/?b=A&c=B.",
    "Build B loads automatically from the URL's c= parameter.",
    "A window to switch Build B.",
  ] },
  { version: '0.2.47', date: '2026-08-16', notes: [
    "Catalog: weapons have a \"Weapon Attack\" section separate from \"Effects\" (like the slot tooltip).",
    "Effects are sorted in the game's effect order, same as the tooltip, so it's consistent across the whole UI.",
  ] },
  { version: '0.2.46', date: '2026-08-16', notes: [
    "\"Dofus Forge\" logo: right-click or middle-click opens a new tab with your current build.",
    "A left-click still resets the build.",
  ] },
  { version: '0.2.45', date: '2026-08-16', notes: [
    "Compare: clicking ⚖ scrolls you down to the compare panel.",
    "Compare: a field where you paste a shared link to load Build B without saving it locally.",
  ] },
  { version: '0.2.44', date: '2026-08-16', notes: [
    "Fixed: Mount/Companion shows items in every language (ES/FR/PT/DE).",
    "The cause: the data import stored the translated type (\"Dragopavo\", \"Mascota\") instead of the canonical EN name.",
    "Fixed: the data import fetches the EN types first and uses them as the canonical type and slot in every language.",
  ] },
  { version: '0.2.43', date: '2026-08-16', notes: [
    "Compare mode: the ⚖ header button puts two builds side by side.",
    "The panel shows Build A and Build B equipment next to each other with icons and names.",
    "An A vs B stats table with a Δ column: green when B is better, red when A is better.",
    "Build B comes from your saved builds, and its stats are recalculated with the same engine.",
  ] },
  { version: '0.2.42', date: '2026-08-16', notes: [
    "Spells checked: AP/MP steal and AP/MP gain are told apart correctly.",
    "New effects shown: +AP gained, +MP gained, % Erosion, Heals ×%, stackable spell buffs (⭐ Spell: +N base).",
    "Spell data rebuilt: 19 classes + common spells with the right effect mappings in ES/EN/FR/PT.",
  ] },
  { version: '0.2.41', date: '2026-08-15', notes: [
    "Equipped item tooltip: the special ability (gold box) and lore description show on hover.",
    "Ability and lore text follow your selected language (i18n).",
    "Noise filtered out: \"-special spell-\" and \"Attitude\" no longer show in the tooltip.",
  ] },
  { version: '0.2.40', date: '2026-08-15', notes: [
    "Full-width layout: no more empty margins on the sides of large screens.",
    "The right sidebar went from 300px to 360px, leaving more room for stats and characteristics.",
  ] },
  { version: '0.2.39', date: '2026-08-15', notes: [
    "Fixed: \"Weapon Attack\" only shows the weapon's real damage; passive stats go under \"Effects\".",
    "The same \"Air damage\" stat had two IDs: 189 is the weapon attack and 47 is a passive bonus. They're now told apart by ID.",
    "Stats panel: passive damage bonuses on weapons are no longer left out of the calculation.",
  ] },
  { version: '0.2.38', date: '2026-08-15', notes: [
    "Magesmithy is turned off for Dofus (1-6) and Mount, so the ✦ button no longer shows on those slots.",
  ] },
  { version: '0.2.37', date: '2026-08-15', notes: [
    "Equip toast: a \"Slot: Item\" notice appears at the bottom right for 2.8s.",
    "No duplicate Dofus: equipping one that's already in another slot moves it there automatically.",
    "Numbered slot labels: \"Dofus 1\" to \"Dofus 6\", \"Ring 1\"/\"Ring 2\" in every language.",
  ] },
  { version: '0.2.36', date: '2026-08-15', notes: [
    "Fixed: weapon attack effects (Bow, Sword, etc.) show under \"Weapon Attack\" in every language.",
    "The data import uses the API's weapon flag to put items in the weapon slot, instead of relying on the type name, which changes between languages.",
  ] },
  { version: '0.2.35', date: '2026-08-15', notes: [
    "Set window: items are split into \"You Have\" and \"Still Need\", each in its own color.",
    "Missing items show a slot badge (e.g. 🎩 Hat) so you know which slot to free up.",
    "Set bonuses use the same colors and icons as the active sets panel.",
  ] },
  { version: '0.2.34', date: '2026-08-15', notes: [
    "Active sets: 3 columns when you have 3+ sets, 2 columns for 2 sets.",
    "Stats panel: bigger \"Elements\" and \"Combat\" titles.",
  ] },
  { version: '0.2.33', date: '2026-08-15', notes: [
    "Bigger spells panel: 52px icons and larger name, stat and damage text.",
    "Bigger active sets panel: larger dots, text, tier badge and grid.",
  ] },
  { version: '0.2.32', date: '2026-08-15', notes: [
    "Stats panel: the combat section is a single column, so full names show without being cut off.",
  ] },
  { version: '0.2.31', date: '2026-08-15', notes: [
    "Stats panel: larger element icons and combat rows.",
  ] },
  { version: '0.2.30', date: '2026-08-15', notes: [
    "HP badge: the number is shown in full instead of being cut to \"4,...\".",
  ] },
  { version: '0.2.29', date: '2026-08-14', notes: [
    "Desktop layout went from 3 columns to 2: equipment and spells on the left, and a right sidebar with class, characteristics and stats.",
    "HP badge: no more clipping, and the numbers shrink better in tight spaces.",
  ] },
  { version: '0.2.27', date: '2026-08-14', notes: [
    "Fully translated (i18n): every string in EN / ES / FR / PT.",
    "Undo/Redo, closing windows, sort labels, the spells panel and the language switcher are all translated.",
  ] },
  { version: '0.2.26', date: '2026-08-14', notes: [
    "More i18n: the class picker, characteristics panel, set detail window, item catalog, equipment grid and windows in general.",
    "The forjamago signature is saved in the URL when you share.",
  ] },
  { version: '0.2.25', date: '2026-08-13', notes: [
    "Tooltip: weapon attack effects are shown apart from the item's stats.",
  ] },
  { version: '0.2.24', date: '2026-08-13', notes: [
    "Catalog: a multi-select stat filter for all equipment.",
    "With Dofus, the catalog stays open so you can equip the next slot right away.",
  ] },
  { version: '0.2.23', date: '2026-08-12', notes: [
    "A reusable stat filter with stats grouped by category.",
    "The stat filter covers every stat that isn't ignored.",
  ] },
  { version: '0.2.22', date: '2026-08-11', notes: [
    "Active sets: a panel with set bonuses per tier.",
    "The weapon tooltip shows a damage table with and without crit.",
  ] },
  { version: '0.2.20', date: '2026-08-10', notes: [
    "Export your build as a PNG image.",
    "Share your build with a link.",
  ] },
  { version: '0.2.15', date: '2026-08-05', notes: [
    "Magesmithy: add runes to equipped items.",
    "A spells panel that calculates damage from your character's stats.",
  ] },
  { version: '0.2.0', date: '2026-07-20', notes: [
    "Item catalog with search, filters and sorting.",
    "Stats panel that calculates your whole character.",
    "Available in several languages: ES / EN / FR / PT.",
  ] },
  { version: '0.1.97', date: '2026-08-11', notes: [
    "Fixed: base Prospecting and Summons, Air damage and the HP display.",
  ] },
  { version: '0.1.96', date: '2026-08-10', notes: [
    "M16: a full visual overhaul with the JetBrains Mono font, more prominent badges and bigger slots.",
  ] },
  { version: '0.1.95', date: '2026-08-10', notes: [
    "One hover panel for all 6 characteristic allocators, and the steal column is gone.",
  ] },
  { version: '0.1.94', date: '2026-08-10', notes: [
    "Fixed: the popover closes instantly, and the scroll toggles are unified.",
  ] },
  { version: '0.1.93', date: '2026-08-10', notes: [
    "Allocation controls open in a hover popover, and the HP badge font is fixed.",
  ] },
  { version: '0.1.92', date: '2026-08-10', notes: [
    "Fixed: effective crit is no longer capped at 100% on screen, since crit can go above 100% in Dofus 3.",
  ] },
  { version: '0.1.91', date: '2026-08-10', notes: [
    "Fixed: removed the cap on critical hit chance. Crit% has no official limit in Dofus 3.",
  ] },
  { version: '0.1.90', date: '2026-08-10', notes: [
    "Fixed: the official Dofus 3 stat caps are applied when calculating stats.",
  ] },
  { version: '0.1.89', date: '2026-08-10', notes: [
    "Fixed: stat rows overflowed, so they now use two lines.",
  ] },
  { version: '0.1.88', date: '2026-08-10', notes: [
    "M17: steal/heal rows, a shield condition group, and a fixed Σ total.",
  ] },
  { version: '0.1.87', date: '2026-08-10', notes: [
    "Fixed the pushback damage formula: Pushback Damage/3, rounded down, × cells.",
  ] },
  { version: '0.1.86', date: '2026-08-10', notes: [
    "Fixed: critical effects are matched by position rather than by element.",
  ] },
  { version: '0.1.85', date: '2026-08-10', notes: [
    "Fixed: a weapon's critical hit bonus counts as base damage and gets amplified by the mastery formula.",
  ] },
  { version: '0.1.84', date: '2026-08-10', notes: [
    "Weapon Mastery: a checkbox, with normal and crit values shown separately.",
  ] },
  { version: '0.1.83', date: '2026-08-10', notes: [
    "Fixed: weapons and spells with a maximum range of 1 or less use % Melee Damage.",
  ] },
  { version: '0.1.82', date: '2026-08-10', notes: [
    "Fixed: a weapon's critical hit bonus is included in critical damage.",
  ] },
  { version: '0.1.81', date: '2026-08-10', notes: [
    "Redesigned weapon card: a table layout, steal and heal shown apart, and Weapon Mastery.",
  ] },
  { version: '0.1.80', date: '2026-08-09', notes: [
    "Fixed: each characteristic shows how much your equipment adds to it.",
  ] },
  { version: '0.1.79', date: '2026-08-09', notes: [
    "Fixed: the right stats panel is wider, from 240px to 300px.",
  ] },
  { version: '0.1.78', date: '2026-08-09', notes: [
    "Fixed every broken Tailwind opacity style in the catalog and windows.",
  ] },
  { version: '0.1.77', date: '2026-08-09', notes: [
    "Fixed every broken Tailwind opacity style across the visible UI.",
  ] },
  { version: '0.1.76', date: '2026-08-09', notes: [
    "Spells look better: a colored left border per element and gold section labels.",
  ] },
  { version: '0.1.75', date: '2026-08-09', notes: [
    "A compact header for the selected class that reveals more as you need it.",
  ] },
  { version: '0.1.74', date: '2026-08-09', notes: [
    "Stats no longer show twice across the left and right panels.",
  ] },
  { version: '0.1.73', date: '2026-08-09', notes: [
    "Phase 3 of the visual overhaul: top badges, section headers, the Crucible and a parchment look.",
  ] },
  { version: '0.1.72', date: '2026-08-09', notes: [
    "Phase 3: the Grimoire & Forge visual identity, with the Crucible and a sense of material.",
  ] },
  { version: '0.1.71', date: '2026-08-09', notes: [
    "Phase 2: the item catalog and rune window moved to the shared CSS color tokens.",
  ] },
  { version: '0.1.70', date: '2026-08-09', notes: [
    "Design system Phase 1: the basic UI building blocks (Grimoire & Forge).",
  ] },
  { version: '0.1.69', date: '2026-08-09', notes: [
    "Design system Phase 0: the design tokens gathered in one place (Grimoire & Forge).",
  ] },
  { version: '0.1.68', date: '2026-08-09', notes: [
    "Fixed: weapon crit damage uses your Critical Damage stat instead of the weapon's critical hit bonus.",
  ] },
  { version: '0.1.67', date: '2026-08-09', notes: [
    "Fixed: spell names load in your selected language.",
  ] },
  { version: '0.1.66', date: '2026-08-09', notes: [
    "Fixed: the spell card shows the pushback damage value.",
  ] },
  { version: '0.1.65', date: '2026-08-09', notes: [
    "Fixed: the +1 AP bonus at level 100 (a Dofus 2 mechanic).",
  ] },
  { version: '0.1.64', date: '2026-08-09', notes: [
    "Fixed: weapon attack damage no longer counts toward your passive stats; each slot has its own forjamago name; the tooltip hover timer works properly.",
  ] },
  { version: '0.1.63', date: '2026-08-09', notes: [
    "A view-set button, equip all, the forjamago signature and fixes to translated (i18n) names.",
  ] },
  { version: '0.1.62', date: '2026-08-09', notes: [
    "Fixed: Wisdom also gives AP/MP Removal.",
  ] },
  { version: '0.1.61', date: '2026-08-09', notes: [
    "Fixed: Chance now gives Prospecting (+1 per 10 Chance).",
  ] },
  { version: '0.1.60', date: '2026-08-09', notes: [
    "Fixed: Power was counted twice; secondary stats now come from your characteristics.",
  ] },
  { version: '0.1.59', date: '2026-08-09', notes: [
    "Fixed: the % melee/ranged damage bonus is applied to spell and weapon damage.",
  ] },
  { version: '0.1.58', date: '2026-08-09', notes: [
    "Fixed the damage formula: it's multiplicative, not additive.",
  ] },
  { version: '0.1.57', date: '2026-08-09', notes: [
    "Redesigned element rows: chips in a grid with an icon for each column.",
  ] },
  { version: '0.1.56', date: '2026-08-09', notes: [
    "Element rows with three icons, one per column: mastery, damage and resistance.",
  ] },
  { version: '0.1.55', date: '2026-08-09', notes: [
    "Fixed: the characteristics panel modifiers show melee/ranged resistance %.",
  ] },
  { version: '0.1.54', date: '2026-08-09', notes: [
    "Fixed: the characteristics panel, stats panel and export card use the right stat icons.",
  ] },
  { version: '0.1.53', date: '2026-08-09', notes: [
    "Fixed: added the Water steal stat and its i18n keys, and checked every stat name.",
  ] },
  { version: '0.1.52', date: '2026-08-09', notes: [
    "Fixed: added % Spell/Weapon Resistance, with placeholder icons for now.",
  ] },
  { version: '0.1.51', date: '2026-08-09', notes: [
    "Fixed: damage and steal stats use their own element damage icons.",
  ] },
  { version: '0.1.50', date: '2026-08-09', notes: [
    "Fixed: the new webp stat icons are in use, and broken icon links are repaired.",
  ] },
  { version: '0.1.49', date: '2026-08-09', notes: [
    "M30: critical damage is shown on spell cards and the weapon card.",
  ] },
  { version: '0.1.48', date: '2026-08-09', notes: [
    "M29: rune images throughout the Magesmithy screens.",
  ] },
  { version: '0.1.47', date: '2026-08-09', notes: [
    "M27+M28: a weapon attack card and a common spells panel.",
  ] },
  { version: '0.1.46', date: '2026-08-09', notes: [
    "Pushback/AP/MP effects, plus a Support badge for utility spells.",
  ] },
  { version: '0.1.45', date: '2026-08-09', notes: [
    "Fixed: image links include BASE_URL when they're loaded, so item images show up.",
  ] },
  { version: '0.1.44', date: '2026-08-09', notes: [
    "Spells redesigned in two columns, with images and variants.",
  ] },
  { version: '0.1.43', date: '2026-08-09', notes: [
    "The set window stays open when you equip or remove items, and it has an unequip button.",
  ] },
  { version: '0.1.42', date: '2026-08-09', notes: [
    "Fixed: the separator for negative ranges is translated.",
  ] },
  { version: '0.1.41', date: '2026-08-09', notes: [
    "Fixed: negative ranges show the smaller absolute value first.",
  ] },
  { version: '0.1.40', date: '2026-08-09', notes: [
    "Fixed: you can equip any item of a set from the set window, not only the one for the current slot.",
  ] },
  { version: '0.1.39', date: '2026-08-08', notes: [
    "Set detail window: click a set's name to see its items and bonuses and equip them.",
  ] },
  { version: '0.1.38', date: '2026-08-08', notes: [
    "Fixed: all game data files are refreshed when the version changes, so you don't get stale cached data.",
  ] },
  { version: '0.1.37', date: '2026-08-08', notes: [
    "Fixed: descriptions and abilities were too dark to read.",
  ] },
  { version: '0.1.36', date: '2026-08-08', notes: [
    "Catalog cards show the item's description, passive ability and lore.",
  ] },
  { version: '0.1.35', date: '2026-08-08', notes: [
    "Slots that take several item types get type filter tabs automatically.",
  ] },
  { version: '0.1.34', date: '2026-08-08', notes: [
    "Fixed: the companion slot is labeled Mount in every language.",
  ] },
  { version: '0.1.33', date: '2026-08-08', notes: [
    "Pet, petsmount and mount are now one companion slot with type filter tabs.",
  ] },
  { version: '0.1.32', date: '2026-08-08', notes: [
    "M23: the catalog is a grid of cards with every stat visible.",
  ] },
  { version: '0.1.31', date: '2026-08-08', notes: [
    "Petsmount, Mount and Sidekick slots added to the equipment grid.",
  ] },
  { version: '0.1.30', date: '2026-08-08', notes: [
    "Fixed: item stat labels are translated in tooltips, the stat filter and the rune window.",
  ] },
  { version: '0.1.29', date: '2026-08-08', notes: [
    "Footer credits: server Tal Kasha, creator Juan/Wembie, in-game Raik-Luck.",
  ] },
  { version: '0.1.28', date: '2026-08-08', notes: [
    "M22: a mobile layout with tab navigation at the bottom.",
  ] },
  { version: '0.1.27', date: '2026-08-08', notes: [
    "Fixed: a full translation pass (i18n). Every hardcoded EN/ES string now goes through t().",
  ] },
  { version: '0.1.26', date: '2026-08-08', notes: [
    "M18: export your build as a PNG image.",
  ] },
  { version: '0.1.25', date: '2026-08-08', notes: [
    "Fixed multilingual data: English as the base, with translated names layered on top.",
  ] },
  { version: '0.1.24', date: '2026-08-08', notes: [
    "Fixed: EN data always loads as the base, and runes are saved in the build's URL.",
  ] },
  { version: '0.1.23', date: '2026-08-08', notes: [
    "Fixed: only the highest tier of set bonuses applies, and Power is shown without a %.",
  ] },
  { version: '0.1.22', date: '2026-08-08', notes: [
    "M15 polish: Magesmithy redesigned, and a tooltip that looks like the game's.",
  ] },
  { version: '0.1.21', date: '2026-08-08', notes: [
    "Fixed: Power adds a flat amount to the elemental stats instead of acting as a percentage multiplier.",
  ] },
  { version: '0.1.20', date: '2026-08-08', notes: [
    "M15: the Magesmithy rune system. Manage runes per slot, and they count in your stats.",
  ] },
  { version: '0.1.19', date: '2026-08-08', notes: [
    "Fixed: the tooltip shows every stat, and it opens to the side (right/left/top) so it doesn't get cut off.",
    "Fixed: item stats with a range use the max value in the calculation.",
  ] },
  { version: '0.1.18', date: '2026-08-08', notes: [
    "Fixed: value ranges use a dash instead of the French 'à'. The set bonuses panel was redesigned with tier cards, dots and a button that opens a window.",
  ] },
  { version: '0.1.17', date: '2026-08-08', notes: [
    "M14: favorite items (star toggle and a favorites-only filter).",
    "M20+M21: spell grade selector (1-6), with damage calculated from your build's stats.",
  ] },
  { version: '0.1.16', date: '2026-08-07', notes: [
    "Fixed: code cleanup (removed an unused import, and the build history now loads its link encoder up front).",
  ] },
  { version: '0.1.15', date: '2026-08-06', notes: [
    "M08+M09+M10: set badge, set filter and set detail window.",
    "M24: set name and progress in the slot tooltip.",
    "M12: a stat filter with an icon dropdown in the catalog.",
    "M17: undo/redo (Ctrl+Z/Y) with header buttons and a 40-step history.",
    "M11: clearer comparison deltas, with icons, color and a label.",
  ] },
  { version: '0.1.14', date: '2026-08-06', notes: [
    "Version number change only, with no code change in this release.",
  ] },
  { version: '0.1.13', date: '2026-08-05', notes: [
    "A stats panel that matches the game, item stat icons and element filters.",
  ] },
  { version: '0.1.12', date: '2026-08-05', notes: [
    "Corrected stat icons and a full combat stats panel.",
  ] },
  { version: '0.1.11', date: '2026-08-05', notes: [
    "Gender toggle with real female portraits, and a spell element filter you can expand.",
  ] },
  { version: '0.1.10', date: '2026-08-05', notes: [
    "A redesign closer to Dofus: real game icons, type stats in directly, bigger equipment slots.",
  ] },
  { version: '0.1.9', date: '2026-08-05', notes: [
    "Dofus-style characteristic icons and quicker point allocation (hold to repeat, shift/ctrl click).",
  ] },
  { version: '0.1.8', date: '2026-08-05', notes: [
    "Fixed: class names in page links come from the English data instead of the current language.",
    "A character screen laid out like the real game, with left, center and right columns.",
  ] },
  { version: '0.1.7', date: '2026-08-05', notes: [
    "M7: a spell viewer that loads each class's spells only when needed.",
  ] },
  { version: '0.1.6', date: '2026-08-05', notes: [
    "M6: set bonuses panel, element filter, stat delta, a virtual list and keyboard navigation.",
  ] },
  { version: '0.1.5', date: '2026-08-05', notes: [
    "M5: i18n (ES/EN/FR/PT), light/dark theme, accessibility and reduced-motion support.",
  ] },
  { version: '0.1.4', date: '2026-08-05', notes: [
    "M4: share builds with a link, and builds saved in your browser.",
  ] },
  { version: '0.1.3', date: '2026-08-05', notes: [
    "M3: the core of the builder: class picker, equipment grid, characteristics panel and stats panel.",
  ] },
  { version: '0.1.2', date: '2026-08-05', notes: [
    "M2: a standalone stat engine with 27 Vitest tests (characteristics, stat map, total stat calculation).",
  ] },
  { version: '0.1.1', date: '2026-08-05', notes: [
    "M1: a data pipeline that pulls live DofusDude data (equipment, sets, mounts, consumables for ES/EN/FR/PT/DE).",
  ] },
  { version: '0.1.0', date: '2026-08-05', notes: [
    "M0, the first skeleton: Vite 6 + React 18 + TypeScript, TailwindCSS with the forge color palette, Zustand/i18next/react-router, GitHub Actions CI (deploy + weekly data update) and the start of the data pipeline (ETL).",
    "The app version comes from the VERSION file through Vite define.",
  ] },
]
