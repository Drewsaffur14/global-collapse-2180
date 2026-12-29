# Gameplay reference matrix

Reference: Supremacy: World War 3 (Conflict of Nations). Facts come from the community wiki (Beginner Intro, Provinces, Production, Combat, Units, Victory, Coalition, Research pages) and a public Steam player guide, read on 29 December 2026. Gameplay video was not reviewed. Where those sources give no number, the cell says so, and the number used here is our own.

Status: **Done** works and is tested or was exercised in play. **Partial** works with the stated gap. **Planned** is not in the game.

| Mechanic | How the reference works | Implementation in 2180 | What is different | Status |
| --- | --- | --- | --- | --- |
| Persistent campaigns | One game hour is one real hour, with faster 4x rounds. Play continues while you are logged out. | 5-minute simulation step. Standard 1x, Accelerated 4x, Blitz 24x. Solo games catch up on return, server games never stop. | Solo players can pause or compress time. | Done |
| Map | Provinces and cities on a flat world map | 2,566 provinces on a 3D globe from Natural Earth borders | Scanned ground, eroded mountains, forests, tilting camera, day and night | Done |
| Country choice | Pick a nation when joining | Any of 198 nations, from the globe or a search | Every nation is playable | Done |
| Resources | Supplies, components, manpower, rare materials, fuel, electronics, money | Provisions, alloys, personnel, rare elements, deuterium, processors, credits | Own names, costs and rates. No premium currency. | Done |
| Output by city status | Homeland 100%, annexed 50%, occupied 25%, provinces capped at 50% | Same tiers | Small nations get a concentration bonus | Done |
| Upkeep | Units cost resources daily | 4.5% of cost per day (2% for personnel) | Own rates | Done |
| Construction | City and province building sets, levels, real time | 10 city and 5 province buildings, queue of 4, refunds | Research Laboratory and Launch Complex are ours | Done |
| Mobilization | Needs research, buildings, resources and time. Occupied cities cannot mobilize. | Same requirements, queue of 5 | New units gather in one reserve formation | Done |
| Research | Tiered tree, new items unlock by day, cancel for a partial refund | 24 units with 3 marks, 4 civil programmes, 2 teams | Units refit free while resting in a city | Done |
| Doctrines | Three, tied to the country | Aegis, Bastion, Swarm | The player chooses | Done |
| Formations | Units stack, with falling efficiency in large stacks | Full effect to 10 units, then diminishing. Merge, split, rename. | Own curve | Done |
| Movement | Real time between province centers, speed by terrain | Same, with routes and ETA | 24-hour operations timeline | Done |
| Combat | Hourly rounds, entrenched defenders, damage by class, echelons | Same structure. 6 classes, terrain table, 3 echelons, meeting engagements. | Own statistics and formulas | Done |
| Ranged fire | Ranged units hit without close contact | Rail artillery, launchers, destroyers, cruisers fire hourly at targets in reach | Fire is automatic, with an optional chosen target | Done |
| Air | Airbase dependent, refuelling, strikes and loitering | Strike, patrol, transfer, turnaround, interception, carriers, infantry airlift | Field Airstrip on provinces | Done |
| Naval and amphibious | Ground units become convoys, embarking takes time | Sea lanes, automatic transports, docks, marines, submarines | | Done |
| Strategic weapons | Cruise and ballistic missiles, WMD, contamination | Hypersonic missile, orbital kinetic lance, laser interception | No contamination system | Partial |
| Capture | Capture-capable units at the province center | Same. Infantry only. | Capitals yield loot | Done |
| Annexation | Costly, 25% to 50%, enables mobilization, lost on capture | Same, 24 hours, needs morale 35 | | Done |
| Morale | Daily drift to a target set by war, distance, supplies, garrison | Same idea, with the reasons listed in the city panel | Own values | Done |
| Uprisings | Low-morale occupied ground may revolt | Below 33 in occupied ground | Ungarrisoned ground can return to its former owner | Done |
| Fog and intel | Sight and radar ranges, stealth units, recon | Sight, radar contacts, stealth, detectors, recon drones, satellites. Enforced by the simulation. | | Done |
| Spies | Agents with missions and counter-intelligence | None | | Planned |
| Officers | Officer units | None | | Planned |
| Diplomacy | War, peace, right of way, shared intelligence | Same four, plus formal proposals and truces | AI keeps opinions of you | Done |
| Coalitions | Pooled goal, shared borders, own channel | Up to 4 nations at 1.6 times the solo goal | Size and goal are ours | Done |
| Market | Buy and sell for money | Open offers from real nations, plus direct trades | No system vendor | Done |
| Messages | Private and coalition | Same | AI nations understand simple topics only and say so | Done |
| News | In-game newspaper | The Meridian Wire | | Done |
| AI nations | Fill empty countries | Five strategies, personal aggression, same rules and costs as players | | Done |
| Victory | Points from cities and provinces, solo or coalition goal, counted daily | Same, plus a day limit. Goals of 350, 700 or 1,400. | Own values | Done |
| Multiplayer | Up to 100 or more per round | Server-authoritative Node server, tested with two players | Needs a host. No accounts. Large player counts are untested. | Partial |
| Models | Realistic modern units | 25 original modelled unit types (about 400 to 3,900 triangles), 24 of them with 3 visual marks; simple versions at a distance | Doctrine-specific designs are not made | Partial |
| Characters | Advisor pictures | Six advisors with portraits and briefings, generated heads of government | | Done |
| Interface | | Porcelain command console, original icons and layout, phone and desktop | | Done |
| Surfaces and light | Realistic modern art | Photo-scanned materials, HDRI sky light, soft shadows, ambient occlusion, light shafts, sea reflections, particles, color grading | Four quality levels; heavier effects need High | Done |
| Sound | Alerts, battle sounds | Recorded interface, weapon, explosion, engine, wind and sea sounds placed by distance and direction | No music or voice lines | Partial |
