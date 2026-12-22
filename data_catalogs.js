// ============================================================================
// RUNESTONE — MASTER DATA CATALOGS (UNIFIED ARCHITECTURE)
// Canonical Source of Truth:
//   • 7-Tier OSRS Exponential IP/Gold Infusion Curve (1 GP = 1 IP)
//   • 128 Universal Damage & Condition Styles (16×8 Lattice) & 84 Signature Reactions
//   • 24 Core Character Stats & Gold Buffs, 28 Mortal Races & 7 Ascended Gods
//   • 9 Dawn Architect Wayshrines & 16 Abyssal Covenants (Tri-Cultural Localization)
//   • 21 Weapon Stones, 10 Vocations & Fused Vocation Weapons, 21 Armor & 21 Off-Hand Stones
//   • 111 Special Attack Stones (12 Base + 99 Native T7 Boss Specials)
//   • 204 Relic Stone Archetypes (8 Sockets & 12 Overlapping Doctrines)
//   • 12 Companion Pet Stones, Herblore/Fishing/Cooking, 5 Home Estates & 5 Guild Halls
//   • 7 Combat-Level Monster Zones, 99 Dungeon Boss Floors, 4-Tab Clan Fort & 19 Prayers
//   • 16 Crucible Somatic Mutations (120 Dual-Strain Chimeras), 7 Milestone Quests & Cloud Relay
// ============================================================================

// 1. OSRS EXPONENTIAL INFUSION POINT (IP) CURVE & 1:1 GOLD COST TABLE
// Zero Skill-Level Locks: Equipment tiers are gated strictly by Tier-Cap promotion
// and IP infusion. Every 1 Infusion Point (IP) costs 1 Gold alongside Universal Slot Dust.
const TIER_INFUSION_CAPS = [
  { tier: 1, maxLevel: 15, requiredIP: 2411, requiredGold: 2411, gatherAndBreakdownSec: 2.0, baseBreakdownDust: 15, dustRequirementMult: 1.0 },
  { tier: 2, maxLevel: 30, requiredIP: 13363, requiredGold: 13363, gatherAndBreakdownSec: 3.0, baseBreakdownDust: 35, dustRequirementMult: 1.8 },
  { tier: 3, maxLevel: 50, requiredIP: 101333, requiredGold: 101333, gatherAndBreakdownSec: 4.5, baseBreakdownDust: 80, dustRequirementMult: 3.2 },
  { tier: 4, maxLevel: 70, requiredIP: 737627, requiredGold: 737627, gatherAndBreakdownSec: 6.5, baseBreakdownDust: 190, dustRequirementMult: 5.8 },
  { tier: 5, maxLevel: 85, requiredIP: 3258594, requiredGold: 3258594, gatherAndBreakdownSec: 9.0, baseBreakdownDust: 450, dustRequirementMult: 10.5 },
  { tier: 6, maxLevel: 92, requiredIP: 6517253, requiredGold: 6517253, gatherAndBreakdownSec: 12.0, baseBreakdownDust: 1100, dustRequirementMult: 19.0 },
  { tier: 7, maxLevel: 99, uncapped: true, requiredIP: 13034431, requiredGold: 13034431, post99Scaling: 0.25, gatherAndBreakdownSec: 16.0, baseBreakdownDust: 2600, dustRequirementMult: 35.0 }
];

// 2. UNIVERSAL DAMAGE & CONDITION STYLES (128 Styles Across 16×8 Resonance Lattice)
// Every style is usable by Melee, Archery, or Magic, owning a distinct mathematical combat lever.
const DAMAGE_CONDITION_STYLES = [
  // --- Core Combat & Condition Styles (#1–#48) ---
  {
    id: 'bleed',
    name: 'Bleed (Hemorrhage & Rupture)',
    icon: '🩸',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Deals 1.2% of Base Hit per stack as physical hemorrhage DoT every combat tick.',
    burst25Effect: 'Rupture: Every 25 stacks triggers an instant arterial burst dealing 150% Max Hit + (4% per active Bleed stack) without clearing stacks.',
    basePerStackPct: 1.2
  },
  {
    id: 'venom',
    name: 'Venom (Toxin & Contagion)',
    icon: '🐍',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Deals 1.0% of Base Hit per stack as metabolic toxin DoT and reduces target healing/regeneration by 1.5% per stack (up to 60% Heal-Cut).',
    burst25Effect: 'Contagion Burst: Every 25 stacks erupts for 140% Max Hit and spreads 100% of active Venom stacks to all adjacent enemies.',
    basePerStackPct: 1.0
  },
  {
    id: 'burn',
    name: 'Burn (Scorch & Conflagration)',
    icon: '🔥',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Deals 0.9% of Base Hit per stack as searing DoT that ramps its own tick damage by +2.5% per active Burn stack on the target.',
    burst25Effect: 'Conflagration: Every 25 stacks unleashes a room-wide scorch wave dealing 160% Max Hit to all active targets.',
    basePerStackPct: 0.9
  },
  {
    id: 'decay',
    name: 'Decay (Atrophy & Necrotic Rot)',
    icon: '☣️',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Erodes the target Maximum HP ceiling by 0.6% per stack (up to 30% on mobs / 12% on Bosses & Players) and shaves 0.25% current HP per tick.',
    burst25Effect: 'Necrotic Collapse: Every 25 stacks deals instant unmitigated rot damage equal to 35% of the target missing Max HP ceiling (capped at 2.4x Max Hit vs Bosses/PvP).',
    basePerStackPct: 1.1
  },
  {
    id: 'ruin',
    name: 'Ruin (Destined Ruin & Ward-Melt)',
    icon: '🖤',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Shaves 0.15% of the target Maximum HP per stack over 2 ticks (capped on Bosses/Players) and prevents 1.5% per stack of any shield or Ward from forming on the enemy.',
    burst25Effect: 'Rune of Ruin: Every 25 stacks slashes the target life-thread for 180% Max Hit + 5% of Target Max HP (capped at 2.5x Max Hit vs Bosses/PvP).',
    basePerStackPct: 1.25
  },
  {
    id: 'aeonia',
    name: 'Miasma (Crimson Bloom & DoT Amplifier)',
    icon: '🌺',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Festering bloom that increases ALL incoming Condition Tick Damage (from any DoT or condition) taken by the target by +1.5% per stack.',
    burst25Effect: 'Miasmic Bloom: Every 25 stacks blooms across the room for 190% Max Hit and doubles the stack count of your highest active DoT on the target for 3.0s.',
    basePerStackPct: 1.3
  },
  {
    id: 'asphyxiate',
    name: 'Asphyxiate (Choking Cloud & Suffocation)',
    icon: '🌫️',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Envelops the target in a choking cloud that accelerates the tick speed of all active DoTs (Bleed, Venom, Burn, Decay, Ruin, Infest) by +1.0% per stack.',
    burst25Effect: 'Suffocate: Every 25 stacks deals 150% Max Hit and instantly forces all active DoTs on the target to tick 3 times immediately.',
    basePerStackPct: 1.0
  },
  {
    id: 'drench',
    name: 'Drench (Alchemical Coat & Burst Primer)',
    icon: '💧',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Coats the target in a heavy alchemical film that slows evasion recovery by 1.0% per stack and amplifies the next 25-stack Condition Burst (of ANY type) they receive by +1.5% per stack.',
    burst25Effect: 'Catalyst Surge: Every 25 stacks deals 165% Max Hit and doubles (+100%) the Condition stack application rate of your next 3 attacks.',
    basePerStackPct: 1.1
  },
  {
    id: 'putrefy',
    name: 'Putrefy (Healing Inversion & False-Remedy)',
    icon: '🧪',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Corrupts metabolic recovery: converts 2.0% per stack of any HP regeneration, life-leech, or heal the target receives into unmitigated internal damage and bleeds 0.3% of base regen per tick.',
    burst25Effect: 'False-Remedy: Every 25 stacks injects a corrupted restorative surge that Putrefy immediately inverts into a 215% Max Hit unmitigated burst.',
    basePerStackPct: 1.25
  },
  {
    id: 'infest',
    name: 'Infest (Burrowing Swarm & Corpse-Leap)',
    icon: '🪲',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Every 5 stacks hatches a Burrowing Spore-Mite inside the target (up to 5 Mites) dealing 2.5% Max Hit/tick and stripping 2% Status Resist/Mite. On kill, hatched Mites leap to the next monster without losing stacks!',
    burst25Effect: 'Hive Eruption: Every 25 stacks erupts for 195% Max Hit and spawns an Apex Brood-Drone on stage for 5.0s that attacks alongside your Companion Pet.',
    basePerStackPct: 1.25
  },
  {
    id: 'brittle',
    name: 'Brittle (Rime & Shatter)',
    icon: '❄️',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Structural embrittlement that increases Critical Hit Damage taken by the target by +1.0% per stack.',
    burst25Effect: 'Shatter: Every 25 stacks (or landing a Critical Hit at 25+ stacks) triggers a concussive structural shatter dealing 200% of your Minimum Hit Floor.',
    basePerStackPct: 1.0
  },
  {
    id: 'stagger',
    name: 'Stagger (Concussion & Tremor)',
    icon: '🔨',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Builds kinetic poise pressure that reduces target Crowd-Control Tenacity & Evasion by 1.0% per stack.',
    burst25Effect: 'Concussive Fracture: Every 25 stacks interrupts enemy attack windups (resetting swing bar by 50%) and exposes the target to +20% unmitigated damage for 3.0s.',
    basePerStackPct: 1.0
  },
  {
    id: 'ricochet',
    name: 'Ricochet (Arc & Chain-Volley)',
    icon: '⚡',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Grants +2.5% chance per stack on hit for strikes/arrows/bolts to bounce to up to 3 additional targets (or echo back onto a single Boss for a 45% secondary hit).',
    burst25Effect: 'Overload Arc: Every 25 stacks fires a guaranteed 4-hit high-velocity chain volley (4 x 55% Max Hit = 220% total).',
    basePerStackPct: 1.15
  },
  {
    id: 'corrosion',
    name: 'Corrosion (Acid & Melt)',
    icon: '🧫',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Dissolves 1.2% of target Armor Rating and Damage Resistance per stack; any shred beyond 0 Armor converts into +0.5% bonus raw hit damage per stack.',
    burst25Effect: 'Caustic Meltdown: Every 25 stacks converts stripped armor value into an unmitigated 185% Max Hit acid burst.',
    basePerStackPct: 1.2
  },
  {
    id: 'impale',
    name: 'Impale (Barbs & Rip-Cord)',
    icon: '📌',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Drives physical/kinetic barbs into the target; whenever the target swings, casts, or moves, they take 2.5% of your Max Hit per active Impale stack as internal rip damage.',
    burst25Effect: 'Skewer Rip-Cord: Every 25 stacks rips all embedded barbs out at once for 200% Max Hit and pins the target in place for 2.5s.',
    basePerStackPct: 1.25
  },
  {
    id: 'tether',
    name: 'Tether (Soul-Link & Shared Pain)',
    icon: '⛓️',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Chains the target vitality to nearby enemies so 1.5% per stack (up to 45%) of all damage dealt to the target is mirrored across the room (or boosts Min Hit Floor by +0.8%/stack vs solo Bosses).',
    burst25Effect: 'Implosion: Every 25 stacks yanks all tethered targets inward for 170% Max Hit multiplied by linked foes (or 210% Max Hit vs a solo Boss).',
    basePerStackPct: 1.15
  },
  {
    id: 'prism',
    name: 'Prism (Hit-Division & Micro-Barrage)',
    icon: '💎',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Fractures incoming strikes across the target frame; grants +1.5% chance per stack for your single attack to split into 2 strikes dealing 60% damage each (both rolling Crits & Condition stacks).',
    burst25Effect: 'Prismatic Barrage: Every 25 stacks unleashes a 5-hit micro-barrage (5 x 40% Max Hit = 200% total), where all 5 hits trigger on-hit Condition stacks.',
    basePerStackPct: 1.2
  },
  {
    id: 'sever',
    name: 'Sever (Limb Trauma & Disarm)',
    icon: '🪓',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Targets enemy tendons and weapon-arms, reducing enemy Critical Hit Chance and Cleave damage by 1.5% per stack and increasing enemy Special cooldowns by +1.0% per stack.',
    burst25Effect: 'Amputate Disarm: Every 25 stacks deals 185% Max Hit and Disarms the target for 3.0s (-40% outgoing weapon/claw damage and 0% Crit chance).',
    basePerStackPct: 1.15
  },
  {
    id: 'grapple',
    name: 'Grapple (Vital-Climb & Guard-Bypass)',
    icon: '🧗',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Anchors onto the monster frame; grants +1.2% ignore-deflection accuracy and +1.0% damage vs Large/Superior/Boss foes per stack, while 15% of enemy AoE sweeps miss you.',
    burst25Effect: 'Heart-Carve Gouge: Every 25 stacks vaults onto the monster vital spot for an un-parryable 215% Max Hit that ignores 50% of Boss Fortification.',
    basePerStackPct: 1.25
  },
  {
    id: 'scourge',
    name: 'Scourge (Astral-Weight & Energy Burn)',
    icon: '☄️',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Crushes the target under gravitational weight: strips 2.0% of Aerial/Evasive dodge bonuses and drains 1.0% of the enemy Special/Cast gauge per stack (+1.0% bonus dmg per stack vs drained foes).',
    burst25Effect: 'Starcaller Meteor: Every 25 stacks slams all enemies downward for 205% Max Hit, grounding evasive/flying targets for 4.0s and restoring +25% Special Energy to you.',
    basePerStackPct: 1.25
  },
  {
    id: 'rift',
    name: 'Rift (Spatial-Tear & Distance Scaling)',
    icon: '🌌',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Warps space between you and the target: grants +1.5% bonus damage per stack scaled by tile distance (Ranged/Magic snipers) OR tiles moved before striking (Melee gap-closers) and ignores positional penalties.',
    burst25Effect: 'Dimensional Cleave: Every 25 stacks tears open a spatial rift on the target tile for 205% Max Hit and blinks you to optimal flanking/range position.',
    basePerStackPct: 1.25
  },
  {
    id: 'brand',
    name: 'Brand (Inquisitor Sigil & Multi-Hit Floor)',
    icon: '🔱',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Sears a glowing sigil into the target; every separate hit the target takes (from you, Flurries, Prism splits, Pet bites, or Party members) deals +3.0% of your Minimum Hit Floor per stack as bonus sigil damage.',
    burst25Effect: "Inquisitor's Verdict: Every 25 stacks consumes the outer sigil ring for 190% Max Hit and causes every hit landed over the next 3.5s to count as a Double-Hit for Condition stack buildup.",
    basePerStackPct: 1.25
  },
  {
    id: 'petrify',
    name: 'Petrify (Calcify & Salvage Dust Extraction)',
    icon: '🗿',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Slowly calcifies the target into brittle stone: reduces Dodge/Evasion by 1.5%/stack, increases Blunt/Stagger/Shatter damage taken by +1.0%/stack, and boosts monster Salvage Dust drop yield by +1.0%/stack.',
    burst25Effect: 'Monolith Shatter: Every 25 stacks encases the target in stone for 1.5s and shatters the shell for 200% Max Hit, shearing off +15 Bonus Salvage Dust directly into your Bag mid-fight.',
    basePerStackPct: 1.2
  },
  {
    id: 'resonance',
    name: 'Resonance (Kinetic Storage & Aftershock)',
    icon: '🔔',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Stores 1.5% per stack of all direct hit and DoT damage dealt to the target inside a harmonic/kinetic reservoir on their body.',
    burst25Effect: 'Aftershock: Every 25 stacks detonates the reservoir, dealing 100% of the accumulated stored damage all at once as unmitigated True Damage.',
    basePerStackPct: 1.5
  },
  {
    id: 'blast',
    name: 'Blast (Explosive & Shrapnel)',
    icon: '💣',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Embeds volatile shrapnel charges into the target, increasing splash/cleave damage taken by +1.0% per stack.',
    burst25Effect: 'Shrapnel Detonation: Every 25 stacks (or whenever you fire a Special Attack) detonates embedded charges for 210% Max Hit AoE shrapnel damage.',
    basePerStackPct: 1.35
  },
  {
    id: 'berserk',
    name: 'Berserk (Self Adrenaline & Recklessness)',
    icon: '💢',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Self-Stacking Overdrive: Grants YOU +1.2% Attack Strength (Max Hit) and +1.0% Attack Haste per stack, at the cost of -0.4% Personal Fortification per stack.',
    burst25Effect: 'Bloodlust Unchained: Every 25 stacks cleanses the negative Fortification penalty for 3.0s, grants +25% Sub-Tick Flurry double-hit chance, and fires a 190% Max Hit cleave.',
    basePerStackPct: 1.2
  },
  {
    id: 'sacrifice',
    name: 'Sacrifice (Blood-Price & Martyr Overdrive)',
    icon: '🗡️',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Intentionally drains 1.0% of your current HP per swing to build Sacrifice stacks; each stack amplifies your All-Style Hit Damage by +1.5% PLUS an additional +0.8% bonus damage for every 1% of Max HP you are currently missing (never reduces you below 1 HP).',
    burst25Effect: 'Crimson Offering: Every 25 stacks consumes 10% of your current HP to unleash a 240% Max Hit True-Blood Cleave that scales by +2.0% per 1% missing HP and grants a 25% Max HP Crimson Ward barrier for 4.0s.',
    basePerStackPct: 1.5
  },
  {
    id: 'tempo',
    name: 'Tempo (Metronome Rhythm & Perfect-Beat)',
    icon: '🎵',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Each consecutive hit builds Tempo on self, granting +1.0% Accuracy, +1.0% Attack Haste, and +1.0% Condition Application Rate per stack; every 4th swing fires a Perfect Beat (0 Prayer drain & 0 Food/Elixir cost).',
    burst25Effect: 'Crescendo Finale: Every 25 stacks unleashes a 4-beat Crescendo combo (40% + 50% + 60% + 80% = 230% Max Hit) and reduces Special Attack cooldown by 2.0s.',
    basePerStackPct: 1.25
  },
  {
    id: 'overcharge',
    name: 'Overcharge (Spec Super-Capacitor & Arc-Discharge)',
    icon: '🔋',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Expands your Special Attack energy capacitor by +1.0% Max Spec Energy per stack (up to 150% Spec Energy) and increases Special Attack Damage by +1.2% per stack.',
    burst25Effect: 'Arc-Discharge: Every 25 stacks generates +30% Special Attack Energy, fires a 180% Max Hit discharge, and causes your next Special Attack to refund 35% of its energy cost.',
    basePerStackPct: 1.25
  },
  {
    id: 'reflect',
    name: 'Reflect (Barbed-Pulse & Rebound)',
    icon: '🛡️',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Magnetizes enemy attacks toward your armor, increasing your Thorns Retaliation Damage by +2.0% per stack and intercepting 1% per stack of party members incoming damage.',
    burst25Effect: 'Iron-Maiden Rebound: Every 25 stacks releases all absorbed kinetic force in a shockwave dealing 180% Max Hit + 200% of your Armor & Thorns Rating.',
    basePerStackPct: 1.2
  },
  {
    id: 'warden',
    name: 'Warden (Bastion-Link & Fortress Slam)',
    icon: '🏰',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Reinforces your defensive stance on hit, granting +1.0% Personal Fortification Soak and +1.2% Minimum Hit Floor per stack (the defensive twin to Berserk).',
    burst25Effect: 'Fortress Slam: Every 25 stacks slams the target with the full weight of your defenses for 175% Max Hit + 150% of your Armor & Fortification Rating, granting your party a 15% soak barrier for 4.0s.',
    basePerStackPct: 1.2
  },
  {
    id: 'dragonforge',
    name: 'Dragonforge (Wyrm-Pulse & Gear Overcharge)',
    icon: '🐉',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Your strikes resonate with draconic heart-fire, temporarily overcharging the effective upgrade level of your equipped Weapon, Armor, and Off-Hand Stones by +0.4% per stack during combat.',
    burst25Effect: 'Dragonforge Crucible: Every 25 stacks unleashes a 195% Max Hit draconic shockwave and empowers your equipped Special Attack Stone to fire at +25% potency on its next activation.',
    basePerStackPct: 1.3
  },
  {
    id: 'command',
    name: 'Command (Pack Synchronization & Volley)',
    icon: '📯',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Synchronizes tactics with your Companion Pet and Party Members, boosting Pet Attack Speed & Party Synergy Aura output by +1.5% per stack and causing your Pet to copy 1%/stack of your primary Condition.',
    burst25Effect: 'Synchronized Volley: Every 25 stacks commands your Companion Pet and Party shadows to strike in unison for 180% Max Hit + 150% Companion Pet Damage while restoring 10% Party HP.',
    basePerStackPct: 1.2
  },
  {
    id: 'crucible',
    name: 'Crucible (Primal Aspect & Hybrid Slam)',
    icon: '⚜️',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Channels primal golden-red evolution: grants +1.0% All-Style Damage per stack and +1.5% chance/stack on hit to manifest a primal follow-up (Horn gore for Stagger, Tail sweep for AoE, or Breath for Burn).',
    burst25Effect: 'First-Age Vortex Slam: Every 25 stacks vaults skyward on primal wings and slams down for 210% Max Hit scaling with BOTH your Offensive Max Hit AND Defensive Armor Rating.',
    basePerStackPct: 1.3
  },
  {
    id: 'frenzy',
    name: 'Frenzy (Chaos-Flame Madness & Discord)',
    icon: '🤪',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Sears the opponent with yellow-ember madness: target takes +1.2% damage/stack, loses -1.5% Accuracy & Crit Defense/stack, swings +0.5% faster/stack, and emits damaging ember-sparks to nearby foes on tick.',
    burst25Effect: 'Unendurable Psychotic Break: Every 25 stacks forces the maddened target to erupt in yellow embers and strike themselves (or an ally) for 100% of their Max Hit + 165% of your Max Hit.',
    basePerStackPct: 1.25
  },
  {
    id: 'curse',
    name: 'Curse (Hex & Misfortune)',
    icon: '🧿',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Hexes enemy probability: grants +2.5% chance per stack (100% at 40+ stacks) that enemy Accuracy, Damage Range, Crit Defense, and Status Resist rolls must roll twice and take the worse result.',
    burst25Effect: 'Catastrophic Jinx: Every 25 stacks causes the enemy next attack to critically backfire—dealing 0 damage to you and rebounding 180% of your Max Hit onto themselves.',
    basePerStackPct: 1.15
  },
  {
    id: 'karma',
    name: 'Karma (Yin-Yang Fortune-Swing & Wheel of Fortune)',
    icon: '☯️',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Every non-crit or low roll you make builds Good Karma (+2 stacks), granting +1.5% Minimum Hit Floor & +1.5% Crit Damage per stack; every hit the enemy lands on you builds Bad Karma on them, reducing their Damage Resistance by 1.2% per stack.',
    burst25Effect: 'Wheel of Fortune: Every 25 stacks spins the wheel for 210% Max Hit—automatically rolling your Absolute Maximum Hit (100% ceiling roll) and healing you for 15% Max HP.',
    basePerStackPct: 1.25
  },
  {
    id: 'silence',
    name: 'Silence (Null & Suppression)',
    icon: '🔇',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Disrupts target internal energy, reducing their Status Resistance, Special Energy generation, and Shield/Buff potency by 1.2% per stack.',
    burst25Effect: 'Arcane Collapse: Every 25 stacks purges all active enemy shields/buffs, locks out enemy Special Attacks for 3.0s, and deals 175% Max Hit (+50% bonus if a buff/shield was purged).',
    basePerStackPct: 1.2
  },
  {
    id: 'inversion',
    name: 'Inversion (Polarity Flip & Stat Steal)',
    icon: '🔄',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Destabilizes enemy combat polarity: steals 0.5% per stack of the target highest stat (Attack, Armor, or Speed) and adds half of that stolen percentage to your own matching stat.',
    burst25Effect: 'Polarity Inversion: Every 25 stacks deals 175% Max Hit and flips the enemy highest defensive resistance with their lowest resistance for 4.0s.',
    basePerStackPct: 1.2
  },
  {
    id: 'brine',
    name: 'Brine (Abyssal Undertow & Devour)',
    icon: '🌊',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Summons a creeping abyssal undertow that drags down enemy Evasion & Tenacity by 1.2% per stack and deals +1.0% bonus damage per stack for every second the fight has lasted (anti-stall boss melter).',
    burst25Effect: 'Swallowed by the Brine: Every 25 stacks red-black tendrils drag the target downward for 200% Max Hit and strip 15% of their remaining swing/stamina gauge.',
    basePerStackPct: 1.2
  },
  {
    id: 'cull',
    name: 'Cull (Guillotine Threshold & Execution)',
    icon: '⚰️',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Raises an Instant-Cull threshold by +0.4% HP per stack vs standard/superior monsters (10% HP instant-kill at 25 stacks) and grants +1.2% damage per stack vs Bosses/Players below 35% HP.',
    burst25Effect: 'Executioner Guillotine: Every 25 stacks drops the guillotine for 200% Max Hit (dealing 300% Max Hit if the target is below 35% HP).',
    basePerStackPct: 1.3
  },
  {
    id: 'expose',
    name: 'Expose (Quarry & Weak-Point)',
    icon: '🎯',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Maps anatomical weak points, granting +1.2% effective Critical Hit Chance per stack against the target (pushing Crit % past 100%/200% for Tier 2 & Tier 3 Super-Crits).',
    burst25Effect: 'Vital Organ Strike: Every 25 stacks fires a surgical strike guaranteed to land one Crit Tier higher than your current Crit Tier (Tier 1 -> Tier 2 -> Tier 3 Super-Crit).',
    basePerStackPct: 1.2
  },
  {
    id: 'greed',
    name: 'Greed (Mercenary Extraction & Payday)',
    icon: '🪙',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Marks the target for extraction: increases target Gold, Dust & Supply drop quantity by +0.8% per stack AND boosts your damage by +0.5% per 10k Liquid Gold held (up to +25%).',
    burst25Effect: 'Payday Shakedown: Every 25 stacks shears 160% Max Hit off the target and immediately shakes loose a mid-fight bonus drop of Gold and Salvage Dust.',
    basePerStackPct: 1.0
  },
  {
    id: 'torpor',
    name: 'Torpor (Lethargy & Slow)',
    icon: '⏳',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Suppresses the target nervous system, slowing enemy attack speed by 1.2% per stack (up to 35% PvE / 15% PvP) and delaying Boss special attack timers.',
    burst25Effect: 'Temporal Collapse: Every 25 stacks drains target tempo for 155% Max Hit and grants your party +15% Attack Haste & +10% Special Energy Regen for 4.0s.',
    basePerStackPct: 1.2
  },
  {
    id: 'blind',
    name: 'Blind (Obscure & Glare)',
    icon: '🌑',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Obscures enemy vision, reducing enemy Accuracy Rating by 1.2% per stack and capping enemy hits that land at 50% of their Max Hit.',
    burst25Effect: 'Eclipse Strike: Every 25 stacks grants Unseen Advantage, making your next swing a guaranteed Multi-Tier Critical Hit (+20% bonus Crit Damage).',
    basePerStackPct: 1.2
  },
  {
    id: 'fear',
    name: 'Fear (Dread & Panic)',
    icon: '💀',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Instills terror that reduces enemy outgoing Max Hit by 1.0% per stack and raises the HP% threshold at which your Execute Damage triggers by +0.6% per stack.',
    burst25Effect: 'Heart-Stop: Every 25 stacks inflicts a 175% Max Hit dread trauma burst that automatically benefits from 100% of your Execute Potency regardless of enemy HP%.',
    basePerStackPct: 1.0
  },
  {
    id: 'leech',
    name: 'Leech (Vitality, Defense & Ward Drain)',
    icon: '🦇',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Drains +0.20% HP and shaves 1.0% of the enemy Defense/Fortification mitigation per stack on hit; 100% of overhealing and shaved mitigation converts into your Crimson Ward barrier (up to 35% Max HP).',
    burst25Effect: 'Ward-Nova Exsanguinate: Every 25 stacks detonates your Crimson Ward outward for 180% Max Hit + 200% of your active Crimson Ward value (without consuming your Ward) and heals 15% Max HP.',
    basePerStackPct: 1.2
  },
  {
    id: 'siphon',
    name: 'Siphon (Prayer, Power & Offensive Drain)',
    icon: '🌀',
    groupId: 'ABYSSAL_FATE',
    groupName: 'Abyssal Fate',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Parasitically drains enemy offensive power: steals 0.8% of enemy Attack Strength, Accuracy & Speed per stack while restoring +0.15% Prayer Points and +0.2% Special Energy per stack on every hit.',
    burst25Effect: 'Soul-Siphon Overload: Every 25 stacks drains a massive power surge for 175% Max Hit, restoring +25 Prayer Points, +15% Special Energy, and granting +15% Offensive Power for 4.0s.',
    basePerStackPct: 1.2
  },

  // --- Expanded Engine-Lever Styles (#49–#64) ---
  {
    id: 'umbral',
    name: 'Umbral (Shadow-Step & Blind-Spot)',
    icon: '🌘',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Grants +1.0% Evasion per stack; whenever an enemy attack misses you, gains +4 Umbral stacks and fires an instant 18% Max Hit blind-spot strike.',
    burst25Effect: 'Shadow-Step Assassination: Every 25 stacks unleashes an unavoidable 215% Max Hit strike ignoring 40% Armor and grants 1 guaranteed Dodge charge.',
    basePerStackPct: 1.25
  },
  {
    id: 'judgement',
    name: 'Judgement (Sacred Verdict & Pillar of Law)',
    icon: '⚖️',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Increases hit damage by +0.6% per stack for each active Sanctuary Prayer (up to +1.8%/stack with 3 prayers) and dampens Superior/Boss attack power.',
    burst25Effect: 'Pillar of Dawn: Every 25 stacks calls down a 215% Max Hit True-Holy pillar (+25% bonus vs Superiors & Bosses) and restores +15% Max Prayer.',
    basePerStackPct: 1.3
  },
  {
    id: 'stasis',
    name: 'Stasis (Time-Lock & Twin-Frame)',
    icon: '🧊',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Slows enemy swing recovery and amplifies Shatter & Crit vulnerability on the target by +1.2% per stack.',
    burst25Effect: 'Chrono-Lock: Every 25 stacks freezes the target in time for 2.0s (halting enemy counter-hits) and fires a simultaneous twin-frame strike for 210% Max Hit.',
    basePerStackPct: 1.25
  },
  {
    id: 'scar',
    name: 'Scar (Permanent Tissue-Rend & Threshold)',
    icon: '🥩',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Carves a permanent +3.0% damage vulnerability Scar every 10% Max HP the target loses (persists through Boss Vitality regeneration) + 0.8% bleed amp/stack.',
    burst25Effect: 'Reopen Wounds: Every 25 stacks rips every carved threshold open for 175% Max Hit + 15% Max Hit per broken 10%-HP Scar.',
    basePerStackPct: 1.25
  },
  {
    id: 'vengeance',
    name: 'Vengeance (Grudge Ledger & Rebound)',
    icon: '🔱',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Taking or soaking hits grants +2 bonus stacks; each stack grants +1.2% Crit Damage and +1.2% Defense Penetration.',
    burst25Effect: 'Taste Vengeance: Every 25 stacks rebounds 190% of your Max Hit + 3.5% of your Max Hit per 1% of your Max HP missing/soaked (capped at 310% Max Hit).',
    basePerStackPct: 1.3
  },
  {
    id: 'blightfire',
    name: 'Blightfire (Pale Ghost-Pyre & True-Rot)',
    icon: '💚',
    groupId: 'VIRULENT_BLIGHT',
    groupName: 'Virulent Blight',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Deals 1.0% Base Hit ghost-flame DoT per stack, melts 1.2%/stack of Fortress mitigation, and converts 25% of all ongoing DoT ticks into True Damage.',
    burst25Effect: 'Pale Cremation: Every 25 stacks erupts for 210% Max Hit and leaves a 4.0s ground pyre shaving 1.5% Current HP/tick (capped at 60% Max Hit/tick vs Bosses).',
    basePerStackPct: 1.25
  },
  {
    id: 'lodestone',
    name: 'Lodestone (Magnetic Polarity & Rail-Slug)',
    icon: '🧲',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Magnetizes enemy plate for +1.2% Sub-Tick Flurry & Pet proc chance per stack; every Flurry or Pet bite arcs a 20% Max Hit magnetic shock.',
    burst25Effect: 'Railgun Convergence: Every 25 stacks fires a hyper-accelerated 220% Max Hit slug with +50% Defense Penetration.',
    basePerStackPct: 1.25
  },
  {
    id: 'cauterize',
    name: 'Cauterize (Stack-Consuming Brand & Ash-Purge)',
    icon: '❤️‍🔥',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Accelerates Condition Application Rate across all styles by +1.5% per stack.',
    burst25Effect: 'Searing Purge: Every 25 stacks consumes 50% of all other active Condition stacks on the target for 140% Max Hit + 8% Max Hit per stack consumed (capped at 420% vs Bosses) and grants +30% stack-rebuild speed for 4.0s.',
    basePerStackPct: 1.35
  },
  {
    id: 'blitz',
    name: 'Blitz (Hyper-Flurry Tier Overflow)',
    icon: '🌩️',
    groupId: 'AETHER_TEMPEST',
    groupName: 'Aether Tempest',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Adds +1.2% Sub-Tick Flurry chance per stack and unlocks Tier 2 (3x Triple-Hit past 100%) and Tier 3 (4x Quad-Hit past 200%) Flurry overflow strikes.',
    burst25Effect: 'Mach-Three Barrage: Every 25 stacks guarantees an instant 3x Triple-Strike (210% Max Hit) and boosts Minimum Hit Floor by +25% for 3 swings.',
    basePerStackPct: 1.3
  },
  {
    id: 'discord',
    name: 'Discord (Combat Triangle Rewrite)',
    icon: '🎭',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Warps enemy stance polarity, shifting Neutral or Disadvantaged Combat Triangle matchups +4.0% per stack toward Advantage.',
    burst25Effect: 'Prismatic Dissonance: Every 25 stacks deals 205% Max Hit and forces the target to count as Weak to Melee, Archery, and Magic simultaneously for 4.0s.',
    basePerStackPct: 1.25
  },
  {
    id: 'equilibrium',
    name: 'Equilibrium (Vitality-Gap Symmetry)',
    icon: '⚖️',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Grants +0.6% bonus damage & penetration per stack for every 10% difference between your HP% and enemy HP% (rewards both healthy tanks & low-HP martyrs).',
    burst25Effect: 'Scales of Reckoning: Every 25 stacks deals 195% Max Hit + 2.5% Max Hit per 1% HP-percentage gap between you and the foe (capped at 320% Max Hit).',
    basePerStackPct: 1.25
  },
  {
    id: 'resolve',
    name: 'Resolve (Crit-Bank One-Stroke Cannon)',
    icon: '🗡️',
    groupId: 'TECTONIC_KINETIC',
    groupName: 'Tectonic Kinetic',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Suppresses standard Tier-1 Crits to bank Royal Resolve Charges (+22% multiplicative burst/Spec damage per banked crit, max 8) and +1.2% Defense Pen/stack.',
    burst25Effect: 'One-Stroke Iaijutsu: Every 25 stacks cashes out all banked Resolve Charges in one un-dodgeable cleave dealing up to 380% Max Hit.',
    basePerStackPct: 1.35
  },
  {
    id: 'volatility',
    name: 'Volatility (Ceiling Expansion & Chaos High-Roll)',
    icon: '🧨',
    groupId: 'SOLAR_PYRE',
    groupName: 'Solar Pyre',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Expands your upper hit-roll ceiling above 106% by +2.2% per stack (up to 161% ceiling); top-20% high-rolls arc a free 35% Max Hit spark.',
    burst25Effect: 'Rigged Supernova: Every 25 stacks deals 190% Max Hit and locks your next 2 swings to roll at your expanded maximum hit ceiling.',
    basePerStackPct: 1.3
  },
  {
    id: 'stigmata',
    name: 'Stigmata (Self-Ping Retaliation & Blood-Plague)',
    icon: '🩸',
    groupId: 'CRIMSON_RITE',
    groupName: 'Crimson Rite',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Inflicts a 0.5% pre-mitigated blood-prick on self each tick that triggers Vengeance, Grit-Store, Karma & Thorns even when foes miss, while radiating 1.4%/stack Blight.',
    burst25Effect: 'Martyr Eruption: Every 25 stacks erupts for 225% Max Hit and heals 3% Max HP per distinct active Condition on the target (up to 24% Max HP).',
    basePerStackPct: 1.3
  },
  {
    id: 'runebind',
    name: 'Runebind (8-Socket Relic Board Overclock)',
    icon: '💠',
    groupId: 'GLACIAL_SHATTER',
    groupName: 'Glacial Shatter',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Amplifies the effective Tier Potency of all 8 equipped Relic Sockets on your board by +0.8% per stack.',
    burst25Effect: 'Eightfold Convergence: Every 25 stacks fires a 205% Max Hit runic beam and simultaneously applies +3 stacks of every socketed Condition Relic.',
    basePerStackPct: 1.25
  },
  {
    id: 'vigil',
    name: 'Vigil (Mind-Over-Matter Prayer Shield)',
    icon: '🕯️',
    groupId: 'IRON_SANCTUARY',
    groupName: 'Iron Sanctuary',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Diverts 1.2%/stack (up to 35%) of incoming HP damage to your Prayer Pool at 4:1 efficiency and adds +1.0%/stack of Current Prayer Ratio to Base Hit.',
    burst25Effect: 'Sanctified Discharge: Every 25 stacks unleashes 200% Max Hit + 150% of Current Prayer Pool (at 0 Prayer cost) and restores +20 Prayer Points.',
    basePerStackPct: 1.25
  },

  // --- Domains IX–XVI Tactical, Symbiont, Artifice, Terrain, Chrono, Choir, Mirage, Celestial & Ossuary Styles (#65–#128) ---
  {
    id: 'alpha_mark',
    name: 'Alpha Prey-Mark',
    icon: '🐾',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Marks prey scent: boosts Companion Pet bite damage by +2.5%/stack and causes Pet hits to bleed for +0.8% Max Hit/stack.',
    burst25Effect: 'Alpha Throat-Maul: Every 25 stacks commands your Companion Pet to maul 3 times immediately (225% Max Hit scaled by Pet Synergy).',
    basePerStackPct: 1.2
  },
  {
    id: 'stampede',
    name: 'Pack Stampede',
    icon: '🐗',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Charges feral momentum: grants +1.2% Defense Penetration/stack and shaves 1.0%/stack off Fortress mitigation.',
    burst25Effect: 'Thunder-Hoof Trample: Every 25 stacks tramples for 205% Max Hit ignoring 45% Fortress soak and applying +8 Stagger.',
    basePerStackPct: 1.2
  },
  {
    id: 'pack_howl',
    name: 'Shadow-Pack Howl',
    icon: '🐺',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Summons a Spectral Pack-Hound alongside your Pet (+1.5% Pet Twin-Strike/stack), biting foes for +18% Max Hit on Pet attacks.',
    burst25Effect: 'Wolfpack Surround: Every 25 stacks lunges from all flanks for 210% Max Hit and grants +15% Attack & Pet Haste for 4.0s.',
    basePerStackPct: 1.2
  },
  {
    id: 'carrion_feast',
    name: 'Carrion Devour',
    icon: '🦅',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Stores 1.5%/stack of Pet & DoT damage in a Carrion pool; on kill, carries 50% of Carrion stacks onto the next monster!',
    burst25Effect: 'Gorged Frenzy: Every 25 stacks consumes the Carrion pool for 185% Max Hit + 100% Stored Carrion and heals 12% Max HP.',
    basePerStackPct: 1.2
  },
  {
    id: 'primal_surge',
    name: 'Primal Surge',
    icon: '🦖',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Infuses your Pet with First-Age marrow (+1.5 effective Pet lvls/stack) and grants YOU +0.8% Base Attack Strength/stack.',
    burst25Effect: 'Apex Beast Awakening: Every 25 stacks overcharges Pet damage by +35% for 4.5s and slams for 200% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'jaw_latch',
    name: 'Jaw-Latch',
    icon: '🐊',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Pet clamps onto enemy tendons: cuts Evasive dodge by 1.8%/stack and deals 1.2% Max Hit/stack rip damage when the foe swings.',
    burst25Effect: 'Tendon Tear-Out: Every 25 stacks rips loose for 195% Max Hit and reduces enemy outgoing Attack by 20% for 3.5s.',
    basePerStackPct: 1.2
  },
  {
    id: 'soul_leash',
    name: 'Soul-Leash Bond',
    icon: '🐕‍🦺',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Links life-threads: Pet inherits +1.2%/stack of your Weapon Step while diverting 0.6%/stack (up to 20%) of incoming hits to Ward.',
    burst25Effect: 'Symbiotic Pulse: Every 25 stacks unleashes a 185% Max Hit bond-wave and grants +20% Max HP into your Crimson Ward.',
    basePerStackPct: 1.2
  },
  {
    id: 'mutagen_bite',
    name: 'Mutagenic Saliva',
    icon: '🧬',
    groupId: 'PACK_FERAL',
    groupName: 'IX. Feral Pack & Symbiont',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Pet bites secrete adaptive mutagen (+1.2% Condition Rate/stack) and clone +1 stack onto your 2nd-highest active condition.',
    burst25Effect: 'Chimeric Envenomation: Every 25 stacks bursts for 195% Max Hit and adds +4 stacks to every active condition on the target.',
    basePerStackPct: 1.2
  },
  {
    id: 'caltrops',
    name: 'Barbed Caltrops',
    icon: '🔩',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Scatters iron caltrops on the target tile dealing 1.1% Base Hit/stack bleed (doubled against roaming room monsters).',
    burst25Effect: 'Shrapnel Carpet: Every 25 stacks detonates floor caltrops for 190% Max Hit and strips 20% Evasion for 3.5s.',
    basePerStackPct: 1.2
  },
  {
    id: 'sabot_breach',
    name: 'Sabot Breach',
    icon: '🎯',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Converts Accuracy >100% into +1.2% Defense Penetration/stack and +0.6% Minimum Hit Floor/stack.',
    burst25Effect: 'Tungsten Core-Shot: Every 25 stacks punches straight through armor for 215% Max Hit unmitigated by Fortress soak.',
    basePerStackPct: 1.2
  },
  {
    id: 'sentry_turret',
    name: 'Clockwork Sentry',
    icon: '⚙️',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Deploys an autonomous stage Clockwork Turret firing bolts for 1.4% Max Hit/stack each tick (+15% room splash).',
    burst25Effect: 'Gatling Overdrive: Every 25 stacks unloads a 6-bolt salvo for 210% Max Hit and overclocks turret fire for 4.0s.',
    basePerStackPct: 1.2
  },
  {
    id: 'hex_cylinder',
    name: 'Six-Chamber Cylinder',
    icon: '🔫',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Loads alchemical rounds (+1.2% Crit Damage/stack); every 6th swing fires a Chambered Shot for +45% direct damage.',
    burst25Effect: 'Fan-the-Hammer: Every 25 stacks empties all 6 chambers at once for 220% Max Hit with guaranteed Critical scaling.',
    basePerStackPct: 1.2
  },
  {
    id: 'boiler_vent',
    name: 'Boiler Overheat',
    icon: '♨️',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Builds brass-boiler pressure granting +1.0% Attack Haste/stack and +1.2% Detonation Amplifier/stack.',
    burst25Effect: 'Superheated Steam-Vent: Every 25 stacks vents scalding steam for 205% Max Hit and applies +12 Burn stacks.',
    basePerStackPct: 1.2
  },
  {
    id: 'tripwire',
    name: 'Detonator Tripwire',
    icon: '🧨',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Strings explosive wire (-1.2% Enemy Accuracy/stack); enemy attacks trip the wire for 1.2% Max Hit/stack blast feedback.',
    burst25Effect: 'Demolition Snap: Every 25 stacks snaps the cord for 195% Max Hit and freezes non-Akaros swing windups for 1.5s.',
    basePerStackPct: 1.2
  },
  {
    id: 'polarity_mag',
    name: 'Polarity Magnet',
    icon: '🧲',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Magnetizes shrapnel (+1.2% Thorns/stack & +1.0% Ricochet/stack), pulling kinetic sparks into +2% Spec Energy on hit.',
    burst25Effect: 'Railgun Collapse: Every 25 stacks accelerates magnetized iron for 200% Max Hit and restores +20% Special Energy.',
    basePerStackPct: 1.2
  },
  {
    id: 'buzzsaw_salv',
    name: 'Harvester Buzzsaw',
    icon: '🪚',
    groupId: 'ARTIFICE',
    groupName: 'X. Artifice & Ballistics',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Shears armor plates (+1.0% Crafting Salvage Dust Yield/stack & +1.0% Execute Potency/stack).',
    burst25Effect: 'Scrapyard Ripper: Every 25 stacks tears off 185% Max Hit and extracts +12 Armor Dust & +12 Off-Hand Dust mid-fight!',
    basePerStackPct: 1.2
  },
  {
    id: 'mire_sink',
    name: 'Mire Sinkhole',
    icon: '🕳️',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Liquefies ground beneath the foe: deals 1.15% Base Hit/stack crushing mire DoT and cuts Evasion by 1.5%/stack.',
    burst25Effect: 'Quicksand Undertow: Every 25 stacks swallows the target tile for 195% Max Hit and applies +10 Corrosion stacks.',
    basePerStackPct: 1.2
  },
  {
    id: 'tectonic_fault',
    name: 'Tectonic Fault',
    icon: '⛰️',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Splits bedrock along armor seams, granting +1.2% Minimum Hit Floor/stack scaled by your equipped Armor Tier.',
    burst25Effect: 'Continental Split: Every 25 stacks ruptures the fault-line for 200% Max Hit + 150% of your Armor & Fortification Rating.',
    basePerStackPct: 1.2
  },
  {
    id: 'orbital_shards',
    name: 'Orbital Shards',
    icon: '🪨',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Orbits razor stone shards around you (+1.4% Sub-Tick Flurry/stack), slicing foes for +15% Max Hit on Flurry procs.',
    burst25Effect: 'Obsidian Hailstorm: Every 25 stacks launches all orbiting stone blades into the target for 205% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'ley_spark',
    name: 'Ley-Conduit',
    icon: '💠',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Draws geomagnetic charge from the stage floor (+1.0% Spec Regen/stack & +0.8% Attack Strength/stack).',
    burst25Effect: 'Geomantic Geyser: Every 25 stacks erupts a ley-pillar beneath the enemy for 205% Max Hit and +20% Spec Energy.',
    basePerStackPct: 1.2
  },
  {
    id: 'consecrate_ring',
    name: 'Consecrated Ring',
    icon: '⭕',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Etches a warded ring under your boots: while stationary in combat range, grants +1.0% Max Hit & +0.8% Fortification/stack.',
    burst25Effect: 'Sanctified Pillar: Every 25 stacks ignites the ring for 195% Max Hit, healing 10% Max HP and restoring +12 Prayer.',
    basePerStackPct: 1.2
  },
  {
    id: 'fog_bank',
    name: 'Rolling Fog-Bank',
    icon: '🌁',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Shrouds the stage in dense mist, granting +1.0% Player Evasion/stack and reducing Enemy Accuracy by 1.2%/stack.',
    burst25Effect: 'Whiteout Ambush: Every 25 stacks strikes unseen from the fog for 195% Max Hit with a guaranteed Max-Ceiling roll.',
    basePerStackPct: 1.2
  },
  {
    id: 'earth_totem',
    name: 'Earthbone Totem',
    icon: '🗿',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Raises a stage granite totem that intercepts 0.8%/stack (up to 22%) of incoming damage and converts it into Thorns.',
    burst25Effect: 'Totem Shatter-Quake: Every 25 stacks detonates the granite totem for 190% Max Hit + 180% Fortification/Thorns.',
    basePerStackPct: 1.2
  },
  {
    id: 'worldroot',
    name: 'Worldroot Anchor',
    icon: '🌳',
    groupId: 'TERRAIN',
    groupName: 'XI. Geomancy & Terrain',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Drinks mineral sap from bedrock (+0.18% Life Steal/stack & +0.8% Homestead Gathering Multi-Yield/stack).',
    burst25Effect: 'Briar-Root Crush: Every 25 stacks crushes the foe for 190% Max Hit and harvests +1 Clean Herb into your Herb Pouch!',
    basePerStackPct: 1.2
  },
  {
    id: 'time_dilate',
    name: 'Time Dilation',
    icon: '⌛',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Warps local time: accelerates ongoing DoT tick damage by +1.4%/stack and slows Druid Belt potion decay by 1.0%/stack (up to 25%).',
    burst25Effect: 'Accelerated Entropy: Every 25 stacks compresses 3 ticks of ongoing DoTs into an instant 190% Max Hit + 2.5x DoT burst.',
    basePerStackPct: 1.2
  },
  {
    id: 'philo_vein',
    name: "Philosopher's Vein",
    icon: '⚗️',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Transmutes enemy plate into brittle gold (+1.2% Defense Pen/stack & +0.8% Plunder/stack).',
    burst25Effect: 'Auric Transmutation: Every 25 stacks shatters gilded armor for 200% Max Hit and mints +150 GP × Room Tier!',
    basePerStackPct: 1.2
  },
  {
    id: 'phantom_echo',
    name: 'Phantom Echo',
    icon: '👤',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Records your highest direct hit in the fight; grants +1.2% chance/stack on swing to echo 45% of that hit.',
    burst25Effect: 'Timeline Replay: Every 25 stacks replays 65% of your highest recorded hit on top of a 175% Max Hit temporal strike!',
    basePerStackPct: 1.2
  },
  {
    id: 'doom_pendulum',
    name: 'Doom Pendulum',
    icon: '🕰️',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Swings an inexorable clockwork blade (+1.2% Detonation Amp/stack); every 8th swing tolls for +50% Max Hit True Damage.',
    burst25Effect: 'Midnight Toll: Every 25 stacks drops the pendulum for 225% Max Hit (+35% vs Bosses & Superiors).',
    basePerStackPct: 1.2
  },
  {
    id: 'alch_vapor',
    name: 'Volatile Vapors',
    icon: '🧪',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Reacts with your Druid Belt: grants +0.5% Max Hit/stack per active Belt potion slot and +1.2% Condition Potency/stack.',
    burst25Effect: 'Alembic Vapor-Blast: Every 25 stacks ignites belt fumes for 205% Max Hit and extends active Belt Elixir timers by +6.0s.',
    basePerStackPct: 1.2
  },
  {
    id: 'blink_step',
    name: 'Phase Blink-Step',
    icon: '💫',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Flickers between combat ticks, granting +1.0% Evasion/stack and +1.0% Attack Haste/stack.',
    burst25Effect: 'Chrono-Slip Strike: Every 25 stacks blinks behind the foe for 195% Max Hit, +1 Dodge Charge & -1.5s Spec Cooldown.',
    basePerStackPct: 1.2
  },
  {
    id: 'temp_rewind',
    name: 'Temporal Rewind',
    icon: '⏪',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Tracks recent soaked/taken damage, restoring +0.15% HP/stack on hit and granting +1.2% Crit Damage/stack.',
    burst25Effect: 'Wound Reversal: Every 25 stacks rewinds 35% of recent damage back into HP/Ward and hurls 190% Max Hit + Rewound Dmg!',
    basePerStackPct: 1.2
  },
  {
    id: 'causal_loop',
    name: 'Causal Paradox',
    icon: '♾️',
    groupId: 'CHRONO_ALCH',
    groupName: 'XII. Chronomancy & Alchemy',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Loops cause and effect (+1.2% Crit Chance/stack & +1.0% Condition Application Rate/stack).',
    burst25Effect: 'Bootstrap Paradox: Every 25 stacks deals 200% Max Hit with a 35% chance to immediately echo a second 50% Paradox burst!',
    basePerStackPct: 1.2
  },
  {
    id: 'bell_dirge',
    name: 'Bell-Toll Dirge',
    icon: '🔔',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Converts Prayer drain into sonic rot: deals 1.15% Base Hit/stack DoT amplified by +12% per active Prayer.',
    burst25Effect: 'Funeral Carillon: Every 25 stacks tolls a sonic shockwave for 195% Max Hit and restores +18 Prayer Points.',
    basePerStackPct: 1.2
  },
  {
    id: 'shatter_aria',
    name: 'Shatter-Pitch Aria',
    icon: '🎶',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Strikes the resonant frequency of plate & bone (+1.3% Defense Pen/stack & +1.0% Crit Damage/stack).',
    burst25Effect: 'Glass-Harmonic Resonance: Every 25 stacks cracks enemy carapace for 210% Max Hit (+25% Min Floor bonus).',
    basePerStackPct: 1.2
  },
  {
    id: 'choir_chorus',
    name: 'Harmonic Chorus',
    icon: '🎼',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Harmonizes active vows: grants +0.6% Max Hit/stack per active Prayer (0–3) and +1.0% Party Aura/stack.',
    burst25Effect: 'Cathedral Crescendo: Every 25 stacks unleashes a 3-voice chord for 200% Max Hit (+15% per active Prayer).',
    basePerStackPct: 1.2
  },
  {
    id: 'requiem_knell',
    name: 'Requiem Knell',
    icon: '🕯️',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Stores +1 Requiem Verse per monster kill (up to 15 Verses) while boosting Execute Potency by +1.4%/stack.',
    burst25Effect: 'Final Benediction: Every 25 stacks spends Requiem Verses for 190% Max Hit + (8% Max Hit per stored Verse).',
    basePerStackPct: 1.2
  },
  {
    id: 'war_cadence',
    name: 'War-Drum Cadence',
    icon: '🥁',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Strike',
    pillarShort: 'Aether',
    tickEffect: 'Beats a 4-count march (+1.1% Attack Haste/stack); every 4th swing lands a Cadence Drum-Slam for +35% direct damage.',
    burst25Effect: 'Thunder-March Volley: Every 25 stacks drives a 4-beat war-drum slam for 215% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'siren_lull',
    name: 'Siren Lullaby',
    icon: '🧜‍♀️',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Summon',
    pillarShort: 'Iron',
    tickEffect: 'Dulls enemy aggression, reducing enemy outgoing Attack by 1.1%/stack and Evasive dodge by 1.0%/stack.',
    burst25Effect: 'Abyssal Fermata: Every 25 stacks mesmerizes non-Akaros foes (1.5s Stasis freeze) and deals 190% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'sanct_litany',
    name: 'Sanctuary Litany',
    icon: '📿',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Zone',
    pillarShort: 'Flesh',
    tickEffect: 'Chants Guthrik ward-scripture: reduces Prayer Drain by 0.8%/stack (up to 30%) and boosts Fortification by +0.8%/stack.',
    burst25Effect: 'Edict Chorus: Every 25 stacks deals 185% Max Hit, restores +22 Prayer, and adds +15% Max HP to Crimson Ward.',
    basePerStackPct: 1.2
  },
  {
    id: 'dissonance',
    name: 'Dissonant Shriek',
    icon: '📢',
    groupId: 'CHOIR_HYMN',
    groupName: 'XIII. War-Choir & Hymns',
    vectorShort: 'Pulse',
    pillarShort: 'Stone',
    tickEffect: 'Earsplitting discord (+1.2% Condition Potency/stack) that cuts Vitality/Fortress boss regen by 1.5%/stack.',
    burst25Effect: 'Deafening Rupture: Every 25 stacks deals 205% Max Hit and inflicts 2.5s of Omni-Triangle Breach.',
    basePerStackPct: 1.2
  },
  {
    id: 'shadow_stitch',
    name: 'Shadow-Stitch',
    icon: '🪡',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Pins the target shadow to the ground: deals 1.15% Base Hit/stack umbral bleed and cuts Evasion by 1.2%/stack.',
    burst25Effect: 'Severed Silhouette: Every 25 stacks rips the pinned shadow loose from the foe for 200% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'garrote_wire',
    name: 'Backstab Garrote',
    icon: '🪢',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Flanks from behind with Pet/Clone, granting +1.3% Crit Damage/stack and +1.0% Defense Penetration/stack.',
    burst25Effect: 'Pincer Throat-Slit: Every 25 stacks cross-slashes from both flanks for 215% Max Hit (+25% Execute scaling).',
    basePerStackPct: 1.2
  },
  {
    id: 'shadow_twin',
    name: 'Shadow Twin',
    icon: '👥',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Projects a stage Shadow Clone opposite you that mimics swings for 1.2% Max Hit/stack and applies +1 stack every 3rd hit.',
    burst25Effect: 'Twin-Lotus Cross: Every 25 stacks you and your Shadow Clone cross-cleave in unison for 220% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'mirror_shard',
    name: 'Mirror-Shatter',
    icon: '🪞',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Forms glass decoys (+1.0% Evasion/stack); every dodge or Crit stores +1 Mirror Shard (up to 8 Shards).',
    burst25Effect: 'Refracted Phantasm: Every 25 stacks detonates all Mirror Shards for 190% Max Hit + (12% Max Hit × Shards).',
    basePerStackPct: 1.2
  },
  {
    id: 'smoke_shroud',
    name: 'Smoke-Shroud',
    icon: '💨',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Summon',
    pillarShort: 'Aether',
    tickEffect: 'Veils strikes in black-powder smoke (+1.2% Crit Chance/stack & +0.8% Thieving Double-Plunder/stack).',
    burst25Effect: 'Unseen Assassination: Every 25 stacks strikes from smoke for 210% Max Hit and guarantees Crit ceiling on next swing.',
    basePerStackPct: 1.2
  },
  {
    id: 'hallucinate',
    name: 'Hallucination',
    icon: '👁️‍🗨️',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Strike',
    pillarShort: 'Iron',
    tickEffect: 'Floods enemy senses with false decoys (-1.3% Enemy Accuracy/stack); enemy misses deal 22% Max Hit psychic recoil.',
    burst25Effect: 'Phantom Labyrinth: Every 25 stacks tricks the target into striking its own decoy for 200% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'phantom_swap',
    name: 'Phantom Swap',
    icon: '🎭',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Pulse',
    pillarShort: 'Flesh',
    tickEffect: 'Swaps momentum with your shadow decoy, granting +0.9% Fortification/stack and +0.20% Life Steal/stack.',
    burst25Effect: 'Decoy Substitution: Every 25 stacks grants +1 Guaranteed Dodge Charge and counter-strikes for 195% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'puppet_string',
    name: 'Puppet-String',
    icon: '🎎',
    groupId: 'MIRAGE_CLONE',
    groupName: 'XIV. Mirage & Shadow-Clone',
    vectorShort: 'Zone',
    pillarShort: 'Stone',
    tickEffect: 'Threads razor wire into enemy joints (+1.2% Execute Potency/stack & +1.0% Sub-Tick Flurry/stack).',
    burst25Effect: 'Marionette Snap: Every 25 stacks jerks all wires taut for 210% Max Hit (275% Max Hit if target <35% HP).',
    basePerStackPct: 1.2
  },
  {
    id: 'solar_corona',
    name: 'Solar Corona',
    icon: '☀️',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Radiates stellar plasma dealing 1.2% Base Hit/stack burn DoT scaled by your Total Skill Level.',
    burst25Effect: 'Coronal Mass Ejection: Every 25 stacks scorches the stage for 210% Max Hit and applies +8 Burn stacks.',
    basePerStackPct: 1.2
  },
  {
    id: 'gravity_well',
    name: 'Gravity Well',
    icon: '🪐',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Compresses space around the target: strips 2.0% Evasive dodge/stack and grants +1.2% Minimum Hit Floor/stack.',
    burst25Effect: 'Singularity Crush: Every 25 stacks implodes gravity for 215% Max Hit ignoring 40% Fortress mitigation.',
    basePerStackPct: 1.2
  },
  {
    id: 'starfall',
    name: 'Starfall Shower',
    icon: '🌠',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Calls glint-meteors from orbit (+1.3% Detonation Amp/stack), dropping a 24% Max Hit meteor every 3rd swing.',
    burst25Effect: 'Meteor Cataclysm: Every 25 stacks rains a 5-meteor orbital shower onto the enemy for 220% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'supernova',
    name: 'Supernova Collapse',
    icon: '💥',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Compresses stellar energy (+1.0% Spec Regen/stack & +1.0% Max Hit/stack while Spec Energy >= 50%).',
    burst25Effect: 'Dying-Star Collapse: Every 25 stacks detonates for 215% Max Hit (255% at >=80% Spec) and restores +20% Spec Energy.',
    basePerStackPct: 1.2
  },
  {
    id: 'twin_moons',
    name: 'Twin-Moons Cycle',
    icon: '🌗',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Zone',
    pillarShort: 'Aether',
    tickEffect: 'Cycles every 6 swings between Waxing Moon (+1.2% Max Hit/stack) and Waning Moon (+1.6% Crit Dmg & Spec Regen/stack).',
    burst25Effect: 'Syzygy Eclipse: Every 25 stacks aligns both moons simultaneously for 215% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'event_horizon',
    name: 'Event Horizon',
    icon: '⚫',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Pulse',
    pillarShort: 'Iron',
    tickEffect: 'Traps light and vitality (-1.8% Enemy Regen/stack); foes below 25% HP cannot regenerate HP at all.',
    burst25Effect: 'Spaghettification: Every 25 stacks stretches the target across the horizon for 210% Max Hit Execute-scaled damage.',
    basePerStackPct: 1.2
  },
  {
    id: 'constellation',
    name: 'Constellation Link',
    icon: '✨',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Strike',
    pillarShort: 'Flesh',
    tickEffect: 'Draws star-lines between You, your Pet, and Party allies (+1.2% Pet Synergy/stack & +0.8% Ward Cap/stack).',
    burst25Effect: 'Zodiac Convergence: Every 25 stacks fires linked starlight beams for 200% Max Hit and heals 10% Max HP.',
    basePerStackPct: 1.2
  },
  {
    id: 'astral_align',
    name: 'Astral Alignment',
    icon: '🔭',
    groupId: 'CELESTIAL',
    groupName: 'XV. Celestial & Cosmic Gravity',
    vectorShort: 'Summon',
    pillarShort: 'Stone',
    tickEffect: 'Resonates with your permanent Dawn Wayshrine (+1.2% Accuracy/stack, doubled while attuned to a Wayshrine).',
    burst25Effect: "Architect's Conjunction: Every 25 stacks deals 100% Max Hit (85% unattuned) and restores +12 Prayer while attuned to a Dawn Wayshrine!",
    basePerStackPct: 1.2
  },
  {
    id: 'wight_rot',
    name: 'Wight-Barrow Rust',
    icon: '⚰️',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Ancient barrow-rot (1.15% Base Hit/stack DoT) that erodes -0.5% enemy Attack & Fortress soak per 10 stacks for the fight.',
    burst25Effect: "Barrow-King's Curse: Every 25 stacks collapses rusted plate and bone for 200% Max Hit.",
    basePerStackPct: 1.2
  },
  {
    id: 'charnel_pyre',
    name: 'Charnel Pyre',
    icon: '🔥',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Ignites calcified marrow, granting +1.2% Defense Penetration/stack and +1.2% Condition Potency/stack.',
    burst25Effect: 'Crematorium Blast: Every 25 stacks detonates corpse-ash for 210% Max Hit unmitigated pyre damage.',
    basePerStackPct: 1.2
  },
  {
    id: 'spirit_wisp',
    name: 'Spirit-Lantern',
    icon: '🏮',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Summons a stage Soul-Wisp that darts at the foe for 1.2% Max Hit/stack and siphons +1.5 Prayer every 2nd swing.',
    burst25Effect: 'Wraith-Lantern Surge: Every 25 stacks releases a wisp swarm for 200% Max Hit and restores +20 Prayer Points.',
    basePerStackPct: 1.2
  },
  {
    id: 'soul_gem',
    name: 'Soul-Trap Gem',
    icon: '🔮',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Captures +1 Soul Charge per monster kill (up to 25 Souls), granting +0.6% Max Hit/stack + +1% per trapped Soul.',
    burst25Effect: 'Black Soul-Gem Discharge: Every 25 stacks spends up to 5 trapped Souls (+22% Max Hit each) atop a 185% Max Hit blast!',
    basePerStackPct: 1.2
  },
  {
    id: 'ossuary_totem',
    name: 'Ossuary Totem',
    icon: '💀',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Pulse',
    pillarShort: 'Aether',
    tickEffect: 'Stacks skulls from consecutive kills in the room, granting +1.0% Attack Strength/stack and +0.8% Min Hit Floor/stack.',
    burst25Effect: 'Cairn Avalanche: Every 25 stacks buries the target under an ossuary cairn for 205% Max Hit.',
    basePerStackPct: 1.2
  },
  {
    id: 'grave_chill',
    name: 'Grave-Chill Grasp',
    icon: '🥶',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Zone',
    pillarShort: 'Iron',
    tickEffect: 'Skeletal hands clutch the enemy (-1.2% Enemy Speed/stack & +1.2% Crit Damage/stack).',
    burst25Effect: 'Six-Foot Drag: Every 25 stacks drags the foe into grave-frost for 195% Max Hit and restores +15 Prayer.',
    basePerStackPct: 1.2
  },
  {
    id: 'bone_cage',
    name: 'Bone-Splinter Cage',
    icon: '🦴',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Summon',
    pillarShort: 'Flesh',
    tickEffect: 'Auto-buried bones knit into a thorny rib-carapace (+1.6% Thorns/stack & +0.8% Fortification/stack).',
    burst25Effect: 'Splinter-Rib Explosion: Every 25 stacks fires bone splinters for 195% Max Hit + 175% Thorns/Armor and re-knits +15% Ward.',
    basePerStackPct: 1.2
  },
  {
    id: 'phylactery',
    name: 'Lich-Phylactery',
    icon: '🏺',
    groupId: 'OSSUARY_SOUL',
    groupName: 'XVI. Soul-Binder & Ossuary Rites',
    vectorShort: 'Strike',
    pillarShort: 'Stone',
    tickEffect: 'Stores 20% of Life Steal healing in a Soul-Vessel (up to 50% Max HP) while granting +1.2% Execute Potency/stack.',
    burst25Effect: 'Phylactery Unseal: Every 25 stacks unleashes 190% Max Hit + 100% Stored Soul-Vessel and heals you for 50% of the vessel!',
    basePerStackPct: 1.2
  }
];

// 2B. SIGNATURE DUAL-CONDITION REACTIONS (84 Named 25/25 Hybrid Combinations)
const HYBRID_CONDITION_REACTIONS = [
  { pair: ['sacrifice', 'berserk'], name: 'Death-Wish Juggernaut', effect: 'Sacrifice intentionally drains your HP to fuel missing-HP damage scaling while Berserk multiplies Attack Strength & Sub-Tick Flurry—unleashing a 2.8x Unchained Blood-Offering at 25/25 stacks.' },
  { pair: ['sacrifice', 'leech'], name: 'Sanguine Yo-Yo / Blood-Engine', effect: 'Sacrifice converts your raw HP into massive Crimson Offering bursts while Leech immediately converts overhealing and shaved enemy Defense into a 35% Max HP Crimson Ward barrier so you stay safely at low HP with a huge shield.' },
  { pair: ['sacrifice', 'fear'], name: 'Martyr of Dread', effect: 'Every 1% of HP you sacrifice also lowers the enemy outgoing Max Hit and raises your Execute threshold by +0.8%, allowing Execute and Crimson Offering to trigger simultaneously.' },
  { pair: ['leech', 'siphon'], name: 'Total Parasitic Eclipse', effect: 'Leech drains enemy HP and Defense into your Crimson Ward while Siphon drains their Attack, Prayer, and Special Energy—triggering a dual Ward-Nova + Soul-Overload burst.' },
  { pair: ['karma', 'curse'], name: 'Wheel of Misfortune', effect: 'Karma guarantees 100% ceiling rolls for you while Curse forces double-roll disadvantage and Jinx backfires on the enemy.' },
  { pair: ['putrefy', 'venom'], name: 'Necrotic Placebo', effect: 'Inverts 100% of enemy healing/regeneration into unmitigated damage and spreads Putrefy + Venom stacks across the entire room.' },
  { pair: ['brand', 'prism'], name: 'Inquisitor Micro-Storm', effect: 'Prism 5-hit micro-barrages trigger Brand Minimum-Hit-Floor bonus damage 5 separate times and double all Condition stack buildup.' },
  { pair: ['petrify', 'brittle'], name: 'Monolith Shatter-Mine', effect: 'Calcifies the target into solid stone and shatters them for 2.5x Minimum-Hit-Floor damage while extracting +30 Bonus Salvage Dust mid-fight.' },
  { pair: ['tempo', 'overcharge'], name: 'Perpetual Crescendo', effect: 'Perfect-Beat rhythm feeds +40% Special Energy into your Overcharge capacitor, letting you fire empowered Special Attacks every 3 swings.' },
  { pair: ['infest', 'aeonia'], name: 'Scarlet Brood-Hive', effect: 'Miasma doubles active Infest Spore-Mite damage and spawns twin Apex Brood-Drones that persist across monster kills.' },
  { pair: ['rift', 'grapple'], name: 'Dimensional Heart-Carve', effect: 'Blinks from max range directly onto the Boss vital point, converting 100% of max-distance Rift bonus into an un-parryable Heart-Carve.' },
  { pair: ['ruin', 'decay'], name: 'Destined Collapse', effect: 'Decay shrinks the Max HP ceiling while Ruin burns % Max HP and blocks all enemy shields/wards, triggering a 2.5x True-Ruin burst.' },
  { pair: ['drench', 'burn'], name: 'Greek-Fire Napalm', effect: 'Drench Tar-Soak multiplies Burn Conflagration waves by 2.3x and leaves burning oil on the floor that re-applies +10 Burn stacks.' },
  { pair: ['drench', 'brittle'], name: 'Flash-Freeze Shatter', effect: 'Drenching a Brittle target guarantees an instant 2.4x Minimum-Hit-Floor Shatter and slows enemy swing speed by 25%.' },
  { pair: ['brine', 'cull'], name: 'Abyssal Execution', effect: 'Brine undertow drags the target down while raising Cull instant-kill threshold by +50% (+15% HP instant execution on mobs / 2.6x below-35% Boss burst).' },
  { pair: ['dragonforge', 'crucible'], name: 'Sovereign Wyrm-Aspect', effect: 'Overcharges all equipped Stones by +15% and causes every Crucible follow-up (Horn/Tail/Breath) to trigger a twin draconic shockwave.' },
  { pair: ['command', 'tether'], name: 'Pack-Link Synchrony', effect: 'Your Companion Pet and all 4 party members mirror 100% of their Condition stacks across all Tethered enemies in the zone.' },
  { pair: ['aeonia', 'asphyxiate'], name: 'Scarlet Suffocation', effect: 'Miasma doubles your highest DoT stack count while Asphyxiate forces all active DoTs to immediately tick 5 times at +50% potency.' },
  { pair: ['scourge', 'stagger'], name: 'Starcaller Fracture', effect: 'Grounds all aerial/evasive enemies, drains 100% of their Special bar into your own Special meter, and extends Stagger fracture windows to 5.0s.' },
  { pair: ['prism', 'ricochet'], name: 'Prismatic Kaleidoscope', effect: 'Splits every projectile/strike into twin hits that both Ricochet across 4 targets (up to 8 hits per swing).' },
  { pair: ['sever', 'torpor'], name: 'Chrono-Amputation', effect: 'Disarms enemy crit/cleave damage while freezing both their basic swing timer and special phase cooldowns.' },
  { pair: ['inversion', 'corrosion'], name: 'Polarity Meltdown', effect: 'Flips a Fortress Boss highest armor stat with its lowest stat and immediately dissolves the remainder past 0 for +40% raw damage.' },
  { pair: ['warden', 'reflect'], name: 'Unbreakable Bastion', effect: 'Combines Warden Fortress Slam with Reflect Iron-Maiden Rebound, dealing 350% of your combined Armor, Fortification & Thorns rating to all attackers.' },
  { pair: ['frenzy', 'impale'], name: 'Madness Grinder', effect: 'Frenzy Chaos-Flame forces the target to swing faster and emit ember-sparks while Impale rips them apart on every swing for 2.3x internal damage.' },
  { pair: ['resonance', 'blast'], name: 'Harmonic Cataclysm', effect: 'Every Shrapnel Detonation feeds 150% of its burst into the Resonance reservoir, triggering a twin True-Damage Aftershock.' },
  { pair: ['expose', 'brittle'], name: 'Anatomical Shatter', effect: 'Expose upgrades your strike to a Tier 2/3 Super-Crit while Brittle multiplies the resulting Shatter damage by 2.4x.' },
  { pair: ['greed', 'curse'], name: 'Loaded Dice Payday', effect: 'Forces enemies to roll twice with disadvantage on defense while you roll twice with advantage on mid-fight Gold & Dust extraction.' },
  { pair: ['berserk', 'leech'], name: 'Immortal Ravager', effect: 'Leech Crimson Ward completely absorbs the Berserk Fortification penalty and converts overheal into +25% bonus Attack Strength.' },
  { pair: ['bleed', 'burn'], name: 'Bloodboil Hemorrhage', effect: 'Vaporizes open arterial wounds so Bleed & Burn tick simultaneously at 2.35x potency and shred 15% Armor.' },
  { pair: ['bleed', 'scar'], name: 'Jagged Exsanguination', effect: 'Every 10%-HP Scar doubles Bleed Rupture scaling and permanently prevents enemy wound closure.' },
  { pair: ['bleed', 'cauterize'], name: 'Searing Arterial Purge', effect: 'Cauterize consumes 50% stacks for 2.6x burst while immediately refunding +15 Bleed stacks.' },
  { pair: ['blind', 'umbral'], name: 'Total Blackout Assassination', effect: 'Blinded foes miss 35% more often, feeding endless Umbral blind-spot counters and guaranteed Super-Crits.' },
  { pair: ['blind', 'discord'], name: 'Sensory Disorientation', effect: 'Blinded enemies lose all Combat Triangle advantages and take +35% flanked damage.' },
  { pair: ['silence', 'siphon'], name: 'Null-Void Eclipse', effect: 'Purges enemy buffs/Specials and drains 100% of suppressed energy into +35 Prayer & +25% Spec Energy.' },
  { pair: ['silence', 'vigil'], name: 'Vow of Quietude', effect: 'Silenced enemies deal -25% damage against your Vigil Prayer Shield while Sanctified Discharge deals 2.5x.' },
  { pair: ['vengeance', 'stigmata'], name: 'Martyr Iron-Maiden', effect: 'Stigmata self-pings charge Vengeance on every single tick, firing max-cap 310% Taste Vengeance rebounds reliably.' },
  { pair: ['vengeance', 'reflect'], name: 'Spiked Retribution', effect: 'Combines Taste Vengeance with Iron-Maiden Thorns for a 2.65x retaliatory shockwave.' },
  { pair: ['blitz', 'lodestone'], name: 'Railgun Tempest', effect: 'Multi-tier 3x/4x Blitz Flurries trigger Lodestone magnetic shocks on every sub-hit with +50% Armor Pierce.' },
  { pair: ['blitz', 'ricochet'], name: 'Supersonic Chain-Barrage', effect: 'Triple-hit Flurries ricochet across the entire room and grant +30% Min Hit Floor.' },
  { pair: ['resolve', 'expose'], name: 'God-Slayer Iaijutsu', effect: 'Expose supercharges Resolve charge banking so One-Stroke Cleave lands as a guaranteed Tier-3 Super-Crit.' },
  { pair: ['resolve', 'stagger'], name: 'Tectonic One-Stroke', effect: 'Cracks enemy poise wide open before cashing out all Resolve charges into an unmitigated fracture cleave.' },
  { pair: ['volatility', 'karma'], name: 'Rigged Supernova', effect: 'Karma erases low rolls while Volatility expands the ceiling to 161%+, locking consecutive ceiling-cap explosions.' },
  { pair: ['volatility', 'burn'], name: 'Thermobaric Flashpoint', effect: 'Expanded ceiling high-rolls detonate active Burn stacks into twin room-wide Conflagrations.' },
  { pair: ['discord', 'brittle'], name: 'Prismatic Vulnerability', effect: 'Forces Omni-Style Triangle Weakness while multiplying Brittle Shatter damage by 2.45x.' },
  { pair: ['stasis', 'petrify'], name: 'Frozen Eternity Monolith', effect: 'Encases the frozen target in time-locked stone for 2.5s, shattering for 2.5x damage and +25 Salvage Dust.' },
  { pair: ['stasis', 'torpor'], name: 'Zero-Kelvin Standstill', effect: 'Halts enemy swing & Special timers completely while granting the party +20% Attack Haste.' },
  { pair: ['judgement', 'cull'], name: 'Inquisitor Gallows', effect: 'True-Holy Pillars scale with active Prayers and execute wounded targets below 35% HP for 2.75x damage.' },
  { pair: ['judgement', 'warden'], name: 'Aegis of the White Throne', effect: 'Sanctifies your Bastion stance, adding 100% of Prayer-scaled Judgement to Fortress Slam.' },
  { pair: ['equilibrium', 'sacrifice'], name: 'Scales of Crimson Debt', effect: 'Sacrificing your own HP widens the HP%-gap to supercharge both Crimson Offering and Scales of Reckoning.' },
  { pair: ['runebind', 'dragonforge'], name: 'Eightfold Wyrm-Heart', effect: 'Simultaneously overcharges Weapon, Armor, Off-Hand AND all 8 Relic Sockets while applying +4 stacks across the board.' },
  { pair: ['blightfire', 'aeonia'], name: 'Ash-Rot Pandemic', effect: 'Miasma doubles Blightfire ghost-pyre ticks and converts 50% of all room DoTs into True Damage.' },
  { pair: ['vigil', 'leech'], name: 'Immortal Cenotaph', effect: 'Crimson Ward and Prayer Pool interlock into a dual-layer shield that detonates both pools outward at 25/25.' },
  { pair: ['alpha_mark', 'pack_howl'], name: 'Dire-Alpha Bloodpack', effect: 'Your Pet and Spectral Pack-Hound maul in unison for 2.4x Pet Synergy damage and apply +6 Bleed stacks.' },
  { pair: ['soul_leash', 'primal_surge'], name: 'Behemoth Sovereign-Bond', effect: 'Pet inherits 100% Weapon Step for 4s while granting +25% Max HP Crimson Ward.' },
  { pair: ['carrion_feast', 'infest'], name: 'Ravenous Corpse-Swarm', effect: 'Spore-Mites and Carrion pools carry 75% of active stacks across monster kills without decay.' },
  { pair: ['jaw_latch', 'mutagen_bite'], name: 'Chimeric Tendon-Rip', effect: 'Locks Evasive targets at 0% dodge while cloning +5 stacks onto all active conditions.' },
  { pair: ['sentry_turret', 'hex_cylinder'], name: 'Gatling Six-Shooter', effect: 'Clockwork Sentry fires chambered crit-salvos across all room targets simultaneously.' },
  { pair: ['caltrops', 'polarity_mag'], name: 'Magnetic Shrapnel-Mine', effect: 'Yanks roaming monsters over floor caltrops for 2.3x bleed/thorns burst and +20% Spec Energy.' },
  { pair: ['boiler_vent', 'sabot_breach'], name: 'High-Pressure Tungsten Shot', effect: 'Superheated steam propels an unmitigated armor-piercing sabot round for 2.45x Max Hit.' },
  { pair: ['tripwire', 'buzzsaw_salv'], name: 'Demolition Scrapyard', effect: 'Snaps explosive wire into ripper saws, extracting +20 Armor & Off-Hand Dust mid-fight.' },
  { pair: ['mire_sink', 'tectonic_fault'], name: 'Subduction Cataclysm', effect: 'Swallows the target in liquefied bedrock for 2.35x Armor-scaled crush damage.' },
  { pair: ['consecrate_ring', 'earth_totem'], name: 'Sanctuary Monolith', effect: 'Warded ring and granite totem fuse into a +20% Fortification bastion that rebounds 220% Thorns.' },
  { pair: ['orbital_shards', 'ley_spark'], name: 'Geomantic Blade-Vortex', effect: 'Electrifies orbiting flint blades with ley-sparks, triggering +20% Spec Energy & triple-hit flurries.' },
  { pair: ['fog_bank', 'worldroot'], name: 'Spore-Mist Canopy', effect: 'Shrouds the room in healing mist while harvesting bonus Clean Herbs on 25-stack bursts.' },
  { pair: ['phantom_echo', 'causal_loop'], name: 'Infinite Timeline Echo', effect: 'Replays your highest recorded hit twice in rapid succession at +35% Critical Damage.' },
  { pair: ['time_dilate', 'alch_vapor'], name: 'Perpetual Alembic', effect: 'Accelerates all DoTs by 1.5x while extending active Druid Belt elixir timers by +8.0s.' },
  { pair: ['doom_pendulum', 'temp_rewind'], name: 'Clocktower Reckoning', effect: 'Rewinds 40% of recent damage into HP/Ward and drops an unmitigated 2.5x Midnight Toll.' },
  { pair: ['philo_vein', 'blink_step'], name: 'Golden Flash-Step', effect: 'Teleports through armored foes, minting bonus Room Gold and resetting 2.0s of Spec cooldown.' },
  { pair: ['bell_dirge', 'requiem_knell'], name: 'Cathedral Death-Knell', effect: 'Spends stored Requiem Verses in a room-wide sonic toll while restoring +25 Prayer Points.' },
  { pair: ['choir_chorus', 'sanct_litany'], name: 'Three-Vow Seraphim', effect: 'Triples active Prayer Vow scaling on burst while cutting Prayer drain by 30%.' },
  { pair: ['war_cadence', 'shatter_aria'], name: 'Resonant Siege-Drum', effect: 'Every 4th-beat drum slam shatters Fortress mitigation and guarantees Min-Hit-Floor crits.' },
  { pair: ['siren_lull', 'dissonance'], name: 'Banshee Fermata', effect: 'Freezes non-Akaros targets for 2.0s while inflicting 4.0s of Omni-Triangle Breach.' },
  { pair: ['shadow_twin', 'garrote_wire'], name: 'Twin-Shadow Pincer', effect: 'You and your Shadow Clone garrote the target from opposite flanks for 2.45x Crit/Execute damage.' },
  { pair: ['mirror_shard', 'phantom_swap'], name: 'Kagami Decoy Shatter', effect: 'Consumes stored Mirror Shards into explosive clones while granting +2 Guaranteed Dodge Charges.' },
  { pair: ['smoke_shroud', 'shadow_stitch'], name: 'Cistern Blackout', effect: 'Pins the foe in black-powder smoke for guaranteed Max-Ceiling Critical strikes & bonus Plunder.' },
  { pair: ['hallucinate', 'puppet_string'], name: 'Marionette Asylum', effect: 'Forces the target to slash its own strings for 2.4x Execute-scaled recoil damage.' },
  { pair: ['solar_corona', 'starfall'], name: 'Helios Meteor-Storm', effect: 'Drops burning coronal meteors across the stage, applying +12 Burn & +25% Detonation Amp.' },
  { pair: ['gravity_well', 'event_horizon'], name: 'Singularity Collapse', effect: 'Crushes Evasion and HP regeneration to zero while imploding 50% of Fortress soak.' },
  { pair: ['twin_moons', 'constellation'], name: 'Zodiac Syzygy', effect: 'Aligns Waxing and Waning moons simultaneously while healing You and your Pet for 15% Max HP.' },
  { pair: ['supernova', 'astral_align'], name: 'Wayshrine Supernova', effect: 'Detonates stellar Spec charge for +20% bonus Astral Resonance damage and restores +20 Prayer while attuned to a Dawn Wayshrine.' },
  { pair: ['soul_gem', 'phylactery'], name: 'Arch-Lich Apotheosis', effect: 'Discharges trapped Souls and stored Soul-Vessel simultaneously for 2.55x damage & 25% HP heal.' },
  { pair: ['wight_rot', 'bone_cage'], name: 'Barrow-King Ossuary', effect: 'Rusted plate and thorny rib-cages detonate for 220% Armor/Thorns damage and +20% Ward.' },
  { pair: ['charnel_pyre', 'spirit_wisp'], name: 'Crematorium Wisp-Storm', effect: 'Soul-Wisps ignite corpse-ash for unmitigated pyre damage while restoring +24 Prayer Points.' },
  { pair: ['ossuary_totem', 'grave_chill'], name: 'Cairn Permafrost', effect: 'Buries the enemy under frozen skulls, slowing enemy swings by 30% and boosting Min Floor.' }
];

// 3. THE 24 CORE CHARACTER STATS & UNCAPPED GOLD BUFFS (OSRS Exponential Curve)
const CORE_STATS_AND_GOLD_BUFFS = [
  // Category A: Direct Offense & Precision (1-8)
  { id: 'atk_power', cat: 'Offense', name: 'Attack Strength (Max Hit)', level: 45, escrow: 1200, cost: 3500, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Base Max Hit / lvl (+0.0375% post-99)' },
  { id: 'min_floor', cat: 'Offense', name: 'Minimum Hit Floor', level: 38, escrow: 400, cost: 2600, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Guaranteed Min Hit Floor / lvl (+0.03% post-99)' },
  { id: 'precision', cat: 'Offense', name: 'Accuracy Rating', level: 42, escrow: 500, cost: 3100, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Hit Accuracy / lvl (+0.0375% post-99)' },
  { id: 'atk_haste', cat: 'Offense', name: 'Attack Haste & Sub-Tick Flurry', level: 44, escrow: 800, cost: 3400, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Attack Speed & Flurry Overflow / lvl (+0.03% post-99)' },
  { id: 'crit_chance', cat: 'Offense', name: 'Critical Hit Chance (Multi-Tier)', level: 48, escrow: 1500, cost: 4100, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Crit & Super-Crit Chance / lvl (+0.03% post-99)' },
  { id: 'crit_dmg', cat: 'Offense', name: 'Critical Hit Damage', level: 50, escrow: 1900, cost: 4400, perLvlPre99: 0.18, unit: '%', desc: '+0.18% Crit Damage Multiplier / lvl (+0.045% post-99)' },
  { id: 'def_pen', cat: 'Offense', name: 'Defense Penetration', level: 40, escrow: 300, cost: 2900, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Armor & Fortress Penetration / lvl (+0.03% post-99)' },
  { id: 'exec_potency', cat: 'Offense', name: 'Execute Potency (<50% HP)', level: 36, escrow: 200, cost: 2400, perLvlPre99: 0.18, unit: '%', desc: '+0.18% Execute Damage vs Wounded / lvl (+0.045% post-99)' },

  // Category B: Condition, Status & Special Mastery (9-13)
  { id: 'cond_apply', cat: 'Condition', name: 'Condition Application Rate', level: 43, escrow: 700, cost: 3250, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Condition Stack Buildup / lvl (+0.0375% post-99)' },
  { id: 'cond_potency', cat: 'Condition', name: 'Condition Tick & Debuff Potency', level: 46, escrow: 1100, cost: 3700, perLvlPre99: 0.18, unit: '%', desc: '+0.18% DoT & Debuff Strength / lvl (+0.045% post-99)' },
  { id: 'detonation_amp', cat: 'Condition', name: 'Detonation & Reaction Amplifier', level: 41, escrow: 600, cost: 3000, perLvlPre99: 0.20, unit: '%', desc: '+0.20% 25-Stack Burst & Hybrid Reaction Dmg / lvl (+0.05% post-99)' },
  { id: 'spec_regen', cat: 'Condition', name: 'Special Energy Regeneration', level: 39, escrow: 450, cost: 2750, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Special Attack Bar Regen / lvl (+0.03% post-99)' },
  { id: 'pet_synergy', cat: 'Condition', name: 'Companion Pet Synergy', level: 37, escrow: 300, cost: 2500, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Pet Attack Speed, Stacks & Aura / lvl (+0.0375% post-99)' },

  // Category C: Defense, Sustain & Party Presence (14-19)
  { id: 'vitality', cat: 'Defense', name: 'Vitality (Max Hitpoints)', level: 47, escrow: 900, cost: 3900, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Maximum HP Pool / lvl (+0.0375% post-99)' },
  { id: 'armor_soak', cat: 'Defense', name: 'Armor & Fortification Soak', level: 44, escrow: 650, cost: 3400, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Armor Rating & Damage Soak / lvl (+0.03% post-99)' },
  { id: 'evasion', cat: 'Defense', name: 'Evasion & Glancing Defense', level: 35, escrow: 100, cost: 2250, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Dodge & Crit Glancing Chance / lvl (+0.03% post-99)' },
  { id: 'thorns', cat: 'Defense', name: 'Thorns & Retaliation', level: 34, escrow: 150, cost: 2150, perLvlPre99: 0.20, unit: '%', desc: '+0.20% Pre-Mitigated Reflected Damage / lvl (+0.05% post-99)' },
  { id: 'tenacity', cat: 'Defense', name: 'Crowd-Control Tenacity & Poise', level: 33, escrow: 100, cost: 2050, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Stun, Slow & Ambush Resistance / lvl (+0.0375% post-99)' },
  { id: 'lifesteal_ward', cat: 'Defense', name: 'Life Steal & Crimson Ward Cap', level: 42, escrow: 850, cost: 3100, perLvlPre99: 0.10, unit: '%', desc: '+0.10% Life Steal & Overheal Barrier Cap / lvl (+0.025% post-99)' },

  // Category D: Prayer, Spawner & World Economy (20-24)
  { id: 'prayer_eff', cat: 'Economy', name: 'Sanctuary Prayer Efficiency', level: 40, escrow: 400, cost: 2900, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Max Prayer & Drain Reduction / lvl (+0.0375% post-99)' },
  { id: 'spawner_haste', cat: 'Economy', name: 'Spawner Tick Accelerator', level: 50, escrow: 1800, cost: 4400, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Home Anvil/Stump/Obelisk Haste / lvl (+0.0375% post-99)' },
  { id: 'mat_ration', cat: 'Economy', name: 'Material Forging Rationing', level: 38, escrow: 250, cost: 2600, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Chance to Preserve Raw Materials / lvl (+0.03% post-99)' },
  { id: 'high_cast', cat: 'Economy', name: 'High-Cast & Critical Gather Mastery', level: 43, escrow: 600, cost: 3250, perLvlPre99: 0.12, unit: '%', desc: '+0.12% Critical 2x Stone & Fish Gather Proc / lvl (+0.03% post-99)' },
  { id: 'plunder_salvage', cat: 'Economy', name: 'Plunder & Salvage Yield', level: 45, escrow: 1000, cost: 3500, perLvlPre99: 0.15, unit: '%', desc: '+0.15% Monster Gold, Vault Loot & Dust Salvage / lvl (+0.0375% post-99)' }
];

// 4. MORTAL RACES CATALOG (24 Playable Mortal Lineages)
const RACES = [
  { id: 'nord', name: 'Nord', style: 'Melee • [SHATTER] & [KINETIC]', doctrines: ['SHATTER', 'KINETIC'], prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'frost_imp', lore: 'Frost-hardened northern warriors built to trade heavy blows, fracture brittle armor, and work the Whitecrag forge.', bonus: '+5% Vitality, +5% Smithing Speed, +8% Potency & +10% Stack Application to all [SHATTER] & [KINETIC] Doctrine Relic Stones • +8% Pure & Sovereign Combo Potency; +2 starting Brittle/Lodestone/Resolve stacks', tag: 'shatter_kinetic', sigConds: ['brittle', 'lodestone', 'resolve'], comboLineage: 'sovereign', _comboLineageApplied: true },
  { id: 'corsair', name: 'Dune', style: 'Melee/Tempo • [HEMORRHAGE] & [TEMPEST]', doctrines: ['HEMORRHAGE', 'TEMPEST'], prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'fire_imp', lore: 'Sun-scoured desert dervishes and dune-raiders who overwhelm targets with rapid flurries, ricochet strikes, and deep arterial lacerations.', bonus: '+5% Attack Haste, +8% Sub-Tick Flurry Conversion, +8% Potency & +10% Stack Application to all [HEMORRHAGE] & [TEMPEST] Doctrine Relic Stones • +8% Pure & Aberrant Combo Potency; +2 starting Bleed/Blitz/Ricochet stacks', tag: 'hemorrhage_tempest', sigConds: ['bleed', 'blitz', 'ricochet'], comboLineage: 'aberrant', _comboLineageApplied: true },
  { id: 'highelf', name: 'High Elf', style: 'Magic • [PYRE] & [TEMPEST]', doctrines: ['PYRE', 'TEMPEST'], prefStyle: 'magic', recBiome: 'frosthold', recPet: 'fire_imp', lore: 'Golden-eyed spire scholars whose mastery of pure energy fuels chaining tempest arcs and searing pyre cataclysms.', bonus: '+5% Siphoning Speed, +8% Max Prayer, +6% Max Hit, +8% Potency & +10% Stack Application to all [PYRE] & [TEMPEST] Doctrine Relic Stones • +8% Heterosis & Sovereign Combo Potency; +2 starting Volatility/Prism/Overcharge stacks', tag: 'pyre_tempest', sigConds: ['volatility', 'prism', 'overcharge'], comboLineage: 'heterosis', _comboLineageApplied: true },
  { id: 'woodelf', name: 'Wood Elf', style: 'Archery • [BLIGHT] & [PRECISION_PACK]', doctrines: ['BLIGHT', 'PRECISION_PACK'], prefStyle: 'ranged', recBiome: 'seerwood', recPet: 'moss_imp', lore: 'Silent canopy hunters who carve deadly bows in Seerwood, strike weak points, and spread virulent blight.', bonus: '+5% Woodcutting/Fletching, +5% Crit Chance, +8% Potency & +10% Stack Application to all [BLIGHT] & [PRECISION_PACK] Doctrine Relic Stones • +8% Pure & Aberrant Combo Potency; +2 starting Venom/Expose/Umbral stacks', tag: 'blight_precision', sigConds: ['venom', 'expose', 'umbral'], comboLineage: 'aberrant', _comboLineageApplied: true },
  { id: 'darkelf', name: 'Dark Elf', style: 'Magic/Hybrid • [PYRE] & [PARASITIC]', doctrines: ['PYRE', 'PARASITIC'], prefStyle: 'magic', recBiome: 'frosthold', recPet: 'fire_imp', lore: 'Ash-born spellblades who weave explosive pyre detonations with parasitic vitality and defense drain.', bonus: '+5% Life Steal, +3% All-Style Damage, +8% Potency & +10% Stack Application to all [PYRE] & [PARASITIC] Doctrine Relic Stones • +8% Hybrid, Heterosis & Heterobeltiosis Potency; +2 starting Blightfire/Cauterize/Leech stacks', tag: 'pyre_parasitic', sigConds: ['blightfire', 'cauterize', 'leech'], comboLineage: 'heterobeltiosis', _comboLineageApplied: true },
  { id: 'snowelf', name: 'Snow Elf', style: 'Archery • [SHATTER] & [BLIGHT]', doctrines: ['SHATTER', 'BLIGHT'], prefStyle: 'ranged', recBiome: 'seerwood', recPet: 'frost_imp', lore: 'Glacial survivors whose high-velocity strikes calcify, corrode, and shatter hardened enemy carapaces.', bonus: '+5% Homesteading Speed, +8% Minimum Hit Floor, +8% Potency & +10% Stack Application to all [SHATTER] & [BLIGHT] Doctrine Relic Stones • +8% Pure & Sovereign Combo Potency; +2 starting Stasis/Runebind/Corrosion stacks', tag: 'shatter_blight', sigConds: ['stasis', 'runebind', 'corrosion'], comboLineage: 'sovereign', _comboLineageApplied: true },
  { id: 'orc', name: 'Orc', style: 'Melee • [KINETIC] & [MARTYR]', doctrines: ['KINETIC', 'MARTYR'], prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'fire_imp', lore: 'Iron-clad mountain vanguard who thrive on low-HP Martyr overdrive while unleashing concussive Kinetic slams.', bonus: '+5% Mining Speed, +8% Armor & Fortification, +8% Potency & +10% Stack Application to all [KINETIC] & [MARTYR] Doctrine Relic Stones • +8% Pure & Sovereign Combo Potency; +2 starting Vengeance/Scar/Stagger stacks', tag: 'kinetic_martyr', sigConds: ['vengeance', 'scar', 'stagger'], comboLineage: 'sovereign', _comboLineageApplied: true },
  { id: 'saurian', name: 'Saurian', style: 'Archery/Alchemist • [BLIGHT] & [CURSE_FATE]', doctrines: ['BLIGHT', 'CURSE_FATE'], prefStyle: 'ranged', recBiome: 'mariners_port', recPet: 'moss_imp', lore: 'Cold-blooded marsh alchemists whose metabolism stretches Druid Belt elixirs and hexes enemies with blight and misfortune.', bonus: '+5% Fishing & Herblore, +12% Druid Belt Elixir Duration, +8% Potency & +10% Stack Application to all [BLIGHT] & [CURSE_FATE] Doctrine Relic Stones • +8% Hybrid, Heterosis & Heterobeltiosis Potency; +2 starting Discord/Putrefy/Stigmata stacks', tag: 'blight_curse', sigConds: ['discord', 'putrefy', 'stigmata'], comboLineage: 'heterobeltiosis', _comboLineageApplied: true },
  { id: 'malkin', name: 'Kha’lin', style: 'Archery/Cutthroat • [HEMORRHAGE] & [CURSE_FATE]', doctrines: ['HEMORRHAGE', 'CURSE_FATE'], prefStyle: 'ranged', recBiome: 'riftway', recPet: 'fire_imp', lore: 'Agile Kha’lin feline cutthroats from the Riftway cisterns who bend fortune and inflict deep arterial hemorrhage.', bonus: '+5% Thieving & Relic Drop Rate, +12% Crit Damage, +8% Potency & +10% Stack Application to all [HEMORRHAGE] & [CURSE_FATE] Doctrine Relic Stones • +8% Aberrant & Heterobeltiosis Potency; +2 starting Umbral/Karma/Cauterize stacks', tag: 'hemorrhage_curse', sigConds: ['umbral', 'karma', 'cauterize'], comboLineage: 'aberrant', _comboLineageApplied: true },
  { id: 'beastren', name: 'Leonari', origin: "Dragon's Dogma / Elden Ring", style: 'Melee/Pack • [PRECISION_PACK] & [KINETIC]', doctrines: ['PRECISION_PACK', 'KINETIC'], sigConds: ['alpha_mark', 'war_cadence'], comboLineage: 'sovereign', prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'fire_imp', fallbackRace: 'malkin', lore: 'Golden-maned Leonari pride-warriors of the Windscour mesas who hunt colossal quarry in synchronized cadence, roaring to rally companions and maul staggered foes.', bonus: '+6% Companion Pet Synergy, +5% Slayer XP, +8% Potency & +10% Stack Application to all [PRECISION_PACK] & [KINETIC] Doctrine Relic Stones', stats: { petSynergy: 6, slayerXp: 5 } },
  { id: 'tarnished', name: 'Jotun', origin: "Elden Ring / OSRS / Dragon's Dogma", style: 'Vanguard • [MARTYR] & [BASTION]', doctrines: ['MARTYR', 'BASTION'], sigConds: ['crucible', 'resolve'], comboLineage: 'heterosis', prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'frost_imp', fallbackRace: 'nord', lore: 'Towering, frost-veined Jotun of the high Whitecrag peaks descended from First-Age mountain colossi; their dense giant-marrow hardens under punishment and shrugs off mortal steel.', bonus: '+6% Execute Potency, +5% Defense Penetration, +8% Potency & +10% Stack Application to all [MARTYR] & [BASTION] Doctrine Relic Stones', stats: { execPotency: 6, defPen: 5 } },
  { id: 'drakekin', name: 'Drakari', origin: "OSRS / Elden Ring / Dragon's Dogma", style: 'Magic/Pyre • [PYRE] & [SHATTER]', doctrines: ['PYRE', 'SHATTER'], sigConds: ['dragonforge', 'solar_corona'], comboLineage: 'sovereign', prefStyle: 'magic', recBiome: 'frosthold', recPet: 'fire_imp', fallbackRace: 'saurian', lore: 'Horned, dragon-blooded scions of the First-Age furnaces whose scaled brows and ribs still glow with embers from Akaros’s ruptured breastbone.', bonus: '+5% Base Max Hit, +6% Crafting Salvage Dust Yield, +8% Potency & +10% Stack Application to all [PYRE] & [SHATTER] Doctrine Relic Stones', stats: { maxHitPct: 5, salvageDust: 6 } },
  { id: 'dwarven', name: 'Dwarf', origin: 'OSRS / Elden Ring', style: 'Artificer/Tank • [BASTION] & [SHATTER]', doctrines: ['BASTION', 'SHATTER'], sigConds: ['sentry_turret', 'sabot_breach'], comboLineage: 'heterobeltiosis', prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'frost_imp', fallbackRace: 'nord', lore: 'Broad-shouldered Imcando runesmiths and subterranean engineers who calibrate clockwork sentries and hammer stone-plate on Zendar’s deep anvils.', bonus: '+8% Home Spawner Haste, +6% Material Rationing, +8% Potency & +10% Stack Application to all [BASTION] & [SHATTER] Doctrine Relic Stones', stats: { spawnerHaste: 8, matRation: 6 } },
  { id: 'omenborn', name: 'Omen', origin: 'Elden Ring / OSRS', style: 'Bruiser • [MARTYR] & [CURSE_FATE]', doctrines: ['MARTYR', 'CURSE_FATE'], sigConds: ['vengeance', 'berserk'], comboLineage: 'aberrant', prefStyle: 'melee', recBiome: 'whitecrag', recPet: 'fire_imp', fallbackRace: 'orc', lore: 'Tangled-horn Crucible colossi whom basilica prelates once chained in cisterns; every blow to their thick hides rebounds as cursed spite.', bonus: '+7% Vitality (Max HP), +10% CC Tenacity, +8% Potency & +10% Stack Application to all [MARTYR] & [CURSE_FATE] Doctrine Relic Stones', stats: { vitality: 7, tenacity: 10 } }
];

// 5. THE 7 ASCENDED GODS (Doctrine Blessings, Chimeric Bridges & Tri-Cultural Names)
const GODS = [
  {
    id: 'guthirk',
    name: 'Guthrik',
    names: { human: 'Guthrik', elf: 'Cael-Mora', orc: 'Got-Thul' },
    doctrines: ['BLIGHT', 'PARASITIC'],
    title: 'First Age Sanctuary Steward ([BLIGHT] & [PARASITIC])',
    desc: 'Known as Guthrik to Humans, Cael-Mora to Elves, and Got-Thul to Orcs & Beastfolk. The mortal steward who slew a trespassing war-god and established the Edicts of Sanctuary.',
    blessing: '+8% Food & Elixir Potency, +5% Gathering & Homestead Yield, +10% [BLIGHT] & [PARASITIC] Doctrine Potency & 25-Stack Burst Damage (+12% VIGIL/STIGMATA/VENOM/PUTREFY Affinity & Unlocks 92% Chimeric God-Bridge (Edict of Living Equilibrium) in 3P+1H / 1P+3H parties)',
    prayers: ['Verdant Renewal (35)', 'Blight of Equilibrium (65)', 'Harmonic Convergence (92)'],
    affinities: ['vigil', 'stigmata', 'venom', 'putrefy'],
    _comboAffinityApplied: true
  },
  {
    id: 'banjos',
    name: 'Gorrak',
    names: { human: 'Gorrak', elf: 'Vael-Krag', orc: 'Ban-Grosh' },
    doctrines: ['KINETIC', 'HEMORRHAGE'],
    title: 'High Warlord of the Meat-Grinder ([KINETIC] & [HEMORRHAGE])',
    desc: 'Known as Gorrak to Humans, Vael-Krag to Elves, and Ban-Grosh to Orcs & Beastfolk. Ruthless deity of frontline conquest, crushing poise and tearing open arterial wounds.',
    blessing: '+8% Defense Penetration, +10% [KINETIC] & [HEMORRHAGE] Doctrine Potency & 25-Stack Burst Damage (+12% SCAR/RESOLVE/BLEED/STAGGER Affinity & Unlocks 92% Chimeric God-Bridge (Chord of the Meat-Grinder) in 3P+1H / 1P+3H parties)',
    prayers: ["Warlord's Might (35)", 'Sundering Roar (65)', 'Colossus Crusher (92)'],
    affinities: ['scar', 'resolve', 'bleed', 'stagger'],
    _comboAffinityApplied: true
  },
  {
    id: 'xar',
    name: 'Nil',
    names: { human: 'Nil', elf: 'Xar-Vael', orc: 'Vok-Zul' },
    doctrines: ['RUIN_EXEC', 'CURSE_FATE'],
    title: 'Dream-Born Primordial of Shadow & Dread ([RUIN_EXEC] & [CURSE_FATE])',
    desc: 'Known as Nil to Humans, Xar-Vael to Elves, and Vok-Zul to Orcs & Beastfolk. Transcendent primordial of fate and dread who hexes probability and executes the terrified.',
    blessing: '+3% Life Steal, +10% [RUIN_EXEC] & [CURSE_FATE] Doctrine Potency & 25-Stack Burst Damage (+12% DISCORD/UMBRAL/CULL/SILENCE Affinity & Unlocks 92% Chimeric God-Bridge (Harmonic of Empty Fate) in 3P+1H / 1P+3H parties)',
    prayers: ['Shadow Veil (35)', 'Curse of Empty Fate (65)', 'Wrath of the Sovereign (92)'],
    affinities: ['discord', 'umbral', 'cull', 'silence'],
    _comboAffinityApplied: true
  },
  {
    id: 'vespera',
    name: 'Cyrene',
    names: { human: 'Cyrene', elf: 'Sera-Lyn', orc: 'Vesp-Kora' },
    doctrines: ['SHATTER', 'TEMPEST'],
    title: 'Dream-Born Primordial of Crystal Resonance ([SHATTER] & [TEMPEST])',
    desc: 'Known as Cyrene to Humans, Sera-Lyn to Elves, and Vesp-Kora to Orcs & Beastfolk. Primordial of crystalline refraction whose followers calcify foes and refract prismatic tempest barrages.',
    blessing: '+10% Crafting Breakdown Dust Yield, +10% [SHATTER] & [TEMPEST] Doctrine Potency & 25-Stack Burst Damage (+12% STASIS/LODESTONE/RUNEBIND/PRISM Affinity & Unlocks 92% Chimeric God-Bridge (Spire of Refracted Glass) in 3P+1H / 1P+3H parties)',
    prayers: ['Crystal Ward (35)', 'Prismatic Shatter (65)', 'Aurora of Eternity (92)'],
    affinities: ['stasis', 'lodestone', 'runebind', 'prism'],
    _comboAffinityApplied: true
  },
  {
    id: 'soladorn',
    name: 'Saradorn',
    names: { human: 'Saradorn', elf: 'Sol-Aethel', orc: 'Thul-Sar' },
    doctrines: ['BASTION', 'KINETIC'],
    title: 'Lawful Bastion & Retaliation ([BASTION] & [KINETIC])',
    desc: 'Known as Saradorn to Humans, Sol-Aethel to Elves, and Thul-Sar to Orcs & Beastfolk. Gilded archon of unyielding bastions, turning enemy strikes back upon attackers as concussive kinetic thorns.',
    blessing: '+8% Armor Rating & Thorns Retaliation, +10% [BASTION] & [KINETIC] Doctrine Potency & 25-Stack Burst Damage (+12% JUDGEMENT/EQUILIBRIUM/WARDEN/REFLECT Affinity & Unlocks 92% Chimeric God-Bridge (Sanctuary of the White Boot) in 3P+1H / 1P+3H parties)',
    prayers: ['Sanctuary of Light (35)', 'Divine Retribution (65)', 'Judgement of the Gilded (92)'],
    affinities: ['judgement', 'equilibrium', 'warden', 'reflect'],
    _comboAffinityApplied: true
  },
  {
    id: 'malzorak',
    name: 'Malzorak',
    names: { human: 'Malzorak', elf: 'Mal-Pyre', orc: 'Zul-Marak' },
    doctrines: ['PYRE', 'MARTYR'],
    title: 'Anarchic Ruin & Martyr Overdrive ([PYRE] & [MARTYR])',
    desc: 'Known as Malzorak to Humans, Mal-Pyre to Elves, and Zul-Marak to Orcs & Beastfolk. Lord of ambition through blood-trial, fueling sacrificial martyr overdrive and cataclysmic pyre detonations.',
    blessing: '+6% Critical Hit Damage, +10% [PYRE] & [MARTYR] Doctrine Potency & 25-Stack Burst Damage (+12% CAUTERIZE/VENGEANCE/BLIGHTFIRE/VOLATILITY Affinity & Unlocks 92% Chimeric God-Bridge (Crucible of Stolen Blood) in 3P+1H / 1P+3H parties)',
    prayers: ['Pact of Blood (35)', 'Flames of Ruin (65)', 'Cataclysmic Detonation (92)'],
    affinities: ['cauterize', 'vengeance', 'blightfire', 'volatility'],
    _comboAffinityApplied: true
  },
  {
    id: 'avidon',
    name: 'Avelon',
    names: { human: 'Avelon', elf: 'Ael-Myr', orc: 'Kra-Don' },
    doctrines: ['PRECISION_PACK', 'TEMPEST'],
    title: 'Skyward Precision & Pack Command ([PRECISION_PACK] & [TEMPEST])',
    desc: 'Known as Avelon to Humans, Ael-Myr to Elves, and Kra-Don to Orcs & Beastfolk. High-perch sovereign of kinetic momentum whose gales accelerate weapon tempo, pack volleys, and chain projectiles.',
    blessing: '+5% Attack Haste & +6% Accuracy Rating, +10% [PRECISION_PACK] & [TEMPEST] Doctrine Potency & 25-Stack Burst Damage (+12% BLITZ/RESOLVE/RICOCHET/EXPOSE Affinity & Unlocks 92% Chimeric God-Bridge (Tailwind of the High Eyrie) in 3P+1H / 1P+3H parties)',
    prayers: ['Tailwind of the Eyrie (35)', "Stormcaller's Eye (65)", 'Avatar of the Gale (92)'],
    affinities: ['blitz', 'resolve', 'ricochet', 'expose'],
    _comboAffinityApplied: true
  }
];

// 6. THE 9 DAWN ARCHITECT WAYSHRINES & 12 ABYSSAL COVENANTS
const WAYSHRINES_DATA = [
  {
    id: 'akatosh',
    name: 'Akaros (Dragon-God of Time & Crucible Wyrm)',
    names: { human: 'Akaros', elf: 'Aethel-on', orc: 'Drak-Mal' },
    domain: 'Time, Continuity & Spawner Haste ([PRECISION_PACK] & [RUIN_EXEC])',
    buff: '+10% Home Spawner Haste, +8% Gathering Speed, -8% Monster Respawn Delay & +8% [PRECISION_PACK] / [RUIN_EXEC] Doctrine Potency'
  },
  {
    id: 'arkay',
    name: 'Arkan (Warden of Burials & Rites)',
    names: { human: 'Arkan', elf: 'Mora-Vael', orc: 'Mor-Zul' },
    domain: 'Life/Death Cycle & Execution ([RUIN_EXEC] & [HEMORRHAGE])',
    buff: '+10% Slayer & Contract XP, +12% Execute Potency (<50% HP), +10% Auto-Bone Prayer XP & +8% [RUIN_EXEC] / [HEMORRHAGE] Doctrine Potency'
  },
  {
    id: 'dibella',
    name: 'Sybella (Muse of Grace & Super-Crits)',
    names: { human: 'Sybella', elf: 'Syra-Bane', orc: 'Shura-Kor' },
    domain: 'Crit Mastery & Precision ([PRECISION_PACK] & [TEMPEST])',
    buff: '+10% Critical Hit Chance, +12% Critical Hit Damage & +8% [PRECISION_PACK] / [TEMPEST] Doctrine Potency'
  },
  {
    id: 'julianos',
    name: 'Jorath (Arbiter of Logic & Alchemy)',
    names: { human: 'Jorath', elf: 'Thras-Lyn', orc: 'Zul-Gath' },
    domain: 'Condition Mastery & Alchemy ([BLIGHT] & [CURSE_FATE])',
    buff: '+12% Condition Application Rate, +10% Herblore Yield, absorbs 15% of Magic hits as Prayer & +8% [BLIGHT] / [CURSE_FATE] Doctrine Potency'
  },
  {
    id: 'kynareth',
    name: 'Kynara (Sovereign of Wind & Velocity)',
    names: { human: 'Kynara', elf: 'Gale-Myr', orc: 'Roar-Thul' },
    domain: 'Velocity, Ricochet & Evasion ([TEMPEST] & [PRECISION_PACK])',
    buff: '+8% Attack Haste, +12% Evasion Rating & +8% [TEMPEST] / [PRECISION_PACK] Doctrine Potency'
  },
  {
    id: 'mara',
    name: 'Amara (Mother of Sanctuary & Hearth)',
    names: { human: 'Amara', elf: 'Al-Mora', orc: 'Matra-Gorg' },
    domain: 'Vitality, Healing & Homestead ([PARASITIC] & [BASTION])',
    buff: '+15% Prayer Efficiency, +12% Food/Elixir Healing, +15% Home Greenhouse Yield & +8% [PARASITIC] / [BASTION] Doctrine Potency'
  },
  {
    id: 'stendarr',
    name: 'Stennar (Paladin of Righteous Might)',
    names: { human: 'Stennar', elf: 'Stuhn-Ael', orc: 'Brak-Thul' },
    domain: 'Bastion, Fortification & Poise ([BASTION] & [KINETIC])',
    buff: '+12% Total Armor Rating, +8% Fortification Soak & +8% [BASTION] / [KINETIC] Doctrine Potency'
  },
  {
    id: 'zenithar',
    name: 'Zendar (Forgemaster of Anvils & Vaults)',
    names: { human: 'Zendar', elf: 'Xen-Vahl', orc: 'Zun-Krag' },
    domain: 'Anvil, Salvage & Vaults ([SHATTER] & [PYRE])',
    buff: '+10% Material Forging Rationing, +12% Breakdown Dust Yield, +15% Thieving Vault Gold & +8% [SHATTER] / [PYRE] Doctrine Potency'
  },
  {
    id: 'talos',
    name: 'Talus (Ascended Hero-God of Conquest)',
    names: { human: 'Talus', elf: 'Tal-Vael', orc: 'Wulf-Gar' },
    domain: 'All-Style Conquest & Overdrive ([MARTYR] & [KINETIC])',
    buff: '+6% All-Style Damage, +6% Defense Penetration, +8% Account-Wide XP across all 21 skills & +8% [MARTYR] / [KINETIC] Doctrine Potency'
  }
];

const ABYSSAL_COVENANTS_DATA = [
  {
    id: 'azura',
    trialDesc: 'Trial of Twilight: Slay 10 Superior Monsters or 1 Dungeon Contract Floor',
    name: 'Azira (Twilight & Blind Glare)',
    roleTitle: 'Twilight & Blind Glare',
    names: { human: 'Azira', elf: 'Ael-Noctis', orc: 'Zul-Nyx' },
    domain: 'Twilight Crit & Blind Glare ([PRECISION_PACK] & [RUIN_EXEC])',
    buff: '+15% Critical Hit Chance & +15% Accuracy vs Superiors, Bosses, and Bounty Targets; +10% [PRECISION_PACK] & [RUIN_EXEC] Doctrine Potency'
  },
  {
    id: 'boethiah',
    trialDesc: 'Trial of Unseen Plots: Apply 25+ Bleed, Blind, Umbral, or Scar stacks in combat',
    name: 'Baelor (Plots & Unseen Strikes)',
    roleTitle: 'Plots & Unseen Strikes',
    names: { human: 'Baelor', elf: 'Xar-Thorn', orc: 'Skar-Zul' },
    domain: 'Assassination, Bleed & Unseen Strikes ([HEMORRHAGE] & [RUIN_EXEC])',
    buff: '+12% [HEMORRHAGE] & [RUIN_EXEC] Doctrine Potency; attacks against Blinded, Feared, or Bleeding targets ignore 20% Armor'
  },
  {
    id: 'clavicus',
    trialDesc: 'Trial of the Gilded Pact: Hold at least 25,000 Liquid Gold in your coffer',
    name: 'Clavius (Bargains & High-Cast)',
    roleTitle: 'Bargains & High-Cast',
    names: { human: 'Clavius', elf: 'Miser-Vael', orc: 'Zun-Vile' },
    domain: 'Pact of Plunder & High-Cast ([CURSE_FATE] & [PRECISION_PACK])',
    buff: '+15% Monster & Bounty Gold Steal, +10% High-Cast +2 Stone Spawn Chance & +10% [CURSE_FATE] / [PRECISION_PACK] Doctrine Potency'
  },
  {
    id: 'hircine',
    trialDesc: 'Trial of the Great Hunt: Reach Level +15 on any Companion Pet Stone',
    name: 'Harkon (The Great Hunt & Pack)',
    roleTitle: 'The Great Hunt & Pack',
    names: { human: 'Harkon', elf: 'Taur-Vael', orc: 'Fang-Grosh' },
    domain: 'Beastmastery Pack & Pursuit ([PRECISION_PACK] & [HEMORRHAGE])',
    buff: '+35% Companion Pet Attack Speed & Condition Stacks, 1.15x Baby Pet drop rate & +10% [PRECISION_PACK] / [HEMORRHAGE] Doctrine Potency'
  },
  {
    id: 'malacath',
    trialDesc: 'Trial of the Spurned: Survive <65% HP, reach Defense 40+, or build 15+ Vengeance/Stigmata stacks',
    name: 'Malgor (The Spurned & Thorns)',
    roleTitle: 'The Spurned & Thorns',
    names: { human: 'Malgor', elf: 'Mal-Dorn', orc: 'Maul-Och' },
    domain: 'Vengeance, Thorns & Martyr ([BASTION] & [MARTYR])',
    buff: '+18% Thorns Retaliation Damage & +14% [BASTION] & [MARTYR] Doctrine Potency when solo or below 60% HP'
  },
  {
    id: 'dagon',
    trialDesc: 'Trial of Cataclysm: Trigger a 25-stack Burn, Blast, Cauterize, or Volatility burst in combat',
    name: 'Morgon (Cataclysm & Ruin)',
    roleTitle: 'Cataclysm & Ruin',
    names: { human: 'Morgon', elf: 'Ignis-Vael', orc: 'Dag-Marak' },
    domain: 'Cataclysm Pyre & Kinetic ([PYRE] & [KINETIC])',
    buff: 'Every 5th attack unleashes a 1.55x Cataclysm wave applying +6 Burn and +6 Blast stacks; +10% [PYRE] & [KINETIC] Doctrine Potency'
  },
  {
    id: 'meridia',
    trialDesc: 'Trial of Radiance: Fire 3 Special Attacks or apply 25+ Judgement/Overcharge/Blitz stacks',
    name: 'Meriel (Infinite Radiance & Overcharge)',
    roleTitle: 'Infinite Radiance & Overcharge',
    names: { human: 'Meriel', elf: 'Cael-Lux', orc: 'Lux-Krag' },
    domain: 'Searing Glare & Overcharge ([PYRE] & [PRECISION_PACK])',
    buff: '+12% [PYRE] & [PRECISION_PACK] Burst Detonation Damage; 15% chance on kill to restore +10% Special Energy'
  },
  {
    id: 'molag_bal',
    trialDesc: 'Trial of Domination: Defeat any Boss in the Boss Sanctum or Dungeon Contract',
    name: 'Molarok (Domination & Chains)',
    roleTitle: 'Domination & Chains',
    names: { human: 'Molarok', elf: 'Mal-Dominus', orc: 'Mola-Grosh' },
    domain: 'Tyrant Crush & Parasitic Siphon ([KINETIC] & [PARASITIC])',
    buff: '+15% Defense Penetration vs Bosses, siphons 10% of target Stagger into your Minimum Hit Floor & +10% [KINETIC] / [PARASITIC] Doctrine Potency'
  },
  {
    id: 'nocturnal',
    trialDesc: 'Trial of the Night Cistern: Join the Thieves Guild or reach Thieving Lvl 50+',
    name: 'Noctura (Night & Thieving Monopoly)',
    roleTitle: 'Night & Thieving Monopoly',
    names: { human: 'Noctura', elf: 'Noct-Lyn', orc: 'Nyx-Thul' },
    domain: 'Thieving Monopoly & Stealth ([CURSE_FATE] & [RUIN_EXEC])',
    buff: '+12% Thieving Rogue Double-Plunder, +10% Evasion, +1.0s Dark Brethren Ambush Isolation & +10% [CURSE_FATE] / [RUIN_EXEC] Doctrine Potency'
  },
  {
    id: 'peryite',
    trialDesc: 'Trial of Pestilence: Apply 25+ Venom, Corrosion, Blightfire, or Stigmata stacks in combat',
    name: 'Peryton (Pestilence & Contagion)',
    roleTitle: 'Pestilence & Contagion',
    names: { human: 'Peryton', elf: 'Mora-Pox', orc: 'Rot-Gorg' },
    domain: 'Blight, Miasma & Shatter ([BLIGHT] & [SHATTER])',
    buff: '+15% [BLIGHT] & [SHATTER] Doctrine Potency; reduces incoming DoT damage by 30% and reflects 25% back onto attackers'
  },
  {
    id: 'sanguine',
    trialDesc: 'Trial of Blood-Revelry: Build a Crimson Ward barrier or 15+ Vigil/Equilibrium stacks',
    name: 'Mohgar (Blood-Revelry & Crimson Ward)',
    roleTitle: 'Blood-Revelry & Crimson Ward',
    names: { human: 'Mohgar', elf: 'Sang-Vael', orc: 'Thul-Sang' },
    domain: 'Crimson Ward Overheal & Martyr ([PARASITIC] & [MARTYR])',
    buff: '+4% Base Life Steal, raises Crimson Ward overheal barrier cap from 25% to 35% Max HP & +10% [PARASITIC] / [MARTYR] Doctrine Potency'
  },
  {
    id: 'vaermina',
    trialDesc: 'Trial of Nightmares: Apply Frenzy, Torpor, Fear, Stasis, or Discord stacks in combat',
    name: 'Vermina (Nightmares & Chaos-Flame)',
    roleTitle: 'Nightmares & Chaos-Flame',
    names: { human: 'Vermina', elf: 'Chaos-Vael', orc: 'Mad-Gorg' },
    domain: 'Frenzy Madness, Torpor & Mind Leech ([CURSE_FATE] & [MARTYR])',
    buff: 'Hits against targets with 20+ Frenzy, Torpor, or Fear stacks drain 8% enemy Attack, restore +4 Prayer & grant +12% [CURSE_FATE] / [MARTYR] Potency'
  }
];

// Determine cultural language group ('human', 'elf', or 'orc') from Race ID
function getRaceCultureGroup(raceId) {
  if (typeof applyRaceLanguagesCatalog === 'function') applyRaceLanguagesCatalog();
  const norm = typeof normalizeRaceId === 'function' ? normalizeRaceId(raceId) : (raceId || 'nord');
  const langMap = {
    nord: 'skaldic', corsair: 'calderic', highelf: 'aelish', woodelf: 'sylvani',
    darkelf: 'velari', snowelf: 'aelish', orc: 'kragish', saurian: 'sauric',
    malkin: 'khalish', beastren: 'khalish', drakekin: 'drakish', kynari: 'avelic',
    omenborn: 'kragish', redcap: 'skrit', satyr: 'feyric', pix: 'feyric',
    puck: 'feyric', boggart: 'mirek', dryad: 'sylvani', naiad: 'thalassic',
    oread: 'lithic', dwarven: 'imcandic', gnome: 'imcandic', gremlin: 'skrit',
    leprechaun: 'feyric', tarnished: 'jotunic', firbolg: 'sylvani', cherufe: 'cindric'
  };
  return langMap[norm] || 'calderic';
}

// Format any Deity, Wayshrine, or Abyssal Covenant name based on the player's selected Race
function getLocalizedDeityName(entityObj, raceId, includeRoleSuffix = false) {
  applyPantheon18LanguageNames();
  applyCovenants18LanguageNames();
  if (!entityObj) return '';
  const rId = raceId || (typeof state !== 'undefined' && state.identity ? state.identity.race : 'nord');
  const langKey = getRaceCultureGroup(rId);
  if (!entityObj.names) return entityObj.name || '';
  const commonName = entityObj.names.calderic || entityObj.names.human || entityObj.name || '';
  const nativeName = entityObj.names[langKey] || commonName;
  let baseDisplay = nativeName && nativeName !== commonName ? `${nativeName} (${commonName})` : commonName;
  if (includeRoleSuffix && entityObj.roleTitle) {
    return `${baseDisplay} — ${entityObj.roleTitle}`;
  }
  return baseDisplay;
}

// 7. THE FULL 7-TIER WEAPON STONE CATALOG (21 Stones — Option A: Gathered Strictly from the 3 Home Nodes, Leveled via Untradable Weapon Dust & Cap-Promoted!)
// Weapon Stones NEVER drop from monsters and Weapon Dust is UNTRADABLE on the Grand Exchange.
// Reaching a Weapon Stone's Tier Cap (+15 / +30 / +50 / +70 / +85 / +92) unlocks the next Tier at your Home Node and promotes your equipped Weapon Stone while keeping its level!
const WEAPON_STONE_CATALOG = {
  melee: [
    { tier: 1, name: 'Bronze Stone', cap: 15, maxIP: 2411, maxGold: 2411, visualWeapon: 'Bronze Sword', spawner: 'Home Mining / Smithing Anvil (2.0s Gather & Breakdown)' },
    { tier: 2, name: 'Iron Stone', cap: 30, maxIP: 13363, maxGold: 13363, visualWeapon: 'Iron Sword', spawner: 'Unlocks at +15 Bronze Cap (3.0s Gather & Breakdown)' },
    { tier: 3, name: 'Steel Stone', cap: 50, maxIP: 101333, maxGold: 101333, visualWeapon: 'Steel Sword', spawner: 'Unlocks at +30 Iron Cap (4.5s Gather & Breakdown)' },
    { tier: 4, name: 'Mithril Stone', cap: 70, maxIP: 737627, maxGold: 737627, visualWeapon: 'Mithril Sword', spawner: 'Unlocks at +50 Steel Cap (6.5s Gather & Breakdown)' },
    { tier: 5, name: 'Adamant Stone', cap: 85, maxIP: 3258594, maxGold: 3258594, visualWeapon: 'Adamant Sword', spawner: 'Unlocks at +70 Mithril Cap (9.0s Gather & Breakdown)' },
    { tier: 6, name: 'Rune Stone', cap: 92, maxIP: 6517253, maxGold: 6517253, visualWeapon: 'Rune Sword', spawner: 'Unlocks at +85 Adamant Cap (12.0s Gather & Breakdown)' },
    { tier: 7, name: 'Dragon Stone', cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431, visualWeapon: 'Dragon Greatsword', spawner: 'Unlocks at +92 Rune Cap (+99+ Uncapped IP, 16.0s Gather & Breakdown)' }
  ],
  ranged: [
    { tier: 1, name: 'Wood Stone', cap: 15, maxIP: 2411, maxGold: 2411, visualWeapon: 'Shortbow', spawner: 'Home Woodcutting / Fletching Stump (2.0s Gather & Breakdown)' },
    { tier: 2, name: 'Oak Stone', cap: 30, maxIP: 13363, maxGold: 13363, visualWeapon: 'Oak Longbow', spawner: 'Unlocks at +15 Wood Cap (3.0s Gather & Breakdown)' },
    { tier: 3, name: 'Willow Stone', cap: 50, maxIP: 101333, maxGold: 101333, visualWeapon: 'Willow Composite Bow', spawner: 'Unlocks at +30 Oak Cap (4.5s Gather & Breakdown)' },
    { tier: 4, name: 'Maple Stone', cap: 70, maxIP: 737627, maxGold: 737627, visualWeapon: 'Maple Recurve Bow', spawner: 'Unlocks at +50 Willow Cap (6.5s Gather & Breakdown)' },
    { tier: 5, name: 'Yew Stone', cap: 85, maxIP: 3258594, maxGold: 3258594, visualWeapon: 'Yew Warbow', spawner: 'Unlocks at +70 Maple Cap (9.0s Gather & Breakdown)' },
    { tier: 6, name: 'Magic Stone', cap: 92, maxIP: 6517253, maxGold: 6517253, visualWeapon: 'Magic Greatbow', spawner: 'Unlocks at +85 Yew Cap (12.0s Gather & Breakdown)' },
    { tier: 7, name: 'Elder Stone', cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431, visualWeapon: 'Elder Sovereign Bow', spawner: 'Unlocks at +92 Magic Cap (+99+ Uncapped IP, 16.0s Gather & Breakdown)' }
  ],
  magic: [
    { tier: 1, name: 'Air Stone', cap: 15, maxIP: 2411, maxGold: 2411, visualWeapon: 'Staff of Air', spawner: 'Home Siphoning / Runecrafting Obelisk (2.0s Gather & Breakdown)' },
    { tier: 2, name: 'Water Stone', cap: 30, maxIP: 13363, maxGold: 13363, visualWeapon: 'Staff of Water', spawner: 'Unlocks at +15 Air Cap (3.0s Gather & Breakdown)' },
    { tier: 3, name: 'Earth Stone', cap: 50, maxIP: 101333, maxGold: 101333, visualWeapon: 'Staff of Earth', spawner: 'Unlocks at +30 Water Cap (4.5s Gather & Breakdown)' },
    { tier: 4, name: 'Fire Stone', cap: 70, maxIP: 737627, maxGold: 737627, visualWeapon: 'Staff of Fire', spawner: 'Unlocks at +50 Earth Cap (6.5s Gather & Breakdown)' },
    { tier: 5, name: 'Chaos Stone', cap: 85, maxIP: 3258594, maxGold: 3258594, visualWeapon: 'Chaos Battlestaff', spawner: 'Unlocks at +70 Fire Cap (9.0s Gather & Breakdown)' },
    { tier: 6, name: 'Blood Stone', cap: 92, maxIP: 6517253, maxGold: 6517253, visualWeapon: 'Sanguine Blood Staff', spawner: 'Unlocks at +85 Chaos Cap (12.0s Gather & Breakdown)' },
    { tier: 7, name: 'Soul Stone', cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431, visualWeapon: 'Astral Soul Staff', spawner: 'Unlocks at +92 Blood Cap (+99+ Uncapped IP, 16.0s Gather & Breakdown)' }
  ]
};

// 8. THE FULL 7-TIER ARMOR STONE CATALOG (21 Drop-Only Armor Stones)
// Restored Exact Progression: Wizard -> Ancient -> Chaos -> Mystic -> Cosmic -> Void -> Infinity!
// Smart Style-Matched Drops guarantee Armor Stone drops match your currently equipped Weapon Stone style.
const ARMOR_STONE_CATALOG = {
  melee: [
    { tier: 1, name: 'Bronze Armor Stone', cap: 15, maxIP: 2411, maxGold: 2411 },
    { tier: 2, name: 'Iron Armor Stone', cap: 30, maxIP: 13363, maxGold: 13363 },
    { tier: 3, name: 'Steel Armor Stone', cap: 50, maxIP: 101333, maxGold: 101333 },
    { tier: 4, name: 'Mithril Armor Stone', cap: 70, maxIP: 737627, maxGold: 737627 },
    { tier: 5, name: 'Adamant Armor Stone', cap: 85, maxIP: 3258594, maxGold: 3258594 },
    { tier: 6, name: 'Rune Armor Stone', cap: 92, maxIP: 6517253, maxGold: 6517253 },
    { tier: 7, name: 'Dragon Armor Stone', cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431 }
  ],
  ranged: [
    { tier: 1, name: 'Leather Armor Stone', cap: 15, maxIP: 2411, maxGold: 2411 },
    { tier: 2, name: 'Studded Leather Armor Stone', cap: 30, maxIP: 13363, maxGold: 13363 },
    { tier: 3, name: "Green D'hide Armor Stone", cap: 50, maxIP: 101333, maxGold: 101333 },
    { tier: 4, name: "Blue D'hide Armor Stone", cap: 70, maxIP: 737627, maxGold: 737627 },
    { tier: 5, name: "Red D'hide Armor Stone", cap: 85, maxIP: 3258594, maxGold: 3258594 },
    { tier: 6, name: "Black D'hide Armor Stone", cap: 92, maxIP: 6517253, maxGold: 6517253 },
    { tier: 7, name: "Blessed D'hide Armor Stone", cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431 }
  ],
  magic: [
    { tier: 1, name: 'Wizard Robe Stone', cap: 15, maxIP: 2411, maxGold: 2411 },
    { tier: 2, name: 'Ancient Robe Stone', cap: 30, maxIP: 13363, maxGold: 13363, note: 'Keeps novice mages suspiciously calm while Hill Giants try to cave their skulls in.' },
    { tier: 3, name: 'Chaos Robe Stone', cap: 50, maxIP: 101333, maxGold: 101333 },
    { tier: 4, name: 'Mystic Robe Stone', cap: 70, maxIP: 737627, maxGold: 737627 },
    { tier: 5, name: 'Cosmic Robe Stone', cap: 85, maxIP: 3258594, maxGold: 3258594 },
    { tier: 6, name: 'Void Robe Stone', cap: 92, maxIP: 6517253, maxGold: 6517253 },
    { tier: 7, name: 'Infinity Robe Stone', cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431 }
  ]
};

// 9. THE FULL 7-TIER OFF-HAND STONE CATALOG (21 Guild-Unlocked World Drops)
const OFFHAND_STONE_CATALOG = {
  melee: [
    { tier: 1, name: 'Bronze Defender', cap: 15, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' },
    { tier: 2, name: 'Iron Defender', cap: 30, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' },
    { tier: 3, name: 'Steel Defender', cap: 50, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' },
    { tier: 4, name: 'Mithril Defender', cap: 70, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' },
    { tier: 5, name: 'Adamant Defender', cap: 85, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' },
    { tier: 6, name: 'Rune Defender', cap: 92, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' },
    { tier: 7, name: 'Dragon Defender', cap: 99, uncapped: true, guild: "Fighter's Guild", stats: 'Melee Accuracy, Min Hit Floor, Fortification & Thorns' }
  ],
  ranged: [
    { tier: 1, name: 'Wood Sight-Guard', cap: 15, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' },
    { tier: 2, name: 'Oak Sight-Guard', cap: 30, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' },
    { tier: 3, name: 'Willow Sight-Guard', cap: 50, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' },
    { tier: 4, name: 'Maple Sight-Guard', cap: 70, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' },
    { tier: 5, name: 'Yew Sight-Guard', cap: 85, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' },
    { tier: 6, name: 'Magic Sight-Guard', cap: 92, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' },
    { tier: 7, name: 'Elder Sight-Guard', cap: 99, uncapped: true, guild: "Archer's Guild", stats: 'Archery Haste, Crit Chance & Sub-Tick Flurry Rate' }
  ],
  magic: [
    { tier: 1, name: 'Tome of Air', cap: 15, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' },
    { tier: 2, name: 'Tome of Water', cap: 30, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' },
    { tier: 3, name: 'Tome of Earth', cap: 50, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' },
    { tier: 4, name: 'Tome of Fire', cap: 70, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' },
    { tier: 5, name: 'Tome of Chaos', cap: 85, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' },
    { tier: 6, name: 'Tome of Blood', cap: 92, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' },
    { tier: 7, name: 'Tome of Soul', cap: 99, uncapped: true, guild: "Mage's Guild", stats: 'Magic Max Hit, Condition Application & Detonation Multiplier' }
  ]
};

// 10. HERBLORE, THIEVING SECONDARIES & 7-TIER OSRS CONSISTENCY CULINARY CATALOG
const HERB_CATALOG = [
  { tier: 1, name: 'Guano Leaf', note: 'Tier 1 Clean Herb' },
  { tier: 2, name: 'Marrow-Dill', note: 'Tier 2 Clean Herb' },
  { tier: 3, name: 'Ransom Weed', note: 'Tier 3 Clean Herb' },
  { tier: 4, name: 'Irate Leaf', note: 'Tier 4 Clean Herb' },
  { tier: 5, name: 'Lantern-Thyme', note: 'Tier 5 Clean Herb' },
  { tier: 6, name: 'Stout-Root', note: 'Tier 6 Clean Herb' },
  { tier: 7, name: 'Wrath-Stalk', note: 'Endgame Tier 7 Overload Clean Herb' }
];

const THIEVING_SECONDARIES_CATALOG = [
  { id: 'birdNests', name: 'Crushed Bird Nests', source: 'Thieving & Riftway Fence Monopoly' },
  { id: 'wyrmScaleDust', name: 'Wyrm Scale Dust', source: 'Thieving & Riftway Fence Monopoly' },
  { id: 'nightshadeSpores', name: 'Nightshade Spores', source: 'Thieving & Riftway Fence Monopoly' },
  { id: 'bloodWine', name: 'Blood-Wine Distillate', source: 'Thieving & Riftway Fence Monopoly' },
  { id: 'abyssalRoe', name: 'Abyssal Roe', source: 'Thieving & Riftway Fence Monopoly' },
  { id: 'alchemicalSolvent', name: 'Smuggled Alchemical Solvent', source: 'Required for Crafting Dust Transmutation' },
  { id: 'highCastFlux', name: 'High-Cast Spawner Flux', source: 'Boosts direct +2 Stone spawns at Home Spawner' },
  { id: 'doubleJumpFlux', name: 'Critical-Yield Gather Flux', source: 'Boosts 2x Critical Stone & Fish gather procs' }
];

const FISH_CATALOG = [
  { tier: 1, name: 'Shrimp', rawName: 'Raw Shrimp', cookedName: 'Shrimp', burntName: 'Burnt Shrimp', heal: 50, baseCatchPct: 78, catchPerLvlPct: 0.45, baseSuccessPct: 75, perLvlPct: 0.45, effect: 'Tier 1 Fish (50 HP • High low-level catch & cook consistency)' },
  { tier: 2, name: 'Trout', rawName: 'Raw Trout', cookedName: 'Trout', burntName: 'Burnt Trout', heal: 120, baseCatchPct: 62, catchPerLvlPct: 0.50, baseSuccessPct: 64, perLvlPct: 0.48, effect: 'Tier 2 Fish (120 HP • Moderate-high catch & cook consistency)' },
  { tier: 3, name: 'Lobster', rawName: 'Raw Lobster', cookedName: 'Lobster', burntName: 'Burnt Lobster', heal: 220, baseCatchPct: 46, catchPerLvlPct: 0.55, baseSuccessPct: 52, perLvlPct: 0.52, effect: 'Tier 3 Fish (220 HP • Mid-tier catch & cook consistency)' },
  { tier: 4, name: 'Swordfish', rawName: 'Raw Swordfish', cookedName: 'Swordfish', burntName: 'Burnt Swordfish', heal: 350, baseCatchPct: 32, catchPerLvlPct: 0.62, baseSuccessPct: 40, perLvlPct: 0.58, effect: 'Tier 4 Fish (350 HP • Requires solid Fishing & Cooking levels for consistency)' },
  { tier: 5, name: 'Choke-Squid', rawName: 'Raw Choke-Squid', cookedName: 'Choke-Squid', burntName: 'Burnt Choke-Squid', heal: 500, baseCatchPct: 20, catchPerLvlPct: 0.70, baseSuccessPct: 28, perLvlPct: 0.65, effect: 'Tier 5 Fish (500 HP + Fast Eat Tick • High-tier catch & cook scaling)' },
  { tier: 6, name: 'Shark', rawName: 'Raw Shark', cookedName: 'Shark', burntName: 'Burnt Shark', heal: 700, baseCatchPct: 12, catchPerLvlPct: 0.78, baseSuccessPct: 18, perLvlPct: 0.74, effect: 'Tier 6 Fish (700 HP • Veteran Fishing & Cooking consistency curve)' },
  { tier: 7, name: 'Orca', rawName: 'Raw Orca', cookedName: 'Orca', burntName: 'Burnt Orca', heal: 1000, baseCatchPct: 6, catchPerLvlPct: 0.85, baseSuccessPct: 10, perLvlPct: 0.82, effect: 'Tier 7 Fish (1,000 HP + 15% Max HP Overheal Barrier • Master consistency curve)' }
];
const FISH_BINARY_MERGE_CATALOG = FISH_CATALOG;

function getFishingCatchChancePct(tier, fishingLevel, bonusPct = 0) {
  const fObj = FISH_CATALOG[Math.max(0, Math.min(6, (tier || 1) - 1))];
  const lvl = fishingLevel || 1;
  const raceFishBonus = (typeof state !== 'undefined' && state.identity?.race === 'fremennik') ? 6 : 0;
  const estBuff = (typeof getOwnedEstateSkillBuff === 'function') ? getOwnedEstateSkillBuff('mariners_port', 'fishing').catchBonusPct : 0;
  const rawChance = fObj.baseCatchPct + (lvl * fObj.catchPerLvlPct) + (bonusPct || 0) + raceFishBonus + estBuff;
  const maxCap = tier >= 7 ? 78 : tier === 6 ? 86 : 95;
  return Math.min(maxCap, Math.max(4, +rawChance.toFixed(1)));
}

function getCookingSuccessChancePct(tier, cookingLevel, bonusPct = 0) {
  const fObj = FISH_CATALOG[Math.max(0, Math.min(6, (tier || 1) - 1))];
  const lvl = cookingLevel || 1;
  const raceCookBonus = (typeof state !== 'undefined' && state.identity?.race === 'fremennik') ? 6 : 0;
  const rawChance = fObj.baseSuccessPct + (lvl * fObj.perLvlPct) + (bonusPct || 0) + raceCookBonus;
  // Orca (T7) is strictly capped at 91.5% so Orca ALWAYS remains burnable even at 99 Cooking + Fish Spice!
  const tierCeiling = (tier >= 7) ? 91.5 : (tier === 6) ? 96.5 : 99.0;
  return Math.min(tierCeiling, Math.max(8, +rawChance.toFixed(1)));
}

// 11. THE 7 DEDICATED RUNESCAPE-ESQUE MONSTER ZONES (Divided by Recommended Combat Level — Never by Equipment Tier!)
// Monster Level dictates the QUANTITY of stones dropped per kill (higher-level monsters drop more stones per kill).
// The TIER of each dropped stone (Armor, Off-Hand, Relic, Special) depends 100% on how far YOU have upgraded your own stone of that type (starting at Tier 1)!
const MONSTER_ZONES = [
  {
    tier: 1,
    recCombatLvl: 'Combat Lvl 3–18',
    levelRange: 'Combat Lvl 3–18',
    dropQtyDesc: '1x Stone Drop Qty',
    name: 'Mirewood Swamp & Frontier Crags (Rec. Lvl 3–18)',
    hp: 180,
    atk: 14,
    babyPet: 'Bog-Hopper Tadpole',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      // 3 Weak to Melee
      { id: 'z1_m1', name: 'Goblin Scout (Lvl 4)', level: 4, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z1_m2', name: 'Bog-Hopper (Lvl 9)', level: 9, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z1_m3', name: 'Crypt Rat (Lvl 14)', level: 14, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      // 3 Weak to Archery
      { id: 'z1_r1', name: 'Bog Slime (Lvl 6)', level: 6, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z1_r2', name: 'Giant Swamp Leech (Lvl 11)', level: 11, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z1_r3', name: 'Cave Crawler (Lvl 16)', level: 16, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      // 3 Weak to Magic
      { id: 'z1_g1', name: 'Goblin Shield-Brute (Lvl 7)', level: 7, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z1_g2', name: 'Feral Rat-Brute (Lvl 12)', level: 12, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z1_g3', name: 'Mugger Cutthroat (Lvl 18)', level: 18, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  },
  {
    tier: 2,
    recCombatLvl: 'Combat Lvl 20–38',
    levelRange: 'Combat Lvl 20–38',
    dropQtyDesc: '1x–2x Stone Drop Qty',
    name: 'Crag Coast & Whispering Barrens (Rec. Lvl 20–38)',
    hp: 420,
    atk: 28,
    babyPet: 'Stone-Shelled Crabling',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      { id: 'z2_m1', name: 'Skeleton Bowman (Lvl 22)', level: 22, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z2_m2', name: 'Stone-Shelled Clacker (Lvl 29)', level: 29, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z2_m3', name: 'Highwayman Raider (Lvl 35)', level: 35, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      { id: 'z2_r1', name: 'Swamp Crawler (Lvl 24)', level: 24, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z2_r2', name: 'Banshee Shrieker (Lvl 31)', level: 31, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z2_r3', name: 'Coast Cockatrice (Lvl 37)', level: 37, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      { id: 'z2_g1', name: 'Hill Giant (Lvl 28)', level: 28, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z2_g2', name: 'Animated Iron Guard (Lvl 33)', level: 33, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z2_g3', name: 'Hobgoblin Spearman (Lvl 38)', level: 38, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  },
  {
    tier: 3,
    recCombatLvl: 'Combat Lvl 40–58',
    levelRange: 'Combat Lvl 40–58',
    dropQtyDesc: '2x–3x Stone Drop Qty',
    name: 'Sunken Catacombs & Fossil Shore (Rec. Lvl 40–58)',
    hp: 950,
    atk: 55,
    babyPet: 'Briar-Troll Sprout',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      { id: 'z3_m1', name: 'Sand Crab (Lvl 42)', level: 42, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z3_m2', name: 'Pyre Cultist (Lvl 49)', level: 49, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z3_m3', name: 'Catacomb Shade (Lvl 56)', level: 56, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      { id: 'z3_r1', name: 'Cockatrice Gazeling (Lvl 44)', level: 44, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z3_r2', name: 'Pyrefiend (Lvl 51)', level: 51, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z3_r3', name: 'Crawling Hand (Lvl 57)', level: 57, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      { id: 'z3_g1', name: 'Briar-Troll (Lvl 46)', level: 46, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z3_g2', name: 'Crypt-Wight Brawler (Lvl 53)', level: 53, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z3_g3', name: 'Ice Warrior (Lvl 58)', level: 58, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  },
  {
    tier: 4,
    recCombatLvl: 'Combat Lvl 60–78',
    levelRange: 'Combat Lvl 60–78',
    dropQtyDesc: '3x–4x Stone Drop Qty',
    name: 'Sulfur Caldera & Slayer Tower (Rec. Lvl 60–78)',
    hp: 2200,
    atk: 110,
    babyPet: 'Gorge-Veld Pup',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      { id: 'z4_m1', name: 'Gorge-Veld (Lvl 62)', level: 62, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z4_m2', name: 'Infernal Mage (Lvl 69)', level: 69, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z4_m3', name: 'Pelagic Spiner (Lvl 76)', level: 76, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      { id: 'z4_r1', name: 'Mycelial Spore-Stalker (Lvl 64)', level: 64, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z4_r2', name: 'Warped Jelly (Lvl 71)', level: 71, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z4_r3', name: 'Cave Horror (Lvl 77)', level: 77, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      { id: 'z4_g1', name: 'Sulphur Lizard (Lvl 66)', level: 66, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z4_g2', name: 'Armored Horned Behemoth (Lvl 73)', level: 73, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z4_g3', name: 'Fire Giant Brute (Lvl 78)', level: 78, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  },
  {
    tier: 5,
    recCombatLvl: 'Combat Lvl 80–95',
    levelRange: 'Combat Lvl 80–95',
    dropQtyDesc: '4x–5x Stone Drop Qty',
    name: 'Stronghold Cavern & Blighted Canopy (Rec. Lvl 80–95)',
    hp: 5400,
    atk: 210,
    babyPet: 'Stone-Sentinel Gargling',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      { id: 'z5_m1', name: 'Shadow Wyrm (Lvl 82)', level: 82, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z5_m2', name: 'Dust Devil (Lvl 88)', level: 88, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z5_m3', name: 'Skeletal Wyvern (Lvl 94)', level: 94, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      { id: 'z5_r1', name: 'Spined Horned Behemoth (Lvl 84)', level: 84, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z5_r2', name: 'Aberrant Spectre (Lvl 90)', level: 90, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z5_r3', name: 'Rot-Crowned Myconid (Lvl 95)', level: 95, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      { id: 'z5_g1', name: 'Stone-Sentinel (Lvl 86)', level: 86, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z5_g2', name: 'Steel Dragon (Lvl 91)', level: 91, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z5_g3', name: 'Brutal Black Dragon (Lvl 95)', level: 95, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  },
  {
    tier: 6,
    recCombatLvl: 'Combat Lvl 96–112',
    levelRange: 'Combat Lvl 96–112',
    dropQtyDesc: '5x–6x Stone Drop Qty',
    name: 'Crimson Sanctum & Abyssal Trench (Rec. Lvl 96–112)',
    hp: 12500,
    atk: 380,
    babyPet: 'Void-Stalker Larva',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      { id: 'z6_m1', name: 'Void-Stalker (Lvl 98)', level: 98, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z6_m2', name: 'Void-Spun Hellspawn (Lvl 104)', level: 104, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z6_m3', name: 'Dark Beast Marksman (Lvl 110)', level: 110, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      { id: 'z6_r1', name: 'Cave Kraken (Lvl 100)', level: 100, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z6_r2', name: 'Greater Abyssal Fiend (Lvl 106)', level: 106, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z6_r3', name: 'Nuclear Smoke Devil (Lvl 111)', level: 111, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      { id: 'z6_g1', name: 'Dark Beast Juggernaut (Lvl 102)', level: 102, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z6_g2', name: 'Mithril Dragon (Lvl 108)', level: 108, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z6_g3', name: 'Obsidian Gargoyle (Lvl 112)', level: 112, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  },
  {
    tier: 7,
    recCombatLvl: 'Combat Lvl 115–138+',
    levelRange: 'Combat Lvl 115–138+',
    dropQtyDesc: '6x–8x Stone Drop Qty',
    name: 'Obsidian Void & Brimstone Vaults (Rec. Lvl 115–138+)',
    hp: 28000,
    atk: 690,
    babyPet: 'Caustic-Vat Hatchling',
    superiorRates: { 1: '1/50', 2: '1/45', 3: '1/40', 4: '1/35' },
    monsters: [
      { id: 'z7_m1', name: 'Caustic-Vat Leviathan (Lvl 118)', level: 118, weakness: 'melee', color: '#f87171', gx: 8.0, gy: 1.0 },
      { id: 'z7_m2', name: 'Demonic Gorilla (Lvl 126)', level: 126, weakness: 'melee', color: '#f87171', gx: 8.6, gy: 1.5 },
      { id: 'z7_m3', name: 'Ignis-Kin Blade-Dancer (Lvl 134)', level: 134, weakness: 'melee', color: '#f87171', gx: 7.5, gy: 1.3 },
      { id: 'z7_r1', name: 'Infernal Dread-Hound (Lvl 120)', level: 120, weakness: 'ranged', color: '#4ade80', gx: 9.0, gy: 2.8 },
      { id: 'z7_r2', name: 'Brimstone Drake (Lvl 128)', level: 128, weakness: 'ranged', color: '#4ade80', gx: 8.3, gy: 3.2 },
      { id: 'z7_r3', name: 'Ignis-Kin Sorcerer (Lvl 136)', level: 136, weakness: 'ranged', color: '#4ade80', gx: 9.4, gy: 3.4 },
      { id: 'z7_g1', name: 'Ignis-Kin Brute (Lvl 122)', level: 122, weakness: 'magic', color: '#60a5fa', gx: 7.4, gy: 4.3 },
      { id: 'z7_g2', name: 'Brutal Dragon Sovereign (Lvl 130)', level: 130, weakness: 'magic', color: '#60a5fa', gx: 8.2, gy: 4.7 },
      { id: 'z7_g3', name: 'Rune Dragon Dreadnought (Lvl 138)', level: 138, weakness: 'magic', color: '#60a5fa', gx: 6.9, gy: 4.6 }
    ]
  }
];

// Helper: Stone Tiers (1..7) are intrinsic to the stone and tracked persistently per slot in `state.unlockedStoneTiers`
// (NEVER derived from character level, skill level, monster level, or boss floor level).
// Promoting a stone at its Tier Cap (+15, +30, +50, +70, +85, +92) advances its intrinsic Tier and unlocks the next Tier!
function getCapPromotedTier(currentTier = 1, upgradeLevel = 1) {
  let t = Math.max(1, Math.min(7, currentTier || 1));
  const lvl = upgradeLevel || 1;
  while (t < 7 && lvl >= TIER_INFUSION_CAPS[t - 1].maxLevel) {
    t++;
  }
  return t;
}

function getUnlockedStoneTier(slotKind = 'weapon', currentTier = null, upgradeLevel = 1) {
  const savedTier = (typeof state !== 'undefined' && state.unlockedStoneTiers && state.unlockedStoneTiers[slotKind])
    ? state.unlockedStoneTiers[slotKind]
    : 1;
  // Progression-Skip Protection: NEVER advance unlockedStoneTiers merely from holding or equipping a traded stone!
  // Slot tiers advance strictly when you promote a stone at its Tier Cap (+15/+30/+50/+70/+85/+92) in infuseOrPromoteBagStone.
  if (currentTier !== null && currentTier <= savedTier) {
    const capPromoted = getCapPromotedTier(currentTier, upgradeLevel);
    if (capPromoted <= savedTier) return savedTier;
  }
  return Math.max(1, Math.min(7, savedTier));
}

function getPlayerMaxUnlockedStoneTier() {
  if (typeof state === 'undefined' || !state.unlockedStoneTiers) return 1;
  return Math.max(
    1,
    state.unlockedStoneTiers.weapon || 1,
    state.unlockedStoneTiers.armor || 1,
    state.unlockedStoneTiers.offhand || 1,
    state.unlockedStoneTiers.relic || 1,
    state.unlockedStoneTiers.spec || 1
  );
}

// Backward-compatible wrapper that respects intrinsic stone tier & persistent slot tier unlocks

// Helper: Monster Level dictates how many stones drop on kill (higher-level monsters drop a higher quantity of stones, while the stone's Tier is strictly based on your upgrade progress!)

// 12. CONSOLIDATED 4-TAB CLAN FORT STRUCTURES & ROSTER CONFIGURATION
// Paying Gold in place of Supplies for Clan Fort structure upgrades costs a 4.0x Gold Premium!
const CLAN_FORT_STRUCTURES = [
  {
    id: 'great_hall',
    name: 'The Great Hall (Citadel Core)',
    level: 99,
    buff: 'Grows max roster from 10 (Lvl 10) to 99 members (Lvl 99), reduces PvE death liquid gold loss from 10% to 5%, and scales all Clan Fort buffs by +25% per level past Lvl 99.',
    supplyCostDesc: '500 Mixed T1-T7 Melee Stones & 500 Mixed Archery Stones',
    supplyBaseVal: 15000,
    goldSubstituteCost: 60000 // 4x Gold Premium if paying Gold instead of Supplies!
  },
  {
    id: 'war_horn',
    name: 'War Horn & Muster Grounds',
    level: 44,
    buff: 'Unlocks 24h-Active Auto-Call & Auto-Attend for Clan Boss, lowers Clan Boss cooldown, grants bonus personal Clan Boss loot rolls, and +8.8% Clan Offense.',
    supplyCostDesc: '350 Mixed Melee Stones & 250 Cooked Fish',
    supplyBaseVal: 7000,
    goldSubstituteCost: 28000
  },
  {
    id: 'grand_foundry',
    name: 'Grand Foundry',
    level: 41,
    buff: 'Grants passive Critical 2x Gather & Salvage Chance, +8.2% faster Home Spawner ticks, and raw material preservation.',
    supplyCostDesc: '400 Mixed Melee Stones & 400 Mixed Archery Stones',
    supplyBaseVal: 6500,
    goldSubstituteCost: 26000
  },
  {
    id: 'alchemical_conservatory',
    name: 'Alchemical Conservatory',
    level: 39,
    buff: 'Grants combat Food & Elixir Rationing Efficiency (+7.8% chance not to consume) and extra Cooking & Herblore yield.',
    supplyCostDesc: '350 Mixed Magic Stones & 250 Cooked Fish',
    supplyBaseVal: 6000,
    goldSubstituteCost: 24000
  },
  {
    id: 'watchtower_beacon',
    name: 'Watchtower & Astral Beacon',
    level: 45,
    buff: 'Extends the 24-hour offline idle cap up to 36 hours and boosts Superior monster spawn rates for all clanmates.',
    supplyCostDesc: '400 Mixed Archery Stones & 400 Mixed Magic Stones',
    supplyBaseVal: 7500,
    goldSubstituteCost: 30000
  },
  {
    id: 'the_reliquary',
    name: 'The Reliquary',
    level: 46,
    buff: 'Boosts Armor, Off-Hand, Special, and Relic Dust salvage breakdown yield by up to +50% (+23% current).',
    supplyCostDesc: '450 Mixed Melee, Archery & Magic Stones',
    supplyBaseVal: 8000,
    goldSubstituteCost: 32000
  }
];

const CLAN_BOSS_ANATOMY = [
  { id: 'iron_carapace', name: 'Iron Carapace (Frontline Section)', hp: 1000000, desc: 'High armor soak; weak to Defense Penetration, Corrosion, and Stagger.' },
  { id: 'brood_heart', name: 'Brood Heart (Core Vitality Section)', hp: 1000000, desc: 'High HP regeneration; weak to Critical Tempo, Venom Heal-Cut, and Bleed Rupture.' },
  { id: 'storm_wings', name: 'Storm Wings (Aerial Section)', hp: 1000000, desc: 'High evasion; weak to Accuracy, Minimum Hit Floor, Blind, Brittle, and Ricochet.' }
];

// 13. THE 5 GUILD-CAPITAL HOME ESTATES (Skilling, Gathering & Spawner Focus)
// Endgame Homesteading unlocks Outposts in the other 4 Estates so players eventually harvest all 5!
const BIOMES = [
  { id: 'whitecrag', name: 'Whitecrag Estate', focus: "Melee, Mining & Smithing (Fighter's / Champions' Guild Capital)", nativeBonus: '+10% Home Mining Speed, +10% Smithing Anvil Weapon Stone Spawner Haste, +8% Raw Melee Stone Preservation & 150% Noted Tier 1–4 Melee Stone Outpost Yield', sky: '#1b1111', ground: '#1c1616', accent: '#f97316' },
  { id: 'seerwood', name: 'Seerwood Estate', focus: 'Archery, Woodcutting & Fletching (Ranging Guild Capital)', nativeBonus: '+10% Home Woodcutting Speed, +10% Fletching Stump Weapon Stone Spawner Haste, +8% Raw Archery Stone Preservation & 150% Noted Tier 1–4 Archery Stone Outpost Yield', sky: '#12111a', ground: '#191724', accent: '#4ade80' },
  { id: 'frosthold', name: 'Frosthold Estate', focus: "Magic, Siphoning & Runecrafting (Mage's / Wizards' Guild Capital)", nativeBonus: '+10% Home Siphoning Rift Speed, +10% Runecrafting Obelisk Weapon Stone Spawner Haste, +8% Raw Magic Stone Preservation & 150% Noted Tier 1–4 Magic Stone Outpost Yield', sky: '#0f1917', ground: '#13201c', accent: '#38bdf8' },
  { id: 'mariners_port', name: "Mariner's Port Estate", focus: 'Fishing, Cooking & Herblore (Fishing Guild Capital)', nativeBonus: '+12% Home Fishing Catch Rate, +10% Cooking Success Consistency, +10% Home Herb Greenhouse & Snare Trap Pet XP & 150% Raw Fish/Herb Outpost Yield', sky: '#0e1722', ground: '#152230', accent: '#2dd4bf' },
  { id: 'riftway', name: 'Riftway Estate', focus: "Thieving, Agility & Crafting Salvage (Thieves' Guild Capital)", nativeBonus: '+12% Thieving Rogue Double-Plunder & Secondary Catalyst Yield, +10% Crafting Bag Breakdown Dust Bonus, -8% Agility Respawn Delay & 150% Smuggled Supply Outpost Yield', sky: '#1a1121', ground: '#21162b', accent: '#c084fc' }
];

// 14. STYLE TIERS, OFF-HAND NAMES & RESTORED ARMOR STONE NAMES (Lookup Arrays)
const STYLE_TIERS = {
  melee: ['Bronze', 'Iron', 'Steel', 'Mithril', 'Adamant', 'Rune', 'Dragon'],
  ranged: ['Wood', 'Oak', 'Willow', 'Maple', 'Yew', 'Magic', 'Elder'],
  magic: ['Air', 'Water', 'Earth', 'Fire', 'Chaos', 'Blood', 'Soul']
};

const WEAPON_TIER_NAMES = {
  melee: ['Bronze Stone', 'Iron Stone', 'Steel Stone', 'Mithril Stone', 'Adamant Stone', 'Rune Stone', 'Dragon Stone'],
  ranged: ['Wood Stone', 'Oak Stone', 'Willow Stone', 'Maple Stone', 'Yew Stone', 'Magic Stone', 'Elder Stone'],
  magic: ['Air Stone', 'Water Stone', 'Earth Stone', 'Fire Stone', 'Chaos Stone', 'Blood Stone', 'Soul Stone']
};

const OFFHAND_NAMES = {
  melee: ['Bronze Defender', 'Iron Defender', 'Steel Defender', 'Mithril Defender', 'Adamant Defender', 'Rune Defender', 'Dragon Defender'],
  ranged: ['Wood Sight-Guard', 'Oak Sight-Guard', 'Willow Sight-Guard', 'Maple Sight-Guard', 'Yew Sight-Guard', 'Magic Sight-Guard', 'Elder Sight-Guard'],
  magic: ['Tome of Air', 'Tome of Water', 'Tome of Earth', 'Tome of Fire', 'Tome of Chaos', 'Tome of Blood', 'Tome of Soul']
};

// Restored Exact Armor Stone Names (Bronze->Dragon, Leather->Blessed D'hide, Wizard->Ancient->Chaos->Mystic->Cosmic->Void->Infinity)
const ARMOR_NAMES = {
  melee: ['Bronze Armor Stone', 'Iron Armor Stone', 'Steel Armor Stone', 'Mithril Armor Stone', 'Adamant Armor Stone', 'Rune Armor Stone', 'Dragon Armor Stone'],
  ranged: ['Leather Armor Stone', 'Studded Leather Armor Stone', "Green D'hide Armor Stone", "Blue D'hide Armor Stone", "Red D'hide Armor Stone", "Black D'hide Armor Stone", "Blessed D'hide Armor Stone"],
  magic: ['Wizard Robe Stone', 'Ancient Robe Stone', 'Chaos Robe Stone', 'Mystic Robe Stone', 'Cosmic Robe Stone', 'Void Robe Stone', 'Infinity Robe Stone']
};

const TIER_CAPS = [15, 30, 50, 70, 85, 92, 999];

// 15. STARTER PET STONES (Non-Evolving T1), WILD EVOLVING PET STONES (Base Tiers 1–6) & NATIVE TIER 7 LEGENDARY PET STONES (Non-Evolving)
// Option 1 Milestone Evolution & Drop-Unlock Architecture:
//   - Starter Imp Pet Stones (3): Non-Evolving Tier 1 (+1 to +15 Cap). Reaching +15 on a Starter Imp or Tier 1 Wild Pet unlocks Tier 2 Wild Pet Drops!
//   - Base Tier 1 Wild Pet: Evolves at +15 (becomes Tier 2, unlocking T2 drops) and +30 (becomes Tier 3, unlocking T3 drops; caps at +50).
//   - Base Tier 2 Wild Pet (Drops unlock at T1 +15): Evolves at +30 (becomes Tier 3) and +50 (becomes Tier 4; caps at +70).
//   - Base Tier 3 Wild Pet (Drops unlock at T2 +30): Evolves at +50 (becomes Tier 4) and +70 (becomes Tier 5; caps at +85).
//   - Base Tier 4 Wild Pet (Drops unlock at T3 +50): Evolves at +70 (becomes Tier 5) and +85 (becomes Tier 6; caps at +92).
//   - Base Tier 5 Wild Pet (Drops unlock at T4 +70): Evolves at +85 (becomes Tier 6) and +92 (becomes Tier 7; Uncapped +99+).
//   - Base Tier 6 Wild Pet (Drops unlock at T5 +85): Evolves at +92 (becomes Tier 7) and +99 (becomes Ascended Tier 7+; Uncapped +99+).
//   - Native Tier 7 Legendary Pet Stones (Drops unlock at T6 +92): Non-Evolving Single-Stage Legendaries that scale Uncapped (+1 to +99+)!

const STARTER_PETS = [
  { id: 'fire_imp', name: 'Fire Imp Pet Stone', baseTier: 1, maxCap: 15, doctrines: ['PYRE', 'MARTYR'], evolves: false, stage: 1, family: 'Starter Imp Pet Stone (Non-Evolving • T1 Cap +15)', desc: 'Attuned to [PYRE] & [MARTYR] Doctrines: Grants +8% [PYRE] & [MARTYR] Doctrine Potency, applies +1 stack to your primary equipped Pyre/Martyr Condition per bite, and boosts Melee Accuracy + Home Smithing Anvil Speed.', statusType: 'burn', color: '#ef4444' },
  { id: 'frost_imp', name: 'Frost Imp Pet Stone', baseTier: 1, maxCap: 15, doctrines: ['SHATTER', 'BASTION'], evolves: false, stage: 1, family: 'Starter Imp Pet Stone (Non-Evolving • T1 Cap +15)', desc: 'Attuned to [SHATTER] & [BASTION] Doctrines: Grants +8% [SHATTER] & [BASTION] Doctrine Potency, applies +1 stack to your primary equipped Shatter/Bastion Condition per bite, and boosts Defense Fortification + Home Fishing Speed.', statusType: 'brittle', color: '#38bdf8' },
  { id: 'moss_imp', name: 'Moss Imp Pet Stone', baseTier: 1, maxCap: 15, doctrines: ['BLIGHT', 'PARASITIC'], evolves: false, stage: 1, family: 'Starter Imp Pet Stone (Non-Evolving • T1 Cap +15)', desc: 'Attuned to [BLIGHT] & [PARASITIC] Doctrines: Grants +8% [BLIGHT] & [PARASITIC] Doctrine Potency, applies +1 stack to your primary equipped Blight/Parasitic Condition per bite, and boosts Home Woodcutting + Herblore Yield.', statusType: 'venom', color: '#22c55e' }
];

const WILD_EVOLVING_PETS = [
  {
    id: 'tortoise',
    baseTier: 1,
    unlockReqText: 'Base Tier 1 Drop (Unlocked from Start)',
    evoThresholds: [15, 30],
    maxCap: 50,
    uncapped: false,
    stages: ['Sea-Tortoise Pet Stone (T1)', 'War-Tortoise Pet Stone (T2)', 'Siege-Tortoise Pet Stone (T3)'],
    doctrines: ['BASTION', 'SHATTER'],
    unlocked: true,
    level: 32,
    evolves: true,
    statusType: 'brittle',
    color: '#38bdf8',
    bonus: 'Base T1 -> Evolves at +15 (T2) & +30 (T3, Cap +50) • [BASTION] & [SHATTER] Doctrine Amplifier (+8%–20% Potency) + Defense Fortification Aura'
  },
  {
    id: 'hespori',
    baseTier: 2,
    unlockReqText: 'Unlocks when any Tier 1 Pet reaches +15',
    evoThresholds: [30, 50],
    maxCap: 70,
    uncapped: false,
    stages: ['Briar-Sprout Pet Stone (T2)', 'Strangle-Vine Pet Stone (T3)', 'Elder Briar-King Pet Stone (T4)'],
    doctrines: ['BLIGHT', 'CURSE_FATE'],
    unlocked: true,
    level: 35,
    evolves: true,
    statusType: 'venom',
    color: '#10b981',
    bonus: 'Base T2 -> Evolves at +30 (T3) & +50 (T4, Cap +70) • [BLIGHT] & [CURSE_FATE] Doctrine Amplifier (+10%–22% Potency) + Woodcutting/Herblore Aura'
  },
  {
    id: 'kurask',
    baseTier: 3,
    unlockReqText: 'Unlocks when any Tier 2 Pet reaches +30',
    evoThresholds: [50, 70],
    maxCap: 85,
    uncapped: false,
    stages: ['Horned Behemoth Calf Pet Stone (T3)', 'Spined Horned Behemoth Pet Stone (T4)', 'Sovereign Horned Behemoth Pet Stone (T5)'],
    doctrines: ['HEMORRHAGE', 'PRECISION_PACK'],
    unlocked: true,
    level: 52,
    evolves: true,
    statusType: 'bleed',
    color: '#f43f5e',
    bonus: 'Base T3 -> Evolves at +50 (T4) & +70 (T5, Cap +85) • [HEMORRHAGE] & [PRECISION_PACK] Doctrine Amplifier (+12%–24% Potency) + Archery/Fletching Aura'
  },
  {
    id: 'kraken',
    baseTier: 4,
    unlockReqText: 'Unlocks when any Tier 3 Pet reaches +50',
    evoThresholds: [70, 85],
    maxCap: 92,
    uncapped: false,
    stages: ['Tide-Squib Pet Stone (T4)', 'Cave Kraken Pet Stone (T5)', 'Abyssal Kraken Pet Stone (T6)'],
    doctrines: ['TEMPEST', 'RUIN_EXEC'],
    unlocked: false,
    level: 1,
    evolves: true,
    statusType: 'ricochet',
    color: '#818cf8',
    bonus: 'Base T4 -> Evolves at +70 (T5) & +85 (T6, Cap +92) • [TEMPEST] & [RUIN_EXEC] Doctrine Amplifier (+14%–26% Potency) + Siphoning/Magic Aura'
  },
  {
    id: 'abyssal',
    baseTier: 5,
    unlockReqText: 'Unlocks when any Tier 4 Pet reaches +70',
    evoThresholds: [85, 92],
    maxCap: 99,
    uncapped: true,
    stages: ['Void-Larva Pet Stone (T5)', 'Void-Stalker Pet Stone (T6)', 'Void-Sire Pet Stone (T7)'],
    doctrines: ['PARASITIC', 'RUIN_EXEC'],
    unlocked: false,
    level: 1,
    evolves: true,
    statusType: 'siphon',
    color: '#c084fc',
    bonus: 'Base T5 -> Evolves at +85 (T6) & +92 (T7, Uncapped +99+) • [PARASITIC] & [RUIN_EXEC] Doctrine Amplifier (+16%–30% Potency) + Thieving Double-Loot Aura'
  },
  {
    id: 'tzhaar',
    baseTier: 6,
    unlockReqText: 'Unlocks when any Tier 5 Pet reaches +85',
    evoThresholds: [92, 99],
    maxCap: 99,
    uncapped: true,
    stages: ['Magma-Whelp Pet Stone (T6)', 'Caldera-Brute Pet Stone (T7)', 'Magma-Emperor Pet Stone (Ascended T7+)'],
    doctrines: ['PYRE', 'KINETIC'],
    unlocked: false,
    level: 1,
    evolves: true,
    statusType: 'burn',
    color: '#f97316',
    bonus: 'Base T6 -> Evolves at +92 (T7) & +99 (Ascended T7+, Uncapped +99+) • [PYRE] & [KINETIC] Doctrine Amplifier (+18%–34% Potency) + Melee/Smithing Aura'
  },
  // NATIVE TIER 7 LEGENDARY PET STONES (Drop as Tier 7 once any Tier 6 Pet reaches +92 — Do NOT Evolve, Uncapped +1 to +99+!)
  {
    id: 'leg_akaros_scion',
    baseTier: 7,
    isLegendary: true,
    unlockReqText: 'Legendary T7 Drop (Unlocks when any Tier 6 Pet reaches +92)',
    evoThresholds: [],
    maxCap: 99,
    uncapped: true,
    stages: ['★ Scion of Akaros Legendary Pet Stone (T7)'],
    doctrines: ['PRECISION_PACK', 'PYRE', 'RUIN_EXEC'],
    unlocked: false,
    level: 1,
    evolves: false,
    statusType: 'dragonforge',
    color: '#fbbf24',
    bonus: '★ NATIVE T7 LEGENDARY (Non-Evolving • Uncapped +1 to +99+): +28% (+0.35%/lvl) [PRECISION_PACK], [PYRE] & [RUIN_EXEC] Doctrine Potency, applies +2 Dragonforge & Burn stacks per bite, and +12% Home Spawner Haste'
  },
  {
    id: 'leg_caustic_hydra',
    baseTier: 7,
    isLegendary: true,
    unlockReqText: 'Legendary T7 Drop (Unlocks when any Tier 6 Pet reaches +92)',
    evoThresholds: [],
    maxCap: 99,
    uncapped: true,
    stages: ['★ Caustic-Vat Hydra Legendary Pet Stone (T7)'],
    doctrines: ['BLIGHT', 'SHATTER', 'TEMPEST'],
    unlocked: false,
    level: 1,
    evolves: false,
    statusType: 'corrosion',
    color: '#4ade80',
    bonus: '★ NATIVE T7 LEGENDARY (Non-Evolving • Uncapped +1 to +99+): +28% (+0.35%/lvl) [BLIGHT], [SHATTER] & [TEMPEST] Doctrine Potency, fires 3-headed twin bites applying +2 Venom & Corrosion stacks, and +15% Herblore/Salvage Yield'
  },
  {
    id: 'leg_brimstone_colossus',
    baseTier: 7,
    isLegendary: true,
    unlockReqText: 'Legendary T7 Drop (Unlocks when any Tier 6 Pet reaches +92)',
    evoThresholds: [],
    maxCap: 99,
    uncapped: true,
    stages: ['★ Brimstone Colossus Legendary Pet Stone (T7)'],
    doctrines: ['BASTION', 'MARTYR', 'KINETIC'],
    unlocked: false,
    level: 1,
    evolves: false,
    statusType: 'stagger',
    color: '#f43f5e',
    bonus: '★ NATIVE T7 LEGENDARY (Non-Evolving • Uncapped +1 to +99+): +28% (+0.35%/lvl) [BASTION], [MARTYR] & [KINETIC] Doctrine Potency, applies +2 Stagger & Reflect stacks per slam, and grants +10% Personal Fortification & Crimson Ward Cap'
  }
];

// Helper: Compute current Evolution Stage (0, 1, or 2), current effective Tier (baseTier + stageIdx), and active Stage Name for any Wild or Legendary Pet Stone!
function getPetEvolutionState(petObj) {
  if (!petObj) return { stageIdx: 0, currentTier: 1, stageName: 'Pet Stone', nextEvoLvl: null, isMaxStage: true };
  if (!petObj.evolves || petObj.isLegendary) {
    return {
      stageIdx: 0,
      currentTier: petObj.baseTier || 7,
      stageName: petObj.stages ? petObj.stages[0] : petObj.name,
      nextEvoLvl: null,
      isMaxStage: true
    };
  }
  const [evo1, evo2] = petObj.evoThresholds || [15, 30];
  const lvl = petObj.level || 1;
  const stageIdx = lvl >= evo2 ? 2 : lvl >= evo1 ? 1 : 0;
  const currentTier = Math.min(7, (petObj.baseTier || 1) + stageIdx);
  const stageName = petObj.stages[stageIdx] || petObj.stages[0];
  const nextEvoLvl = stageIdx === 0 ? evo1 : stageIdx === 1 ? evo2 : null;
  return {
    stageIdx,
    currentTier,
    stageName,
    nextEvoLvl,
    isMaxStage: stageIdx === 2
  };
}

// Helper: Determine the highest Wild Pet Drop Tier (1..7) unlocked by the player's Pet progression:
// - Tier 2 drops unlock once any Tier 1 Pet reaches +15
// - Tier 3 drops unlock once any Tier 2 Pet reaches +30
// - Tier 4 drops unlock once any Tier 3 Pet reaches +50
// - Tier 5 drops unlock once any Tier 4 Pet reaches +70
// - Tier 6 drops unlock once any Tier 5 Pet reaches +85
// - Tier 7 Legendary drops unlock once any Tier 6 Pet reaches +92!
function getMaxUnlockedWildPetDropTier() {
  if (window._suppressLegacyPetRoll) {
    window._suppressLegacyPetRoll = false;
    return 0;
  }
  if (typeof applyRelicParityAndRegionalLootCatalog === 'function' && !window._rsRelicParityInProgress) {
    applyRelicParityAndRegionalLootCatalog();
  }
  let maxTier = 1;
  const starterPetAtCap = (typeof state !== 'undefined') && (
    ((state.loadout?.pet?.baseTier || 1) === 1 && (state.loadout?.pet?.level || 1) >= 15) ||
    Object.values(state.starterPetLevels || {}).some(lvl => (lvl || 1) >= 15)
  );
  const thresholds = [
    { reqTier: 1, reqLvl: 15, unlocksTier: 2 },
    { reqTier: 2, reqLvl: 30, unlocksTier: 3 },
    { reqTier: 3, reqLvl: 50, unlocksTier: 4 },
    { reqTier: 4, reqLvl: 70, unlocksTier: 5 },
    { reqTier: 5, reqLvl: 85, unlocksTier: 6 },
    { reqTier: 6, reqLvl: 92, unlocksTier: 7 }
  ];
  for (const th of thresholds) {
    const wildQualified = WILD_EVOLVING_PETS.some(p => {
      if (!p.unlocked) return false;
      const st = getPetEvolutionState(p);
      return (p.baseTier <= th.reqTier && st.currentTier >= th.reqTier && (p.level || 1) >= th.reqLvl);
    });
    if (wildQualified || (th.reqTier === 1 && starterPetAtCap)) {
      maxTier = th.unlocksTier;
    }
  }
  return maxTier;
}

// 16. COMPLETE 8-SOCKET RELIC STONE BOARD CATALOG & 7-TIER SCALING SYSTEM
//   • Sockets 1–4: Foundation Relic Sockets (Core Stat, 128 Condition, Defensive, Spawner & Economy)
//   • Socket 5:    Dedicated Companion Pet Relic Socket (10 Pet Relic Stones)
//   • Sockets 6–7: Boss Hybrid [2-in-1] Relic Sockets (18 Boss Hybrid Stones)
//   • Socket 8:    Clan Boss Apex Relic Socket (4 Untradable Uncapped Apex Stones)
const RELIC_DOCTRINES = [
  { id: 'HEMORRHAGE', name: 'Hemorrhage & Laceration', icon: '🩸', desc: 'Physical trauma, arterial rupture, tendon severing, barb impalement, and blood sacrifice.' },
  { id: 'BLIGHT', name: 'Blight, Toxin & Contagion', icon: '🐍', desc: 'Metabolic toxins, healing inversion, max-HP rot, choking clouds, and burrowing swarms.' },
  { id: 'PYRE', name: 'Pyre, Detonation & Cataclysm', icon: '🔥', desc: 'Ramping scorch, volatile shrapnel, alchemical primers, and draconic overcharge.' },
  { id: 'SHATTER', name: 'Rime, Calcification & Shatter', icon: '❄️', desc: 'Structural embrittlement, stone encasement, acid armor strip, and min-floor shatters.' },
  { id: 'KINETIC', name: 'Kinetic Impact, Gravity & Poise', icon: '🔨', desc: 'Poise fractures, astral-weight gravity grounding, vital grappling, and concussive slams.' },
  { id: 'TEMPEST', name: 'Tempest, Ricochet & Spatial Rift', icon: '⚡', desc: 'Multi-target chain bounces, hit-splitting micro-barrages, distance scaling, and harmonic echoes.' },
  { id: 'MARTYR', name: 'Blood-Martyr & Berserk Overdrive', icon: '💢', desc: 'Self-HP sacrifice, reckless adrenaline, missing-HP power scaling, and undying last-stands.' },
  { id: 'BASTION', name: 'Unbreakable Bastion & Rebound', icon: '🏰', desc: 'Armor fortification, thorns rebound, party damage interception, and stored-grit slams.' },
  { id: 'PARASITIC', name: 'Parasitic Leech, Siphon & Ward', icon: '🦇', desc: 'Draining enemy HP, Defense, Prayer, Spec Energy, and Attack Power into Crimson Wards.' },
  { id: 'CURSE_FATE', name: 'Hex, Madness, Fortune & Karma', icon: '☯️', desc: 'Probability disadvantage, chaos-flame madness, yin-yang ceiling rolls, and mercenary plunder.' },
  { id: 'RUIN_EXEC', name: 'Suppression, Dread & Execution', icon: '⚰️', desc: 'Destined % Max-HP ruin, instant-cull thresholds, dread execute scaling, and null lockdown.' },
  { id: 'PRECISION_PACK', name: 'Precision, Tempo & Pack Command', icon: '🎯', desc: 'Multi-tier Super-Crits, 4-beat metronome tempo, unseen flank crits, and Pet/Party volleys.' }
];

const RELIC_DOCTRINE_MAP = {
  rel_cleaver: ['HEMORRHAGE', 'RUIN_EXEC'],
  rel_viper: ['BLIGHT', 'PARASITIC'],
  rel_cinder: ['PYRE', 'RUIN_EXEC'],
  rel_rime: ['SHATTER', 'PRECISION_PACK'],
  rel_monolith: ['KINETIC', 'SHATTER'],
  rel_tempest: ['TEMPEST', 'PRECISION_PACK'],
  rel_caustic: ['BLIGHT', 'SHATTER'],
  rel_shrapnel: ['PYRE', 'KINETIC'],
  rel_lethargy: ['RUIN_EXEC', 'PRECISION_PACK'],
  rel_eclipse: ['PRECISION_PACK', 'RUIN_EXEC'],
  rel_dread: ['RUIN_EXEC', 'CURSE_FATE'],
  rel_leech: ['PARASITIC', 'HEMORRHAGE'],
  rel_siphon: ['PARASITIC', 'RUIN_EXEC'],
  rel_decay: ['BLIGHT', 'RUIN_EXEC'],
  rel_asphyx: ['BLIGHT', 'RUIN_EXEC'],
  rel_impale: ['HEMORRHAGE', 'KINETIC'],
  rel_tether: ['TEMPEST', 'PRECISION_PACK'],
  rel_resonance: ['TEMPEST', 'PYRE'],
  rel_berserk: ['MARTYR', 'PRECISION_PACK'],
  rel_sacrifice: ['MARTYR', 'HEMORRHAGE'],
  rel_reflect: ['BASTION', 'KINETIC'],
  rel_frenzy: ['CURSE_FATE', 'MARTYR'],
  rel_curse: ['CURSE_FATE', 'RUIN_EXEC'],
  rel_silence: ['RUIN_EXEC', 'PARASITIC'],
  rel_expose: ['PRECISION_PACK', 'SHATTER'],
  rel_greed: ['CURSE_FATE', 'PRECISION_PACK'],
  rel_prism: ['TEMPEST', 'PRECISION_PACK'],
  rel_sever: ['HEMORRHAGE', 'RUIN_EXEC'],
  rel_inversion: ['CURSE_FATE', 'PARASITIC'],
  rel_cull: ['RUIN_EXEC', 'HEMORRHAGE'],
  rel_scourge: ['KINETIC', 'RUIN_EXEC'],
  rel_warden: ['BASTION', 'KINETIC'],
  rel_drench: ['PYRE', 'SHATTER', 'TEMPEST'],
  rel_grapple: ['KINETIC', 'HEMORRHAGE'],
  rel_brine: ['SHATTER', 'RUIN_EXEC'],
  rel_dragonforge: ['PYRE', 'BASTION'],
  rel_command: ['PRECISION_PACK', 'TEMPEST'],
  rel_ruin: ['RUIN_EXEC', 'PYRE'],
  rel_aeonia: ['BLIGHT', 'PYRE'],
  rel_crucible: ['MARTYR', 'BASTION', 'KINETIC'],
  rel_putrefy: ['BLIGHT', 'CURSE_FATE'],
  rel_infest: ['BLIGHT', 'PRECISION_PACK'],
  rel_rift: ['TEMPEST', 'PRECISION_PACK'],
  rel_brand: ['PRECISION_PACK', 'TEMPEST'],
  rel_petrify: ['SHATTER', 'BASTION'],
  rel_tempo: ['PRECISION_PACK', 'TEMPEST'],
  rel_overcharge: ['PYRE', 'PRECISION_PACK'],
  rel_karma: ['CURSE_FATE', 'PRECISION_PACK'],
  rel_def_stagger_soak: ['BASTION', 'MARTYR'],
  rel_def_grit_store: ['BASTION', 'MARTYR'],
  rel_def_riposte: ['PRECISION_PACK', 'BASTION'],
  rel_def_undying: ['MARTYR', 'BASTION'],
  rel_def_intercept: ['BASTION', 'PRECISION_PACK'],
  rel_def_martyr_link: ['MARTYR', 'PARASITIC', 'HEMORRHAGE'],
  rel_def_over_shield: ['PARASITIC', 'BASTION'],
  rel_def_poise_mirror: ['BASTION', 'KINETIC'],
  rel_pet_stat_link: ['PRECISION_PACK', 'SHATTER'],
  rel_pet_twin_strike: ['PRECISION_PACK', 'HEMORRHAGE', 'TEMPEST'],
  rel_pet_aura_broadcast: ['PRECISION_PACK', 'BASTION'],
  rel_pet_apex_trigger: ['PRECISION_PACK', 'PYRE', 'BLIGHT'],
  rel_pet_symbiosis: ['PARASITIC', 'PRECISION_PACK'],
  rel_pet_tag_team: ['PRECISION_PACK', 'KINETIC'],
  rel_pet_tamer_lure: ['NEUTRAL'],
  boss_titan: ['BASTION', 'KINETIC'],
  boss_exec: ['RUIN_EXEC', 'HEMORRHAGE'],
  boss_nosferatu: ['PARASITIC', 'MARTYR'],
  boss_storm: ['TEMPEST', 'PRECISION_PACK'],
  boss_brood: ['BLIGHT', 'CURSE_FATE'],
  boss_molten: ['PYRE', 'SHATTER'],
  boss_hydra: ['PRECISION_PACK', 'BLIGHT'],
  boss_glacial: ['SHATTER', 'KINETIC'],
  boss_martyr: ['MARTYR', 'HEMORRHAGE'],
  boss_arisen: ['PYRE', 'KINETIC'],
  boss_chaos: ['CURSE_FATE', 'HEMORRHAGE'],
  boss_packlord: ['PRECISION_PACK', 'TEMPEST'],
  rel_umbral: ['PRECISION_PACK', 'PARASITIC'],
  rel_judgement: ['BASTION', 'RUIN_EXEC'],
  rel_stasis: ['SHATTER', 'CURSE_FATE'],
  rel_scar: ['HEMORRHAGE', 'MARTYR'],
  rel_vengeance: ['MARTYR', 'BASTION'],
  rel_blightfire: ['PYRE', 'BLIGHT'],
  rel_lodestone: ['SHATTER', 'TEMPEST'],
  rel_cauterize: ['PYRE', 'HEMORRHAGE'],
  rel_blitz: ['TEMPEST', 'PRECISION_PACK'],
  rel_discord: ['CURSE_FATE', 'SHATTER'],
  rel_equilibrium: ['BASTION', 'MARTYR'],
  rel_resolve: ['KINETIC', 'PRECISION_PACK'],
  rel_volatility: ['PYRE', 'CURSE_FATE'],
  rel_stigmata: ['MARTYR', 'BLIGHT'],
  rel_runebind: ['BASTION', 'SHATTER'],
  rel_vigil: ['BASTION', 'PARASITIC'],
  rel_alpha_mark: ['PRECISION_PACK', 'HEMORRHAGE'],
  rel_stampede: ['KINETIC', 'PRECISION_PACK'],
  rel_pack_howl: ['PRECISION_PACK', 'TEMPEST'],
  rel_carrion_feast: ['PARASITIC', 'PRECISION_PACK'],
  rel_primal_surge: ['MARTYR', 'PRECISION_PACK'],
  rel_jaw_latch: ['HEMORRHAGE', 'RUIN_EXEC'],
  rel_soul_leash: ['PARASITIC', 'BASTION'],
  rel_mutagen_bite: ['BLIGHT', 'PRECISION_PACK'],
  rel_caltrops: ['HEMORRHAGE', 'SHATTER'],
  rel_sabot_breach: ['PRECISION_PACK', 'SHATTER'],
  rel_sentry_turret: ['TEMPEST', 'PRECISION_PACK'],
  rel_hex_cylinder: ['PRECISION_PACK', 'PYRE'],
  rel_boiler_vent: ['PYRE', 'MARTYR'],
  rel_tripwire: ['KINETIC', 'PYRE'],
  rel_polarity_mag: ['TEMPEST', 'BASTION'],
  rel_buzzsaw_salv: ['HEMORRHAGE', 'CURSE_FATE'],
  rel_mire_sink: ['BLIGHT', 'SHATTER'],
  rel_tectonic_fault: ['KINETIC', 'BASTION'],
  rel_orbital_shards: ['SHATTER', 'TEMPEST'],
  rel_ley_spark: ['TEMPEST', 'PYRE'],
  rel_consecrate_ring: ['BASTION', 'PYRE'],
  rel_fog_bank: ['CURSE_FATE', 'BLIGHT'],
  rel_earth_totem: ['BASTION', 'PARASITIC'],
  rel_worldroot: ['BLIGHT', 'BASTION'],
  rel_time_dilate: ['TEMPEST', 'BLIGHT'],
  rel_philo_vein: ['CURSE_FATE', 'SHATTER'],
  rel_phantom_echo: ['TEMPEST', 'PRECISION_PACK'],
  rel_doom_pendulum: ['RUIN_EXEC', 'KINETIC'],
  rel_alch_vapor: ['PYRE', 'BLIGHT'],
  rel_blink_step: ['TEMPEST', 'PRECISION_PACK'],
  rel_temp_rewind: ['PARASITIC', 'MARTYR'],
  rel_causal_loop: ['CURSE_FATE', 'TEMPEST'],
  rel_bell_dirge: ['RUIN_EXEC', 'PARASITIC'],
  rel_shatter_aria: ['SHATTER', 'TEMPEST'],
  rel_choir_chorus: ['BASTION', 'PRECISION_PACK'],
  rel_requiem_knell: ['RUIN_EXEC', 'CURSE_FATE'],
  rel_war_cadence: ['KINETIC', 'MARTYR'],
  rel_siren_lull: ['CURSE_FATE', 'PARASITIC'],
  rel_sanct_litany: ['BASTION', 'PARASITIC'],
  rel_dissonance: ['RUIN_EXEC', 'TEMPEST'],
  rel_shadow_stitch: ['HEMORRHAGE', 'CURSE_FATE'],
  rel_garrote_wire: ['HEMORRHAGE', 'PRECISION_PACK'],
  rel_shadow_twin: ['PRECISION_PACK', 'TEMPEST'],
  rel_mirror_shard: ['SHATTER', 'PRECISION_PACK'],
  rel_smoke_shroud: ['CURSE_FATE', 'PRECISION_PACK'],
  rel_hallucinate: ['CURSE_FATE', 'RUIN_EXEC'],
  rel_phantom_swap: ['BASTION', 'CURSE_FATE'],
  rel_puppet_string: ['CURSE_FATE', 'HEMORRHAGE'],
  rel_solar_corona: ['PYRE', 'MARTYR'],
  rel_gravity_well: ['KINETIC', 'SHATTER'],
  rel_starfall: ['PYRE', 'TEMPEST'],
  rel_supernova: ['PYRE', 'PRECISION_PACK'],
  rel_twin_moons: ['TEMPEST', 'CURSE_FATE'],
  rel_event_horizon: ['RUIN_EXEC', 'KINETIC'],
  rel_constellation: ['BASTION', 'PRECISION_PACK'],
  rel_astral_align: ['TEMPEST', 'PRECISION_PACK'],
  rel_wight_rot: ['BLIGHT', 'RUIN_EXEC'],
  rel_charnel_pyre: ['PYRE', 'RUIN_EXEC'],
  rel_spirit_wisp: ['PARASITIC', 'TEMPEST'],
  rel_soul_gem: ['RUIN_EXEC', 'PARASITIC'],
  rel_ossuary_totem: ['MARTYR', 'BASTION'],
  rel_grave_chill: ['SHATTER', 'RUIN_EXEC'],
  rel_bone_cage: ['BASTION', 'HEMORRHAGE'],
  rel_phylactery: ['PARASITIC', 'MARTYR'],
  rel_pet_blood_frenzy: ['MARTYR', 'HEMORRHAGE', 'RUIN_EXEC'],
  rel_pet_hex_omen: ['CURSE_FATE', 'RUIN_EXEC'],
  rel_pet_iron_aegis: ['BASTION', 'MARTYR', 'PARASITIC'],
  boss_cathedral: ['BASTION', 'RUIN_EXEC'],
  boss_ossuary: ['PARASITIC', 'RUIN_EXEC'],
  boss_worldroot: ['BASTION', 'PARASITIC'],
  boss_chrono: ['TEMPEST', 'CURSE_FATE'],
  boss_starfall: ['PYRE', 'SHATTER'],
  boss_valkyrie: ['BLIGHT', 'MARTYR']
};

window.RELIC_COND_ID_LOOKUP = {
  rel_cleaver: 'bleed', rel_viper: 'venom', rel_cinder: 'burn', rel_rime: 'brittle',
  rel_monolith: 'stagger', rel_tempest: 'ricochet', rel_caustic: 'corrosion', rel_shrapnel: 'blast',
  rel_lethargy: 'torpor', rel_eclipse: 'blind', rel_dread: 'fear', rel_leech: 'leech',
  rel_siphon: 'siphon', rel_decay: 'decay', rel_asphyx: 'asphyxiate', rel_impale: 'impale',
  rel_tether: 'tether', rel_resonance: 'resonance', rel_berserk: 'berserk', rel_sacrifice: 'sacrifice',
  rel_reflect: 'reflect', rel_frenzy: 'frenzy', rel_curse: 'curse', rel_silence: 'silence',
  rel_expose: 'expose', rel_greed: 'greed', rel_prism: 'prism', rel_sever: 'sever',
  rel_inversion: 'inversion', rel_cull: 'cull', rel_scourge: 'scourge', rel_warden: 'warden',
  rel_drench: 'drench', rel_grapple: 'grapple', rel_brine: 'brine', rel_dragonforge: 'dragonforge',
  rel_command: 'command', rel_ruin: 'ruin', rel_aeonia: 'aeonia', rel_crucible: 'crucible',
  rel_putrefy: 'putrefy', rel_infest: 'infest', rel_rift: 'rift', rel_brand: 'brand',
  rel_petrify: 'petrify', rel_tempo: 'tempo', rel_overcharge: 'overcharge', rel_karma: 'karma',
  rel_umbral: 'umbral', rel_judgement: 'judgement', rel_stasis: 'stasis', rel_scar: 'scar',
  rel_vengeance: 'vengeance', rel_blightfire: 'blightfire', rel_lodestone: 'lodestone', rel_cauterize: 'cauterize',
  rel_blitz: 'blitz', rel_discord: 'discord', rel_equilibrium: 'equilibrium', rel_resolve: 'resolve',
  rel_volatility: 'volatility', rel_stigmata: 'stigmata', rel_runebind: 'runebind', rel_vigil: 'vigil',
  rel_alpha_mark: 'alpha_mark', rel_stampede: 'stampede', rel_pack_howl: 'pack_howl', rel_carrion_feast: 'carrion_feast',
  rel_primal_surge: 'primal_surge', rel_jaw_latch: 'jaw_latch', rel_soul_leash: 'soul_leash', rel_mutagen_bite: 'mutagen_bite',
  rel_caltrops: 'caltrops', rel_sabot_breach: 'sabot_breach', rel_sentry_turret: 'sentry_turret', rel_hex_cylinder: 'hex_cylinder',
  rel_boiler_vent: 'boiler_vent', rel_tripwire: 'tripwire', rel_polarity_mag: 'polarity_mag', rel_buzzsaw_salv: 'buzzsaw_salv',
  rel_mire_sink: 'mire_sink', rel_tectonic_fault: 'tectonic_fault', rel_orbital_shards: 'orbital_shards', rel_ley_spark: 'ley_spark',
  rel_consecrate_ring: 'consecrate_ring', rel_fog_bank: 'fog_bank', rel_earth_totem: 'earth_totem', rel_worldroot: 'worldroot',
  rel_time_dilate: 'time_dilate', rel_philo_vein: 'philo_vein', rel_phantom_echo: 'phantom_echo', rel_doom_pendulum: 'doom_pendulum',
  rel_alch_vapor: 'alch_vapor', rel_blink_step: 'blink_step', rel_temp_rewind: 'temp_rewind', rel_causal_loop: 'causal_loop',
  rel_bell_dirge: 'bell_dirge', rel_shatter_aria: 'shatter_aria', rel_choir_chorus: 'choir_chorus', rel_requiem_knell: 'requiem_knell',
  rel_war_cadence: 'war_cadence', rel_siren_lull: 'siren_lull', rel_sanct_litany: 'sanct_litany', rel_dissonance: 'dissonance',
  rel_shadow_stitch: 'shadow_stitch', rel_garrote_wire: 'garrote_wire', rel_shadow_twin: 'shadow_twin', rel_mirror_shard: 'mirror_shard',
  rel_smoke_shroud: 'smoke_shroud', rel_hallucinate: 'hallucinate', rel_phantom_swap: 'phantom_swap', rel_puppet_string: 'puppet_string',
  rel_solar_corona: 'solar_corona', rel_gravity_well: 'gravity_well', rel_starfall: 'starfall', rel_supernova: 'supernova',
  rel_twin_moons: 'twin_moons', rel_event_horizon: 'event_horizon', rel_constellation: 'constellation', rel_astral_align: 'astral_align',
  rel_wight_rot: 'wight_rot', rel_charnel_pyre: 'charnel_pyre', rel_spirit_wisp: 'spirit_wisp', rel_soul_gem: 'soul_gem',
  rel_ossuary_totem: 'ossuary_totem', rel_grave_chill: 'grave_chill', rel_bone_cage: 'bone_cage', rel_phylactery: 'phylactery'
};

const RELIC_TIER_LADDER = [
  { tier: 1, prefix: 'Rough', cap: 15, maxIP: 2411, maxGold: 2411, potencyMult: 1.00, stacksApplied: 1 },
  { tier: 2, prefix: 'Etched', cap: 30, maxIP: 13363, maxGold: 13363, potencyMult: 1.25, stacksApplied: 1 },
  { tier: 3, prefix: 'Runed', cap: 50, maxIP: 101333, maxGold: 101333, potencyMult: 1.55, stacksApplied: 2 },
  { tier: 4, prefix: 'Harmonic', cap: 70, maxIP: 737627, maxGold: 737627, potencyMult: 1.90, stacksApplied: 2 },
  { tier: 5, prefix: 'Resonant', cap: 85, maxIP: 3258594, maxGold: 3258594, potencyMult: 2.30, stacksApplied: 3 },
  { tier: 6, prefix: 'Abyssal', cap: 92, maxIP: 6517253, maxGold: 6517253, potencyMult: 2.75, stacksApplied: 3 },
  { tier: 7, prefix: 'Sovereign', cap: 99, uncapped: true, maxIP: 13034431, maxGold: 13034431, potencyMult: 3.25, stacksApplied: 4 }
];

const RELIC_DATABASE = [
  // Pool 1A: 24 Core Single-Stat Relic Stones (Sockets 1–4)
  { id: 'rel_stat_max_hit', name: 'Colossus Core Relic Stone (Attack Strength)', cat: 'Core Single-Stat (24)', icon: '💪', tiered: true, socketGroup: 'foundation', desc: '+8% (+0.20%/lvl) Base Attack Strength (Max Hit); scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_min_floor', name: 'Bedrock Anchor Relic Stone (Min Hit Floor)', cat: 'Core Single-Stat (24)', icon: '⚓', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.20%/lvl) Minimum Hit Floor (% of Max Hit guaranteed on hit); scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_accuracy', name: 'True-Strike Relic Stone (Accuracy)', cat: 'Core Single-Stat (24)', icon: '👁️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Accuracy Rating across Melee, Archery, and Magic; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_atk_speed', name: 'Quicksilver Relic Stone (Attack Haste)', cat: 'Core Single-Stat (24)', icon: '⚡', tiered: true, socketGroup: 'foundation', desc: '+6% (+0.15%/lvl) Attack Haste & Sub-Tick Flurry double-hit accumulation; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_crit_rate', name: 'Precision Eye Relic Stone (Crit Chance)', cat: 'Core Single-Stat (24)', icon: '🎯', tiered: true, socketGroup: 'foundation', desc: '+8% (+0.20%/lvl) Critical Hit Chance (overflow rolls Tier 2/3 Super-Crits); scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_crit_dmg', name: 'Executioner Spike Relic Stone (Crit Damage)', cat: 'Core Single-Stat (24)', icon: '💥', tiered: true, socketGroup: 'foundation', desc: '+12% (+0.25%/lvl) Critical Hit Damage multiplier across all styles; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_def_pen', name: 'Armor-Piercer Relic Stone (Defense Penetration)', cat: 'Core Single-Stat (24)', icon: '🔩', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Defense Penetration against armored foes and bosses; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_exec_potency', name: 'Reaper Edge Relic Stone (Execute Potency)', cat: 'Core Single-Stat (24)', icon: '⚰️', tiered: true, socketGroup: 'foundation', desc: '+12% (+0.25%/lvl) Execute Damage against targets below 50% HP; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_cond_apply', name: 'Catalyst Lens Relic Stone (Condition Rate)', cat: 'Core Single-Stat (24)', icon: '🧪', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Condition Stack Application Rate across all 48 conditions; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_cond_potency', name: 'Festering Heart Relic Stone (Condition Potency)', cat: 'Core Single-Stat (24)', icon: '☣️', tiered: true, socketGroup: 'foundation', desc: '+12% (+0.25%/lvl) Ongoing DoT Tick & Debuff Potency; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_detonation_amp', name: 'Supernova Core Relic Stone (Detonation Amp)', cat: 'Core Single-Stat (24)', icon: '🌋', tiered: true, socketGroup: 'foundation', desc: '+14% (+0.28%/lvl) 25-Stack Burst & 25/25 Hybrid Reaction Damage; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_spec_regen', name: 'Adrenaline Coil Relic Stone (Spec Regen)', cat: 'Core Single-Stat (24)', icon: '🔋', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.20%/lvl) Special Attack Bar Energy Regeneration; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_pet_synergy', name: 'Beast-Caller Relic Stone (Pet Synergy)', cat: 'Core Single-Stat (24)', icon: '🐾', tiered: true, socketGroup: 'foundation', desc: '+12% (+0.24%/lvl) Pet Stone Attack Speed, Damage & Aura Potency; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_vitality', name: 'Titan Heartblood Relic Stone (Vitality)', cat: 'Core Single-Stat (24)', icon: '❤️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Maximum Hitpoints & Percentage Heal Scaling; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_armor_soak', name: 'Ironclad Bastion Relic Stone (Armor & Soak)', cat: 'Core Single-Stat (24)', icon: '🛡️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Armor Rating & Personal Fortification Damage Soak; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_evasion', name: 'Mirage Feather Relic Stone (Evasion & Glance)', cat: 'Core Single-Stat (24)', icon: '🪶', tiered: true, socketGroup: 'foundation', desc: '+8% (+0.18%/lvl) Dodge Evasion & Enemy Crit-to-Glance Downgrade Chance; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_thorns', name: 'Barbed Carapace Relic Stone (Thorns)', cat: 'Core Single-Stat (24)', icon: '🌵', tiered: true, socketGroup: 'foundation', desc: '+15% (+0.30%/lvl) Pre-Mitigated Thorns Retaliation Damage; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_tenacity', name: 'Unbroken Pillar Relic Stone (CC Tenacity)', cat: 'Core Single-Stat (24)', icon: '🗿', tiered: true, socketGroup: 'foundation', desc: '+12% (+0.25%/lvl) Crowd-Control Tenacity, Poise & Ambush Resistance; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_lifesteal', name: 'Crimson Fang Relic Stone (Life Steal & Ward)', cat: 'Core Single-Stat (24)', icon: '🩸', tiered: true, socketGroup: 'foundation', desc: '+3.0% (+0.06%/lvl) Base Life Steal & +10% Crimson Ward Cap; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_prayer', name: 'Sanctified Halo Relic Stone (Prayer Efficiency)', cat: 'Core Single-Stat (24)', icon: '✨', tiered: true, socketGroup: 'foundation', desc: 'Restores +2 (+0.1/lvl) Prayer on hit & +10% Prayer Drain Efficiency; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_spawner_haste', name: 'Forge-Bellows Relic Stone (Spawner Haste)', cat: 'Core Single-Stat (24)', icon: '🔨', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Home Anvil, Stump & Obelisk Spawner Tick Haste; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_mat_ration', name: 'Miser Crucible Relic Stone (Material Rationing)', cat: 'Core Single-Stat (24)', icon: '♻️', tiered: true, socketGroup: 'foundation', desc: '+8% (+0.18%/lvl) Chance to Preserve Gathered Stones & Herbs; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_high_cast', name: 'Ascendant Die Relic Stone (Critical Gather)', cat: 'Core Single-Stat (24)', icon: '🎲', tiered: true, socketGroup: 'foundation', desc: '+8% (+0.18%/lvl) Critical 2x Stone & Fish Gather Proc Chance; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },
  { id: 'rel_stat_plunder', name: 'Golden Coffer Relic Stone (Plunder & Salvage)', cat: 'Core Single-Stat (24)', icon: '🪙', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Monster Gold, Floor Vault Loot & Salvage Dust Yield; scales 1.0x–3.25x across Tiers 1–7.', doctrines: ['NEUTRAL'] },

  // Pool 1B: Core 48 Universal Condition Foundation Relic Stones (Sockets 1–4)
  { id: 'rel_cleaver', name: 'Crimson Cleaver Relic Stone (Bleed)', cat: 'Condition Foundation (128)', icon: '🩸', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Bleed & Rupture Potency; applies +1 to +4 Bleed stacks on hit by Tier.', doctrines: ['HEMORRHAGE', 'RUIN_EXEC'], condGroup: 'CRIMSON_RITE' },
  { id: 'rel_viper', name: 'Viper Gland Relic Stone (Venom)', cat: 'Condition Foundation (128)', icon: '🐍', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Venom & Heal-Cut Potency; applies +1 to +4 Venom stacks on hit by Tier.', doctrines: ['BLIGHT', 'PARASITIC'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_cinder', name: 'Inferno Cinder Relic Stone (Burn)', cat: 'Condition Foundation (128)', icon: '🔥', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Burn & Conflagration Potency; applies +1 to +4 Burn stacks on hit by Tier.', doctrines: ['PYRE', 'RUIN_EXEC'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_rime', name: 'Permafrost Rime Relic Stone (Brittle)', cat: 'Condition Foundation (128)', icon: '❄️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Brittle & Shatter Vulnerability; applies +1 to +4 Brittle stacks on hit by Tier.', doctrines: ['SHATTER', 'PRECISION_PACK'], condGroup: 'GLACIAL_SHATTER' },
  { id: 'rel_monolith', name: 'Monolith Tremor Relic Stone (Stagger)', cat: 'Condition Foundation (128)', icon: '🔨', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Stagger Fracture Buildup & Poise; applies +1 to +4 Stagger stacks on hit by Tier.', doctrines: ['KINETIC', 'SHATTER'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_tempest', name: 'Tempest Arc Relic Stone (Ricochet)', cat: 'Condition Foundation (128)', icon: '⚡', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Ricochet Chain Chance & Bounce Damage; applies +1 to +4 Ricochet stacks by Tier.', doctrines: ['TEMPEST', 'PRECISION_PACK'], condGroup: 'AETHER_TEMPEST' },
  { id: 'rel_caustic', name: 'Caustic Vial Relic Stone (Corrosion)', cat: 'Condition Foundation (128)', icon: '🧫', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Corrosion Armor Strip & Meltdown; applies +1 to +4 Corrosion stacks by Tier.', doctrines: ['BLIGHT', 'SHATTER'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_shrapnel', name: 'Bombardier Core Relic Stone (Blast)', cat: 'Condition Foundation (128)', icon: '💣', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Explosive Blast & Shrapnel Detonation; applies +1 to +4 Blast stacks by Tier.', doctrines: ['PYRE', 'KINETIC'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_lethargy', name: 'Lead-Pendulum Relic Stone (Torpor)', cat: 'Condition Foundation (128)', icon: '⏳', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Torpor Attack-Slow & Tempo Drain; applies +1 to +4 Torpor stacks by Tier.', doctrines: ['RUIN_EXEC', 'PRECISION_PACK'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_eclipse', name: 'Eclipse Prism Relic Stone (Blind)', cat: 'Condition Foundation (128)', icon: '🌑', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Blind Accuracy-Cut & Unseen Advantage; applies +1 to +4 Blind stacks by Tier.', doctrines: ['PRECISION_PACK', 'RUIN_EXEC'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_dread', name: 'Banshee Skull Relic Stone (Fear)', cat: 'Condition Foundation (128)', icon: '💀', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Fear Max-Hit Reduction & Execute Damage; applies +1 to +4 Fear stacks by Tier.', doctrines: ['RUIN_EXEC', 'CURSE_FATE'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_leech', name: 'Sanguine Chalice Relic Stone (Leech)', cat: 'Condition Foundation (128)', icon: '🦇', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Leech HP/Defense Drain & Crimson Ward-Nova; applies +1 to +4 Leech stacks by Tier.', doctrines: ['PARASITIC', 'HEMORRHAGE'], condGroup: 'CRIMSON_RITE' },
  { id: 'rel_siphon', name: 'Astral Conduit Relic Stone (Siphon)', cat: 'Condition Foundation (128)', icon: '🌀', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Siphon Prayer, Spec Energy & Offensive Stat Drain; applies +1 to +4 Siphon stacks by Tier.', doctrines: ['PARASITIC', 'RUIN_EXEC'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_decay', name: 'Necrotic Blight Relic Stone (Decay)', cat: 'Condition Foundation (128)', icon: '☣️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Decay Max-HP Erosion & Collapse; applies +1 to +4 Decay stacks on hit by Tier.', doctrines: ['BLIGHT', 'RUIN_EXEC'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_asphyx', name: 'Choking Miasma Relic Stone (Asphyxiate)', cat: 'Condition Foundation (128)', icon: '🌫️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Asphyxiate DoT Tick Acceleration & Suffocate; applies +1 to +4 Asphyxiate stacks by Tier.', doctrines: ['BLIGHT', 'RUIN_EXEC'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_impale', name: 'Barbed Skewer Relic Stone (Impale)', cat: 'Condition Foundation (128)', icon: '📌', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Impale Action-Rip & Skewer Damage; applies +1 to +4 Impale stacks on hit by Tier.', doctrines: ['HEMORRHAGE', 'KINETIC'], condGroup: 'CRIMSON_RITE' },
  { id: 'rel_tether', name: 'Soul-Shackle Relic Stone (Tether)', cat: 'Condition Foundation (128)', icon: '⛓️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Tether Pain-Mirror & Implosion; applies +1 to +4 Tether stacks on hit by Tier.', doctrines: ['TEMPEST', 'PRECISION_PACK'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_resonance', name: 'Harmonic Echo Relic Stone (Resonance)', cat: 'Condition Foundation (128)', icon: '🔔', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Resonance Damage Storage & Aftershock True Damage; applies +1 to +4 Resonance stacks by Tier.', doctrines: ['TEMPEST', 'PYRE'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_berserk', name: 'Rage-Heart Relic Stone (Berserk)', cat: 'Condition Foundation (128)', icon: '💢', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Self-Berserk Adrenaline & Unchained Flurry; builds +1 to +4 Berserk stacks on self by Tier.', doctrines: ['MARTYR', 'PRECISION_PACK'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_sacrifice', name: 'Martyr Blood-Altar Relic Stone (Sacrifice)', cat: 'Condition Foundation (128)', icon: '🗡️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Sacrifice Missing-HP Damage Scaling & Crimson Offering Ward; builds +1 to +4 Sacrifice stacks by Tier.', doctrines: ['MARTYR', 'HEMORRHAGE'], condGroup: 'CRIMSON_RITE' },
  { id: 'rel_reflect', name: 'Iron-Maiden Relic Stone (Reflect)', cat: 'Condition Foundation (128)', icon: '🛡️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Reflect Thorns & Vanguard Rebound; applies +1 to +4 Reflect stacks on hit by Tier.', doctrines: ['BASTION', 'KINETIC'], condGroup: 'IRON_SANCTUARY' },
  { id: 'rel_frenzy', name: 'Madness Idol Relic Stone (Frenzy)', cat: 'Condition Foundation (128)', icon: '🤪', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Opponent Frenzy Madness & Psychotic Self-Harm; applies +1 to +4 Frenzy stacks by Tier.', doctrines: ['CURSE_FATE', 'MARTYR'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_curse', name: 'Hex-Bone Relic Stone (Curse)', cat: 'Condition Foundation (128)', icon: '🧿', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Curse Double-Roll Disadvantage & Jinx Backfire; applies +1 to +4 Curse stacks by Tier.', doctrines: ['CURSE_FATE', 'RUIN_EXEC'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_silence', name: 'Null-Sigil Relic Stone (Silence)', cat: 'Condition Foundation (128)', icon: '🔇', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Silence Buff-Purge & Arcane Collapse; applies +1 to +4 Silence stacks on hit by Tier.', doctrines: ['RUIN_EXEC', 'PARASITIC'], condGroup: 'IRON_SANCTUARY' },
  { id: 'rel_expose', name: 'Quarry Lens Relic Stone (Expose)', cat: 'Condition Foundation (128)', icon: '🎯', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Expose Super-Crit Threshold & Vital Strike; applies +1 to +4 Expose stacks by Tier.', doctrines: ['PRECISION_PACK', 'SHATTER'], condGroup: 'GLACIAL_SHATTER' },
  { id: 'rel_greed', name: 'Gilded Mercenary Relic Stone (Greed)', cat: 'Condition Foundation (128)', icon: '🪙', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Greed Gold-Scaled Damage & Mid-Fight Payday; applies +1 to +4 Greed stacks by Tier.', doctrines: ['CURSE_FATE', 'PRECISION_PACK'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_prism', name: 'Prismatic Lens Relic Stone (Prism)', cat: 'Condition Foundation (128)', icon: '💎', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Prism Hit-Split Chance & 5-Hit Micro-Barrage; applies +1 to +4 Prism stacks by Tier.', doctrines: ['TEMPEST', 'PRECISION_PACK'], condGroup: 'AETHER_TEMPEST' },
  { id: 'rel_sever', name: 'Tendon-Cleaver Relic Stone (Sever)', cat: 'Condition Foundation (128)', icon: '🪓', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Sever Limb-Trauma & Disarm Potency; applies +1 to +4 Sever stacks on hit by Tier.', doctrines: ['HEMORRHAGE', 'RUIN_EXEC'], condGroup: 'CRIMSON_RITE' },
  { id: 'rel_inversion', name: 'Polarity Core Relic Stone (Inversion)', cat: 'Condition Foundation (128)', icon: '🔄', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Inversion Stat-Steal & Resistance Flip; applies +1 to +4 Inversion stacks by Tier.', doctrines: ['CURSE_FATE', 'PARASITIC'], condGroup: 'ABYSSAL_FATE' },
  { id: 'rel_cull', name: 'Guillotine Edge Relic Stone (Cull)', cat: 'Condition Foundation (128)', icon: '⚰️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Cull Instant-Execution Threshold & Guillotine Burst; applies +1 to +4 Cull stacks by Tier.', doctrines: ['RUIN_EXEC', 'HEMORRHAGE'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_scourge', name: 'Astral-Weight Meteor Relic Stone (Scourge)', cat: 'Condition Foundation (128)', icon: '☄️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Scourge Gravity Grounding & Energy Burn; applies +1 to +4 Scourge stacks by Tier.', doctrines: ['KINETIC', 'RUIN_EXEC'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_warden', name: 'Bastion Aegis Relic Stone (Warden)', cat: 'Condition Foundation (128)', icon: '🏰', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Warden Self-Fortification, Min Floor & Fortress Slam; builds +1 to +4 Warden stacks by Tier.', doctrines: ['BASTION', 'KINETIC'], condGroup: 'IRON_SANCTUARY' },
  { id: 'rel_drench', name: 'Alchemical Tar Relic Stone (Drench)', cat: 'Condition Foundation (128)', icon: '💧', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Drench Burst-Primer Amplification & Catalyst Surge; applies +1 to +4 Drench stacks by Tier.', doctrines: ['PYRE', 'SHATTER', 'TEMPEST'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_grapple', name: 'Arisen Hook Relic Stone (Grapple)', cat: 'Condition Foundation (128)', icon: '🧗', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Grapple Boss-Climb & Heart-Carve Penetration; applies +1 to +4 Grapple stacks by Tier.', doctrines: ['KINETIC', 'HEMORRHAGE'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_brine', name: 'Abyssal Brine Relic Stone (Brine)', cat: 'Condition Foundation (128)', icon: '🌊', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Brine Undertow Escalation & Stamina Strip; applies +1 to +4 Brine stacks by Tier.', doctrines: ['SHATTER', 'RUIN_EXEC'], condGroup: 'GLACIAL_SHATTER' },
  { id: 'rel_dragonforge', name: 'Akaros Heart Relic Stone (Dragonforge)', cat: 'Condition Foundation (128)', icon: '🐉', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Dragonforge Gear Overcharge & Spec Empower; builds +1 to +4 Dragonforge stacks by Tier.', doctrines: ['PYRE', 'BASTION'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_command', name: 'Grand Vow Relic Stone (Command)', cat: 'Condition Foundation (128)', icon: '📯', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Command Pet/Party Synchronization & Volley; applies +1 to +4 Command stacks by Tier.', doctrines: ['PRECISION_PACK', 'TEMPEST'], condGroup: 'AETHER_TEMPEST' },
  { id: 'rel_ruin', name: 'Destined Ruin Relic Stone (Ruin)', cat: 'Condition Foundation (128)', icon: '🖤', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Ruin % Max-HP Burn & Ward-Block; applies +1 to +4 Ruin stacks on hit by Tier.', doctrines: ['RUIN_EXEC', 'PYRE'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_aeonia', name: 'Scarlet Bloom Relic Stone (Miasma)', cat: 'Condition Foundation (128)', icon: '🌺', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Miasma Incoming DoT Amplification & Stack-Doubling Bloom; applies +1 to +4 Miasma stacks by Tier.', doctrines: ['BLIGHT', 'PYRE'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_crucible', name: 'First-Age Horn Relic Stone (Crucible)', cat: 'Condition Foundation (128)', icon: '⚜️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Crucible Primal Follow-Up & Hybrid Armor/Attack Slam; builds +1 to +4 Crucible stacks by Tier.', doctrines: ['MARTYR', 'BASTION', 'KINETIC'], condGroup: 'TECTONIC_KINETIC' },
  { id: 'rel_putrefy', name: 'Blight-Remedy Relic Stone (Putrefy)', cat: 'Condition Foundation (128)', icon: '🧪', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Putrefy Healing-Inversion & False-Remedy Burst; applies +1 to +4 Putrefy stacks by Tier.', doctrines: ['BLIGHT', 'CURSE_FATE'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_infest', name: 'Brood-Husk Relic Stone (Infest)', cat: 'Condition Foundation (128)', icon: '🪲', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Infest Burrowing Spore-Mite Damage & Corpse-Leap; applies +1 to +4 Infest stacks by Tier.', doctrines: ['BLIGHT', 'PRECISION_PACK'], condGroup: 'VIRULENT_BLIGHT' },
  { id: 'rel_rift', name: 'Horizon Tear Relic Stone (Rift)', cat: 'Condition Foundation (128)', icon: '🌌', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Rift Tile-Distance Scaling & Dimensional Cleave; applies +1 to +4 Rift stacks by Tier.', doctrines: ['TEMPEST', 'PRECISION_PACK'], condGroup: 'AETHER_TEMPEST' },
  { id: 'rel_brand', name: 'Inquisitor Seal Relic Stone (Brand)', cat: 'Condition Foundation (128)', icon: '🔱', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Brand Multi-Hit Min-Floor Bonus & Double-Stack Verdict; applies +1 to +4 Brand stacks by Tier.', doctrines: ['PRECISION_PACK', 'TEMPEST'], condGroup: 'AETHER_TEMPEST' },
  { id: 'rel_petrify', name: 'Gorgon Basal Relic Stone (Petrify)', cat: 'Condition Foundation (128)', icon: '🗿', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Petrify Calcification & Mid-Fight Bonus Dust Extraction; applies +1 to +4 Petrify stacks by Tier.', doctrines: ['SHATTER', 'BASTION'], condGroup: 'GLACIAL_SHATTER' },
  { id: 'rel_tempo', name: 'Metronome Heart Relic Stone (Tempo)', cat: 'Condition Foundation (128)', icon: '🎵', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Tempo Consecutive-Hit Haste, Free 4th Beat & Crescendo; builds +1 to +4 Tempo stacks by Tier.', doctrines: ['PRECISION_PACK', 'TEMPEST'], condGroup: 'AETHER_TEMPEST' },
  { id: 'rel_overcharge', name: 'Dynamo Capacitor Relic Stone (Overcharge)', cat: 'Condition Foundation (128)', icon: '🔋', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Overcharge Max Spec Cap (up to 150%) & Spec Refund; builds +1 to +4 Overcharge stacks by Tier.', doctrines: ['PYRE', 'PRECISION_PACK'], condGroup: 'SOLAR_PYRE' },
  { id: 'rel_karma', name: 'Wheel of Dharma Relic Stone (Karma)', cat: 'Condition Foundation (128)', icon: '☯️', tiered: true, socketGroup: 'foundation', desc: '+10% (+0.22%/lvl) Karma Fortune-Swing & Guaranteed 100% Max-Roll Burst; applies +1 to +4 Karma stacks by Tier.', doctrines: ['CURSE_FATE', 'PRECISION_PACK'], condGroup: 'IRON_SANCTUARY' },

  // Pool 1C: 8 Defensive & Counterplay Relic Stones (Sockets 1–4)
  { id: 'rel_def_stagger_soak', name: 'Purgatory Stagger-Soak Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '⏳', tiered: true, socketGroup: 'foundation', effectKey: 'stagger_soak', desc: 'Stagger-Soak (7-Tiered): Converts 20%–50% (+0.30%/lvl) of incoming direct hit damage into a slow 5s bleed; kills/25-stack bursts purge 50% of delayed pool.', doctrines: ['BASTION', 'MARTYR'] },
  { id: 'rel_def_grit_store', name: 'Bastion Grit-Store Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '🧱', tiered: true, socketGroup: 'foundation', effectKey: 'grit_store', desc: 'Grit-Store (7-Tiered): Records 10%–32% (+0.20%/lvl) of all damage soaked/blocked by Armor, Off-Hand & Ward; every 5th swing releases 100% as unmitigated damage.', doctrines: ['BASTION', 'MARTYR'] },
  { id: 'rel_def_riposte', name: 'Duelist Riposte Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '🤺', tiered: true, socketGroup: 'foundation', effectKey: 'riposte', desc: 'Riposte (7-Tiered): +6%–19% (+0.18%/lvl) Evasion & Glancing chance; enemy misses/glances trigger an immediate 75%–150% Max Hit counter-attack.', doctrines: ['PRECISION_PACK', 'BASTION'] },
  { id: 'rel_def_undying', name: 'Phoenix Undying Relic Stone [Uncapped Rule]', cat: 'Defensive & Counterplay (8)', icon: '🐦‍🔥', tiered: false, socketGroup: 'foundation', effectKey: 'undying', desc: 'Undying Last-Stand (Single-Tier Uncapped +1 to +99+): Fatal blow leaves you at 1 HP with 2.5s immunity, 250% Max Hit wave & 35% (+0.25%/lvl) HP heal (60s CD).', doctrines: ['MARTYR', 'BASTION'] },
  { id: 'rel_def_intercept', name: 'Vanguard Intercept Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '🛡️', tiered: true, socketGroup: 'foundation', effectKey: 'intercept', desc: 'Intercept (7-Tiered): Redirects 10%–32% (+0.20%/lvl) of incoming party damage onto your frame and converts 100% into bonus Minimum Hit Floor.', doctrines: ['BASTION', 'PRECISION_PACK'] },
  { id: 'rel_def_martyr_link', name: 'Blood-Martyr Link Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '🩸', tiered: true, socketGroup: 'foundation', effectKey: 'martyr_link', desc: 'Martyr-Link (7-Tiered): Grants +0.5%–1.6% (+0.02%/lvl) Attack Strength, Penetration & Life Steal per 1% of Max HP you are currently missing.', doctrines: ['MARTYR', 'PARASITIC', 'HEMORRHAGE'] },
  { id: 'rel_def_over_shield', name: 'Crimson Over-Shield Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '🔮', tiered: true, socketGroup: 'foundation', effectKey: 'over_shield', desc: 'Over-Shield (7-Tiered): While you have an active Crimson Ward/Overheal barrier, increases All-Style Damage by +0.8%–2.5% per 2% Max HP in your barrier.', doctrines: ['PARASITIC', 'BASTION'] },
  { id: 'rel_def_poise_mirror', name: 'Monolith Poise-Mirror Relic Stone', cat: 'Defensive & Counterplay (8)', icon: '🗿', tiered: true, socketGroup: 'foundation', effectKey: 'poise_mirror', desc: 'Poise-Mirror (7-Tiered): +10%–32% (+0.25%/lvl) CC Tenacity; halves stun/slow/ambush duration and rebounds 120%–300% Max Hit Stagger damage.', doctrines: ['BASTION', 'KINETIC'] },

  // Pool 1D: Core 7 Dedicated Pet Relic Stones (Socket 5)
  { id: 'rel_pet_stat_link', name: 'Alpha Stat-Link Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🐾', tiered: true, socketGroup: 'pet', effectKey: 'stat_link', desc: 'Stat-Link (7-Tiered): Your equipped Pet Stone inherits 15%–48% (+0.35%/lvl) of your personal Crit Chance, Crit Damage, Accuracy & Defense Penetration.', doctrines: ['PRECISION_PACK', 'SHATTER'] },
  { id: 'rel_pet_twin_strike', name: 'Twin-Strike Fang Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🐺', tiered: true, socketGroup: 'pet', effectKey: 'twin_strike', desc: 'Twin-Strike (7-Tiered): +10%–32% (+0.25%/lvl) Pet Stone Attack Speed and 15%–48% (+0.30%/lvl) chance on Pet hit to strike twice & apply double Condition stacks.', doctrines: ['PRECISION_PACK', 'HEMORRHAGE', 'TEMPEST'] },
  { id: 'rel_pet_aura_broadcast', name: 'Pack Aura-Broadcast Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '📯', tiered: true, socketGroup: 'pet', effectKey: 'aura_broadcast', desc: 'Aura-Broadcast (7-Tiered): Multiplies equipped Pet Stone passive Combat & Home Skilling Aura by 1.20x–2.10x (+0.5%/lvl) and shares 50% with party.', doctrines: ['PRECISION_PACK', 'BASTION'] },
  { id: 'rel_pet_apex_trigger', name: 'Apex-Trigger Claw Pet Relic Stone [Uncapped Rule]', cat: 'Pet Relic Stones (Socket 5)', icon: '🦖', tiered: false, socketGroup: 'pet', effectKey: 'apex_trigger', desc: 'Apex-Trigger (Single-Tier Uncapped +1 to +99+): +20% (+0.35%/lvl) Pet Stone base damage AND allows Pet Stone hits to trigger 25-stack Overloads & 25/25 Hybrid Reactions.', doctrines: ['PRECISION_PACK', 'PYRE', 'BLIGHT'] },
  { id: 'rel_pet_symbiosis', name: 'Symbiosis Leech-Bond Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🦇', tiered: true, socketGroup: 'pet', effectKey: 'symbiosis', desc: 'Symbiosis (7-Tiered): Pet Stone damage leeches 4%–13% (+0.10%/lvl) HP directly to you (overflowing into Crimson Ward) & restores +1 to +4 Prayer per Pet Crit.', doctrines: ['PARASITIC', 'PRECISION_PACK'] },
  { id: 'rel_pet_tag_team', name: 'Tag-Team Tempo Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '⚡', tiered: true, socketGroup: 'pet', effectKey: 'tag_team', desc: 'Tag-Team (7-Tiered): Pet Stone hit buffs your next swing by +8%–26% (+0.20%/lvl); your hit buffs Pet Stone next bite by +18%–58% (+0.40%/lvl).', doctrines: ['PRECISION_PACK', 'KINETIC'] },
  { id: 'rel_pet_tamer_lure', name: 'Tamer-Lure Snare Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🪤', tiered: true, socketGroup: 'pet', effectKey: 'tamer_lure', desc: 'Tamer-Lure (7-Tiered): Multiplies wild Baby Pet Stone drop rates by 1.15x–1.75x (+0.4%/lvl) and boosts Pet Stone XP from combat & Pet Dust infusion by +15%–48%.', doctrines: ['NEUTRAL'] },

  // Pool 1E: 6 Home Spawner & Gathering Relic Stones (Sockets 1–4)
  { id: 'rel_skl_high_cast', name: 'High-Cast Prism Relic Stone', cat: 'Spawner & Gathering (6)', icon: '🔨', tiered: true, socketGroup: 'foundation', effectKey: 'high_cast', desc: 'High-Cast (7-Tiered): +8%–26% (+0.20%/lvl) chance at Home Spawner to forge a +2 Weapon Stone directly (and 1%–5% chance for a +3 Stone) for the cost of a +1.', doctrines: ['NEUTRAL'] },
  { id: 'rel_skl_super_merge', name: 'Culinary & Forge Philosopher Relic Stone', cat: 'Spawner & Gathering (6)', icon: '✨', tiered: true, socketGroup: 'foundation', effectKey: 'super_merge', desc: 'Artisan Philosopher (7-Tiered): +8%–24% (+0.20%/lvl) Fishing Catch Rate & Cooking Success Consistency across all 7 fish tiers.', doctrines: ['NEUTRAL'] },
  { id: 'rel_skl_spawner_overclock', name: 'Spawner-Overclock Dynamo Relic Stone', cat: 'Spawner & Gathering (6)', icon: '⚙️', tiered: true, socketGroup: 'foundation', effectKey: 'spawner_overclock', desc: 'Spawner-Overclock (7-Tiered): +10%–32% (+0.25%/lvl) Home Anvil, Stump & Obelisk speed and +8%–25% raw material preservation chance.', doctrines: ['NEUTRAL'] },
  { id: 'rel_skl_multi_harvest', name: 'Motherlode Multi-Harvest Relic Stone', cat: 'Spawner & Gathering (6)', icon: '⛏️', tiered: true, socketGroup: 'foundation', effectKey: 'multi_harvest', desc: 'Multi-Harvest (7-Tiered): +12%–38% (+0.30%/lvl) chance when Mining, Woodcutting, Siphoning, or Fishing to harvest 2x–3x resources on one swing.', doctrines: ['NEUTRAL'] },
  { id: 'rel_skl_transmute_harvest', name: 'Alchemical Transmute-Harvest Relic Stone', cat: 'Spawner & Gathering (6)', icon: '🌀', tiered: true, socketGroup: 'foundation', effectKey: 'transmute_harvest', desc: 'Transmute-Harvest (7-Tiered): +6%–20% (+0.18%/lvl) chance when gathering Tier N nodes to pull 1x bonus noted resource of Tier N+1.', doctrines: ['NEUTRAL'] },
  { id: 'rel_skl_overgrowth', name: 'Verdant Overgrowth Relic Stone', cat: 'Spawner & Gathering (6)', icon: '🌿', tiered: true, socketGroup: 'foundation', effectKey: 'overgrowth', desc: 'Overgrowth (7-Tiered): +12%–40% (+0.35%/lvl) Home Herb Greenhouse speed, Seed return chance & 4 Biome Outpost passive noted yields.', doctrines: ['NEUTRAL'] },

  // Pool 1F: 6 Artisan, Economy & Wildcard Relic Stones (Sockets 1–4)
  { id: 'rel_eco_free_sip', name: 'Alembic Free-Sip Relic Stone', cat: 'Artisan, Economy & Wildcard (6)', icon: '🧪', tiered: true, socketGroup: 'foundation', effectKey: 'free_sip', desc: 'Free-Sip (7-Tiered): +12%–38% (+0.30%/lvl) chance Druid Belt sips/eats without consuming item & +10%–32% double Herblore potion brew chance.', doctrines: ['NEUTRAL'] },
  { id: 'rel_eco_salvage_amplify', name: 'Artisan Salvage-Amplify Relic Stone', cat: 'Artisan, Economy & Wildcard (6)', icon: '💎', tiered: true, socketGroup: 'foundation', effectKey: 'salvage_amplify', desc: 'Salvage-Amplify (7-Tiered): +12%–40% (+0.30%/lvl) Bag Breakdown Dust yield and reduces the 1 GP = 1 IP Gold cost of infusing Stones by -5% to -25%.', doctrines: ['NEUTRAL'] },
  { id: 'rel_eco_vault_double', name: 'Skeleton-Key Vault-Double Relic Stone', cat: 'Artisan, Economy & Wildcard (6)', icon: '🗝️', tiered: true, socketGroup: 'foundation', effectKey: 'vault_double', desc: 'Vault-Double (7-Tiered): 1.15x–1.75x (+0.35%/lvl) Dungeon Contract Floor Vault & Thieving multi-tier supply bundles + 10%–25% double Vault roll.', doctrines: ['NEUTRAL'] },
  { id: 'rel_eco_superior_beacon', name: 'Crimson Superior-Beacon Relic Stone', cat: 'Artisan, Economy & Wildcard (6)', icon: '👁️', tiered: true, socketGroup: 'foundation', effectKey: 'superior_beacon', desc: 'Superior-Beacon (7-Tiered): +10%–32% (+0.25%/lvl) Superior monster spawn rate across all 7 Zones & +15%–45% High-Risk Blood Marks / Bounty Gold.', doctrines: ['NEUTRAL'] },
  { id: 'rel_eco_jackpot_roll', name: 'Loaded-Die Jackpot-Roll Relic Stone', cat: 'Artisan, Economy & Wildcard (6)', icon: '🎲', tiered: true, socketGroup: 'foundation', effectKey: 'jackpot_roll', desc: 'Jackpot-Roll (7-Tiered): 3%–10% (+0.08%/lvl) chance on every monster kill to trigger a 7x Jackpot Multiplier on Gold, Dust & Supplies.', doctrines: ['NEUTRAL'] },
  { id: 'rel_eco_time_bank', name: 'Astral Time-Bank Relic Stone', cat: 'Artisan, Economy & Wildcard (6)', icon: '⌛', tiered: true, socketGroup: 'foundation', effectKey: 'time_bank', desc: 'Time-Bank (7-Tiered): Extends offline/AFK progress cap by +2h to +8h (+3 min/lvl) and reduces monster respawn delay by -6% to -18%.', doctrines: ['NEUTRAL'] },

  // Pool 2: Core 12 Boss Hybrid [2-in-1] Relic Stones (Sockets 6–7)
  { id: 'boss_titan', name: 'Juggernaut Bulwark [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🛡️', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +12% (+0.25%/lvl) Minimum Hit Floor AND +10% (+0.20%/lvl) Personal Fortification & Thorns.', doctrines: ['BASTION', 'KINETIC'] },
  { id: 'boss_exec', name: "Executioner's Dread [2-in-1] Relic Stone", cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '💀', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +18% (+0.30%/lvl) Execute Potency (<50% HP) AND +12% Fear, Cull & Bleed Rupture Damage.', doctrines: ['RUIN_EXEC', 'HEMORRHAGE'] },
  { id: 'boss_nosferatu', name: 'Nosferatu Ward [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🦇', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +3.5% (+0.07%/lvl) Life Steal AND +15% Leech/Siphon Crimson Ward Overheal Capacity.', doctrines: ['PARASITIC', 'MARTYR'] },
  { id: 'boss_storm', name: 'Alacrity Ricochet [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🌀', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +8% (+0.18%/lvl) Attack Haste AND every 3rd Flurry/Crit triggers a 65% Ricochet/Prism Chain.', doctrines: ['TEMPEST', 'PRECISION_PACK'] },
  { id: 'boss_brood', name: "Broodmother's Contagion [2-in-1] Relic Stone", cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🕷️', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +12% (+0.25%/lvl) Venom, Infest & Putrefy Potency AND 25% chance to spread all stacks on tick.', doctrines: ['BLIGHT', 'CURSE_FATE'] },
  { id: 'boss_molten', name: 'Shrapnel Breach [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🌋', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +12% (+0.25%/lvl) Burn, Drench & Blast Detonation Damage AND shreds 15% target Armor on burst.', doctrines: ['PYRE', 'SHATTER'] },
  { id: 'boss_hydra', name: 'Ballista Keen-Eye [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🐉', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +12% (+0.25%/lvl) Multi-Tier Super-Crit Damage AND +15% Expose & Condition Application Rate.', doctrines: ['PRECISION_PACK', 'BLIGHT'] },
  { id: 'boss_glacial', name: 'Rime-Stagger Fracture [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🧊', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +14% (+0.25%/lvl) Crit Damage vs Brittle/Staggered/Petrified foes AND +10% Torpor Attack Slow.', doctrines: ['SHATTER', 'KINETIC'] },
  { id: 'boss_martyr', name: 'Crimson Martyr-Berserk [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🗡️', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +14% (+0.28%/lvl) Sacrifice & Berserk Potency AND +0.8% All-Style Damage per 1% missing HP.', doctrines: ['MARTYR', 'HEMORRHAGE'] },
  { id: 'boss_arisen', name: 'Dragonforge Crucible [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '⚜️', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +10% (+0.22%/lvl) Dragonforge Equipment Overcharge AND +12% Grapple & Crucible Follow-Up Damage.', doctrines: ['PYRE', 'KINETIC'] },
  { id: 'boss_chaos', name: 'Frenzy-Impale Grinder [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🤪', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +12% (+0.25%/lvl) Frenzy Madness & Impale Action-Rip Damage AND +10% Curse/Karma Probability Shift.', doctrines: ['CURSE_FATE', 'HEMORRHAGE'] },
  { id: 'boss_packlord', name: 'Command-Tether Packlord [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '📯', tiered: true, socketGroup: 'boss', desc: '7-Tiered [2-in-1]: +15% (+0.30%/lvl) Companion Pet Stone & Command Volley Damage AND +12% Tether Room Pain-Share.', doctrines: ['PRECISION_PACK', 'TEMPEST'] },

  // Pool 3: 4 Untradable Clan Boss Apex Relic Stones (Socket 8)
  { id: 'apex_nexus', name: 'Nexus Apex Relic Stone (Pure Specialist) [Untradable]', cat: 'Clan Boss Apex (Socket 8)', icon: '🔥', tiered: false, untradable: true, socketGroup: 'apex', desc: '[UNTRADABLE • Clan Boss Drop] Uncapped Apex (+1 to +99+): Multiplies Pure single-condition damage by 1.20x, unlocks Deep Stacks (1.5x potency past 25), and triggers a Pure Overload Burst every 25 stacks without clearing stacks.', doctrines: ['NEUTRAL'] },
  { id: 'apex_chimaera', name: 'Chimaera Apex Relic Stone (Intentional Hybrid) [Untradable]', cat: 'Clan Boss Apex (Socket 8)', icon: '⚡', tiered: false, untradable: true, socketGroup: 'apex', desc: '[UNTRADABLE • Clan Boss Drop] Uncapped Apex (+1 to +99+): +20% Condition potency while 2+ conditions are active, places Primary & Secondary conditions into separate multiplicative buckets (1+A)*(1+B), and fires a 25/25 Dual-Condition Reaction.', doctrines: ['NEUTRAL'] },
  { id: 'apex_sovereign', name: 'Sovereign Warlord Apex Relic Stone (Vanguard Commander) [Untradable]', cat: 'Clan Boss Apex (Socket 8)', icon: '🛡️', tiered: false, untradable: true, socketGroup: 'apex', desc: '[UNTRADABLE • Clan Boss Drop] Uncapped Apex (+1 to +99+): Amplifies frontline Threat, absorbs 20% of ally Boss damage via Vanguard Intercept, +25% Thorns, and boosts Party Combat Triangle Synergy Aura by +10%.', doctrines: ['NEUTRAL'] },
  { id: 'apex_chronos', name: 'Chronos Engine Apex Relic Stone (Overdrive Tempo) [Untradable]', cat: 'Clan Boss Apex (Socket 8)', icon: '⏳', tiered: false, untradable: true, socketGroup: 'apex', desc: '[UNTRADABLE • Clan Boss Drop] Uncapped Apex (+1 to +99+): -15% Special Attack Energy Cost, +12% Attack Haste & Sub-Tick Flurry conversion, and 25% Druid Belt Elixir preservation.', doctrines: ['NEUTRAL'] },

  // Pool 1B-II: Expanded 16 Engine-Lever Condition Foundation Relic Stones (Sockets 1–4)
  { id: 'rel_umbral', name: 'Umbral Veil Relic Stone (Umbral)', cat: 'Condition Foundation (128)', condGroup: 'AETHER_TEMPEST', icon: '🌘', tiered: true, socketGroup: 'foundation', doctrines: ['PRECISION_PACK', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Umbral Potency; applies +1 to +4 Umbral stacks on hit across Tiers 1–7.' },
  { id: 'rel_judgement', name: 'Sacred Scales Relic Stone (Judgement)', cat: 'Condition Foundation (128)', condGroup: 'IRON_SANCTUARY', icon: '⚖️', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'RUIN_EXEC'], desc: '+10% (+0.22%/lvl) Judgement Potency; applies +1 to +4 Judgement stacks on hit across Tiers 1–7.' },
  { id: 'rel_stasis', name: 'Chrono-Rime Relic Stone (Stasis)', cat: 'Condition Foundation (128)', condGroup: 'GLACIAL_SHATTER', icon: '🧊', tiered: true, socketGroup: 'foundation', doctrines: ['SHATTER', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Stasis Potency; applies +1 to +4 Stasis stacks on hit across Tiers 1–7.' },
  { id: 'rel_scar', name: 'Serrated Fang Relic Stone (Scar)', cat: 'Condition Foundation (128)', condGroup: 'CRIMSON_RITE', icon: '🥩', tiered: true, socketGroup: 'foundation', doctrines: ['HEMORRHAGE', 'MARTYR'], desc: '+10% (+0.22%/lvl) Scar Potency; applies +1 to +4 Scar stacks on hit across Tiers 1–7.' },
  { id: 'rel_vengeance', name: 'Grudge-Iron Relic Stone (Vengeance)', cat: 'Condition Foundation (128)', condGroup: 'IRON_SANCTUARY', icon: '🔱', tiered: true, socketGroup: 'foundation', doctrines: ['MARTYR', 'BASTION'], desc: '+10% (+0.22%/lvl) Vengeance Potency; applies +1 to +4 Vengeance stacks on hit across Tiers 1–7.' },
  { id: 'rel_blightfire', name: 'Ghost-Pyre Relic Stone (Blightfire)', cat: 'Condition Foundation (128)', condGroup: 'VIRULENT_BLIGHT', icon: '💚', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'BLIGHT'], desc: '+10% (+0.22%/lvl) Blightfire Potency; applies +1 to +4 Blightfire stacks on hit across Tiers 1–7.' },
  { id: 'rel_lodestone', name: 'Polarized Core Relic Stone (Lodestone)', cat: 'Condition Foundation (128)', condGroup: 'GLACIAL_SHATTER', icon: '🧲', tiered: true, socketGroup: 'foundation', doctrines: ['SHATTER', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Lodestone Potency; applies +1 to +4 Lodestone stacks on hit across Tiers 1–7.' },
  { id: 'rel_cauterize', name: 'Searing Brand Relic Stone (Cauterize)', cat: 'Condition Foundation (128)', condGroup: 'CRIMSON_RITE', icon: '❤️‍🔥', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'HEMORRHAGE'], desc: '+10% (+0.22%/lvl) Cauterize Potency; applies +1 to +4 Cauterize stacks on hit across Tiers 1–7.' },
  { id: 'rel_blitz', name: 'Mach-Storm Relic Stone (Blitz)', cat: 'Condition Foundation (128)', condGroup: 'AETHER_TEMPEST', icon: '🌩️', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Blitz Potency; applies +1 to +4 Blitz stacks on hit across Tiers 1–7.' },
  { id: 'rel_discord', name: 'Dissonant Bell Relic Stone (Discord)', cat: 'Condition Foundation (128)', condGroup: 'GLACIAL_SHATTER', icon: '🎭', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'SHATTER'], desc: '+10% (+0.22%/lvl) Discord Potency; applies +1 to +4 Discord stacks on hit across Tiers 1–7.' },
  { id: 'rel_equilibrium', name: 'Twin-Scale Relic Stone (Equilibrium)', cat: 'Condition Foundation (128)', condGroup: 'IRON_SANCTUARY', icon: '⚖️', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'MARTYR'], desc: '+10% (+0.22%/lvl) Equilibrium Potency; applies +1 to +4 Equilibrium stacks on hit across Tiers 1–7.' },
  { id: 'rel_resolve', name: 'Sheathed Edge Relic Stone (Resolve)', cat: 'Condition Foundation (128)', condGroup: 'TECTONIC_KINETIC', icon: '🗡️', tiered: true, socketGroup: 'foundation', doctrines: ['KINETIC', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Resolve Potency; applies +1 to +4 Resolve stacks on hit across Tiers 1–7.' },
  { id: 'rel_volatility', name: 'Chaos-Fuse Relic Stone (Volatility)', cat: 'Condition Foundation (128)', condGroup: 'SOLAR_PYRE', icon: '🧨', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Volatility Potency; applies +1 to +4 Volatility stacks on hit across Tiers 1–7.' },
  { id: 'rel_stigmata', name: 'Thorn-Crown Relic Stone (Stigmata)', cat: 'Condition Foundation (128)', condGroup: 'CRIMSON_RITE', icon: '🩸', tiered: true, socketGroup: 'foundation', doctrines: ['MARTYR', 'BLIGHT'], desc: '+10% (+0.22%/lvl) Stigmata Potency; applies +1 to +4 Stigmata stacks on hit across Tiers 1–7.' },
  { id: 'rel_runebind', name: 'Octagram Keystone Relic Stone (Runebind)', cat: 'Condition Foundation (128)', condGroup: 'GLACIAL_SHATTER', icon: '💠', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'SHATTER'], desc: '+10% (+0.22%/lvl) Runebind Potency; applies +1 to +4 Runebind stacks on hit across Tiers 1–7.' },
  { id: 'rel_vigil', name: 'Votive Cenotaph Relic Stone (Vigil)', cat: 'Condition Foundation (128)', condGroup: 'IRON_SANCTUARY', icon: '🕯️', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Vigil Potency; applies +1 to +4 Vigil stacks on hit across Tiers 1–7.' },

  // Pool 1B-III: Domains IX–XVI 64 Tactical Condition Foundation Relic Stones (Sockets 1–4)
  { id: 'rel_alpha_mark', name: 'Alpha Scent-Fang Relic Stone (Alpha Mark)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🐾', tiered: true, socketGroup: 'foundation', doctrines: ['PRECISION_PACK', 'HEMORRHAGE'], desc: '+10% (+0.22%/lvl) Alpha Prey-Mark Potency; applies +1 to +4 Alpha Prey-Mark stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_stampede', name: 'Thunder-Hoof Horn Relic Stone (Stampede)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🐗', tiered: true, socketGroup: 'foundation', doctrines: ['KINETIC', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Pack Stampede Potency; applies +1 to +4 Pack Stampede stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_pack_howl', name: 'Dire-Wolf Totem Relic Stone (Pack Howl)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🐺', tiered: true, socketGroup: 'foundation', doctrines: ['PRECISION_PACK', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Shadow-Pack Howl Potency; applies +1 to +4 Shadow-Pack Howl stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_carrion_feast', name: 'Carrion Maw Relic Stone (Carrion Devour)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🦅', tiered: true, socketGroup: 'foundation', doctrines: ['PARASITIC', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Carrion Devour Potency; applies +1 to +4 Carrion Devour stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_primal_surge', name: 'Primeval Marrow Relic Stone (Primal Surge)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🦖', tiered: true, socketGroup: 'foundation', doctrines: ['MARTYR', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Primal Surge Potency; applies +1 to +4 Primal Surge stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_jaw_latch', name: 'Crag-Snapper Jaw Relic Stone (Jaw-Latch)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🐊', tiered: true, socketGroup: 'foundation', doctrines: ['HEMORRHAGE', 'RUIN_EXEC'], desc: '+10% (+0.22%/lvl) Jaw-Latch Potency; applies +1 to +4 Jaw-Latch stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_soul_leash', name: 'Spirit-Collar Relic Stone (Soul-Leash)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🐕‍🦺', tiered: true, socketGroup: 'foundation', doctrines: ['PARASITIC', 'BASTION'], desc: '+10% (+0.22%/lvl) Soul-Leash Bond Potency; applies +1 to +4 Soul-Leash Bond stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_mutagen_bite', name: 'Chimera Gland Relic Stone (Mutagenic Bite)', cat: 'Condition Foundation (128)', condGroup: 'PACK_FERAL', icon: '🧬', tiered: true, socketGroup: 'foundation', doctrines: ['BLIGHT', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Mutagenic Saliva Potency; applies +1 to +4 Mutagenic Saliva stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_caltrops', name: 'Iron-Spur Pouch Relic Stone (Caltrops)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '🔩', tiered: true, socketGroup: 'foundation', doctrines: ['HEMORRHAGE', 'SHATTER'], desc: '+10% (+0.22%/lvl) Barbed Caltrops Potency; applies +1 to +4 Barbed Caltrops stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_sabot_breach', name: 'Tungsten Sabot Relic Stone (Sabot Breach)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '🎯', tiered: true, socketGroup: 'foundation', doctrines: ['PRECISION_PACK', 'SHATTER'], desc: '+10% (+0.22%/lvl) Sabot Breach Potency; applies +1 to +4 Sabot Breach stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_sentry_turret', name: 'Dwarven Cog-Turret Relic Stone (Sentry)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '⚙️', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Clockwork Sentry Potency; applies +1 to +4 Clockwork Sentry stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_hex_cylinder', name: 'Revolver Cylinder Relic Stone (Six-Chamber)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '🔫', tiered: true, socketGroup: 'foundation', doctrines: ['PRECISION_PACK', 'PYRE'], desc: '+10% (+0.22%/lvl) Six-Chamber Cylinder Potency; applies +1 to +4 Six-Chamber Cylinder stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_boiler_vent', name: 'Steam-Boiler Core Relic Stone (Boiler Vent)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '♨️', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'MARTYR'], desc: '+10% (+0.22%/lvl) Boiler Overheat Potency; applies +1 to +4 Boiler Overheat stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_tripwire', name: 'Blasting-Cord Spool Relic Stone (Tripwire)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '🧨', tiered: true, socketGroup: 'foundation', doctrines: ['KINETIC', 'PYRE'], desc: '+10% (+0.22%/lvl) Detonator Tripwire Potency; applies +1 to +4 Detonator Tripwire stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_polarity_mag', name: 'Lodestar Coil Relic Stone (Polarity Magnet)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '🧲', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'BASTION'], desc: '+10% (+0.22%/lvl) Polarity Magnet Potency; applies +1 to +4 Polarity Magnet stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_buzzsaw_salv', name: 'Ripper-Blade Cog Relic Stone (Buzzsaw)', cat: 'Condition Foundation (128)', condGroup: 'ARTIFICE', icon: '🪚', tiered: true, socketGroup: 'foundation', doctrines: ['HEMORRHAGE', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Harvester Buzzsaw Potency; applies +1 to +4 Harvester Buzzsaw stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_mire_sink', name: 'Peat-Vortex Stone Relic Stone (Sinkhole)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '🕳️', tiered: true, socketGroup: 'foundation', doctrines: ['BLIGHT', 'SHATTER'], desc: '+10% (+0.22%/lvl) Mire Sinkhole Potency; applies +1 to +4 Mire Sinkhole stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_tectonic_fault', name: 'Seismic Wedge Relic Stone (Tectonic Fault)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '⛰️', tiered: true, socketGroup: 'foundation', doctrines: ['KINETIC', 'BASTION'], desc: '+10% (+0.22%/lvl) Tectonic Fault Potency; applies +1 to +4 Tectonic Fault stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_orbital_shards', name: 'Spinning Flint-Ring Relic Stone (Orbital Shards)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '🪨', tiered: true, socketGroup: 'foundation', doctrines: ['SHATTER', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Orbital Shards Potency; applies +1 to +4 Orbital Shards stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_ley_spark', name: 'Earth-Vein Crystal Relic Stone (Ley-Conduit)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '💠', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'PYRE'], desc: '+10% (+0.22%/lvl) Ley-Conduit Potency; applies +1 to +4 Ley-Conduit stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_consecrate_ring', name: 'Sanctuary Chalk-Seal Relic Stone (Consecrated Ring)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '⭕', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'PYRE'], desc: '+10% (+0.22%/lvl) Consecrated Ring Potency; applies +1 to +4 Consecrated Ring stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_fog_bank', name: 'Mire-Mist Censer Relic Stone (Fog-Bank)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '🌁', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'BLIGHT'], desc: '+10% (+0.22%/lvl) Rolling Fog-Bank Potency; applies +1 to +4 Rolling Fog-Bank stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_earth_totem', name: 'Granite World-Pillar Relic Stone (Earthbone Totem)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '🗿', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Earthbone Totem Potency; applies +1 to +4 Earthbone Totem stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_worldroot', name: 'Yew-Heart Root Relic Stone (Worldroot)', cat: 'Condition Foundation (128)', condGroup: 'TERRAIN', icon: '🌳', tiered: true, socketGroup: 'foundation', doctrines: ['BLIGHT', 'BASTION'], desc: '+10% (+0.22%/lvl) Worldroot Anchor Potency; applies +1 to +4 Worldroot Anchor stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_time_dilate', name: 'Warped Hourglass Relic Stone (Time Dilation)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '⌛', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'BLIGHT'], desc: '+10% (+0.22%/lvl) Time Dilation Potency; applies +1 to +4 Time Dilation stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_philo_vein', name: 'Chrysopoeia Stone Relic Stone (Philosopher Vein)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '⚗️', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'SHATTER'], desc: "+10% (+0.22%/lvl) Philosopher's Vein Potency; applies +1 to +4 Philosopher's Vein stacks on hit by Tier (Sockets 1–4)." },
  { id: 'rel_phantom_echo', name: 'Chrono-Ghost Shard Relic Stone (Phantom Echo)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '👤', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Phantom Echo Potency; applies +1 to +4 Phantom Echo stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_doom_pendulum', name: 'Grim Escapement Relic Stone (Doom Pendulum)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '🕰️', tiered: true, socketGroup: 'foundation', doctrines: ['RUIN_EXEC', 'KINETIC'], desc: '+10% (+0.22%/lvl) Doom Pendulum Potency; applies +1 to +4 Doom Pendulum stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_alch_vapor', name: 'Fuming Retort Relic Stone (Volatile Vapors)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '🧪', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'BLIGHT'], desc: '+10% (+0.22%/lvl) Volatile Vapors Potency; applies +1 to +4 Volatile Vapors stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_blink_step', name: 'Rift-Stepper Anklet Relic Stone (Blink-Step)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '💫', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Phase Blink-Step Potency; applies +1 to +4 Phase Blink-Step stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_temp_rewind', name: 'Rewind Coil Relic Stone (Temporal Rewind)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '⏪', tiered: true, socketGroup: 'foundation', doctrines: ['PARASITIC', 'MARTYR'], desc: '+10% (+0.22%/lvl) Temporal Rewind Potency; applies +1 to +4 Temporal Rewind stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_causal_loop', name: 'Ouroboros Dial Relic Stone (Causal Paradox)', cat: 'Condition Foundation (128)', condGroup: 'CHRONO_ALCH', icon: '♾️', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Causal Paradox Potency; applies +1 to +4 Causal Paradox stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_bell_dirge', name: 'Steeple Bronze-Bell Relic Stone (Bell Dirge)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '🔔', tiered: true, socketGroup: 'foundation', doctrines: ['RUIN_EXEC', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Bell-Toll Dirge Potency; applies +1 to +4 Bell-Toll Dirge stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_shatter_aria', name: 'Crystal Tuning-Fork Relic Stone (Shatter Aria)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '🎶', tiered: true, socketGroup: 'foundation', doctrines: ['SHATTER', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Shatter-Pitch Aria Potency; applies +1 to +4 Shatter-Pitch Aria stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_choir_chorus', name: 'Seraphim Hymnal Relic Stone (Harmonic Chorus)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '🎼', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Harmonic Chorus Potency; applies +1 to +4 Harmonic Chorus stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_requiem_knell', name: 'Charnel Cantor-Bell Relic Stone (Requiem Knell)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '🕯️', tiered: true, socketGroup: 'foundation', doctrines: ['RUIN_EXEC', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Requiem Knell Potency; applies +1 to +4 Requiem Knell stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_war_cadence', name: 'Hide-Bound War-Drum Relic Stone (War Cadence)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '🥁', tiered: true, socketGroup: 'foundation', doctrines: ['KINETIC', 'MARTYR'], desc: '+10% (+0.22%/lvl) War-Drum Cadence Potency; applies +1 to +4 War-Drum Cadence stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_siren_lull', name: 'Brine-Siren Conch Relic Stone (Siren Lullaby)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '🧜‍♀️', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Siren Lullaby Potency; applies +1 to +4 Siren Lullaby stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_sanct_litany', name: 'Edict Rosary Relic Stone (Sanctuary Litany)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '📿', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Sanctuary Litany Potency; applies +1 to +4 Sanctuary Litany stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_dissonance', name: 'Banshee Throat-Reed Relic Stone (Dissonance)', cat: 'Condition Foundation (128)', condGroup: 'CHOIR_HYMN', icon: '📢', tiered: true, socketGroup: 'foundation', doctrines: ['RUIN_EXEC', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Dissonant Shriek Potency; applies +1 to +4 Dissonant Shriek stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_shadow_stitch', name: 'Umbral Needle Relic Stone (Shadow-Stitch)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '🪡', tiered: true, socketGroup: 'foundation', doctrines: ['HEMORRHAGE', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Shadow-Stitch Potency; applies +1 to +4 Shadow-Stitch stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_garrote_wire', name: 'Silk Piano-Wire Relic Stone (Backstab Garrote)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '🪢', tiered: true, socketGroup: 'foundation', doctrines: ['HEMORRHAGE', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Backstab Garrote Potency; applies +1 to +4 Backstab Garrote stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_shadow_twin', name: 'Ink-Doppelganger Relic Stone (Shadow Twin)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '👥', tiered: true, socketGroup: 'foundation', doctrines: ['PRECISION_PACK', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Shadow Twin Potency; applies +1 to +4 Shadow Twin stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_mirror_shard', name: 'Spiegel-Glass Shard Relic Stone (Mirror-Shatter)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '🪞', tiered: true, socketGroup: 'foundation', doctrines: ['SHATTER', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Mirror-Shatter Potency; applies +1 to +4 Mirror-Shatter stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_smoke_shroud', name: 'Cistern Flash-Powder Relic Stone (Smoke-Shroud)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '💨', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Smoke-Shroud Potency; applies +1 to +4 Smoke-Shroud stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_hallucinate', name: 'Nightshade Censer Relic Stone (Hallucination)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '👁️‍🗨️', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'RUIN_EXEC'], desc: '+10% (+0.22%/lvl) Hallucination Potency; applies +1 to +4 Hallucination stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_phantom_swap', name: 'Decoy Mask Relic Stone (Phantom Swap)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '🎭', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Phantom Swap Potency; applies +1 to +4 Phantom Swap stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_puppet_string', name: 'Razor Marionette Relic Stone (Puppet-String)', cat: 'Condition Foundation (128)', condGroup: 'MIRAGE_CLONE', icon: '🎎', tiered: true, socketGroup: 'foundation', doctrines: ['CURSE_FATE', 'HEMORRHAGE'], desc: '+10% (+0.22%/lvl) Puppet-String Potency; applies +1 to +4 Puppet-String stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_solar_corona', name: 'Helios Corona Relic Stone (Solar Corona)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '☀️', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'MARTYR'], desc: '+10% (+0.22%/lvl) Solar Corona Potency; applies +1 to +4 Solar Corona stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_gravity_well', name: 'Collapsed Star-Core Relic Stone (Gravity Well)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '🪐', tiered: true, socketGroup: 'foundation', doctrines: ['KINETIC', 'SHATTER'], desc: '+10% (+0.22%/lvl) Gravity Well Potency; applies +1 to +4 Gravity Well stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_starfall', name: 'Glint-Meteorite Relic Stone (Starfall)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '🌠', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Starfall Shower Potency; applies +1 to +4 Starfall Shower stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_supernova', name: 'Pulsar Heart Relic Stone (Supernova)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '💥', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Supernova Collapse Potency; applies +1 to +4 Supernova Collapse stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_twin_moons', name: 'Crescent Syzygy Relic Stone (Twin-Moons)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '🌗', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'CURSE_FATE'], desc: '+10% (+0.22%/lvl) Twin-Moons Cycle Potency; applies +1 to +4 Twin-Moons Cycle stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_event_horizon', name: 'Black-Hole Lens Relic Stone (Event Horizon)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '⚫', tiered: true, socketGroup: 'foundation', doctrines: ['RUIN_EXEC', 'KINETIC'], desc: '+10% (+0.22%/lvl) Event Horizon Potency; applies +1 to +4 Event Horizon stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_constellation', name: 'Astrolabe Chart Relic Stone (Constellation)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '✨', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Constellation Link Potency; applies +1 to +4 Constellation Link stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_astral_align', name: 'Wayshrine Sextant Relic Stone (Astral Alignment)', cat: 'Condition Foundation (128)', condGroup: 'CELESTIAL', icon: '🔭', tiered: true, socketGroup: 'foundation', doctrines: ['TEMPEST', 'PRECISION_PACK'], desc: '+10% (+0.22%/lvl) Astral Alignment Potency; applies +1 to +4 Astral Alignment stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_wight_rot', name: 'Barrow-Iron Nail Relic Stone (Wight Rust)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '⚰️', tiered: true, socketGroup: 'foundation', doctrines: ['BLIGHT', 'RUIN_EXEC'], desc: '+10% (+0.22%/lvl) Wight-Barrow Rust Potency; applies +1 to +4 Wight-Barrow Rust stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_charnel_pyre', name: 'Cremation Urn Relic Stone (Charnel Pyre)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '🔥', tiered: true, socketGroup: 'foundation', doctrines: ['PYRE', 'RUIN_EXEC'], desc: '+10% (+0.22%/lvl) Charnel Pyre Potency; applies +1 to +4 Charnel Pyre stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_spirit_wisp', name: 'Grave-Wisp Lantern Relic Stone (Spirit-Lantern)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '🏮', tiered: true, socketGroup: 'foundation', doctrines: ['PARASITIC', 'TEMPEST'], desc: '+10% (+0.22%/lvl) Spirit-Lantern Potency; applies +1 to +4 Spirit-Lantern stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_soul_gem', name: 'Grand Soul-Facet Relic Stone (Soul-Trap Gem)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '🔮', tiered: true, socketGroup: 'foundation', doctrines: ['RUIN_EXEC', 'PARASITIC'], desc: '+10% (+0.22%/lvl) Soul-Trap Gem Potency; applies +1 to +4 Soul-Trap Gem stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_ossuary_totem', name: 'Skull-Cairn Pillar Relic Stone (Ossuary Totem)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '💀', tiered: true, socketGroup: 'foundation', doctrines: ['MARTYR', 'BASTION'], desc: '+10% (+0.22%/lvl) Ossuary Totem Potency; applies +1 to +4 Ossuary Totem stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_grave_chill', name: 'Permafrost Femur Relic Stone (Grave-Chill)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '🥶', tiered: true, socketGroup: 'foundation', doctrines: ['SHATTER', 'RUIN_EXEC'], desc: '+10% (+0.22%/lvl) Grave-Chill Grasp Potency; applies +1 to +4 Grave-Chill Grasp stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_bone_cage', name: 'Calcified Rib-Cage Relic Stone (Bone-Cage)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '🦴', tiered: true, socketGroup: 'foundation', doctrines: ['BASTION', 'HEMORRHAGE'], desc: '+10% (+0.22%/lvl) Bone-Splinter Cage Potency; applies +1 to +4 Bone-Splinter Cage stacks on hit by Tier (Sockets 1–4).' },
  { id: 'rel_phylactery', name: 'Gilded Soul-Jar Relic Stone (Lich-Phylactery)', cat: 'Condition Foundation (128)', condGroup: 'OSSUARY_SOUL', icon: '🏺', tiered: true, socketGroup: 'foundation', doctrines: ['PARASITIC', 'MARTYR'], desc: '+10% (+0.22%/lvl) Lich-Phylactery Potency; applies +1 to +4 Lich-Phylactery stacks on hit by Tier (Sockets 1–4).' },

  // Pool 1D-II & Pool 2-II: Socket 5–7 Doctrine Parity Pet (3) & Boss Hybrid [2-in-1] (6) Relic Stones
  { id: 'rel_pet_blood_frenzy', name: 'Blood-Frenzy Collar Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🩸', tiered: true, socketGroup: 'pet', effectKey: 'blood_frenzy', doctrines: ['MARTYR', 'HEMORRHAGE', 'RUIN_EXEC'], desc: 'Blood-Frenzy (7-Tiered): Grants +12%–39% (+0.30%/lvl) Pet Synergy (+0.5% per 1% missing HP) and Pet crits apply +1 to +3 Sacrifice & Cull stacks.' },
  { id: 'rel_pet_hex_omen', name: 'Jinx-Hound Fetish Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🧿', tiered: true, socketGroup: 'pet', effectKey: 'hex_omen', doctrines: ['CURSE_FATE', 'RUIN_EXEC'], desc: 'Hex-Omen (7-Tiered): Pet bites hex prey (+10%–32% [+0.25%/lvl] Execute & Double-Plunder) and apply +1 to +3 Curse & Expose stacks on hit.' },
  { id: 'rel_pet_iron_aegis', name: 'Bulwark-Hound Harness Pet Relic Stone', cat: 'Pet Relic Stones (Socket 5)', icon: '🛡️', tiered: true, socketGroup: 'pet', effectKey: 'iron_aegis', doctrines: ['BASTION', 'MARTYR', 'PARASITIC'], desc: 'Iron-Aegis (7-Tiered): Pet intercepts 8%–22% (+0.15%/lvl) of incoming hits into Crimson Ward and grants +12%–38% Thorns & Pet Synergy.' },
  { id: 'boss_cathedral', name: 'Cathedral Bell-Aegis [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🔔', tiered: true, socketGroup: 'boss', doctrines: ['BASTION', 'RUIN_EXEC'], desc: '7-Tiered [2-in-1]: +10% (+0.22%/lvl) Personal Fortification & -12% Prayer Drain AND +14% (+0.26%/lvl) Bell-Dirge, Sanctuary-Litany & Execute Potency.' },
  { id: 'boss_ossuary', name: 'Arch-Lich Ossuary [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '💀', tiered: true, socketGroup: 'boss', doctrines: ['PARASITIC', 'RUIN_EXEC'], desc: '7-Tiered [2-in-1]: +14% (+0.26%/lvl) Soul-Gem, Phylactery & Ruin Potency AND +8% (+0.16%/lvl) Crimson Ward Cap & Execute Potency.' },
  { id: 'boss_worldroot', name: 'Worldroot Monolith [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🌳', tiered: true, socketGroup: 'boss', doctrines: ['BASTION', 'PARASITIC'], desc: '7-Tiered [2-in-1]: +16% (+0.30%/lvl) Thorns Retaliation & Earth-Totem Soak AND +3.0% (+0.06%/lvl) Base Life Steal & Worldroot Yield.' },
  { id: 'boss_chrono', name: 'Ouroboros Chrono-Vial [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '⌛', tiered: true, socketGroup: 'boss', doctrines: ['TEMPEST', 'CURSE_FATE'], desc: '7-Tiered [2-in-1]: +12% (+0.24%/lvl) Special Energy Regen & Phantom-Echo/Paradox Potency AND +8% (+0.18%/lvl) Critical Hit Chance.' },
  { id: 'boss_starfall', name: 'Singularity Corona [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '☄️', tiered: true, socketGroup: 'boss', doctrines: ['PYRE', 'SHATTER'], desc: '7-Tiered [2-in-1]: +14% (+0.28%/lvl) Detonation Amplifier & Starfall/Gravity-Well Potency AND +10% (+0.20%/lvl) Defense Penetration.' },
  { id: 'boss_valkyrie', name: 'Scarlet Crucible-Bloom [2-in-1] Relic Stone', cat: 'Boss Hybrid [2-in-1] (Sockets 6–7)', icon: '🌺', tiered: true, socketGroup: 'boss', doctrines: ['BLIGHT', 'MARTYR'], desc: '7-Tiered [2-in-1]: +14% (+0.26%/lvl) Condition Tick Potency (Miasma & Volatile-Vapors) AND +6% (+0.15%/lvl) Base Max Hit.' }
];

function getRelicTieredName(relicObj, tier = 4) {
  if (!relicObj) return 'Relic Stone';
  if (!relicObj.tiered) return relicObj.name;
  const tObj = RELIC_TIER_LADDER[Math.max(0, Math.min(6, (tier || 4) - 1))];
  return `[T${tObj.tier} ${tObj.prefix}] ${relicObj.name}`;
}

const DEFAULT_BOSS_HYBRID_COND_PAIRS = {
  boss_titan: ['warden', 'stagger'],
  boss_exec: ['cull', 'bleed'],
  boss_nosferatu: ['leech', 'sacrifice'],
  boss_storm: ['ricochet', 'prism'],
  boss_brood: ['venom', 'infest'],
  boss_molten: ['burn', 'blast'],
  boss_hydra: ['expose', 'venom'],
  boss_glacial: ['brittle', 'stagger'],
  boss_martyr: ['sacrifice', 'berserk'],
  boss_arisen: ['dragonforge', 'grapple'],
  boss_chaos: ['frenzy', 'impale'],
  boss_packlord: ['command', 'alpha_mark'],
  boss_cathedral: ['bell_dirge', 'sanct_litany'],
  boss_ossuary: ['soul_gem', 'phylactery'],
  boss_worldroot: ['earth_totem', 'worldroot'],
  boss_chrono: ['phantom_echo', 'causal_loop'],
  boss_starfall: ['starfall', 'gravity_well'],
  boss_valkyrie: ['aeonia', 'alch_vapor']
};
window.BOSS_HYBRID_COND_PAIRS = window.BOSS_HYBRID_COND_PAIRS || DEFAULT_BOSS_HYBRID_COND_PAIRS;

// Evaluate whether the player's equipped 8-Socket Relic Stone Board is a PURE Specialist Build or an INTENTIONAL HYBRID Build
function evaluateRelicDoctrineBuild(equippedRelics) {
  if (typeof applyOneTwentyEightConditionsLattice === 'function') {
    applyOneTwentyEightConditionsLattice();
  }
  if (typeof applyRelicParityAndRegionalLootCatalog === 'function' && !window._rsRelicParityInProgress) {
    applyRelicParityAndRegionalLootCatalog();
  }
  const lookup = window.RELIC_COND_ID_LOOKUP || {};
  const bossCondPairs = window.BOSS_HYBRID_COND_PAIRS || DEFAULT_BOSS_HYBRID_COND_PAIRS;
  const petCondPairs = {
    rel_pet_blood_frenzy: ['sacrifice', 'cull'],
    rel_pet_hex_omen: ['curse', 'expose']
  };

  const eqList = (equippedRelics || []).slice(0, 7);
  const detectedConds = [];
  eqList.forEach(eq => {
    if (!eq || !eq.id) return;
    if (lookup[eq.id] && !detectedConds.includes(lookup[eq.id])) {
      detectedConds.push(lookup[eq.id]);
    } else if (bossCondPairs[eq.id]) {
      bossCondPairs[eq.id].forEach(bc => { if (!detectedConds.includes(bc)) detectedConds.push(bc); });
    } else if (petCondPairs[eq.id]) {
      petCondPairs[eq.id].forEach(pc => { if (!detectedConds.includes(pc)) detectedConds.push(pc); });
    }
  });

  const stDefault = (typeof state !== 'undefined' && state.loadout?.style === 'ranged') ? 'venom'
    : (typeof state !== 'undefined' && state.loadout?.style === 'magic') ? 'burn' : 'bleed';
  const primaryCond = detectedConds[0] || stDefault;

  const combatRelics = eqList
    .map(eq => RELIC_DATABASE.find(r => r.id === eq?.id))
    .filter(r => r && r.doctrines && !r.doctrines.includes('NEUTRAL'));

  const cMeta = window.CONDITION_COORD_MAP?.[primaryCond];
  const tagNote = cMeta ? ` [${cMeta.domainId} • ${cMeta.vecShort} • ${cMeta.pilShort}]` : '';

  if (combatRelics.length === 0) {
    return {
      mode: 'pure',
      primaryCond,
      secondaryCond: null,
      title: 'PURE SPECIALIST (Universal Neutral)',
      sharedDoctrines: ['PRECISION_PACK'],
      activeDoctrines: ['PRECISION_PACK'],
      summary: `Primary Condition: ${primaryCond.toUpperCase()}${tagNote} -> 1.20x Pure Damage & Deep Stacks (1.5x past 25) active!`
    };
  }

  let common = [...combatRelics[0].doctrines];
  for (let i = 1; i < combatRelics.length; i++) {
    common = common.filter(tag => combatRelics[i].doctrines.includes(tag));
  }

  const tally = {};
  combatRelics.forEach(r => r.doctrines.forEach(d => { tally[d] = (tally[d] || 0) + 1; }));
  const sortedDoctrines = Object.keys(tally).sort((a, b) => tally[b] - tally[a]);

  if (common.length > 0) {
    const primaryDoc = RELIC_DOCTRINES.find(d => d.id === common[0]) || RELIC_DOCTRINES[0];
    return {
      mode: 'pure',
      primaryCond,
      secondaryCond: null,
      title: `PURE [${primaryDoc.name.toUpperCase()}]`,
      sharedDoctrines: common,
      activeDoctrines: sortedDoctrines,
      summary: `Primary: ${primaryCond.toUpperCase()}${tagNote} • Shared [${common.join('/')}] -> 1.20x Pure Damage & 25-Stack Overload Burst!`
    };
  }

  const secondaryCond = detectedConds[1] || (primaryCond === 'brittle' ? 'bleed' : 'brittle');
  const pairCombo = typeof window.resolveConditionPairCombo === 'function' ? window.resolveConditionPairCombo(primaryCond, secondaryCond) : null;
  const docA = RELIC_DOCTRINES.find(d => d.id === sortedDoctrines[0]) || RELIC_DOCTRINES[0];
  const docB = RELIC_DOCTRINES.find(d => d.id === sortedDoctrines[1]) || RELIC_DOCTRINES[1];
  return {
    mode: 'hybrid',
    primaryCond,
    secondaryCond,
    title: `INTENTIONAL HYBRID [${docA.id} × ${docB.id}]`,
    sharedDoctrines: [],
    activeDoctrines: sortedDoctrines,
    summary: `Pair: ${primaryCond.toUpperCase()} + ${secondaryCond.toUpperCase()}${pairCombo ? ' (★ ' + pairCombo.name + ')' : ''}${tagNote} -> Multiplicative Buckets & 25/25 Reaction!`
  };
}

// 17. THE 5 GUILD HALLS (Zero Skill-Level Locks — Open to Join & Progress via Stone Trials!)
const GUILDS_DATA = [
  {
    id: 'fighters',
    name: "Fighter's Guild",
    styleKey: 'melee',
    reqText: 'Open Enrollment — Progress via Melee & Defender Stone Trials',
    reqCheck: () => true,
    currencyKey: 'fighterMarks',
    currencyName: "Fighter's Marks",
    passiveDesc: '+8% Home Smithing Anvil Speed & +5% High-Cast +2 Melee Stone Chance',
    roomColor: '#451a12',
    npcs: [
      { name: 'Guildmaster Harlan', role: 'Defender Trial Master', gx: 7, gy: 2, color: '#f97316' },
      { name: 'Quartermaster Bora', role: "Fighter's Mark Exchange", gx: 8, gy: 4, color: '#fbbf24' }
    ],
    quests: [
      'Trial 1: The Bronze Parrying Stance (Unlocks Bronze Defender World Drop)',
      'Trial 2: Iron-Breaker Gauntlet (Unlocks Iron Defender World Drop)',
      'Trial 3: Steel Bastion Duel (Unlocks Steel Defender World Drop)',
      'Trial 4: Mithril Cyclops Pit (Unlocks Mithril Defender World Drop)',
      'Trial 5: Adamant Vanguard Trial (Unlocks Adamant Defender World Drop)',
      'Trial 6: Runic Juggernaut Rite (Unlocks Rune Defender World Drop)',
      'Trial 7: Dragonscale Sovereign (Unlocks Uncapped Dragon Defender World Drop)'
    ],
    shop: [
      { name: '100x Armor Dust Bundle', cost: 10, act: () => { state.dust.armor += 100; } },
      { name: '100x Off-Hand Dust Bundle', cost: 10, act: () => { state.dust.offhand += 100; } },
      { name: 'Crimson Cleaver Relic Stone (+1)', cost: 20, act: () => addBagItem({ id: 'rel_cleaver', name: 'Crimson Cleaver Stone (Bleed)', icon: '🩸', kind: 'relic', slotIdx: 0, tier: 4, level: 1, count: 1, baseDust: 55 }) }
    ]
  },
  {
    id: 'archers',
    name: "Archer's Guild",
    styleKey: 'ranged',
    reqText: 'Open Enrollment — Progress via Archery & Sight-Guard Stone Trials',
    reqCheck: () => true,
    currencyKey: 'archeryTickets',
    currencyName: 'Archery Tickets',
    passiveDesc: '+8% Home Fletching Stump Speed & +5% High-Cast +2 Archery Stone Chance',
    roomColor: '#14331d',
    npcs: [
      { name: 'Master Ranger Lyra', role: 'Sight-Guard Trial Master', gx: 7, gy: 2, color: '#22c55e' },
      { name: 'Fletcher Venn', role: 'Archery Ticket Exchange', gx: 8, gy: 4, color: '#4ade80' }
    ],
    quests: [
      'Trial 1: Dead-Eye Target Calibration (Unlocks Wood Sight-Guard World Drop)',
      'Trial 2: Oak-Bough Wind Test (Unlocks Oak Sight-Guard World Drop)',
      'Trial 3: Willow Rapid-Draw Trial (Unlocks Willow Sight-Guard World Drop)',
      'Trial 4: Maple Hawk-Eye Challenge (Unlocks Maple Sight-Guard World Drop)',
      'Trial 5: Yew Long-Range Barrage (Unlocks Yew Sight-Guard World Drop)',
      'Trial 6: Magic String Resonance (Unlocks Magic Sight-Guard World Drop)',
      'Trial 7: Elder Horizon Sovereign (Unlocks Uncapped Elder Sight-Guard World Drop)'
    ],
    shop: [
      { name: '100x Off-Hand Dust Bundle', cost: 10, act: () => { state.dust.offhand += 100; } },
      { name: "Viper's Double-Draw Spec Stone (+1)", cost: 18, act: () => addBagItem({ id: 'spec_vipers_double', name: "Viper's Double-Draw Stone", icon: '🐍', kind: 'spec', specId: 'vipers_double', tier: 4, level: 1, count: 1, baseDust: 65 }) }
    ]
  },
  {
    id: 'mages',
    name: "Mage's Guild",
    styleKey: 'magic',
    reqText: 'Open Enrollment — Progress via Magic & Runic Tome Stone Trials',
    reqCheck: () => true,
    currencyKey: 'arcaneSigils',
    currencyName: 'Arcane Sigils',
    passiveDesc: '+8% Home Siphoning & Obelisk Speed & +5% High-Cast +2 Magic Stone Chance',
    roomColor: '#1e1b4b',
    npcs: [
      { name: 'Arch-Mage Zavros', role: 'Runic Tome Trial Master', gx: 7, gy: 2, color: '#818cf8' },
      { name: 'Runesmith Celestine', role: 'Arcane Sigil Exchange', gx: 8, gy: 4, color: '#c084fc' }
    ],
    quests: [
      'Trial 1: Whispering Zephyr Rite (Unlocks Tome of Air World Drop)',
      'Trial 2: Tidal Conduit Attunement (Unlocks Tome of Water World Drop)',
      'Trial 3: Tectonic Binding Trial (Unlocks Tome of Earth World Drop)',
      'Trial 4: Cinder-Clasp Pyre Trial (Unlocks Tome of Fire World Drop)',
      'Trial 5: Entropy Rift Stabilization (Unlocks Tome of Chaos World Drop)',
      'Trial 6: Sanguine Crimson Liturgy (Unlocks Tome of Blood World Drop)',
      'Trial 7: Astral Soul Awakening (Unlocks Uncapped Tome of Soul World Drop)'
    ],
    shop: [
      { name: '100x Relic Dust Bundle', cost: 10, act: () => { state.dust.relic += 100; } },
      { name: 'Elemental Surge Spec Stone (+1)', cost: 18, act: () => addBagItem({ id: 'spec_elemental_surge', name: 'Elemental Surge Stone', icon: '⚡', kind: 'spec', specId: 'elemental_surge', tier: 4, level: 1, count: 1, baseDust: 65 }) }
    ]
  },
  {
    id: 'thieves',
    name: "Thieves' Guild",
    styleKey: null,
    reqText: 'Open Enrollment — Unlocks Ratway Fence & Multi-Tier Supply Plunder',
    reqCheck: () => true,
    currencyKey: 'fenceMarks',
    currencyName: 'Fence Marks',
    passiveDesc: '+10% Rogue Double-Plunder Chance & Unlocks Ratway Niche Supply Fence Store (Primary Low/Mid-Tier Resource & Catalyst Source)',
    roomColor: '#27173a',
    npcs: [
      { name: 'Night-Walker Vance', role: 'Riftway Grandmaster', gx: 7, gy: 2, color: '#c084fc' },
      { name: 'Master Fence Talia', role: 'Smuggled Secondary Fence', gx: 8, gy: 4, color: '#fbbf24' }
    ],
    quests: [
      'Heist 1: The Cistern Lockbox Caper (Unlocks Tier 1–2 Floor Vault & Bulk Low-Tier Supply Plunder)',
      'Heist 2: Noble Ledger Forgery (Unlocks Smuggled Alchemical Solvents)',
      'Heist 3: Imperial Trade Gallery (Unlocks High-Cast & Double-Jump Spawner Flux)',
      'Heist 4: Grand Treasury Infiltration (+5% Rogue Double-Plunder)',
      "Heist 5: Noctura's Cowl (Master Fence Discount & +10% Bounty Gold Steal)"
    ],
    shop: [
      { name: '5x Wyrm Scale Dust & Abyssal Roe', cost: 8, act: () => { state.bank.secondaries.wyrmScaleDust += 5; state.bank.secondaries.abyssalRoe += 5; } },
      { name: '3x Smuggled Alchemical Solvent', cost: 6, act: () => { state.bank.secondaries.alchemicalSolvent += 3; } },
      { name: '100x Mixed T1–T5 Clan Tribute Stone Pack', cost: 10, act: () => { for(let i=0;i<5;i++){ state.bank.ores[i]+=100; state.bank.logs[i]+=100; state.bank.essences[i]+=100; } } }
    ]
  },
  {
    id: 'dark_brethren',
    name: 'Dark Brethren',
    styleKey: null,
    reqText: 'Open Enrollment — Solo High-Risk PvP Bounty Contracts & Blood Emblems',
    reqCheck: () => true,
    currencyKey: 'bloodMarks',
    currencyName: 'Blood Marks',
    passiveDesc: 'Unlocks Solo High-Risk PvP Bounty Contracts & Earned Blood Emblem (+1 to +5) Party-Parity Scaling',
    roomColor: '#3b0a0a',
    npcs: [
      { name: 'Speaker Valen', role: 'Sanctuary Listener', gx: 7, gy: 2, color: '#ef4444' },
      { name: 'Shadow-Smith Zarik', role: 'Blood Mark Quartermaster', gx: 8, gy: 4, color: '#f43f5e' }
    ],
    quests: [
      'Sacrament 1: Innocence Lost (Unlocks Dark Brethren PvP Bounty Contracts)',
      'Sacrament 2: Whispers in the Smoke (+1s Ambush Isolation Window)',
      'Sacrament 3: Cutpurse Executioner (+10% Sanctuary Guild Bounty Payout)',
      'Sacrament 4: Crimson Vengeance (Unlocks 2x Vengeance Contracts)',
      'Sacrament 5: Listener of the Void-Matron (+15% Sleight-of-Hand +2 Emblem Jump)'
    ],
    shop: [
      { name: '100x Spec Dust Bundle', cost: 12, act: () => { state.dust.spec += 100; } },
      { name: 'Rending Claws Spec Stone (+1)', cost: 18, act: () => addBagItem({ id: 'spec_rending_claws', name: 'Rending Claws Stone', icon: '🗡️', kind: 'spec', specId: 'rending_claws', tier: 4, level: 1, count: 1, baseDust: 65 }) },
      { name: 'Ruby Heart-Piercer Spec Stone (+1)', cost: 22, act: () => addBagItem({ id: 'spec_ruby_piercer', name: 'Ruby Heart-Piercer Stone', icon: '💎', kind: 'spec', specId: 'ruby_piercer', tier: 5, level: 1, count: 1, baseDust: 85 }) }
    ]
  }
];

// 18. SPECIAL ATTACK STONES (12 Base Archetypes + 99 Native Tier-7 Boss Specials Populated at Init)
const SPECIAL_STONES = [
  { id: 'rending_claws', name: 'Rending Claws Special Stone', style: 'melee', cost: 25, multPvE: 1.8, multPvP: 1.8, hits: 4, status: 'bleed', stacks: 12, desc: '4x0.45x sub-tick slashes (1.80x total) applying +12 Bleed stacks. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'sundering_slam', name: "Warlord's Sundering Special Stone", style: 'melee', cost: 50, multPvE: 2.2, multPvP: 1.65, hits: 1, status: 'corrosion', stacks: 10, desc: '2.2x PvE (1.65x PvP) slam inflicting +10 Corrosion & +10 Stagger stacks. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'vanguard_tremor', name: 'Vanguard Tremor Special Stone', style: 'melee', cost: 50, multPvE: 1.75, multPvP: 1.5, hits: 1, status: 'stagger', stacks: 10, desc: 'Hits 4 enemies, pulls 100% party aggro for 8s, grants +20% Fortification & +10 Stagger stacks. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'righteous_cleave', name: 'Righteous Cleave Special Stone', style: 'melee', cost: 50, multPvE: 1.8, multPvP: 1.55, hits: 1, status: 'siphon', stacks: 8, sustain: true, desc: '1.8x strike, heals self 30% (overheal -> Crimson Ward) & restores 10% party HP/Prayer. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'vipers_double', name: "Viper's Double-Draw Special Stone", style: 'ranged', cost: 25, multPvE: 1.8, multPvP: 1.8, hits: 2, status: 'venom', stacks: 10, desc: '2x0.90x twin shots (+35% Crit Chance) applying +10 Venom stacks & Heal-Cut. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'ruby_piercer', name: 'Ruby Heart-Piercer Special Stone', style: 'ranged', cost: 50, multPvE: 2.4, multPvP: 1.85, hits: 1, status: 'blast', stacks: 10, desc: 'Carves 10% monster HP / 4% Boss HP / 12% Player HP & embeds +10 Explosive Blast charges. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'chain_volley', name: 'Chain-Volley Special Stone', style: 'ranged', cost: 50, multPvE: 1.7, multPvP: 1.6, hits: 4, status: 'ricochet', stacks: 12, desc: 'Ricochets across 4 targets, copying active Venom, Bleed & Blind stacks. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'sovereign_renewal', name: 'Sovereign Renewal Special Stone', style: 'ranged', cost: 50, multPvE: 1.4, multPvP: 1.35, hits: 1, status: 'torpor', stacks: 8, sustain: true, desc: 'Purges party debuffs, applies +8 Torpor to target & heals all 4 party members for 20% Max HP. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'elemental_surge', name: 'Conflagration Surge Special Stone', style: 'magic', cost: 25, multPvE: 1.8, multPvP: 1.8, hits: 1, status: 'burn', stacks: 12, desc: '1.80x blast applying +12 Burn & Blast stacks. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'glacial_prison', name: 'Rime Prison Special Stone', style: 'magic', cost: 50, multPvE: 1.9, multPvP: 1.65, hits: 1, status: 'brittle', stacks: 12, desc: 'Encases target in rime, slowing attack speed (Torpor) & applying +12 Brittle Shatter stacks. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'cataclysm_storm', name: 'Cataclysm Tempest Special Stone', style: 'magic', cost: 100, multPvE: 2.8, multPvP: 1.85, hits: 3, status: 'ricochet', stacks: 15, desc: '2.8x full-room tempest (1.85x PvP cap) & triggers instant 25-stack Condition Overload. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true },
  { id: 'sanguine_barrage', name: 'Sanguine Barrage Special Stone', style: 'magic', cost: 50, multPvE: 1.8, multPvP: 1.6, hits: 2, status: 'siphon', stacks: 10, sustain: true, desc: 'Drains blood from 4 targets (1.8x dmg), applying +10 Siphon & healing party for 25% of damage. [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]', isBossSpec: false, t7MasteryBonus: 0.25, _t7NoteAdded: true }
];

// 19. 1v1 RANKED ARENA — GLADIATOR MARK SHOP INVENTORY (Restored from Audit Doc)
const GLADIATOR_SHOP_ITEMS = [
  { id: 'glad_spec_dust', name: "Gladiator's Spec Dust Bundle (150x Spec Dust)", cost: 15, desc: 'Accelerates Special Attack Stone IP infusions.' },
  { id: 'glad_offhand_dust', name: "Gladiator's Off-Hand Dust Bundle (150x Off-Hand Dust)", cost: 15, desc: 'Accelerates Guild Off-Hand Stone IP infusions.' },
  { id: 'glad_ironblood', name: "Gladiator's Ironblood Draft (x5 Branch 4 PvP Elixirs)", cost: 12, desc: 'Grants +12% Crowd-Control Tenacity and +10% PvP Defense Penetration.' },
  { id: 'glad_preset', name: 'Arena Champion Loadout Slot & Title Unlock', cost: 30, desc: 'Unlocks an extra Named Loadout Preset Tab & Champion Stage Title.' }
];

// 20. 21 UNCAPPED SKILLS ROSTER
const SKILLS_LIST = [
  { id: 'melee', name: 'Melee', cat: 'Combat', icon: '⚔️', desc: 'Frontline Accuracy, Max Hit, Minimum Floor & Threat (Never gates Stone tiers)' },
  { id: 'hitpoints', name: 'Hitpoints', cat: 'Combat', icon: '❤️', desc: 'Maximum Health Pool & Crimson Ward Cap' },
  { id: 'mining', name: 'Mining', cat: 'Gathering', icon: '⛏️', desc: 'Home Camp Melee Stone Nodes & Speed/Yield Efficiency' },
  { id: 'defense', name: 'Defense', cat: 'Combat', icon: '🛡️', desc: 'Armor Rating Soak, Evasion & Fortification Scaling' },
  { id: 'agility', name: 'Agility', cat: 'Utility', icon: '👟', desc: 'Hyperbolic Respawn Delay Reduction, Evasion & Ambush Speed' },
  { id: 'smithing', name: 'Smithing', cat: 'Artisan', icon: '🔨', desc: 'Home Anvil Spawner Speed & Material Preservation' },
  { id: 'ranged', name: 'Archery', cat: 'Combat', icon: '🏹', desc: 'Backline Attack Haste, Crit Chance & Flurry Tempo (Never gates Stone tiers)' },
  { id: 'herblore', name: 'Herblist', cat: 'Artisan', icon: '🧪', desc: 'Elixirs & Potions (Primary Herbs + Thieving Secondaries)' },
  { id: 'fishing', name: 'Fishing', cat: 'Gathering', icon: '🎣', desc: 'Home Camp Fishing Spots (Shrimp -> Orca)' },
  { id: 'prayer', name: 'Prayer', cat: 'Combat', icon: '✨', desc: 'Inherent Auto-Bone Sanctification & Harmonic Drain Pool' },
  { id: 'thieving', name: 'Thieving', cat: 'Utility', icon: '🗝️', desc: '#1 Low/Mid-Tier Supply & Catalyst Source, Dungeon Floor Vaults & Double-Plunder' },
  { id: 'cooking', name: 'Cooking', cat: 'Artisan', icon: '🍖', desc: 'Artisan Raw Fish Cooking (Shrimp -> Orca; Cooking Level governs burn vs. success consistency across all 7 tiers)' },
  { id: 'magic', name: 'Magic', cat: 'Combat', icon: '🔮', desc: 'Arcane Max Hit, Condition Potency & Resistance Shred (Never gates Stone tiers)' },
  { id: 'crafting', name: 'Crafting', cat: 'Artisan', icon: '💎', desc: 'Slowest Mastery Curve: Breaks Stones into Universal Dust (Time = Tier Gather Time) & Buffs Dust Yield (+0.5%/lvl)' },
  { id: 'woodcutting', name: 'Woodcutting', cat: 'Gathering', icon: '🪓', desc: 'Home Camp Archery Stone Nodes & Homestead Planks' },
  { id: 'runecrafting', name: 'Runecrafting', cat: 'Artisan', icon: '🏛️', desc: 'Home Obelisk Spawner Speed & High-Cast Procs' },
  { id: 'fletching', name: 'Fletching', cat: 'Artisan', icon: '🪶', desc: 'Home Stump Spawner Speed & Double-Jump Procs' },
  { id: 'homesteading', name: 'Homesteading', cat: 'Utility', icon: '🏡', desc: 'Upgrades Home Map House, Herb Greenhouses (18s), Traplines (24s) & 5 Biome Outpost Expeditions (30s)' },
  { id: 'slayer', name: 'Slayer', cat: 'Combat', icon: '💀', desc: 'Slayer Tasks (Best XP) & All-Superior Dungeon Contracts (Best Multi-Tier Loot)' },
  { id: 'beastmastery', name: 'Beastmastery', cat: 'Gathering', icon: '🐾', desc: 'Monster Baby Drops + Home Snare Traps & 3-Stage Pet Evolution' },
  { id: 'siphoning', name: 'Siphoning', cat: 'Gathering', icon: '🌀', desc: 'Home Camp Magic Stone Rifts (Air -> Water -> Earth -> Fire -> Chaos -> Blood -> Soul)' }
];

// Alias MONSTER_ROOMS to MONSTER_ZONES so all references work seamlessly
const MONSTER_ROOMS = MONSTER_ZONES;

// 20B. THE 99 DUNGEON CONTRACT FLOORS & BOSS ROSTER (Altered Lore from OSRS, Elder Scrolls, Dragon's Dogma & Elden Ring)
// Progression Rule:
//   - Boss Rooms are NOT tiered (just like Monster Rooms).
//   - Each Boss Room (Floors 1 to 99) is unlocked by defeating the Superior version of that floor's boss at the end of a Dungeon Contract floor.
//   - Inside a Dungeon Contract, every floor forces the party to clear all 7 Tiers of Superior Monsters (Waves 1/7 through 7/7) before facing the Floor's Superior Boss (Wave 8/8).
//   - Defeating the Superior Boss permanently unlocks the Regular version of that Boss in the Map tab's single Boss Room (selected via the Floor 1–99 dropdown at the top of the Map tab).
//   - The Regular Boss drops the exact same equipment and material pattern as the Superior Boss at a lower per-kill rate (1x vs 3x Superior Contract rate), making the Regular Boss Room the best place to target-farm a specific boss's drops without clearing 7 waves of Superior monsters first.
//   - Progressive Material & Stone Drop Pattern (`getBossDropPattern(floor)`):
//     Because there are 99 bosses, drops follow a clear, deterministic mathematical pattern that scales in quantity and tier depth the deeper you go (Floor 1 -> Floor 99):
//       * Cycle Focus (7-Floor Cycle):
//         - Floor % 7 === 1: Melee Stone & Armor Dust Focus (+Bonus Hybrid Relic Roll)
//         - Floor % 7 === 2: Archery Stone & Off-Hand Dust Focus (+Bonus Special Stone Roll)
//         - Floor % 7 === 3: Magic Stone & Relic Dust Focus (+Bonus Hybrid Relic Roll)
//         - Floor % 7 === 4: Raw & Cooked Fish Focus (+Bonus Pet Stone Roll)
//         - Floor % 7 === 5: Clean Herbs & Thieving Secondaries Focus (+Bonus Spec Dust)
//         - Floor % 7 === 6: Smuggled Solvents & Spawner Flux Focus (+Bonus All-Dust Bundle)
//         - Floor % 7 === 0 (Milestone Floors 7, 14, 21 .. 98, plus Floor 99): Full Omni-Supply & All-Stone Jackpot Cache!
//       * Progressive Quantity & Material Tier Band:
//         - Max Material Tier Unlocked in Drop Table: `Math.min(7, Math.floor((floor - 1) / 14) + 1)` (Floors 1–14: T1; Floors 15–28: T1–T2; Floors 29–42: T1–T3; Floors 43–56: T1–T4; Floors 57–70: T1–T5; Floors 71–84: T1–T6; Floors 85–99: T1–T7).
//         - Base Material Quantity Multiplier: `Math.floor(floor * 1.65) + 4` noted supplies per kill (3x on Superior Bosses in Dungeon Contracts!).
//         - Base Equipment Stone Drop Quantity: `Math.max(1, Math.floor(floor / 12) + 1)` stones per roll (Stone Tier is still governed 100% by your own upgrade progress cap!).

const BOSS_FLOOR_ROSTER_NAMES = [
  // Band 1: Floors 1–14 (Novice Caves, Burrows & Roadside Tombs — Rec. Combat Lvl 8–26)
  { floor: 1, name: 'Oboros the Hill-moss Giant', origin: 'OSRS', profile: 'Standard' },
  { floor: 2, name: 'Bryophia the Spore-Mother', origin: 'OSRS', profile: 'Vitality' },
  { floor: 3, name: 'Mad-Eye Rick the Tomb-Watchman', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 4, name: 'Bleak-Falls Draugr Overlord', origin: 'Elder Scrolls', profile: 'Fortress' },
  { floor: 5, name: 'Cassardis Hydra-Broodling', origin: "Dragon's Dogma", profile: 'Vitality' },
  { floor: 6, name: 'Scurrius the Sewer-King', origin: 'OSRS', profile: 'Evasive' },
  { floor: 7, name: 'Burrow-Shade of the Six Brothers', origin: 'OSRS', profile: 'Fortress' },
  { floor: 8, name: 'Stonedigger Troll-Chieftain', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 9, name: 'Glenmoril Hag-Matron', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 10, name: 'Dripstone Saurian Alpha', origin: "Dragon's Dogma", profile: 'Evasive' },
  { floor: 11, name: 'Giant Mole-Mother of Falador', origin: 'OSRS', profile: 'Vitality' },
  { floor: 12, name: 'Demi-Human Queen Margot', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 13, name: 'Redoran Ash-Hound Packlord', origin: 'Elder Scrolls', profile: 'Evasive' },
  { floor: 14, name: 'Quarry Ogre-Bonebreaker', origin: "Dragon's Dogma", profile: 'Fortress' },

  // Band 2: Floors 15–28 (Catacombs, Ruins & Frontier Keep — Rec. Combat Lvl 28–46)
  { floor: 15, name: 'Deranged Ruin-Archaeologist', origin: 'OSRS', profile: 'Standard' },
  { floor: 16, name: 'Erdtree Burial Watch-Hound', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 17, name: 'Caller of the Unbound Pale', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 18, name: 'Bluemoon Griffin-Skyhunter', origin: "Dragon's Dogma", profile: 'Evasive' },
  { floor: 19, name: 'Amoxliatl the Frost-Nagual', origin: 'OSRS', profile: 'Standard' },
  { floor: 20, name: 'Pumpkin-Helm Mad Executioner', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 21, name: 'Dwarven Centurion Steam-Guard', origin: 'Elder Scrolls', profile: 'Fortress' },
  { floor: 22, name: 'Witchwood Golem-Monolith', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 23, name: 'Sarachnis the Web-Matriarch', origin: 'OSRS', profile: 'Vitality' },
  { floor: 24, name: 'Tibia Mariner of the Sunken Row', origin: 'Elden Ring', profile: 'Vitality' },
  { floor: 25, name: 'Wispmother of the Pale Pass', origin: 'Elder Scrolls', profile: 'Evasive' },
  { floor: 26, name: 'Shadow-Fort Cyclops Siege-Brute', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 27, name: 'Calvarion the Skeletal Outlaw', origin: 'OSRS', profile: 'Standard' },
  { floor: 28, name: 'Bloodhound Knight Darri-Vex', origin: 'Elden Ring', profile: 'Evasive' },

  // Band 3: Floors 29–42 (Strongholds, Wyrm-Peaks & Deep Fens — Rec. Combat Lvl 48–66)
  { floor: 29, name: 'Kalphite Brood-Empress', origin: 'OSRS', profile: 'Fortress' },
  { floor: 30, name: 'Margit the Fell-Omen Warden', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 31, name: 'Krosis the Dragon-Priest of Shearpoint', origin: 'Elder Scrolls', profile: 'Evasive' },
  { floor: 32, name: 'Watergod Altar Chimera-Beast', origin: "Dragon's Dogma", profile: 'Vitality' },
  { floor: 33, name: 'Scorpia the Venom-Stinger', origin: 'OSRS', profile: 'Vitality' },
  { floor: 34, name: 'Leonine Misbegotten Crusader', origin: 'Elden Ring', profile: 'Evasive' },
  { floor: 35, name: 'Forgemaster of the Aetherium Forge', origin: 'Elder Scrolls', profile: 'Fortress' },
  { floor: 36, name: 'Catacomb Wight-Necromancer', origin: "Dragon's Dogma", profile: 'Vitality' },
  { floor: 37, name: 'King Black Drake of the Deep Wild', origin: 'OSRS', profile: 'Standard' },
  { floor: 38, name: 'Agheel the Lake-Fire Flying Drake', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 39, name: 'Sahloknir the Resurrection Wyrm', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 40, name: 'Greatwall Cockatrice Petrifier', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 41, name: 'Dagannoth Rex-Prime Sovereign', origin: 'OSRS', profile: 'Fortress' },
  { floor: 42, name: 'Godrick the Grafted Scion-Lord', origin: 'Elden Ring', profile: 'Vitality' },

  // Band 4: Floors 43–56 (Calderas, Sanctums & Cursed Citadels — Rec. Combat Lvl 68–86)
  { floor: 43, name: 'Grotesque Guardian Dusk-Gargoyle', origin: 'OSRS', profile: 'Fortress' },
  { floor: 44, name: 'Red Wolf of the Raya-Academy', origin: 'Elden Ring', profile: 'Evasive' },
  { floor: 45, name: 'Morokei the Labyrinthian Arch-Priest', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 46, name: 'Tainted Mountain Gorechimera', origin: "Dragon's Dogma", profile: 'Vitality' },
  { floor: 47, name: 'Abyssal Sire of the Nexus-Rift', origin: 'OSRS', profile: 'Vitality' },
  { floor: 48, name: 'Rennala Queen of the Crescent Moon', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 49, name: 'Vyrthur the Arch-Curate of Snow', origin: 'Elder Scrolls', profile: 'Evasive' },
  { floor: 50, name: 'Everfall Evil-Eye Beholder', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 51, name: 'Kraken-Emperor of the Cove', origin: 'OSRS', profile: 'Vitality' },
  { floor: 52, name: 'Royal Knight Loretta of the Manor', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 53, name: 'Durnehviir the Soul-Cairn Necro-Wyrm', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 54, name: 'Chamber of Fate Arch-Hydra', origin: "Dragon's Dogma", profile: 'Vitality' },
  { floor: 55, name: 'Thermonuclear Smoke-Devil Sovereign', origin: 'OSRS', profile: 'Evasive' },
  { floor: 56, name: 'Magma Wyrm Makar of the Precipice', origin: 'Elden Ring', profile: 'Fortress' },

  // Band 5: Floors 57–70 (God-Wars, Star-Scourge & Bitterblack Threshold — Rec. Combat Lvl 88–104)
  { floor: 57, name: 'General Graardor the Bandosian Juggernaut', origin: 'OSRS', profile: 'Fortress' },
  { floor: 58, name: 'Kree-Arra the Armadylean Gale-Sovereign', origin: 'OSRS', profile: 'Evasive' },
  { floor: 59, name: 'Commander Zilyana the Saradominist Archon', origin: 'OSRS', profile: 'Standard' },
  { floor: 60, name: 'Kril Tsutsaroth the Zamorakian Cleaver', origin: 'OSRS', profile: 'Vitality' },
  { floor: 61, name: 'Elemer of the Briar-Executioner Bell', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 62, name: 'Umaril the Unfeathered Auroran King', origin: 'Elder Scrolls', profile: 'Standard' },
  { floor: 63, name: 'Bitterblack Gazer of the Shrine', origin: "Dragon's Dogma", profile: 'Vitality' },
  { floor: 64, name: 'Cerberus the Three-Headed Hellhound', origin: 'OSRS', profile: 'Standard' },
  { floor: 65, name: 'Starscourge Radahn the Gravity Conqueror', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 66, name: 'Harkon the Volkihar Blood-Lord', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 67, name: 'Cursed Bishop & Dark-Dragon Duo', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 68, name: 'Zulrah the Profit-Serpent of the Swamp', origin: 'OSRS', profile: 'Evasive' },
  { floor: 69, name: 'Astel Naturalborn of the Void-Rift', origin: 'Elden Ring', profile: 'Evasive' },
  { floor: 70, name: 'Karstaag the Frost-Giant Monarch', origin: 'Elder Scrolls', profile: 'Fortress' },

  // Band 6: Floors 71–84 (Elder Wyrms, Demigod Thrones & Abyssal Wardens — Rec. Combat Lvl 106–122)
  { floor: 71, name: 'Vorkath the Ungael Undead Wyrm', origin: 'OSRS', profile: 'Fortress' },
  { floor: 72, name: 'Phantom Muspah of the Ghorrock Vault', origin: 'OSRS', profile: 'Standard' },
  { floor: 73, name: 'Morgott the Omen-King of the Throne', origin: 'Elden Ring', profile: 'Standard' },
  { floor: 74, name: 'Miraak the First Dragonborn Traitor', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 75, name: 'Bitterblack Gorecyclops Condemned', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 76, name: 'Alchemical Hydra of the Karuulm Vat', origin: 'OSRS', profile: 'Vitality' },
  { floor: 77, name: 'Rykard Lord of Blasphemous Serpent-Fire', origin: 'Elden Ring', profile: 'Vitality' },
  { floor: 78, name: 'Dagoth-Ur the Sharmat of Red Mountain', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 79, name: 'Living Armor of the Fallen Sanctuary', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 80, name: 'Corporeal Beast of the Spirit-Cave', origin: 'OSRS', profile: 'Vitality' },
  { floor: 81, name: 'Fire Giant Forge-Watcher of the Peak', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 82, name: 'Almalexia the Hands-of-Mournhold', origin: 'Elder Scrolls', profile: 'Evasive' },
  { floor: 83, name: 'Death the Reaper of Bitterblack Maze', origin: "Dragon's Dogma", profile: 'Evasive' },
  { floor: 84, name: 'Nex the Fifth-General of Ancient Prison', origin: 'OSRS', profile: 'Fortress' },

  // Band 7: Floors 85–99 (Supreme Pantheon, Raid Sovereigns & World-Eaters — Rec. Combat Lvl 124–150+)
  { floor: 85, name: 'Duke Sucellus of the Ghorrock Asylum', origin: 'OSRS', profile: 'Vitality' },
  { floor: 86, name: 'The Leviathan of the Scar-Abyss', origin: 'OSRS', profile: 'Evasive' },
  { floor: 87, name: 'The Whisperer of the Sunken Cathedral', origin: 'OSRS', profile: 'Standard' },
  { floor: 88, name: 'Vardorvis the Strangled Executioner', origin: 'OSRS', profile: 'Fortress' },
  { floor: 89, name: 'Mohg Lord of Sanguine Blood-Dynasty', origin: 'Elden Ring', profile: 'Vitality' },
  { floor: 90, name: 'Mannimarco the King of Worms', origin: 'Elder Scrolls', profile: 'Vitality' },
  { floor: 91, name: 'Grigori the Great Red Wyrm of Destiny', origin: "Dragon's Dogma", profile: 'Fortress' },
  { floor: 92, name: 'Great Olm of the Chambers of Xeric', origin: 'OSRS', profile: 'Standard' },
  { floor: 93, name: 'Lady Verzik Vitur of the Blood-Theatre', origin: 'OSRS', profile: 'Vitality' },
  { floor: 94, name: 'Tumeken-Warden of the Tombs of Amascut', origin: 'OSRS', profile: 'Fortress' },
  { floor: 95, name: 'Maliketh the Black-Blade of Destined Ruin', origin: 'Elden Ring', profile: 'Evasive' },
  { floor: 96, name: 'Malenia Blade of the Scarlet Aeonia', origin: 'Elden Ring', profile: 'Evasive' },
  { floor: 97, name: 'Dragonlord Placidusax of the Storm-Beyond-Time', origin: 'Elden Ring', profile: 'Fortress' },
  { floor: 98, name: 'Daimon the Awakened Arisen of Bitterblack', origin: "Dragon's Dogma", profile: 'Standard' },
  { floor: 99, name: 'TzKal-Zuk & Alduin the World-Eater Sovereign', origin: 'OSRS / Elder Scrolls / Elden Ring Apex', profile: 'Apex Fortress' }
];

// Deterministic Progressive Boss Drop Pattern Helper (Floors 1 to 99)
// Boss Floor strictly scales Drop QUANTITY; Stone & Material Tiers are governed by your unlocked Stone Tiers (never gated by floor level)!
function getBossDropPattern(floor) {
  const fl = Math.max(1, Math.min(99, floor || 1));
  const floorTier = fl >= 92 ? 7 : fl >= 82 ? 6 : fl >= 70 ? 5 : fl >= 50 ? 4 : fl >= 30 ? 3 : fl >= 15 ? 2 : 1;
  const unlockedCap = (typeof getPlayerMaxUnlockedStoneTier === 'function' && typeof state !== 'undefined')
    ? getPlayerMaxUnlockedStoneTier()
    : 7;
  const liveMatTier = Math.max(1, Math.min(floorTier, unlockedCap));
  const maxMatTier = floorTier;
  const baseMatQty = Math.floor(fl * 1.65) + 4;
  const baseDustQty = Math.floor(fl * 4.5) + 15;
  const baseStoneQty = Math.max(1, Math.floor(fl / 14) + 1);
  const cycle = fl % 7;

  let cycleFocusName = '';
  let cycleSummary = '';
  if (fl === 99 || cycle === 0) {
    cycleFocusName = 'Omni-Cache & Apex Relic Pattern';
    cycleSummary = `T1–T${maxMatTier} All Stones, Herbs, Fish & Secondaries (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + +${baseDustQty} All Tradable Dusts + ${baseStoneQty}x Equipment/Relic/Spec Stone Roll`;
  } else if (cycle === 1) {
    cycleFocusName = 'Melee Stone & Armor Dust Pattern';
    cycleSummary = `T1–T${maxMatTier} Melee Stones (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + +${baseDustQty} Armor Dust + ${baseStoneQty}x Armor/Hybrid Relic Roll`;
  } else if (cycle === 2) {
    cycleFocusName = 'Archery Stone & Off-Hand Dust Pattern';
    cycleSummary = `T1–T${maxMatTier} Archery Stones (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + +${baseDustQty} Off-Hand Dust + ${baseStoneQty}x Off-Hand/Spec Stone Roll`;
  } else if (cycle === 3) {
    cycleFocusName = 'Magic Stone & Relic Dust Pattern';
    cycleSummary = `T1–T${maxMatTier} Magic Stones (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + +${baseDustQty} Relic Dust + ${baseStoneQty}x Boss Hybrid Relic Roll`;
  } else if (cycle === 4) {
    cycleFocusName = 'Raw/Cooked Fish & Pet Relic Pattern';
    cycleSummary = `T1–T${maxMatTier} Raw & Cooked Fish (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + ${baseStoneQty}x Wild Pet / Pet Relic Roll`;
  } else if (cycle === 5) {
    cycleFocusName = 'Clean Herbs & Thieving Secondary Pattern';
    cycleSummary = `T1–T${maxMatTier} Clean Herbs (Herb Pouch) & Secondaries (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + +${baseDustQty} Spec Dust`;
  } else {
    cycleFocusName = 'Alchemical Solvent & Spawner Flux Pattern';
    cycleSummary = `T1–T${maxMatTier} Solvents, Spawner Fluxes & Mixed Stones (x${baseMatQty} Base / x${baseMatQty * 3} Superior) + +${baseDustQty} Mixed Dusts`;
  }

  return {
    floor: fl,
    floorTier,
    liveMatTier,
    maxMatTier,
    baseMatQty,
    supMatQty: baseMatQty * 3,
    baseDustQty,
    supDustQty: baseDustQty * 3,
    baseStoneQty,
    supStoneQty: baseStoneQty * 3,
    cycle,
    cycleFocusName,
    cycleSummary
  };
}

const BOSS_DUNGEONS = BOSS_FLOOR_ROSTER_NAMES.map(b => {
  const fl = b.floor;
  const recLvl = Math.round(6 + fl * 1.45);
  const hp = Math.round(950 * Math.pow(1.068, fl - 1));
  const atk = Math.round(22 * Math.pow(1.045, fl - 1));
  const pat = getBossDropPattern(fl);
  return {
    id: `boss_f${fl}`,
    floor: fl,
    tier: pat.maxMatTier, // Compatibility fallback for material tier band (Boss Rooms themselves are NOT tiered!)
    recCombatLvl: `Rec. Lvl ${recLvl}`,
    name: `Floor ${fl}: ${b.name}`,
    shortName: b.name,
    origin: b.origin,
    profile: b.profile,
    hp,
    atk,
    dropPatternName: pat.cycleFocusName,
    drop: pat.cycleSummary
  };
});

// Build Unified Map Grid (Home + 7 Combat-Level Monster Zones + 1 Unified Boss Sanctum Room)
const ALL_MAP_ROOMS = [
  { id: 'home', kind: 'home', tier: 1, name: 'Home Base Camp', sub: 'Personal Spawner, Nodes & Homestead', bgGrad: 'from-emerald-950/80 to-stone-900' }
];
for (let t = 1; t <= 7; t++) {
  const mz = MONSTER_ZONES[t - 1];
  ALL_MAP_ROOMS.push({
    id: `monster_${t}`,
    kind: 'monster',
    tier: t,
    recCombatLvl: mz.recCombatLvl,
    name: mz.name,
    sub: `${mz.recCombatLvl} • ${mz.dropQtyDesc} (Drop Tier = Your Upgrade Cap)`,
    bgGrad: 'from-amber-950/70 to-stone-900'
  });
}
// Single Boss Room in the Map Tab (Uses the top Floor 1–99 Boss Dropdown to select which unlocked Regular Boss you fight!)
ALL_MAP_ROOMS.push({
  id: 'boss_sanctum',
  kind: 'boss',
  tier: 1,
  bossId: 'boss_f1',
  recCombatLvl: 'Floors 1–99',
  name: '👑 Boss Sanctum (Regular Bosses)',
  sub: 'Unlocked by Clearing Floor 1–99 Superior Bosses in Dungeon Contracts',
  bgGrad: 'from-red-950/85 to-stone-900'
});

// 21. MASTER PRAYER BOOK CATALOG (Used by Both Prayer Book & Loadout Builder OSRS Icon Grid)
// Clicking any prayer icon toggles it ON; picking another prayer of the same category (overhead, mastery, godPrayer) automatically turns off the previous one in that category!
const ALL_PRAYERS_CATALOG = [
  // Category 1: Overhead Prayers (family: 'overhead')
  { id: 'protect_melee', family: 'overhead', familyLabel: 'Overhead Prayer', name: 'Protect from Melee (37)', shortName: 'Prot Melee', icon: '🗡️', desc: '+35% Melee Fortification in Rooms (+20% Boss/PvP)' },
  { id: 'protect_missiles', family: 'overhead', familyLabel: 'Overhead Prayer', name: 'Protect from Missiles (40)', shortName: 'Prot Missiles', icon: '🏹', desc: '+35% Archery Fortification in Rooms (+20% Boss/PvP)' },
  { id: 'protect_magic', family: 'overhead', familyLabel: 'Overhead Prayer', name: 'Protect from Magic (43)', shortName: 'Prot Magic', icon: '🔮', desc: '+35% Magic Fortification in Rooms (+20% Boss/PvP)' },
  { id: 'vampiric_grace', family: 'overhead', familyLabel: 'Overhead Prayer', name: 'Vampiric Grace (85)', shortName: 'Vampiric', icon: '🦇', desc: '+2.5% Life Steal & 1.5% Party Lowest-HP Heal' },
  { id: 'aegis_vanguard', family: 'overhead', familyLabel: 'Overhead Prayer', name: 'Aegis of the Vanguard (90)', shortName: 'Aegis', icon: '🛡️', desc: '+100% Melee Threat, +12% Self Fort, +8% Party Boss Fort' },

  // Category 2: Style Mastery Prayers (family: 'mastery')
  { id: 'piety', family: 'mastery', familyLabel: 'Style Mastery', name: 'Valor (70 Melee)', shortName: 'Valor', icon: '⚔️', desc: '+12% Melee Dmg/Acc, +15% Armor Rating' },
  { id: 'rigour', family: 'mastery', familyLabel: 'Style Mastery', name: 'Deadeye (74 Archery)', shortName: 'Deadeye', icon: '🎯', desc: '+12% Archery Dmg/Acc, +10% Crit Dmg, +10% Armor' },
  { id: 'augury', family: 'mastery', familyLabel: 'Style Mastery', name: 'Arcana (77 Magic)', shortName: 'Arcana', icon: '✨', desc: '+12% Magic Dmg, +15% Acc, +10% Status Potency' },
  { id: 'ruinous_overdrive', family: 'mastery', familyLabel: 'Style Mastery', name: 'Ruinous Overdrive (95)', shortName: 'Ruinous', icon: '🔥', desc: '+15% Multiplicative Damage, -8% Self Fortification' },

  // Category 3: Archetype & Ascended God Prayers (family: 'godPrayer')
  { id: 'vow_viper', family: 'godPrayer', familyLabel: 'Archetype Litany', name: 'Litany of the Viper (60)', shortName: 'Viper Litany', icon: '🐍', desc: '+8% Poison/Bleed DoT Damage & Application' },
  { id: 'vow_earthshaker', family: 'godPrayer', familyLabel: 'Archetype Litany', name: 'Litany of the Earthshaker (64)', shortName: 'Earthshaker', icon: '🔨', desc: '+8% Defense Penetration & +12% Stagger/Chill' },
  { id: 'vow_tempest', family: 'godPrayer', familyLabel: 'Archetype Litany', name: 'Litany of the Tempest (68)', shortName: 'Tempest Litany', icon: '⚡', desc: '+5% Attack Speed & +10% Crit Damage' },
  { id: 'verdant_renewal', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: 'Verdant Renewal (Guthrik 35)', shortName: 'Verdant', icon: '🌿', desc: '+10% Food/Elixir Healing & +8% [BLIGHT]/[PARASITIC] Potency' },
  { id: 'sundering_roar', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: 'Sundering Roar (Gorrak 65)', shortName: 'Sundering', icon: '🪓', desc: '+10% Defense Pen & +10% [KINETIC]/[HEMORRHAGE] Potency' },
  { id: 'curse_empty_fate', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: 'Curse of Empty Fate (Nil 65)', shortName: 'Empty Fate', icon: '🧿', desc: '+10% Execute & +10% [RUIN_EXEC]/[CURSE_FATE] Potency' },
  { id: 'prismatic_shatter', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: 'Prismatic Shatter (Cyrene 65)', shortName: 'Prismatic', icon: '💎', desc: '+10% Min Hit Floor & +10% [SHATTER]/[TEMPEST] Potency' },
  { id: 'divine_retribution', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: 'Divine Retribution (Saradorn 65)', shortName: 'Retribution', icon: '🏰', desc: '+12% Thorns & +10% [BASTION]/[KINETIC] Potency' },
  { id: 'flames_of_ruin', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: 'Flames of Ruin (Malzorak 65)', shortName: 'Flames Ruin', icon: '🌋', desc: '+10% Crit Dmg & +10% [PYRE]/[MARTYR] Potency' },
  { id: 'stormcallers_eye', family: 'godPrayer', familyLabel: 'Ascended God Prayer', name: "Stormcaller's Eye (Avelon 65)", shortName: 'Stormcaller', icon: '🦅', desc: '+8% Attack Haste & +10% [PRECISION_PACK]/[TEMPEST] Potency' }
];

// 22. ARTISAN MODE HERBLORE POTION RECIPES CATALOG
const HERBLORE_RECIPES_CATALOG = [
  { id: 'overload', name: 'Overload Elixir', icon: '🧪', herbTier: 1, herbIdx: 0, herbName: 'Guano Leaf', secKey: 'wyrmScaleDust', secName: 'Wyrm Scale Dust', desc: '+15% All Combat Stats in Druid Belt (Uses Guano Leaf directly from Herb Pouch)' },
  { id: 'superPrayer', name: 'Super Prayer Restore', icon: '✨', herbTier: 2, herbIdx: 1, herbName: 'Marrow-Dill', secKey: 'birdNests', secName: 'Crushed Bird Nests', desc: 'Restores +120 Prayer Points on Auto-Sip (Uses Marrow-Dill directly from Herb Pouch)' },
  { id: 'harvesterDraught', name: "Harvester's Draught", icon: '⛏️', herbTier: 3, herbIdx: 2, herbName: 'Ransom Weed', secKey: 'nightshadeSpores', secName: 'Nightshade Spores', desc: '+15% Home Node Stone Gathering Speed & Double-Yield (Uses Ransom Weed from Herb Pouch)' },
  { id: 'alchemicalFluxElixir', name: 'Alchemical Spawner Flux', icon: '🔨', herbTier: 4, herbIdx: 3, herbName: 'Irate Leaf', secKey: 'bloodWine', secName: 'Blood-Wine Distillate', desc: '+18% Home Spawner Haste & Critical 2x Stone Proc (Uses Irate Leaf from Herb Pouch)' },
  { id: 'shadowStrideTonic', name: 'Shadow-Stride Tonic', icon: '👟', herbTier: 5, herbIdx: 4, herbName: 'Lantern-Thyme', secKey: 'abyssalRoe', secName: 'Abyssal Roe', desc: '-15% Monster Respawn Delay & +15% Rogue Double-Loot (Uses Lantern-Thyme from Herb Pouch)' }
];

// 23. 16×8 CONDITION RESONANCE LATTICE, VECTORS, PILLARS & PARTY CAPSTONE CATALOGS
window.CONDITION_GRID_DOMAINS = [
  { idx: 0, id: 'CRIMSON_RITE', name: 'Crimson Rite', doc: 'HEMORRHAGE', icon: '💎' },
  { idx: 1, id: 'VIRULENT_BLIGHT', name: 'Virulent Blight', doc: 'BLIGHT', icon: '💎' },
  { idx: 2, id: 'SOLAR_PYRE', name: 'Solar Pyre', doc: 'PYRE', icon: '💎' },
  { idx: 3, id: 'GLACIAL_SHATTER', name: 'Glacial Shatter', doc: 'SHATTER', icon: '💎' },
  { idx: 4, id: 'TECTONIC_KINETIC', name: 'Tectonic Kinetic', doc: 'KINETIC', icon: '💎' },
  { idx: 5, id: 'AETHER_TEMPEST', name: 'Aether Tempest', doc: 'TEMPEST', icon: '💎' },
  { idx: 6, id: 'IRON_SANCTUARY', name: 'Iron Sanctuary', doc: 'BASTION', icon: '💎' },
  { idx: 7, id: 'ABYSSAL_FATE', name: 'Abyssal Fate', doc: 'CURSE_FATE', icon: '💎' },
  { id: 'PACK_FERAL', name: 'IX. Feral Pack & Symbiont', doc: 'PRECISION_PACK', icon: '🐾', desc: 'Pure Pet-carry conditions (Sockets 1–4): Alpha mauls, spectral pack-hounds, weapon-step leashes & mutagenic bites.', idx: 8 },
  { id: 'ARTIFICE', name: 'X. Artifice & Ballistics', doc: 'SHATTER', icon: '⚙️', desc: 'Stage contraptions: roam-scaled caltrops, autonomous clockwork turrets, 6-chamber cylinders & salvage buzzsaws.', idx: 9 },
  { id: 'TERRAIN', name: 'XI. Geomancy & Terrain', doc: 'BASTION', icon: '🌍', desc: 'Stage tile control: consecrated rings, mire sinkholes, orbital flint shards, earthbone totems & worldroot sap.', idx: 10 },
  { id: 'CHRONO_ALCH', name: 'XII. Chronomancy & Alchemy', doc: 'TEMPEST', icon: '⏳', desc: 'Time & Druid Belt alchemy: highest-hit phantom echoes, wound rewinds, belt-elixir scaling & causal double-bursts.', idx: 11 },
  { id: 'CHOIR_HYMN', name: 'XIII. War-Choir & Hymns', doc: 'RUIN_EXEC', icon: '🔔', desc: 'Prayer-drain sonic shockwaves: bell-toll dirges, multi-vow choruses, 4-beat war-drums & omni-breach shrieks.', idx: 12 },
  { id: 'MIRAGE_CLONE', name: 'XIV. Mirage & Shadow-Clone', doc: 'CURSE_FATE', icon: '👥', desc: 'Flanking illusions: opposite-side shadow twins, pincer garrotes, mirror-shatter decoys & smoke assassinations.', idx: 13 },
  { id: 'CELESTIAL', name: 'XV. Celestial & Cosmic Gravity', doc: 'PYRE', icon: '☄️', desc: 'Orbital phenomena: starfall meteors, waxing/waning twin-moons, <25% HP regen-lock horizons & wayshrine conjunctions.', idx: 14 },
  { id: 'OSSUARY_SOUL', name: 'XVI. Soul-Binder & Ossuary Rites', doc: 'PARASITIC', icon: '💀', desc: 'Bone & soul-vessel rites: kill-charged soul gems, auto-bone thorny cages, fight-long barrow rot & lich phylacteries.', idx: 15 }
];

window.CONDITION_GRID_ROLES = [
  { idx: 0, id: 'ATTRITION_CORE', name: 'Attrition Core' },
  { idx: 1, id: 'CATALYST_SHELL', name: 'Catalyst Shell' },
  { idx: 2, id: 'DETONATOR_LOCK', name: 'Detonator Lock' },
  { idx: 3, id: 'OVERDRIVE_SURGE', name: 'Overdrive Surge' },
  { idx: 4, id: 'BREAKER_SHRED', name: 'Breaker Shred' },
  { idx: 5, id: 'CONDUIT_LINK', name: 'Conduit Link' },
  { idx: 6, id: 'VERDICT_EXEC', name: 'Verdict Execution' },
  { idx: 7, id: 'PARASITIC_DRAIN', name: 'Parasitic Drain' }
];

window.CONDITION_STAGE_VECTORS = [
  { id: 'STRIKE', name: 'Direct Impact Vector', short: 'Strike' },
  { id: 'COMPANION', name: 'Companion & Clone Vector', short: 'Summon' },
  { id: 'CONSTRUCT', name: 'Zone & Contraption Vector', short: 'Zone' },
  { id: 'PULSE', name: 'Harmonic & Rite Vector', short: 'Pulse' }
];

window.CONDITION_CRUCIBLE_PILLARS = [
  { id: 'FLESH', name: 'Blood & Sinew Pillar', short: 'Flesh' },
  { id: 'IRON', name: 'Slag & Iron Pillar', short: 'Iron' },
  { id: 'STONE', name: 'Bedrock & Bone Pillar', short: 'Stone' },
  { id: 'AETHER', name: 'Star & Ley Pillar', short: 'Aether' }
];

window.CONDITION_RESONANCE_GRID = [
  ['bleed', 'scar', 'cauterize', 'sacrifice', 'sever', 'impale', 'stigmata', 'leech'],
  ['venom', 'putrefy', 'asphyxiate', 'blightfire', 'corrosion', 'infest', 'decay', 'aeonia'],
  ['burn', 'drench', 'blast', 'dragonforge', 'ruin', 'resonance', 'volatility', 'overcharge'],
  ['brittle', 'petrify', 'stasis', 'runebind', 'discord', 'lodestone', 'expose', 'brine'],
  ['stagger', 'grapple', 'scourge', 'berserk', 'crucible', 'tether', 'resolve', 'cull'],
  ['ricochet', 'prism', 'rift', 'blitz', 'brand', 'command', 'tempo', 'umbral'],
  ['warden', 'reflect', 'vengeance', 'vigil', 'silence', 'equilibrium', 'judgement', 'karma'],
  ['frenzy', 'curse', 'torpor', 'blind', 'inversion', 'fear', 'greed', 'siphon'],
  ['alpha_mark', 'stampede', 'pack_howl', 'carrion_feast', 'primal_surge', 'jaw_latch', 'soul_leash', 'mutagen_bite'],
  ['caltrops', 'sabot_breach', 'sentry_turret', 'hex_cylinder', 'boiler_vent', 'tripwire', 'polarity_mag', 'buzzsaw_salv'],
  ['mire_sink', 'tectonic_fault', 'orbital_shards', 'ley_spark', 'consecrate_ring', 'fog_bank', 'earth_totem', 'worldroot'],
  ['time_dilate', 'philo_vein', 'phantom_echo', 'doom_pendulum', 'alch_vapor', 'blink_step', 'temp_rewind', 'causal_loop'],
  ['bell_dirge', 'shatter_aria', 'choir_chorus', 'requiem_knell', 'war_cadence', 'siren_lull', 'sanct_litany', 'dissonance'],
  ['shadow_stitch', 'garrote_wire', 'shadow_twin', 'mirror_shard', 'smoke_shroud', 'hallucinate', 'phantom_swap', 'puppet_string'],
  ['solar_corona', 'gravity_well', 'starfall', 'supernova', 'twin_moons', 'event_horizon', 'constellation', 'astral_align'],
  ['wight_rot', 'charnel_pyre', 'spirit_wisp', 'soul_gem', 'ossuary_totem', 'grave_chill', 'bone_cage', 'phylactery']
];

window.HETEROSIS_COMBOS_CATALOG = [
  { id: 'het_blood_furnace', domains: [0, 2], name: 'Sanguine Blast-Furnace', desc: 'Fuses Arterial Hemorrhage with Solar Pyre: stack-consuming bursts ignite bleeding tissue for +35% True-Burn & +15% Party Lifesteal.' },
  { id: 'het_necrotic_alkahest', domains: [1, 3], name: 'Alkahest Rime-Plague', desc: 'Fuses Virulent Blight with Glacial Shatter: calcifies rotting targets so every DoT tick rolls Min-Floor Shatter & +20% Armor strip.' },
  { id: 'het_rail_cataclysm', domains: [2, 5], name: 'Supernova Rail-Tempest', desc: 'Fuses Solar Pyre with Aether Tempest: multi-hit Flurries & Ricochets carry Volatility ceiling sparks across all targets.' },
  { id: 'het_tectonic_bastion', domains: [4, 6], name: 'Monolith Iron-Verdict', desc: 'Fuses Tectonic Kinetic with Iron Sanctuary: converts Party Armor, Prayer & Grudge into 1.85x un-dodgeable One-Stroke Fortress Slams.' },
  { id: 'het_umbral_guillotine', domains: [5, 7], name: 'Twilight Phantom-Gallows', desc: 'Fuses Aether Tempest with Abyssal Fate: enemy misses and hexed rolls feed Blitz Flurries and instant Cull executions.' },
  { id: 'het_martyr_contagion', domains: [0, 1], name: 'Crimson Miasma-Reactor', desc: 'Fuses Crimson Rite with Virulent Blight: self-ping Stigmata & Scar wounds double Miasma/Blightfire True-DoT ticks party-wide.' },
  { id: 'het_glacial_gravity', domains: [3, 4], name: 'Cryo-Singularity Crusher', desc: 'Fuses Glacial Shatter with Tectonic Kinetic: Stasis & Discord lock foes in Omni-Weakness while Resolve & Brittle deal +40% Super-Crit.' },
  { id: 'het_sacred_paradox', domains: [6, 7], name: 'Inquisitor Fate-Inversion', desc: 'Fuses Iron Sanctuary with Abyssal Fate: Vigil & Judgement purge foes while Karma & Curse rig all party damage rolls to ceiling.' },
  { id: 'het_feral_packlord', name: 'Apex Symbiont Pack', domains: ['PACK_FERAL', 'MIRAGE_CLONE'], desc: 'Feral Pack × Shadow-Clone: Companion Pet and Shadow Twin strike in synchronized pincer volleys (+22% Pet/Clone Dmg).' },
  { id: 'het_clockwork_siege', name: 'Dwarven Siege-Battery', domains: ['ARTIFICE', 'TERRAIN'], desc: 'Artifice × Geomancy: Turrets and Caltrops lock foes inside Sinkholes & Fault-Lines (+20% Fortress Pierce).' },
  { id: 'het_alchemical_paradox', name: 'Chrono-Alembic Engine', domains: ['CHRONO_ALCH', 'PACK_FERAL'], desc: 'Chronomancy × Feral: Time-dilated DoTs and Belt Elixirs supercharge Pet & Echo strikes.' },
  { id: 'het_cathedral_requiem', name: 'Choir of the Ossuary', domains: ['CHOIR_HYMN', 'OSSUARY_SOUL'], desc: 'War-Choir × Soul-Binder: Prayer hymns detonate trapped Souls & Bone-Cages while sustaining Party Prayer.' },
  { id: 'het_astral_cataclysm', name: 'Starfall Singularity', domains: ['CELESTIAL', 'ARTIFICE'], desc: 'Celestial × Artifice: Gravity Wells pull enemies into Orbital Meteors & Magnetized Railgun salvos.' },
  { id: 'het_umbral_phantasm', name: 'Twilight Mirror-Court', domains: ['MIRAGE_CLONE', 'CHOIR_HYMN'], desc: 'Mirage × War-Choir: Siren Lullabies and Mirror Decoys force enemy swings to miss and rebound.' },
  { id: 'het_worldroot_cosmos', name: 'Firmament World-Pillar', domains: ['TERRAIN', 'CELESTIAL'], desc: 'Geomancy × Celestial: Standing Stones, Consecrated Rings, and Constellations fuse into an unbreakable Bastion.' },
  { id: 'het_lich_chronicle', name: 'Undying Phylactery Loop', domains: ['OSSUARY_SOUL', 'CHRONO_ALCH'], desc: 'Ossuary × Chronomancy: Temporal Rewinds and Lich-Phylacteries recycle soaked damage into True-Ruin bursts.' }
];

window.HETEROBELTIOSIS_COMBOS_CATALOG = [
  { id: 'hbt_crucible_genesis', name: 'Crucible Genesis (8-Fold Elemental Synthesis)', desc: '4-Hybrid Dual-Heterosis Capstone: All party DoTs Crit-tick on every Sub-Tick Flurry while Runebind & Dragonforge overclock all 8 Relic Sockets by +25%.' },
  { id: 'hbt_hollow_apotheosis', name: 'Hollow Wyrm Apotheosis (Ward-Aftershock Singularity)', desc: '4-Hybrid Dual-Heterosis Capstone: Links Crimson Ward, Vigil Prayer Shield & Resonance into one shared reservoir that detonates as 2.86x True Damage.' },
  { id: 'hbt_nine_stone_eclipse', name: 'Eclipse of the Nine Stones (Omni-Weakness Cascade)', desc: '4-Hybrid Dual-Heterosis Capstone: Permanently locks Bosses in Omni-Style Weakness while Volatility ceiling rolls trigger Tier-3 Super-Crits.' },
  { id: 'hbt_crimson_eschaton', name: 'Crimson Eschaton (Martyr-Plague Chain Guillotine)', desc: '4-Hybrid Dual-Heterosis Capstone: Every Scar & Stigmata pulse spreads Blightfire/Miasma and fires synchronized Resolve + Cull executions.' },
  { id: 'hbt_astral_ouroboros', name: 'Astral Ouroboros (Perpetual Spec & Chrono Engine)', desc: '4-Hybrid Dual-Heterosis Capstone: Refunds 50% Special Energy party-wide, extends Stasis time-locks, and fires twin-frame 8-condition bursts.' },
  { id: 'hbt_kaleidoscope_horizon', name: 'Kaleidoscopic Event Horizon (Magnetic Ricochet Storm)', desc: '4-Hybrid Dual-Heterosis Capstone: Splits every party swing into magnetized Prism-Blitz arcs that shred 50% Boss Fortification.' }
];

window.ABERRANT_COMBOS_CATALOG = [
  { id: 'abr_chimaera_splice', name: 'Aberrant Chimaera Overclock', desc: '2-Pure + 2-Hybrid Mutation: Concentrates the Pure Pair into an unstable primer that multiplies the Hybrid Pair Heterosis engine to 2.86x Capstone output.' },
  { id: 'abr_blood_reactor', name: 'Mutagenic Blood-Reactor', desc: '2-Pure + 2-Hybrid Mutation: Splices Pure arterial/kinetic force directly into Hybrid Blight-Pyre veins, converting 35% of party burst into True Damage + Ward.' },
  { id: 'abr_chronos_fracture', name: 'Fractured Chronos Nerve-Graft', desc: '2-Pure + 2-Hybrid Mutation: Uses Pure precision/shatter to crack Boss poise so the Hybrid Heterosis reaction strikes twice across frozen frames.' },
  { id: 'abr_sanctum_paradox', name: 'Void-Sanctified Paradox Core', desc: '2-Pure + 2-Hybrid Mutation: Welds Pure Bastion/Verdict law onto Hybrid Curse/Tempest chaos for 2.86x ceiling-locked bursts + +20 Prayer/Spec restore.' }
];

window.CHIMERIC_GOD_BRIDGES_CATALOG = {
  guthirk: { name: 'Chimeric Bridge: Edict of Living Equilibrium (Guthrik)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Guthrik sutures your odd pair via Blight/Parasitic harmony (+2.63x Burst & +12% Party Sustain).' },
  banjos: { name: 'Chimeric Bridge: Chord of the Meat-Grinder (Gorrak)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Gorrak welds your odd pair via Kinetic/Hemorrhage force (+2.63x Burst & +18% Boss Armor Pen).' },
  xar: { name: 'Chimeric Bridge: Harmonic of Empty Fate (Nil)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Nil threads your odd pair via Ruin/Curse inevitability (+2.63x Burst & +15% Execute Potency).' },
  vespera: { name: 'Chimeric Bridge: Spire of Refracted Glass (Cyrene)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Cyrene refracts your odd pair via Shatter/Tempest crystal (+2.63x Burst & +15% Min Hit Floor).' },
  soladorn: { name: 'Chimeric Bridge: Sanctuary of the White Boot (Saradorn)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Saradorn binds your odd pair in Bastion/Kinetic law (+2.63x Burst & +15% Party Fortification).' },
  malzorak: { name: 'Chimeric Bridge: Crucible of Stolen Blood (Malzorak)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Malzorak ignites your odd pair in Pyre/Martyr fury (+2.63x Burst & +18% Crit/Detonation Amp).' },
  avidon: { name: 'Chimeric Bridge: Tailwind of the High Eyrie (Avelon)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Avelon accelerates your odd pair via Precision/Tempest gale (+2.63x Burst & +12% Party Flurry).' }
};

function applySixtyFourConditionsAndResonanceCatalogs() {
  window._rs64ConditionsCatalogV2Applied = true;
  return true;
}

function applyOneTwentyEightConditionsLattice() {
  if (window._rs128ConditionsLatticeInProgress) return;
  window._rs128ConditionsLatticeInProgress = true;
  try {
    applySixtyFourConditionsAndResonanceCatalogs();
    const GF4_ADD = [[0, 1, 2, 3], [1, 0, 3, 2], [2, 3, 0, 1], [3, 2, 1, 0]];
    const GF4_MUL2 = [0, 2, 3, 1];
    const DEFAULT_ROLES = ['Attrition', 'Breaker', 'Multi-Vector', 'Reservoir', 'Overdrive', 'Control', 'Parasitic', 'Execution & Plunder'];
    const ROLE_SRC = Array.isArray(window.CONDITION_GRID_ROLES) ? window.CONDITION_GRID_ROLES : DEFAULT_ROLES;

    if (!window._rs128ConditionsLatticeApplied || !window.CONDITION_COORD_MAP) {
      const prevMap = window.CONDITION_COORD_MAP || {};
      const nextMap = { ...prevMap };
      const gridPos = window.CONDITION_GRID_POS || {};

      window.CONDITION_RESONANCE_GRID.forEach((rowArr, rIdx) => {
        if (!Array.isArray(rowArr)) return;
        const rawDom = window.CONDITION_GRID_DOMAINS[rIdx] || {};
        const domObj = {
          id: rawDom.id || `DOM_${rIdx + 1}`,
          name: rawDom.name || `Group ${rIdx + 1}`,
          doc: rawDom.doc || 'PRECISION_PACK',
          icon: rawDom.icon || '💎'
        };
        window.CONDITION_GRID_DOMAINS[rIdx] = { ...rawDom, ...domObj };

        rowArr.forEach((cid, cIdx) => {
          const vecIdx = GF4_ADD[rIdx % 4][cIdx % 4];
          const pilIdx = GF4_ADD[Math.floor(rIdx / 4) % 4][GF4_MUL2[cIdx % 4]];
          const vecObj = window.CONDITION_STAGE_VECTORS[vecIdx];
          const pilObj = window.CONDITION_CRUCIBLE_PILLARS[pilIdx];
          const rawRole = ROLE_SRC[cIdx];
          const roleStr = typeof rawRole === 'string' ? rawRole : (rawRole?.name || DEFAULT_ROLES[cIdx] || `Role ${cIdx + 1}`);

          nextMap[cid] = {
            ...(prevMap[cid] || {}),
            r: rIdx,
            c: cIdx,
            row: rIdx,
            col: cIdx,
            vec: vecIdx,
            pil: pilIdx,
            doc: domObj.doc,
            domain: domObj,
            role: roleStr,
            domainId: domObj.id,
            domainName: domObj.name,
            roleName: roleStr,
            vecName: vecObj.name,
            vecShort: vecObj.short,
            pilName: pilObj.name,
            pilShort: pilObj.short
          };
          gridPos[cid] = { row: rIdx, col: cIdx };

          const stObj = DAMAGE_CONDITION_STYLES.find(s => s.id === cid);
          if (stObj) {
            stObj.groupId = domObj.id;
            stObj.groupName = domObj.name;
            stObj.vectorShort = vecObj.short;
            stObj.pillarShort = pilObj.short;
          }
        });
      });

      window.CONDITION_GRID_POS = gridPos;
      window.CONDITION_COORD_MAP = nextMap;

      RELIC_DATABASE.forEach(rel => {
        if (rel.cat && rel.cat.startsWith('Condition Foundation')) {
          rel.cat = 'Condition Foundation (128)';
          const mappedCid = window.RELIC_COND_ID_LOOKUP[rel.id];
          if (mappedCid && nextMap[mappedCid]) rel.condGroup = nextMap[mappedCid].domainId;
        }
      });

      window._rs128ConditionsLatticeApplied = true;
    }

    window.resolveConditionPairCombo = resolveConditionPairCombo;
    window.findBridgeStylesForUnmatchedPair = function (condA, condB) {
      if (!condA || !condB) return [];
      return DAMAGE_CONDITION_STYLES
        .map(s => s.id)
        .filter(cid => cid !== condA && cid !== condB && !!resolveConditionPairCombo(condA, cid) && !!resolveConditionPairCombo(condB, cid));
    };

    if (typeof syncOneTwentyEightStylesWikiCodex === 'function') {
      syncOneTwentyEightStylesWikiCodex();
    }
  } finally {
    window._rs128ConditionsLatticeInProgress = false;
  }
}

// 24. CONDITION PAIR & COORDINATE RESONANCE RESOLVER
function resolveConditionPairCombo(condA, condB, allowUnison = false) {
  if (!condA || !condB) return null;
  if (condA === condB) {
    if (!allowUnison) return null;
    const eff = `Identical Pure oscillators (${condA.toUpperCase()}) phase-locked in 1:1 Unison Resonance.`;
    return { kind: 'UNISON_PHASE', type: 'UNISON_PHASE', name: `${condA.toUpperCase()} Unison Phase`, effect: eff, desc: eff, pair: [condA, condB] };
  }
  const sig = (typeof HYBRID_CONDITION_REACTIONS !== 'undefined' ? HYBRID_CONDITION_REACTIONS : []).find(r =>
    r && Array.isArray(r.pair) && ((r.pair[0] === condA && r.pair[1] === condB) || (r.pair[1] === condA && r.pair[0] === condB))
  );
  if (sig) {
    return { kind: 'SIGNATURE', type: 'SIGNATURE', name: sig.name, effect: sig.effect, desc: sig.effect, pair: [condA, condB] };
  }
  const cmap = window.CONDITION_COORD_MAP || {};
  const ca = cmap[condA];
  const cb = cmap[condB];
  if (!ca || !cb) return null;
  const dName = String(ca.domainName || ca.domain?.name || 'Domain').replace(/^[IVX]+\.\s*/, '');
  const rName = String(ca.roleName || ca.role || 'Tactical');
  if (ca.row === cb.row) {
    const eff = `Shared Domain Group [${ca.domainName || dName}]: 100% Resonant Link.`;
    return { kind: 'DOMAIN_CHORD', type: 'DOMAIN_CHORD', name: `${dName} Chord`, effect: eff, desc: eff, doc: ca.doc, row: ca.row, pair: [condA, condB] };
  }
  if (ca.col === cb.col) {
    const eff = `Shared Tactical Role [${rName}]: 100% Resonant Link.`;
    return { kind: 'ROLE_CHORD', type: 'ROLE_CHORD', name: `${rName} Convergence`, effect: eff, desc: eff, col: ca.col, pair: [condA, condB] };
  }
  if (ca.vec !== undefined && ca.vec === cb.vec) {
    const eff = `Shared Stage Vector [${ca.vecName || 'Vector'}]: 100% Resonant Link.`;
    return { kind: 'VECTOR_CHORD', type: 'VECTOR_CHORD', name: `${ca.vecShort || 'Stage'}-Vector Synergy`, effect: eff, desc: eff, pair: [condA, condB] };
  }
  if (ca.pil !== undefined && ca.pil === cb.pil) {
    const eff = `Shared Crucible Pillar [${ca.pilName || 'Pillar'}]: 100% Resonant Link.`;
    return { kind: 'PILLAR_CHORD', type: 'PILLAR_CHORD', name: `${ca.pilShort || 'Core'}-Pillar Resonance`, effect: eff, desc: eff, pair: [condA, condB] };
  }
  return null;
}

// 25. 6-TIER PARTY COMBO HIERARCHY & CAPSTONE EVALUATOR
function evaluatePartyComboHierarchy(partyBuilds) {
  if (typeof applyPantheonAndSixteenCovenantsCatalog === 'function') applyPantheonAndSixteenCovenantsCatalog();
  if (typeof applyOneTwentyEightConditionsLattice === 'function') applyOneTwentyEightConditionsLattice();
  if (typeof applyPartyComboHierarchyCatalogs === 'function') applyPartyComboHierarchyCatalogs();

  const finalize = (res) => { window._lastEvaluatedPartyCombo = res; return res; };
  const rawList = Array.isArray(partyBuilds) && partyBuilds.length > 0
    ? partyBuilds
    : [{ name: 'You', style: 'melee', buildMode: 'pure', primaryCond: 'bleed', secondaryCond: null, godId: 'zamorak' }];
  const list = rawList.slice(0, 4);
  const cmap = window.CONDITION_COORD_MAP || {};
  const hetCatalog = window.HETEROSIS_COMBOS_CATALOG || [{ id: 'het_blood_furnace', name: 'Crimson Blood-Furnace', desc: '2-Hybrid Cross-Domain Vigor' }];
  const abrDuoCat = window.ABERRANT_DUO_CATALOG || [];
  const confluxCat = window.CONFLUX_TRIO_CATALOG || {};
  const paramCat = window.PARAMETRIC_RESONANCE_CATALOG || [];
  const catasCat = window.RESONANCE_CATASTROPHE_CATALOG || [];
  const swanCat = window.BLACK_SWAN_COMBOS_CATALOG || [];
  const outbCat = window.OUTBREEDING_DEPRESSION_CATALOG || [];
  const hbtCat = window.HETEROBELTIOSIS_COMBOS_CATALOG || [];

  const hashPick = (arr, seedStr) => {
    if (!arr || arr.length === 0) return { id: 'default', name: 'Resonance', desc: '' };
    let h = 0;
    for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
    return arr[h % arr.length];
  };

  if (list.length === 1) {
    const me = list[0];
    const pC = me.primaryCond || 'bleed';
    const meta = cmap[pC];
    const subTagTxt = meta ? ` [${meta.vecShort} • ${meta.pilShort}]` : '';
    if (me.buildMode === 'hybrid') {
      const sC = me.secondaryCond || (pC === 'brittle' ? 'bleed' : 'brittle');
      const pairRes = resolveConditionPairCombo(pC, sC, false);
      const rName = pairRes ? pairRes.name : `${pC.toUpperCase()} × ${sC.toUpperCase()}`;
      return finalize({
        tierKey: 'HYBRID_SOLO', tierRank: 1, compKey: '1H', comboId: 'hybrid_solo',
        mult: 1.55, partyAuraPct: 0, bossPiercePct: 0, partyLifestealPct: 0, reactionName: rName,
        label: `⚡ Solo Hybrid: ${rName}`, desc: `${pairRes ? pairRes.effect : 'Dual-Condition 25/25 Hybrid Burst'}${subTagTxt}`,
        stats: {}, bridges: []
      });
    }
    return finalize({
      tierKey: 'PURE_SOLO', tierRank: 1, compKey: '1P', comboId: 'pure_solo',
      mult: 1.35, partyAuraPct: 0, bossPiercePct: 0, partyLifestealPct: 0, reactionName: `${pC.toUpperCase()} OVERLOAD`,
      label: `🔥 Pure Specialist (${pC.toUpperCase()})`,
      desc: `1.08x Pure Mode Max Hit & ramping 25-Stack Overloads (1.40x–1.78x)${subTagTxt}.`,
      stats: {}, bridges: []
    });
  }

  const pures = list.filter(p => p.buildMode !== 'hybrid');
  const hybrids = list.filter(p => p.buildMode === 'hybrid');
  const seedKey = list.map(p => `${p.primaryCond || 'bleed'}:${p.secondaryCond || ''}`).sort().join('|');

  if (list.length === 2) {
    if (pures.length === 2) {
      const cA = pures[0].primaryCond || 'bleed';
      const cB = pures[1].primaryCond || 'warden';
      const link = resolveConditionPairCombo(cA, cB, true);
      const docA = cmap[cA]?.doc, docB = cmap[cB]?.doc;
      const modeName = link ? link.name : (docA && docA === docB ? `${docA} Harmonic Phase` : 'Cross-Harmonic Standing Wave');
      const condNote = link ? link.effect : `${cA.toUpperCase()} & ${cB.toUpperCase()} lock into a Standing Wave harmonic.`;
      return finalize({
        tierKey: 'RESONANCE', tierRank: 2, compKey: '2P', comboId: `res_${link ? link.kind.toLowerCase() : 'harmonic'}`,
        mult: 2.20, partyAuraPct: 12, bossPiercePct: 6, partyLifestealPct: 1.5,
        reactionName: `RESONANCE: ${modeName}`,
        label: `🎵 2P Resonance Effect: ${modeName}`,
        desc: `${condNote} (+12% Aura, +6% Pierce, +1.5% Lifesteal, +8% Min Hit Floor & +3 Primary Stack Carry on Burst).`,
        stats: { minFloorPct: 8, burstPrimaryRefundStacks: 3 }, bridges: []
      });
    }
    if (pures.length === 1 && hybrids.length === 1) {
      const pC = pures[0].primaryCond || 'bleed';
      const h1 = hybrids[0].primaryCond || 'warden';
      const h2 = hybrids[0].secondaryCond || (h1 === 'brittle' ? 'bleed' : 'brittle');
      const spliceLink = resolveConditionPairCombo(pC, h1, true) || resolveConditionPairCombo(pC, h2, true);
      const abr = hashPick(abrDuoCat, seedKey + (spliceLink ? spliceLink.kind : 'cov'));
      return finalize({
        tierKey: 'ABERRANT', tierRank: 2, compKey: '1P1H', comboId: abr.id,
        mult: 2.20, partyAuraPct: 12, bossPiercePct: 6, partyLifestealPct: 1.5,
        reactionName: `ABERRANT: ${abr.name}`,
        label: `☣️ 2P Aberrant Effect: ${abr.name}`,
        desc: `${abr.desc} (+12% Aura, +6% Pierce & +1.5% Lifesteal).`,
        stats: { condPotencyPct: 6, burstFlatMult: 0.25, burstSpliceCopyStacks: 3 }, bridges: []
      });
    }
    const het = hashPick(hetCatalog, seedKey);
    return finalize({
      tierKey: 'HETEROSIS', tierRank: 2, compKey: '2H', comboId: het.id, heterosisId: het.id,
      mult: 2.20, partyAuraPct: 12, bossPiercePct: 6, partyLifestealPct: 1.5,
      reactionName: `HETEROSIS: ${het.name}`,
      label: `🧬 2P Heterosis Effect: ${het.name}`,
      desc: `${het.desc} (+12% Aura, +6% Pierce, +1.5% Lifesteal, +8% Cond Apply, +10% Spec Regen & +8 Prayer on Burst).`,
      stats: { condApplyPct: 8, specRegenPct: 10, burstPrayerGain: 8 }, bridges: []
    });
  }

  if (list.length === 3) {
    if (pures.length === 3) {
      const cf = confluxCat['3P'];
      return finalize({
        tierKey: 'CONFLUX_3P', tierRank: 3, compKey: '3P', comboId: cf.id,
        mult: 2.48, partyAuraPct: 16, bossPiercePct: 12, partyLifestealPct: 2.0,
        reactionName: 'HARMONIC CONFLUX',
        label: `🔺 3P Conflux Effect: ${cf.name} (3P)`,
        desc: `${cf.desc} (+16% Aura, +12% Pierce & +2.0% Lifesteal).`,
        stats: { minFloorPct: 12, burstPrimaryRefundStacks: 4, fortPct: 4 }, bridges: []
      });
    }
    if (pures.length === 2 && hybrids.length === 1) {
      const cf = confluxCat['2P1H'];
      return finalize({
        tierKey: 'CONFLUX_2P1H', tierRank: 3, compKey: '2P1H', comboId: cf.id,
        mult: 2.48, partyAuraPct: 16, bossPiercePct: 14, partyLifestealPct: 2.0,
        reactionName: 'DRIVEN CONFLUX',
        label: `🔺 3P Conflux Effect: ${cf.name} (2P+1H)`,
        desc: `${cf.desc} (+16% Aura, +14% Pierce & +2.0% Lifesteal).`,
        stats: { minFloorPct: 6, condPotencyPct: 6, burstFlatMult: 0.35 }, bridges: []
      });
    }
    if (pures.length === 1 && hybrids.length === 2) {
      const cf = confluxCat['1P2H'];
      return finalize({
        tierKey: 'CONFLUX_1P2H', tierRank: 3, compKey: '1P2H', comboId: cf.id,
        mult: 2.48, partyAuraPct: 16, bossPiercePct: 12, partyLifestealPct: 2.0,
        reactionName: 'GRAFTED CONFLUX',
        label: `🔺 3P Conflux Effect: ${cf.name} (1P+2H)`,
        desc: `${cf.desc} (+16% Aura, +12% Pierce & +2.0% Lifesteal).`,
        stats: { enemyAtkCutPct: 5, condPotencyPct: 8, burstWardMaxHpPct: 6, burstPrayerGain: 10 }, bridges: []
      });
    }
    const cf = confluxCat['3H'];
    return finalize({
      tierKey: 'CONFLUX_3H', tierRank: 3, compKey: '3H', comboId: cf.id,
      mult: 2.48, partyAuraPct: 16, bossPiercePct: 12, partyLifestealPct: 2.0,
      reactionName: 'PAN-HYBRID CONFLUX',
      label: `🔺 3P Conflux Effect: ${cf.name} (3H)`,
      desc: `${cf.desc} (+16% Aura, +12% Pierce & +2.0% Lifesteal).`,
      stats: { condApplyPct: 12, specRegenPct: 12, detAmpPct: 10 }, bridges: []
    });
  }

  if (pures.length === 4) {
    const pr = hashPick(paramCat, seedKey);
    return finalize({
      tierKey: 'PARAMETRIC_RESONANCE', tierRank: 4, compKey: '4P', comboId: pr.id, parametricId: pr.id,
      mult: 2.85, partyAuraPct: 20, bossPiercePct: 18, partyLifestealPct: 2.5,
      reactionName: pr.name,
      label: `🎼 4P Parametric Resonance Effect: ${pr.name}`,
      desc: `${pr.desc} (+20% Aura, +18% Pierce & +2.5% Lifesteal).`,
      stats: { minFloorPct: 16, fortPct: 6, burstPrimaryRefundStacks: 5, parametricPumpCycle: true }, bridges: []
    });
  }
  if (pures.length === 3 && hybrids.length === 1) {
    const rc = hashPick(catasCat, seedKey);
    return finalize({
      tierKey: 'RESONANCE_CATASTROPHE', tierRank: 4, compKey: '3P1H', comboId: rc.id, catastropheId: rc.id,
      mult: 2.85, partyAuraPct: 20, bossPiercePct: 24, partyLifestealPct: 2.5,
      reactionName: rc.name,
      label: `💥 4P Resonance Catastrophe Effect: ${rc.name}`,
      desc: `${rc.desc} (+20% Aura, +24% Pierce & +2.5% Lifesteal).`,
      stats: { execPct: 10, burstFlatMult: 0.45, burstWardMaxHpPct: 10 }, bridges: []
    });
  }
  if (pures.length === 2 && hybrids.length === 2) {
    const bs = hashPick(swanCat, seedKey);
    return finalize({
      tierKey: 'BLACK_SWAN', tierRank: 4, compKey: '2P2H', comboId: bs.id, blackSwanId: bs.id,
      mult: 2.85, partyAuraPct: 20, bossPiercePct: 18, partyLifestealPct: 2.5,
      reactionName: bs.name,
      label: `🦢 4P Black Swan Effect: ${bs.name}`,
      desc: `${bs.desc} (+20% Aura, +18% Pierce & +2.5% Lifesteal).`,
      stats: { ceilingBonusPct: 12, critChancePct: 10, blackSwanOutlierCycle: true, burstDualCarryStacks: 4 }, bridges: []
    });
  }
  if (pures.length === 1 && hybrids.length === 3) {
    const od = hashPick(outbCat, seedKey);
    return finalize({
      tierKey: 'OUTBREEDING_DEPRESSION', tierRank: 4, compKey: '1P3H', comboId: od.id, outbreedingId: od.id,
      mult: 2.85, partyAuraPct: 20, bossPiercePct: 18, partyLifestealPct: 2.5,
      reactionName: od.name,
      label: `🧪 4P Outbreeding Depression Effect: ${od.name}`,
      desc: `${od.desc} (+20% Aura, +18% Pierce & +2.5% Lifesteal).`,
      stats: { enemyAtkCutPct: 10, enemyAccCutPct: 8, condPotencyPct: 12, burstOmniWeakSec: 3.0, burstHealWardMaxHpPct: 12, burstPrayerGain: 12 }, bridges: []
    });
  }
  const hbt = hashPick(hbtCat, seedKey);
  const isOuro = hbt.id === 'hbt_astral_ouroboros';
  return finalize({
    tierKey: 'HETEROBELTIOSIS', tierRank: 4, compKey: '4H', comboId: hbt.id, hbtId: hbt.id,
    mult: 2.85, partyAuraPct: 20, bossPiercePct: 18, partyLifestealPct: 2.5,
    reactionName: hbt.name,
    label: `🌌 4P Heterobeltiosis Effect: ${hbt.name}`,
    desc: `${hbt.desc} (+20% Aura, +18% Pierce & +2.5% Lifesteal).`,
    stats: { specRefundRatio: isOuro ? 0.25 : 0.20, condApplyPct: 15, detAmpPct: 12, burstFlatMult: isOuro ? 0.15 : 0.30, burstMultiCarryStacks: 2 }, bridges: []
  });
}

// 26. 99 NATIVE TIER-7 BOSS SPECIAL ATTACK STONES & AUTO-SPEC MODES
function applyNinetyNineBossSpecsAndEquipGates() {
  if (window._rs99BossSpecsBuilt && (!window._rs99UpgradeV4Applied || window._rs99BossSpecsLoreLocked)) return;
  if (typeof applySixtyFourConditionsAndResonanceCatalogs === 'function') {
    applySixtyFourConditionsAndResonanceCatalogs();
  }
  if (typeof applyOneTwentyEightConditionsLattice === 'function' && !window._rs128ConditionsLatticeInProgress) {
    applyOneTwentyEightConditionsLattice();
  }
  if (typeof applyPartyComboHierarchyCatalogs === 'function') {
    applyPartyComboHierarchyCatalogs();
  }

  window.AUTO_SPEC_MODES = [
    { id: 'ready', label: 'Ready (Default)', shortLbl: 'READY', desc: 'Fires automatically as soon as Spec Energy >= Stone Cost.' },
    { id: 'buff_expired', label: 'Maintain Buff', shortLbl: 'BUFF', desc: 'Holds Spec Energy until your active Special Attack combat buff expires (100% uptime AFK).' },
    { id: 'combo_primed', label: 'Combo Primed (20+)', shortLbl: '20+STK', desc: 'Fires when target has 20+ stacks on your primary/combo Condition to align with 25-stack bursts.' },
    { id: 'execute_50', label: 'Execute (<=55% HP)', shortLbl: 'EXEC', desc: 'Saves Special Energy for wounded targets/Bosses at or below 55% HP.' },
    { id: 'overcharge_max', label: 'Full Bar (Cap)', shortLbl: 'CAP%', desc: 'Holds Special Attacks until Spec Energy reaches your full capacitor cap (100%–150% with Overcharge).' }
  ];

  SPECIAL_STONES.forEach(sp => {
    if (!sp.isBossSpec) {
      sp.isBossSpec = false;
      sp.t7MasteryBonus = 0.25;
      if (!sp._t7NoteAdded) {
        sp._t7NoteAdded = true;
        sp.desc = `${sp.desc} [T7 Unconditional Mastery: +25% Base Multiplier at Tier 7]`;
      }
    }
  });

  const allBossesReady = typeof BOSS_DUNGEONS !== 'undefined' && BOSS_DUNGEONS.length >= 99;
  if (!allBossesReady) return;
  const fullLoreApplied = !!window._rs99UpgradeV4Applied;
  if (window._rs99BossSpecsBuilt && (!fullLoreApplied || window._rs99BossSpecsLoreLocked)) return;

  const PASSIVE_TEMPLATES = [
    { stat: 'maxHitPct', label: 'Weapon Max Hit', baseVal: 6, perLvl: 0.06, unit: '%' },
    { stat: 'minFloor', label: 'Min Hit Floor', baseVal: 7, perLvl: 0.06, unit: '%' },
    { stat: 'hastePct', label: 'Attack Haste', baseVal: 5, perLvl: 0.05, unit: '%' },
    { stat: 'critChance', label: 'Crit Chance', baseVal: 7, perLvl: 0.07, unit: '%' },
    { stat: 'critDmg', label: 'Crit Damage', baseVal: 12, perLvl: 0.12, unit: '%' },
    { stat: 'defPen', label: 'Defense Penetration', baseVal: 9, perLvl: 0.08, unit: '%' },
    { stat: 'execPotency', label: 'Execute Potency', baseVal: 12, perLvl: 0.12, unit: '%' },
    { stat: 'condApply', label: 'Condition Rate', baseVal: 10, perLvl: 0.10, unit: '%' },
    { stat: 'condPotency', label: 'Condition Potency', baseVal: 11, perLvl: 0.11, unit: '%' },
    { stat: 'detAmp', label: 'Detonation Amp', baseVal: 12, perLvl: 0.12, unit: '%' },
    { stat: 'wardCapPct', label: 'Crimson Ward & Leech', baseVal: 4, perLvl: 0.04, unit: '%' }
  ];

  const ACTIVE_BUFF_TEMPLATES = [
    { kind: 'frenzy_haste', name: 'Overclock Tempo', durSec: 7.8, val: 18, desc: '+18% Attack Haste & +20% Sub-Tick Flurry for 7.8s' },
    { kind: 'crimson_aegis', name: 'Sovereign Blood-Aegis', durSec: 8.5, val: 20, desc: 'Grants 20% Max HP Crimson Ward & +10% Fortification Soak for 8.5s' },
    { kind: 'super_crit', name: 'Deadeye Fracture', durSec: 7.8, val: 25, desc: '+25% Crit Chance & +35% Crit Damage for 7.8s' },
    { kind: 'omni_breach', name: 'Prismatic Sundering', durSec: 6.5, val: 22, desc: '+22% Armor Pen & forces Omni-Triangle Advantage for 6.5s' },
    { kind: 'dot_overdrive', name: 'Miasmic Accelerant', durSec: 8.0, val: 30, desc: 'Triggers 2 instant DoT ticks & +30% Ongoing DoT Damage for 8.0s' },
    { kind: 'stack_surge', name: 'Catalyst Overdrive', durSec: 7.0, val: 100, desc: 'Doubles (2x) Condition Stack Application for 4 swings (7.0s)' },
    { kind: 'prayer_font', name: 'Sanctuary Conduit', durSec: 9.0, val: 30, desc: 'Restores +30 Prayer & grants 0 Prayer Drain for 9.0s' },
    { kind: 'plunder_greed', name: 'Trophy Extraction', durSec: 9.0, val: 28, desc: '+28% Gold/Salvage Yield for 9.0s & shears bonus Spec/Relic Dust on hit' },
    { kind: 'chrono_echo', name: 'Temporal Capacitor', durSec: 7.5, val: 25, desc: 'Refunds +20% Spec Energy & +20% Min Hit Floor for 7.5s' },
    { kind: 'overkill_bank', name: 'Overkill Momentum', durSec: 8.5, val: 75, desc: 'Banks 75% of lethal excess kill damage into the next opening strike for 8.5s' },
    { kind: 'profile_invert', name: 'Polarity Inversion', durSec: 6.5, val: 40, desc: 'Inverts enemy Fortress/Evasive/Vitality profile mechanics for 6.5s' },
    { kind: 'dual_detonate', name: 'Catalyst Detonator', durSec: 7.0, val: 25, desc: 'Consumes 6 stacks on active 18+ Conditions to trigger an instant Signature Reaction' },
    { kind: 'pet_copy', name: 'Tandem Ultimate', durSec: 8.0, val: 60, desc: 'Equipped Pet mirrors this Special at 60% potency immediately on cast' },
    { kind: 'ground_sanctum', name: 'Sanctum Monolith', durSec: 8.0, val: 22, desc: 'Deploys a 36x20 Sanctum Zone (+10% Max Hit, +8% Fort & tick pulses) for 8.0s' },
    { kind: 'redline_surge', name: 'Thermal Redline', durSec: 7.5, val: 35, desc: 'Locks Boiler Redline (+16% Max Hit, +35% Detonation Amp & +10 Burn) without overheating for 7.5s' },
    { kind: 'mirror_decoy', name: 'Mirage Sanctum', durSec: 8.5, val: 2, desc: 'Spawns +2 Mirage Decoys (each shaves 30% hit dmg & rebounds 55% Max Hit) for 8.5s' },
    { kind: 'cadence_loan', name: 'War-Drum Loan', durSec: 7.5, val: 35, desc: 'Grants a 3-swing Haste Loan (+35% Haste & +40% Flurry) then refunds +25% Spec Energy' },
    { kind: 'plate_siphon', name: 'Ossuary Plate-Theft', durSec: 8.0, val: 3, desc: 'Peels +3 Rusted Plates (-9% Enemy Fortress -> +6% Fort & 15% Max HP Ward) for 8.0s' },
    { kind: 'wake_ambush', name: 'Slumber Ambush', durSec: 7.0, val: 65, desc: 'Arms Wake-Up Slumber (+65% Ambush multiplier on your next Swing or Special)' },
    { kind: 'orbital_volley', name: 'Flint Satellite Halo', durSec: 8.0, val: 4, desc: 'Spins up +4 Orbiting Blades (each blocks 18% dmg & counter-slashes 45% Max Hit) for 8.0s' },
    { kind: 'eclipse_sync', name: 'Total Lunar Eclipse', durSec: 7.5, val: 150, desc: 'Locks Total Eclipse (Waxing Max Hit + Waning Crit/Spec at 1.5x) & refunds +20% Spec Energy' }
  ];

  const COST_CYCLE = [25, 35, 50, 50, 65, 75, 100];
  const PVE_BASE_BY_COST = { 25: 1.72, 35: 1.92, 50: 2.15, 65: 2.38, 75: 2.52, 100: 2.78 };
  const PVP_BASE_BY_COST = { 25: 1.55, 35: 1.62, 50: 1.70, 65: 1.76, 75: 1.80, 100: 1.88 };
  const STYLE_CYCLE = ['melee', 'ranged', 'magic'];
  const WEAPON_EPITHETS = {
    melee: ['Cleaver', 'Crusher', 'Fang', 'Halberd', 'Greatsword', 'Maul', 'Scythe', 'Flail', 'Guillotine', 'Lance', 'Broadaxe'],
    ranged: ['Harpoon', 'Greatbow', 'Ballista', 'Spine-Volley', 'Dead-Draw', 'Quill-Storm', 'Longshot', 'Crossbow', 'Talon-Arc', 'Javelin', 'Flechette'],
    magic: ['Censer', 'Cataclysm', 'Sovereign-Orb', 'Rift-Tome', 'Soul-Bell', 'Astral-Rod', 'Pyre-Staff', 'Miasma-Chalice', 'Hex-Mirror', 'Chrono-Prism', 'Scepter']
  };

  let grid = Array.isArray(window.CONDITION_RESONANCE_GRID) && window.CONDITION_RESONANCE_GRID.length >= 8
    ? window.CONDITION_RESONANCE_GRID.slice()
    : [
        ['bleed', 'scar', 'cauterize', 'sacrifice', 'sever', 'impale', 'stigmata', 'leech'],
        ['venom', 'putrefy', 'asphyxiate', 'blightfire', 'corrosion', 'infest', 'decay', 'aeonia'],
        ['burn', 'drench', 'blast', 'dragonforge', 'ruin', 'resonance', 'volatility', 'overcharge'],
        ['brittle', 'petrify', 'stasis', 'runebind', 'discord', 'lodestone', 'expose', 'brine'],
        ['stagger', 'grapple', 'scourge', 'berserk', 'crucible', 'tether', 'resolve', 'cull'],
        ['ricochet', 'prism', 'rift', 'blitz', 'brand', 'command', 'tempo', 'umbral'],
        ['warden', 'reflect', 'vengeance', 'vigil', 'silence', 'equilibrium', 'judgement', 'karma'],
        ['frenzy', 'curse', 'torpor', 'blind', 'inversion', 'fear', 'greed', 'siphon']
      ];
  if (grid.length < 16 && typeof DAMAGE_CONDITION_STYLES !== 'undefined' && DAMAGE_CONDITION_STYLES.length >= 128) {
    for (let r = 8; r < 16; r++) {
      grid.push(DAMAGE_CONDITION_STYLES.slice(r * 8, r * 8 + 8).map(c => c.id));
    }
  }
  const rowCount = grid.length;
  const domains = window.CONDITION_GRID_DOMAINS || [];
  const roles = window.CONDITION_GRID_ROLES || [];
  const hetCatalog = window.HETEROSIS_COMBOS_CATALOG || [];
  const paramCatalog = window.PARAMETRIC_RESONANCE_CATALOG || [];
  const hbtCatalog = window.HETEROBELTIOSIS_COMBOS_CATALOG || [];
  const swanCatalog = window.BLACK_SWAN_COMBOS_CATALOG || [];
  const godKeys = ['guthix', 'bandos', 'zaros', 'seren', 'saradomin', 'zamorak', 'armadyl'];

  for (let fl = 1; fl <= 99; fl++) {
    const specId = `boss_${fl}`;
    const bObj = BOSS_DUNGEONS[fl - 1];
    const bossTitle = (bObj.shortName || bObj.name || `Floor ${fl} Boss`).split(',')[0].replace(/^Floor \d+:\s*/i, '').trim();
    const st = STYLE_CYCLE[(fl - 1) % 3];
    const stName = st === 'ranged' ? 'Archery' : st === 'melee' ? 'Melee' : 'Magic';
    const cost = COST_CYCLE[(fl - 1) % COST_CYCLE.length];
    const floorBandBonus = fl >= 67 ? 0.16 : (fl >= 34 ? 0.08 : 0.0);
    const multPvE = +(PVE_BASE_BY_COST[cost] + floorBandBonus).toFixed(2);
    const multPvP = PVP_BASE_BY_COST[cost];
    const hits = (fl % 4 === 0) ? 4 : (fl % 3 === 0) ? 3 : (fl % 2 === 0) ? 2 : 1;

    const rIdx = (fl * 5 + Math.floor((fl - 1) / 3)) % rowCount;
    const cIdx = (fl * 3 + Math.floor((fl - 1) / 6)) % 8;
    const status = grid[rIdx][cIdx];
    const partnerStatus = (fl % 2 === 0) ? grid[rIdx][(cIdx + 3) % 8] : grid[(rIdx + 5) % rowCount][cIdx];
    const stacks = Math.round(10 + (cost / 12));
    const partnerStacks = Math.max(6, Math.round(stacks * 0.65));

    const pas = PASSIVE_TEMPLATES[(fl - 1) % PASSIVE_TEMPLATES.length];
    const act = ACTIVE_BUFF_TEMPLATES[(fl * 2 + Math.floor((fl - 1) / 7)) % ACTIVE_BUFF_TEMPLATES.length];
    const epList = WEAPON_EPITHETS[st];
    const epithet = epList[Math.floor((fl - 1) / 3) % epList.length];

    let comboSpec = null;
    if (fl <= 36) {
      const subMode = fl % 3;
      if (subMode === 1) {
        const safeDomIdx = domains.length > 0 ? (rIdx % domains.length) : rIdx;
        const dName = domains[safeDomIdx]?.name || (DAMAGE_CONDITION_STYLES.find(s => s.id === status)?.groupName) || 'Domain';
        comboSpec = {
          band: 'PAIR_GRID', matchType: 'domain', domainIdx: safeDomIdx, resonanceMult: 1.42,
          reqText: `Solo Hybrid or 2P+ Party in [${dName}] Row (1.42x Spec Dmg & +8 Partner Stacks)`
        };
      } else if (subMode === 2) {
        const rlName = roles[cIdx]?.name || 'Role';
        comboSpec = {
          band: 'PAIR_GRID', matchType: 'role', roleIdx: cIdx, resonanceMult: 1.42,
          reqText: `Solo Hybrid or 2P+ Party in [${rlName}] Column (1.42x Spec Dmg & +8 Partner Stacks)`
        };
      } else {
        comboSpec = {
          band: 'PAIR_GRID', matchType: 'pair_conds', conds: [status, partnerStatus], resonanceMult: 1.45,
          reqText: `Combo involving [${status.toUpperCase()}] or [${partnerStatus.toUpperCase()}] (1.45x Spec Dmg & +8 Partner Stacks)`
        };
      }
    } else if (fl <= 63) {
      const hObj = hetCatalog[(fl - 37) % Math.max(1, hetCatalog.length)] || { id: 'het_blood_furnace', name: 'Heterosis', domains: [0, 2] };
      comboSpec = {
        band: 'HETEROSIS_TRIAD', matchType: 'heterosis', heterosisId: hObj.id, domains: hObj.domains, resonanceMult: 1.48,
        reqText: `2P Heterosis Effect [${hObj.name}], 3P Conflux Effect, or 4P Capstone (1.48x–1.58x Spec Dmg & +4.0s Buff Duration)`
      };
    } else if (fl <= 72) {
      const prObj = paramCatalog[(fl - 64) % Math.max(1, paramCatalog.length)] || { id: 'pr_harmonic_anvil', name: 'Harmonic Anvil' };
      comboSpec = {
        band: 'PARAMETRIC_RESONANCE', matchType: 'tier', targetTier: 'PARAMETRIC_RESONANCE', parametricId: prObj.id, resonanceMult: 1.55,
        reqText: `4P Parametric Resonance Effect [${prObj.name}] (1.55x–1.65x Spec Dmg & +18% Boss Fortification Pierce)`
      };
    } else if (fl <= 81) {
      const hbObj = hbtCatalog[(fl - 73) % Math.max(1, hbtCatalog.length)] || { id: 'hbt_crucible_genesis', name: 'Crucible Genesis' };
      comboSpec = {
        band: 'HETEROBELTIOSIS', matchType: 'tier', targetTier: 'HETEROBELTIOSIS', hbtId: hbObj.id, resonanceMult: 1.55,
        reqText: `4P Heterobeltiosis Effect [${hbObj.name.split(' (')[0]}] (1.55x–1.65x Spec Dmg & +15% 8-Relic Overclock)`
      };
    } else if (fl <= 90) {
      const bsObj = swanCatalog[(fl - 82) % Math.max(1, swanCatalog.length)] || { id: 'bs_fat_tail_singularity', name: 'Fat-Tail Singularity' };
      comboSpec = {
        band: 'BLACK_SWAN', matchType: 'tier', targetTier: 'BLACK_SWAN', blackSwanId: bsObj.id, resonanceMult: 1.55,
        reqText: `2P+2H Black Swan Effect [${bsObj.name}] (1.55x–1.65x Spec Dmg, +20% Ward & +15 Prayer) or 2P Aberrant Effect (1.48x)`
      };
    } else {
      const gKey = godKeys[(fl - 91) % godKeys.length];
      comboSpec = {
        band: 'APEX_CHIMERIC', matchType: 'apex_4p', godId: gKey, resonanceMult: 1.58,
        reqText: `3P+1H Resonance Catastrophe or 1P+3H Outbreeding Depression Effect (1.62x) or Any 4P Capstone (1.55x & +20% Spec Refund)`
      };
    }

    const stoneRecord = {
      id: specId,
      name: `${bossTitle}'s ${epithet} Stone`,
      style: st,
      tier: 7,
      isBossSpec: true,
      bossFloor: fl,
      dropRateBase: 0.0001,
      baseDust: 20000,
      untradable: false,
      cost,
      multPvE,
      multPvP,
      hits,
      status,
      partnerStatus,
      stacks,
      partnerStacks,
      sustain: act.kind === 'crimson_aegis' || act.kind === 'prayer_font' || act.kind === 'ground_sanctum' || act.kind === 'plate_siphon' || act.kind === 'mirror_decoy',
      passive: { ...pas },
      activeBuff: { ...act },
      comboSpec,
      desc: `[Fl. ${fl} T7 ${stName} Boss Spec • 1/10,000 Drop • 20k Spec Dust Salvage] Passive: +${pas.baseVal}${pas.unit} ${pas.label}. Cast (${cost}%): ${hits}x hit (${multPvE}x base), +${stacks} ${status.toUpperCase()} & +${partnerStacks} ${partnerStatus.toUpperCase()}, ${act.desc}. Combo Resonance: ${comboSpec.reqText}.`
    };

    const existingIdx = SPECIAL_STONES.findIndex(s => s.id === specId);
    if (existingIdx !== -1) SPECIAL_STONES[existingIdx] = stoneRecord;
    else SPECIAL_STONES.push(stoneRecord);
  }

  window._rs99BossSpecsBuilt = true;
  if (fullLoreApplied) window._rs99BossSpecsLoreLocked = true;

  if (!window._rsVocationSystemV5Applied && typeof applySovereignVocationWeaponsCatalog === 'function') {
    applySovereignVocationWeaponsCatalog();
  }
}

// 27. 10 VOCATIONS, FUSED DUAL/TRI-STYLE WEAPON STONES & CANONICAL EQUIP GATE
function applySovereignVocationWeaponsCatalog() {
  if (typeof applyNinetyNineBossSpecsAndEquipGates === 'function') {
    applyNinetyNineBossSpecsAndEquipGates();
  }
  if (window._rsVocationSystemV5Applied) return;
  window._rsVocationSystemV5Applied = true;
  window._rsVocationSystemV4Applied = true;
  window._rsSovereignVocationsV2Applied = true;
  window._rsSovereignVocationsApplied = true;

  window.COMBAT_RANGE_TIERS = {
    close: { id: 'close', label: 'Close Range (1.85t)', standOffset: 0.95, bossStandX: 17.55, maxRange: 1.85 },
    medium: { id: 'medium', label: 'Medium Range (4.60t)', standOffset: 3.20, bossStandX: 15.30, maxRange: 4.60 },
    medium_long: { id: 'medium_long', label: 'Medium-Long Range (5.20t)', standOffset: 3.85, bossStandX: 14.65, maxRange: 5.20 },
    long: { id: 'long', label: 'Longest Range (7.25t)', standOffset: 5.40, bossStandX: 13.10, maxRange: 7.25 }
  };

  // 10 Custom Vocations: 3 Basic -> 3 Advanced + 3 Auto-Unlocked Dual-Style -> 1 Apex Sovereign
  window.VOCATIONS_CATALOG = {
    fighter: {
      id: 'fighter', name: 'Vanguard', category: 'basic', catLabel: 'Basic Vocation (Melee)', icon: '⚔️',
      reqBasics: [], reqBasicForAdv: null, empoweredBy: [], weaponVocId: null,
      passiveBonuses: { fortPct: 10, minFloorPct: 12, thornsPct: 15 },
      desc: 'Frontline iron vanguard. Basic weapons require no vocation; Vanguard grants +10% Fortification, +12% Min Hit Floor & +15% Thorns (Ranks 1–9).'
    },
    strider: {
      id: 'strider', name: 'Huntsman', category: 'basic', catLabel: 'Basic Vocation (Archery)', icon: '🏹',
      reqBasics: [], reqBasicForAdv: null, empoweredBy: [], weaponVocId: null,
      passiveBonuses: { hastePct: 10, critChancePct: 10, evasionPct: 12 },
      desc: 'Deadeye marksman and tracker. Grants +10% Attack Haste, +10% Crit Chance & +12% Evasion (Ranks 1–9).'
    },
    mage: {
      id: 'mage', name: 'Acolyte', category: 'basic', catLabel: 'Basic Vocation (Magic)', icon: '🔮',
      reqBasics: [], reqBasicForAdv: null, empoweredBy: [], weaponVocId: null,
      passiveBonuses: { condApplyPct: 12, prayerSavePct: 10, maxHitPct: 8 },
      desc: 'Arcane channeler. Grants +12% Condition Application Rate, -10% Prayer Drain & +8% Base Max Hit (Ranks 1–9).'
    },
    warrior: {
      id: 'warrior', name: 'Dreadnought', category: 'advanced', catLabel: 'Advanced Vocation (Melee)', icon: '🪓',
      reqBasics: ['fighter'], reqBasicForAdv: 'fighter', empoweredBy: [], weaponVocId: null,
      passiveBonuses: { maxHitPct: 20, defPenPct: 16, tenacityPct: 18 },
      empowerConfluence: { targets: ['assassin', 'magick_knight'], bonuses: { maxHitPct: 10, defPenPct: 8 }, label: '+10% Max Hit & +8% Def Pen to Assassin & Oathblade' },
      desc: 'Siege-plate colossus (Upgrades Vanguard). Active: +20% Max Hit, +16% Def Pen & +18% Tenacity. Permanently empowers Assassin & Oathblade!'
    },
    ranger: {
      id: 'ranger', name: 'Ordnance', category: 'advanced', catLabel: 'Advanced Vocation (Archery)', icon: '🦅',
      reqBasics: ['strider'], reqBasicForAdv: 'strider', empoweredBy: [], weaponVocId: null,
      passiveBonuses: { critDmgPct: 20, accuracyPct: 16, flurryPct: 16 },
      empowerConfluence: { targets: ['assassin', 'mystic_archer'], bonuses: { critDmgPct: 12, flurryPct: 8, hastePct: 6 }, label: '+12% Crit Dmg, +8% Flurry & +6% Haste to Assassin & Seeker' },
      desc: 'Heavy-ballista specialist (Upgrades Huntsman). Active: +20% Crit Dmg, +16% Accuracy & +16% Flurry. Permanently empowers Assassin & Seeker!'
    },
    sorcerer: {
      id: 'sorcerer', name: 'Witch-king', category: 'advanced', catLabel: 'Advanced Vocation (Magic)', icon: '☄️',
      reqBasics: ['mage'], reqBasicForAdv: 'mage', empoweredBy: [], weaponVocId: null,
      passiveBonuses: { detAmpPct: 20, condPotencyPct: 16, specRegenPct: 16 },
      empowerConfluence: { targets: ['magick_knight', 'mystic_archer'], bonuses: { detAmpPct: 12, condPotencyPct: 12, specRegenPct: 10 }, label: '+12% Cond/Detonation Potency & +10% Spec Regen to Oathblade & Seeker' },
      desc: 'Ruinous hex-monarch (Upgrades Acolyte). Active: +20% Detonation Amp, +16% Condition Potency & +16% Spec Regen. Permanently empowers Oathblade & Seeker!'
    },
    assassin: {
      id: 'assassin', name: 'Assassin', category: 'confluence', catLabel: 'Dual-Style Vocation (Melee + Archery)', icon: '🗡️',
      reqBasics: ['fighter', 'strider'], reqBasicForAdv: null, empoweredBy: ['warrior', 'ranger'], weaponVocId: 'assassin',
      passiveBonuses: { critDmgPct: 14, execPct: 14, evasionPct: 8 },
      desc: 'Auto-Unlocks with Vanguard + Huntsman! Drag Melee + Archery Weapon Stones together in your Bag to fuse Assassin Stones. Empowered by Dreadnought & Ordnance.'
    },
    magick_knight: {
      id: 'magick_knight', name: 'Oathblade', category: 'confluence', catLabel: 'Dual-Style Vocation (Melee + Magic)', icon: '🛡️',
      reqBasics: ['fighter', 'mage'], reqBasicForAdv: null, empoweredBy: ['warrior', 'sorcerer'], weaponVocId: 'magick_knight',
      passiveBonuses: { fortPct: 10, thornsPct: 15, condPotencyPct: 10 },
      desc: 'Auto-Unlocks with Vanguard + Acolyte! Drag Melee + Magic Weapon Stones together in your Bag to fuse Oathblade Stones (+ 2nd Off-Hand Special Bar). Empowered by Dreadnought & Witch-king.'
    },
    mystic_archer: {
      id: 'mystic_archer', name: 'Seeker', category: 'confluence', catLabel: 'Dual-Style Vocation (Archery + Magic)', icon: '✨',
      reqBasics: ['strider', 'mage'], reqBasicForAdv: null, empoweredBy: ['ranger', 'sorcerer'], weaponVocId: 'mystic_archer',
      passiveBonuses: { defPenPct: 12, ricochetPrismPct: 12, condApplyPct: 10 },
      desc: 'Auto-Unlocks with Huntsman + Acolyte! Drag Archery + Magic Weapon Stones together in your Bag to fuse Seeker Stones (Homing Arcane Arrows). Empowered by Ordnance & Witch-king.'
    },
    warfarer: {
      id: 'warfarer', name: 'Sovereign', category: 'apex', catLabel: 'Apex Tri-Style Vocation (All 3)', icon: '☀️',
      reqBasics: ['fighter', 'strider', 'mage', 'warrior', 'ranger', 'sorcerer'], reqBasicForAdv: null,
      empoweredBy: ['warrior', 'ranger', 'sorcerer'], weaponVocId: 'sun_stone',
      passiveBonuses: { maxHitPct: 15, flurryPct: 12, fortPct: 10, condPotencyPct: 12 },
      desc: 'Auto-Unlocks once all 9 prior Vocations are unlocked! Drag the missing 3rd-style Weapon Stone onto any Dual-Style Stone in your Bag to fuse the Sun Stone. Levels up on Rebirth (0.40x Stone-XP curve).'
    }
  };

  window.VOCATION_WEAPON_CATALOG = {
    assassin: {
      id: 'assassin', name: 'Assassin Stone', reqVocationId: 'assassin', reqSovereignRebirths: 0,
      styles: ['ranged', 'melee'], favoredArmor: 'ranged', dustMult: 2.0, icon: '🗡️', visualKind: 'assassin_dirk_bow',
      tierNames: [
        'Wood-Bronze Assassin Stone', 'Oak-Iron Assassin Stone', 'Willow-Steel Assassin Stone',
        'Maple-Mithril Assassin Stone', 'Yew-Adamant Assassin Stone', 'Magic-Rune Assassin Stone', 'Elder-Dragon Assassin Stone'
      ],
      defaultStance: 'ranged',
      stances: [
        { id: 'ranged', label: '🎯 Stalker (Pen/Exec + Grapple)', rangeKey: 'medium', bonuses: { defPenPct: 16, execPct: 20, grappleMeleeSpec: true }, desc: 'Medium Range (4.60t): +16% Def Pen, +20% Execute & Grapple-Vaults Melee Specials!' },
        { id: 'close', label: '🩸 Cutthroat (CritDmg/Riposte)', rangeKey: 'close', bonuses: { critDmgPct: 20, evasionPct: 10, inherentRiposte: true }, desc: 'Close Range (1.85t): +20% Crit Dmg, +10% Evasion & 85% Max Hit Counter-Riposte on enemy miss.' }
      ],
      summary: 'Dual-Style Weapon (Vanguard + Huntsman -> Assassin • 2.0x Dust): Drag same-tier Melee + Archery Weapon Stones together in Bag!'
    },
    magick_knight: {
      id: 'magick_knight', name: 'Oathblade Stone', reqVocationId: 'magick_knight', reqSovereignRebirths: 0,
      styles: ['melee', 'magic'], favoredArmor: 'melee', dustMult: 2.0, allowsOffhandSpec: true, icon: '🛡️', visualKind: 'magick_knight_blade',
      tierNames: [
        'Bronze-Air Oathblade Stone', 'Iron-Water Oathblade Stone', 'Steel-Earth Oathblade Stone',
        'Mithril-Fire Oathblade Stone', 'Adamant-Chaos Oathblade Stone', 'Rune-Blood Oathblade Stone', 'Dragon-Soul Oathblade Stone'
      ],
      defaultStance: 'close',
      stances: [
        { id: 'close', label: '🛡️ Dual-Spec Bastion', rangeKey: 'close', bonuses: { fortPct: 12, condPotencyPct: 12 }, desc: 'Close Range (1.85t): Unlocks 2nd Off-Hand Special Stone Bar + +12% Fortification & +12% Condition Potency.' },
        { id: 'long', label: '☄️ Siege Volley', rangeKey: 'long', bonuses: { detAmpPct: 18, minFloorPct: 16 }, desc: 'Longest Range (7.25t): Fires Runic Orbs (+18% Detonation Amp & +16% Min Hit Floor) while keeping Dual-Spec!' }
      ],
      summary: 'Dual-Style Weapon (Vanguard + Acolyte -> Oathblade • 2.0x Dust): Drag same-tier Melee + Magic Weapon Stones together in Bag!'
    },
    mystic_archer: {
      id: 'mystic_archer', name: 'Seeker Stone', reqVocationId: 'mystic_archer', reqSovereignRebirths: 0,
      styles: ['ranged', 'magic'], favoredArmor: 'ranged', dustMult: 2.0, icon: '✨', visualKind: 'mystic_bow',
      tierNames: [
        'Wood-Air Seeker Stone', 'Oak-Water Seeker Stone', 'Willow-Earth Seeker Stone',
        'Maple-Fire Seeker Stone', 'Yew-Chaos Seeker Stone', 'Magic-Blood Seeker Stone', 'Elder-Dragon Seeker Stone'
      ],
      defaultStance: 'seeker',
      stances: [
        { id: 'seeker', label: '✨ Arcane Seeker Arrows', rangeKey: 'medium_long', bonuses: { defPenPct: 16, ricochetPrismPct: 16, homingArrows: true }, desc: 'Medium-Long Range (5.20t): Un-dodgeable Homing Magical Arrows (+16% Def Pen & +16% Ricochet/Prism).' },
        { id: 'wand', label: '🪄 Astral Rapid-Draw', rangeKey: 'medium', bonuses: { hastePct: 16, critDmgPct: 20, homingArrows: true }, desc: 'Medium Range (4.60t): Rapid astral bolts (+16% Haste & +20% Crit Dmg, never misses Evasive foes).' }
      ],
      summary: 'Dual-Style Weapon (Huntsman + Acolyte -> Seeker • 2.0x Dust): Drag same-tier Archery + Magic Weapon Stones together in Bag!'
    },
    sun_stone: {
      id: 'sun_stone', name: 'Sovereign Sun Stone', reqVocationId: 'warfarer', reqSovereignRebirths: 0,
      styles: ['melee', 'ranged', 'magic'], countsAsTriStyleDamage: true, allowsOffhandSpec: true, favoredArmor: 'any', dustMult: 3.0, icon: '☀️', visualKind: 'solar_staff',
      tierNames: [
        'Dawn-Bronze Sun Stone', 'Solar-Iron Sun Stone', 'Radiant-Steel Sun Stone',
        'Zenith-Mithril Sun Stone', 'Corona-Adamant Sun Stone', 'Eclipse-Rune Sun Stone', 'Sovereign-Dragon Sun Stone'
      ],
      defaultStance: 'close_off',
      stances: [
        { id: 'close_off', label: '☀️⚔️ Sovereign Solar Cleave', rangeKey: 'close', bonuses: { maxHitPct: 18, defPenPct: 15, flurryPct: 15, omniAdvantage: true }, desc: 'Close Melee Staff (1.85t): Counts as Melee + Archery + Magic damage simultaneously, trains all 3 skills at 100% XP, +18% Max Hit, +15% Def Pen & +15% Flurry.' },
        { id: 'close_def', label: '☀️🛡️ Sovereign Solar Aegis', rangeKey: 'close', bonuses: { fortPct: 15, thornsPct: 25, wardCapPct: 10, prayerSavePct: 20, burstSustain: true, omniAdvantage: true }, desc: 'Close Melee Staff (1.85t): Counts as all 3 styles simultaneously, trains all 3 skills at 100% XP, +15% Fortification, +25% Thorns & -20% Prayer Drain.' }
      ],
      summary: 'Apex Sovereign Weapon (3.0x Dust): Drag the 3rd-style Weapon Stone onto a same-tier Dual-Style Stone in your Bag!'
    }
  };

  if (typeof ensureVocationState === 'function') window.ensureVocationState = ensureVocationState;
  if (typeof computeActiveVocationTelemetry === 'function') window.computeActiveVocationTelemetry = computeActiveVocationTelemetry;
  if (typeof unlockOrSwitchVocation === 'function') window.unlockOrSwitchVocation = unlockOrSwitchVocation;
  if (typeof fuseBagWeaponStones === 'function') window.fuseBagWeaponStones = fuseBagWeaponStones;
  if (typeof getActiveWeaponProfile === 'function') window.getActiveWeaponProfile = getActiveWeaponProfile;
  if (typeof canEquipStoneInSlot === 'function') window.canEquipStoneInSlot = canEquipStoneInSlot;
}

// 28. MILESTONE QUESTS, LAWLESS FRONTIER BOUNTY RADAR & LIVE CLOUD RELAY ENGINE
function syncSovereignVocationWeaponsWiki() {
  if (typeof applySovereignVocationWeaponsCatalog === 'function') applySovereignVocationWeaponsCatalog();
  if (typeof applyNinetyNineBossSpecsAndEquipGates === 'function') applyNinetyNineBossSpecsAndEquipGates();
  if (typeof applyExpandedRacesAndMutationsCatalog === 'function') applyExpandedRacesAndMutationsCatalog();
  if (typeof applyRelicParityAndRegionalLootCatalog === 'function') applyRelicParityAndRegionalLootCatalog();
  if (typeof syncSixtyFourStylesWikiCodex === 'function') syncSixtyFourStylesWikiCodex();
  if (typeof syncOneTwentyEightStylesWikiCodex === 'function') syncOneTwentyEightStylesWikiCodex();
  if (typeof syncMasterWikiFullCodexV2 === 'function') syncMasterWikiFullCodexV2();

  window.getPetBattleMoveProfile = getPetBattleMoveProfile;
  window.HISCORES_CATEGORIES_CATALOG = [
    { id: 'overall', group: 'progression', icon: '👑', name: 'Overall Total Level', unit: 'Total Lvl' },
    { id: 'power_rating', group: 'progression', icon: '⚡', name: 'Power Rating (CP)', unit: 'CP' },
    { id: 'total_kills', group: 'progression', icon: '⚔️', name: 'Total Kills', unit: 'Kills' },
    { id: 'boss_kills', group: 'progression', icon: '👑', name: 'Boss Kills', unit: 'Kills' },
    { id: 'pvp_kills', group: 'pvp', icon: '🗡️', name: 'PvP & Duel Kills', unit: 'Kills' },
    { id: 'gambling_winnings', group: 'economy', icon: '🎰', name: 'Total Gambling Winnings', unit: 'GP Won' },
    { id: 'poker_winnings', group: 'economy', icon: '🃏', name: 'Poker Winnings', unit: 'GP Won' },
    { id: 'blackjack_winnings', group: 'economy', icon: '🂡', name: 'Blackjack Winnings', unit: 'GP Won' },
    { id: 'roulette_winnings', group: 'economy', icon: '🎡', name: 'Roulette Winnings', unit: 'GP Won' },
    { id: 'pvp_pickpockets', group: 'pvp', icon: '🗝️', name: 'PvP Pickpockets', unit: 'Steals' },
    { id: 'outer_kills', group: 'pvp', icon: '💀', name: 'Outer Marches Kills', unit: 'Kills' },
    { id: 'bounties_claimed', group: 'pvp', icon: '🩸', name: 'Bounties Claimed', unit: 'Bounties' },
    { id: 'duels_won', group: 'pvp', icon: '⚔️', name: 'In-Person Duels Won', unit: 'Wins' },
    { id: 'pet_battles_won', group: 'pvp', icon: '🐾', name: 'Pet Battles Won', unit: 'Wins' },
    { id: 'boss_floors', group: 'progression', icon: '🕳️', name: 'Unsealed Boss Floors', unit: 'Floors' },
    { id: 'rebirths', group: 'progression', icon: '♻️', name: 'Sovereign & Mortal Rebirths', unit: 'Rebirths' },
    { id: 'abyssal_gates', group: 'progression', icon: '🌀', name: 'Abyssal Gates Closed', unit: 'Gates' },
    { id: 'collections', group: 'progression', icon: '📖', name: 'Collection Log', unit: 'Found' },
    { id: 'shipwright', group: 'progression', icon: '⚓', name: 'Shipwright Total Level', unit: 'Ship Lvl' },
    ...(typeof SKILLS_LIST !== 'undefined' ? SKILLS_LIST.map(s => ({ id: 'skill_' + s.id, skillId: s.id, group: 'skills', icon: s.icon, name: s.name, unit: 'Lvl' })) : [])
  ];

  window.MILESTONE_QUESTS_CATALOG = [
    { id: 'mq_ui_loadout', tierGroup: 1, tierTitle: 'Tier I — Initiate UI Onboarding', name: 'I.1 Stones of the Three Styles', reqDesc: 'Equip a Weapon Stone & toggle Style Loadout Slots (⚔️ / 🏹 / 🔮) in Equipment', rewardDesc: '+2,500 GP, +40 Arm Dust & +0.10% Mastery', gold: 2500, dust: { armor: 40 }, masteryPct: 0.10 },
    { id: 'mq_ui_artisan', tierGroup: 1, tierTitle: 'Tier I — Initiate UI Onboarding', name: 'I.2 The Bag Artisan Mode', reqDesc: 'Open 🛠️ Artisan Mode in your 28-Slot Bag & Infuse or Combine any Stone to +2', rewardDesc: '+3,500 GP, +50 Off-Hand Dust & +0.10% Mastery', gold: 3500, dust: { offhand: 50 }, masteryPct: 0.10 },
    { id: 'mq_ui_bank_crate', tierGroup: 1, tierTitle: 'Tier I — Initiate UI Onboarding', name: 'I.3 Unified Bank & Estate Crate', reqDesc: 'Store an item in your Unified Bank Vault or collect from 🏡 Estate Collection', rewardDesc: '+4,500 GP, +60 Arm/Off Dust & +0.10% Mastery', gold: 4500, dust: { armor: 60, offhand: 60 }, masteryPct: 0.10 },
    { id: 'mq_ui_foot_chart', tierGroup: 1, tierTitle: 'Tier I — Initiate UI Onboarding', name: 'I.4 Charting the World Stage', reqDesc: 'Walk on foot to discover Calderon, a 2nd Reach, or a Dawn Wayshrine', rewardDesc: '+6,000 GP, +75 Spec Dust & +0.15% Mastery', gold: 6000, dust: { spec: 75 }, masteryPct: 0.15 },
    { id: 'mq_ui_belt_prayer', tierGroup: 1, tierTitle: 'Tier I — Initiate UI Onboarding', name: 'I.5 Druid Belt & Sanctuary Prayers', reqDesc: 'Slot any Elixir on your Druid Belt or reach Prayer Lvl 5+', rewardDesc: '+7,500 GP, +75 Relic Dust & +0.15% Mastery', gold: 7500, dust: { relic: 75 }, masteryPct: 0.15 },
    { id: 'mq_first_crucible', tierGroup: 2, tierTitle: 'Tier II — Frontier Foundations', name: 'II.1 Rites of the First Crucible', reqDesc: 'Reach Crater Floor 10+ or Total Skill Lvl 100+', rewardDesc: '+12,000 GP, +100 Relic Dust & +0.20% Mastery', gold: 12000, dust: { relic: 100 }, masteryPct: 0.20 },
    { id: 'mq_vault_ancients', tierGroup: 2, tierTitle: 'Tier II — Frontier Foundations', name: 'II.2 Vault of the Ancients', reqDesc: 'Unseal 6+ Boss Floors or Promote any Stone to Tier 2+', rewardDesc: '+25,000 GP, +150 Arm/Off Dust & +0.20% Mastery', gold: 25000, dust: { armor: 150, offhand: 150 }, masteryPct: 0.20 },
    { id: 'mq_first_guild', tierGroup: 2, tierTitle: 'Tier II — Frontier Foundations', name: 'II.3 Enlistment of the Orders', reqDesc: 'Join any Guild Hall in Map -> Guilds & complete 1+ Guild Trial', rewardDesc: '+35,000 GP, +180 Spec Dust & +0.20% Mastery', gold: 35000, dust: { spec: 180 }, masteryPct: 0.20 },
    { id: 'mq_druids_sash', tierGroup: 2, tierTitle: 'Tier II — Frontier Foundations', name: "II.4 The Druid's Sash", reqDesc: 'Reach Herblore or Cooking Lvl 30+ & equip 3+ Belt Elixirs', rewardDesc: '+50,000 GP, +250 Spec/Relic Dust & +0.25% Mastery', gold: 50000, dust: { spec: 250, relic: 250 }, masteryPct: 0.25 },
    { id: 'mq_vocation_awaken', tierGroup: 3, tierTitle: 'Tier III — Mid-Crater & Vocations', name: 'III.1 Awakening of Vocations', reqDesc: 'Unlock 2+ Vocations in Skills or Fuse a Vocation Weapon Stone', rewardDesc: '+75,000 GP, +300 Relic Dust & +0.25% Mastery', gold: 75000, dust: { relic: 300 }, masteryPct: 0.25 },
    { id: 'mq_trials_caldera', tierGroup: 3, tierTitle: 'Tier III — Mid-Crater & Vocations', name: 'III.2 Trials of the Caldera', reqDesc: 'Unseal 25+ Boss Floors & Promote any Stone to Tier 4+', rewardDesc: '+110,000 GP, +400 Tradable Dusts & +0.30% Mastery', gold: 110000, dust: { armor: 400, offhand: 400, spec: 400, relic: 400 }, masteryPct: 0.30 },
    { id: 'mq_wild_menagerie', tierGroup: 3, tierTitle: 'Tier III — Mid-Crater & Vocations', name: 'III.3 Tamer of Wild Stones', reqDesc: 'Reach Beastmastery Lvl 40+ & evolve any Wild Pet Stone to +30', rewardDesc: '+140,000 GP, +450 Relic Dust & +0.30% Mastery', gold: 140000, dust: { relic: 450 }, masteryPct: 0.30 },
    { id: 'mq_second_estate', tierGroup: 3, tierTitle: 'Tier III — Mid-Crater & Vocations', name: 'III.4 Deeds of the Reaches', reqDesc: 'Purchase a 2nd Regional Estate Deed & upgrade Personal Cabin to Tier 2+', rewardDesc: '+175,000 GP, +500 Arm/Off Dust & +0.30% Mastery', gold: 175000, dust: { armor: 500, offhand: 500 }, masteryPct: 0.30 },
    { id: 'mq_oath_high_orders', tierGroup: 4, tierTitle: 'Tier IV — High Orders & Dark Brethren', name: 'IV.1 Oath of the High Orders', reqDesc: 'Join 4+ Guild Halls & reach Combat Lvl 75+', rewardDesc: '+225,000 GP, +650 Relic Dust & +0.35% Mastery', gold: 225000, dust: { relic: 650 }, masteryPct: 0.35 },
    { id: 'mq_crimson_initiation', tierGroup: 4, tierTitle: 'Tier IV — High Orders & Dark Brethren', name: 'IV.2 Blood on the Outer Marches', reqDesc: 'Slay a Player in The Outer Marches & enlist in the Dark Brethren', rewardDesc: '+275,000 GP, +750 Spec Dust & +0.35% Mastery', gold: 275000, dust: { spec: 750 }, masteryPct: 0.35 },
    { id: 'mq_pact_and_rite', tierGroup: 4, tierTitle: 'Tier IV — High Orders & Dark Brethren', name: 'IV.3 Forbidden Covenant & Rite', reqDesc: 'Bind an Abyssal Covenant & unlock any Crucible Rite Strain', rewardDesc: '+350,000 GP, +900 Spec/Relic Dust & +0.35% Mastery', gold: 350000, dust: { spec: 900, relic: 900 }, masteryPct: 0.35 },
    { id: 'mq_edicts_kingdoms', tierGroup: 4, tierTitle: 'Tier IV — High Orders & Dark Brethren', name: 'IV.4 Edicts of the Five Reaches', reqDesc: 'Own 3+ Regional Estates & unseal 60+ Boss Floors', rewardDesc: '+450,000 GP, +1,000 Tradable Dusts & +0.40% Mastery', gold: 450000, dust: { armor: 1000, offhand: 1000, spec: 1000, relic: 1000 }, masteryPct: 0.40 },
    { id: 'mq_dragon_forged', tierGroup: 5, tierTitle: 'Tier V — Sovereign Endgame', name: 'V.1 Dragonscale Convergence', reqDesc: 'Unseal 85+ Boss Floors & Promote any Stone to Tier 7', rewardDesc: '+600,000 GP, +1,500 Spec/Relic Dust & +0.40% Mastery', gold: 600000, dust: { spec: 1500, relic: 1500 }, masteryPct: 0.40 },
    { id: 'mq_chimera_sovereign', tierGroup: 5, tierTitle: 'Tier V — Sovereign Endgame', name: 'V.2 Dual-Strain Chimera', reqDesc: 'Splice 2 Crucible Rite Strains simultaneously & reach Total Skill Lvl 1,600+', rewardDesc: '+700,000 GP, +1,800 Relic Dust & +0.40% Mastery', gold: 700000, dust: { relic: 1800 }, masteryPct: 0.40 },
    { id: 'mq_ruinous_awakening', tierGroup: 5, tierTitle: 'Tier V — Sovereign Endgame', name: 'V.3 Ruinous Awakening', reqDesc: 'Conquer Floor 99 (The Threshold) or complete 1+ Rebirth', rewardDesc: '+900,000 GP, +2,500 Spec/Relic Dust & +0.45% Mastery', gold: 900000, dust: { spec: 2500, relic: 2500 }, masteryPct: 0.45 }
  ];

  if (!window._rsCoreTrack1AndRelayInstalled) {
    window._rsCoreTrack1AndRelayInstalled = true;
    window.getMilestoneQuestStatus = getMilestoneQuestStatus;
    window.computeCompendiumMasteryBonus = computeCompendiumMasteryBonus;
    window.claimMilestoneQuestReward = claimMilestoneQuestReward;
    window.ensureLawlessFrontierBountyState = ensureLawlessFrontierBountyState;
    window.refreshFrontierBountyRadar = refreshFrontierBountyRadar;
    window.bankFrontierPlunderInKingdom = bankFrontierPlunderInKingdom;
    window._rsRelayPeers = {};
    window._rsRelaySeenIds = new Set();
    window._rsRelayMeta = { status: 'local_only', latencyMs: 0, lastErr: '', reconnectAttempts: 0, msgCount: 0 };
    window.getCloudRelayConfig = getCloudRelayConfig;
    window.saveCloudRelayConfig = saveCloudRelayConfig;
    window.getCloudRelayStatus = getCloudRelayStatus;
    window.disconnectCloudRelay = disconnectCloudRelay;
    window.connectCloudRelay = connectCloudRelay;
    window.broadcastWorldEvent = broadcastWorldEvent;
    window.initLiveMultiplayerSyncEngine = initLiveMultiplayerSyncEngine;
    window.initLiveMultiplayerSyncEngine();
  }

  window.DEV_ROADMAP_TODOS = [
    { id: 'done_cloud_db_deployment', priority: 'P0', status: 'DONE', title: 'Bidirectional Live WebSocket + BroadcastChannel Cloud Relay & Hiscores Sync', notes: 'Live multiplayer relay across Presence, Chat, GE, RSC Duels, Pet Battles, Pickpocketing, Bounties & Hiscores.' },
    { id: 'done_milestone_quests_and_wiki_sync', priority: 'P0', status: 'DONE', title: '20 Tiered Milestone Quests (+5.30% Mastery), Dark Brethren Syndicate & Master Wiki Sync', notes: '5-Tier UI-to-Endgame Milestones, Dark Brethren Covenants/Rites/Bounty Board, Permanent Wayshrines & Split Bank/Bag.' },
    { id: 'done_128_conditions_option2_lattice', priority: 'P0', status: 'DONE', title: '128 Universal Condition Styles (16×8 Lattice), 28 Races & Sovereign Vocation Weapons', notes: '16 Condition Groups, 84 Signature Reactions, 204 Relics, 28 Mortal Races & 16 Hardened Crucible Rites live.' }
  ];
  if (window._rsSyncVocWikiV3Done || typeof WIKI_MASTER_ARTICLES === 'undefined') return;
  window._rsSyncVocWikiV3Done = true;
  const roadmapInfobox = { 'Pending Bottlenecks': '0 Active Blockers', 'Completed Systems': `${window.DEV_ROADMAP_TODOS.length} Verified Milestones`, 'Live Sync': 'WebSocket + BroadcastChannel + Wiki' };
  const roadmapBody = window.DEV_ROADMAP_TODOS.map((t, i) => `  ${i + 1}. [${t.priority} • DONE] ${t.title}\n      • Verified Implementation: ${t.notes}`).join('\n');
  const existingRoadmapArt = WIKI_MASTER_ARTICLES.find(a => a.id === 'dev_roadmap_todo_ledger');
  if (existingRoadmapArt) { existingRoadmapArt.infobox = roadmapInfobox; existingRoadmapArt.body = roadmapBody; }
  else WIKI_MASTER_ARTICLES.push({ id: 'dev_roadmap_todo_ledger', icon: '📋', cat: 'III. Core Progression, Pouches & Math', title: 'Official Development Roadmap', infobox: roadmapInfobox, body: roadmapBody });
}

// 30. WIKI CODEX SYNCHRONIZER FOR 128 CONDITION STYLES & EXPANDED RELICS
function syncOneTwentyEightStylesWikiCodex() {
  if (typeof syncSixtyFourStylesWikiCodex === 'function') syncSixtyFourStylesWikiCodex();
  if (typeof syncCreativeStylesDescriptionsCatalog === 'function') syncCreativeStylesDescriptionsCatalog();
  if (window._rsWiki128StylesSynced || typeof WIKI_MASTER_ARTICLES === 'undefined' || !window.CONDITION_COORD_MAP) return;
  if (DAMAGE_CONDITION_STYLES.length < 128) return;
  window._rsWiki128StylesSynced = true;

  const totalVariants = RELIC_DATABASE.reduce((acc, r) => acc + (r.tiered ? 7 : 1), 0);
  const condArt = WIKI_MASTER_ARTICLES.find(a => a.id === 'forty_six_damage_conditions');
  if (condArt && !condArt.body.includes('GROUPS IX–XVI — THE 64 EXPANDED')) {
    condArt.title = `All ${DAMAGE_CONDITION_STYLES.length} Condition Styles`;
    const new64Txt = DAMAGE_CONDITION_STYLES.slice(64).map((c, idx) => {
      const m = window.CONDITION_COORD_MAP[c.id] || {};
      return `  ${65 + idx}. ${c.icon} ${c.name.toUpperCase()} (ID: ${c.id} • [${m.domainId || c.groupId} | ${m.roleName || 'Role'} | ${m.vecShort || 'Vec'} | ${m.pilShort || 'Pil'}])\n      • Tick Effect: ${c.tickEffect}\n      • 25-Stack Burst: ${c.burst25Effect}`;
    }).join('\n');

    const newReactsTxt = HYBRID_CONDITION_REACTIONS.slice(52).map((r, idx) =>
      `  ${53 + idx}. ⚡ ${r.name} [${r.pair[0].toUpperCase()} + ${r.pair[1].toUpperCase()}]\n      • Reaction Effect: ${r.effect}`
    ).join('\n');

    condArt.body += `\n\n========================================================================================\n16×8 LATTICE ARCHITECTURE & 14-COMPOSITION ECV-BALANCED PARTY HIERARCHY\n========================================================================================\n• Every Condition Style carries 4 coordinates: Domain Group (1–16), Tactical Role (1–8), Stage Vector (Strike / Summon / Zone / Pulse), and Crucible Pillar (Flesh / Iron / Stone / Aether).\n• Two styles link directly via 1:1 Unison Phase, shared coordinate, or a Named Signature Reaction. Every 2P (Resonance / Aberrant / Heterosis Effect at 2.20x), 3P Conflux Effect (3P / 2P+1H / 1P+2H / 3H at 2.48x), and 4P Capstone (Parametric Resonance / Resonance Catastrophe / Black Swan / Outbreeding Depression / Heterobeltiosis Effect at 2.85x) shares equal per-size ECV.\n\n========================================================================================\nGROUPS IX–XVI — THE 64 EXPANDED TACTICAL, PET-CARRY, ARTIFICE, TERRAIN, CHRONO, CHOIR, MIRAGE, CELESTIAL & OSSUARY STYLES (#65–#128)\n========================================================================================\n${new64Txt}\n\n========================================================================================\nEXPANDED SIGNATURE DUAL-CONDITION REACTIONS (#53–#${HYBRID_CONDITION_REACTIONS.length})\n========================================================================================\n${newReactsTxt}`;
  }

  if (condArt && !condArt.body.includes('CREATIVE COMBAT MECHANICS — 128 STYLES')) {
    condArt.body += `\n\n========================================================================================\nCREATIVE COMBAT MECHANICS — 128 STYLES, 84/84 BESPOKE REACTIONS & 21 BOSS SPECIAL ARCHETYPES\n========================================================================================\n• State-Machine Engines: Thermal Redline Hysteresis (Boiler Vent 65–92 Redline Window + Cooling Spec Regen), Fragile Perfection Streak (Umbral/Fog-Bank/Blink-Step up to 20 streaks preserved by Ward & reset on raw HP loss), Style-Weave Chain (Crucible/Tempo/Discord alternating Swing/Pet/Burst/Spec), True Anti-Crit Precision Lock (Sabot Breach suppresses random Crits for deterministic Min-Floor Fortress bypass), War Cadence 4-Beat Ladder & Haste Loan (+35% Haste/+40% Flurry burst followed by Spec-refunding recovery), Total Lunar Eclipse (Twin Moons simultaneous 1.5x Waxing+Waning), and Harmonic Prayer-Drain Overdrive (Bell-Dirge/Choir-Chorus scaling off live prayer drain).\n• Enemy Profile, Mitigation & Cadence Engines: True Profile Polarity Inversion (Inversion flips Fortress/Evasive/Vitality mechanics), True Enemy Cadence Slow (Torpor/Grave-Chill cleanly skip enemy counter ticks with 0 damage), Frenzy-Impale Punishment Loop, Silence Lock, Curse Double-Roll Disadvantage, Wight-Rot Rusted Plate-Theft (0–6 plates transferring Fortress soak into personal Fortification), Dissonance Mitigation Hijack Reservoir, Siren Lull +65% Wake-Up Slumber Ambush, and Zero-Waste Evasion (Monster Room Advantage scales past 68% up to 86%; Bosses/Contracts/Gates/Arena/Akaros dodge up to 45%/30% and convert 100% overflow evasion into up to -28% Glancing-Blow Graze Mitigation).\n• Spatial, Multi-Hit, Satellite & Overkill Engines: True Multi-Hit Escalation (Prism 2–3 hit ladder + 5-hit burst, Ricochet 4-hit chain, real multi-hit Special Attack sub-rolls), Orbiting Satellite Blades (Orbital Shards 0–6 blades blocking 18% dmg & counter-slashing), Boss-Viable Mirage Decoys (Hallucinate 0–3 decoys shaving 30% dmg & rebounding 55% Max Hit), Delayed Orbital Telemetry (Starfall drops banked meteors on enemy attack ticks), Shadow Stitch Echo Tether, Gravity Well Range-Inversion Singularity, Charnel Pyre DoT-to-Ash Cashout & Ash Zones, Ossuary Totem Boss-Viable Bone Offerings, Persistent 36x20 Stage Ground Zones, Kinetic Stride Bank (Rift), Player-Pet Triangulation (Constellation/Soul-Leash), and True Overkill Momentum Carryover (75% real lethal excess).\n• Balance & Scaling Guardrails: 200-stack combat cap with bounded Miasma bloom (+50% up to +25), Pure Solo 50/75/100 stack milestone overdrive (1.22x -> 1.55x), and % Max Hit scaling across all Armor/Thorns/Prayer bursts & reactions.\n• 111 Special Stones & 21 Boss Active Buffs: Full Base 12 Special parity plus 99 Tier-7 Floor-Band Scaled Boss Specials spanning all 128 Styles across 21 Active Buff archetypes with full Oathblade Dual-Spec Off-Hand parity and unified Spec refunds.`;
  }

  const relArt = WIKI_MASTER_ARTICLES.find(a => a.id === 'relic_board_catalog');
  if (relArt && !relArt.body.includes('rel_alpha_mark')) {
    relArt.title = `8-Socket Relic Board & All ${RELIC_DATABASE.length} Relic Stones (${totalVariants.toLocaleString()} Tiered Variants)`;
    const added64RelicsTxt = RELIC_DATABASE.slice(131).map((r, i) =>
      `  ${132 + i}. ${r.icon} ${r.name} (ID: ${r.id} • Group: ${r.condGroup || 'FOUNDATION'})\n       • Socket Group: ${r.socketGroup === 'pet' ? 'S5 PET SOCKET' : r.socketGroup === 'boss' ? 'S6–S7 BOSS HYBRID [2-in-1]' : 'S1–S4 FOUNDATION'} | Scaling: 7-Tiered (T1 Rough +15 -> T7 Sovereign +99+) | Doctrines: [${(r.doctrines || []).join('], [')}]\n       • Effect: ${r.desc}`
    ).join('\n');
    relArt.body += `\n----------------------------------------------------------------------------------------\n■ GROUPS IX–XVI EXPANDED CONDITION FOUNDATION RELIC STONES (#132–#${RELIC_DATABASE.length} • SOCKETS 1–4)\n----------------------------------------------------------------------------------------\n${added64RelicsTxt}\n`;
  }
}

// 30. 16 CRUCIBLE SOMATIC MUTATIONS (120 DUAL-STRAIN CHIMERAS) & RACE STATE HYGIENE
function applyExpandedRacesAndMutationsCatalog() {
  if (typeof applyTwentyEightRacesCatalog === 'function') applyTwentyEightRacesCatalog();
  if (typeof state !== 'undefined') { if (state.combat?.ambush?.assassinName) { state.combat.ambush.assassinName = state.combat.ambush.assassinName.replace(/Malkin/g, 'Kha’lin'); }
    if (Array.isArray(state.clan?.roster)) { state.clan.roster.forEach(m => { if (m && typeof m.name === 'string') m.name = m.name.replace(/Malkin/g, 'Khalin'); }); } }
  if (window._rsExpandedRacesAndMutationsApplied || window._rsExpandedRacesInProgress) return; window._rsExpandedRacesInProgress = true; try {
    if (typeof applyOneTwentyEightConditionsLattice === 'function') { applyOneTwentyEightConditionsLattice(); } window.CRUCIBLE_MUTATIONS_CATALOG = [ {
        id: 'crimson_thirst', name: 'The Sanguine Thirst', title: 'Nosferatu Blood-Scion', icon: '🧛', riteName: 'Rite of the Clotted Chalice',
        riteReqDesc: 'Build any Crimson Ward overheal barrier in combat OR reach Room 9+', vectorRooms: [3, 6, 17, 73, 74, 75, 76, 77, 78, 79, 80, 81, 89, 93],
        vectorLabel: 'Cistern Leeches, Swamp-Ticks & Bloodsanctum Strigoi (Rms 3, 6, 17, 73–81)',
        lore: 'An ancient Strigoi blood-exchange stops your mortal heart and reanimates it with hypnotic speed; holy prayer-light scalds your veins while hot arterial spill sustains your youth.',
        blessingDesc: '+8% Attack Haste, +5.0% Base Life Steal, +10% Crimson Ward Cap & Hypnotic Gaze (-8% Enemy Accuracy).',
        curseDesc: 'Sun-Scorched Veins: Sanctuary Prayer Drain is +25% higher and mundane Cooked Fish heals -20% less.',
        bonuses: { hastePct: 8, lifestealPct: 5.0, wardCapPct: 10, enemyAccCutPct: 8, prayerDrainMult: 1.25, foodHealMult: 0.80, onHitCond: 'leech', onHitStacks: 2 } }, {
        id: 'lunar_lycan', name: 'The Red-Moon Lycanthropy', title: 'Harkon Fang-Beast', icon: '🐺', riteName: 'Rite of the Silver Pelt',
        riteReqDesc: 'Reach Beastmastery Lvl 15+ OR unlock any Wild Pet Stone', vectorRooms: [8, 12, 13, 23, 28, 34, 44, 64], vectorLabel: 'Ridge-Wolves, Canker-Mastiffs & Scarlet Fangs (Rms 8, 12, 13, 23, 44, 64)',
        lore: 'A rabid alpha-bite infects your marrow with lunar fever; every 10 swings, combat blood-scent triggers a violent 6-swing transformation into a towering wolf-beast.',
        blessingDesc: 'Full-Moon Transformation (6 of every 10 swings): +20% Max Hit, +20% Sub-Tick Flurry, +22% Pet Synergy & +3 Alpha-Mark/Bleed stacks on hit.',
        curseDesc: 'Feral Frenzy: During Full-Moon swings, Personal Fortification is -8% as bestial rage overrides shield discipline.',
        bonuses: { moonRageCycle: true, petSynergyPct: 22, flurryPct: 12, maxHitPct: 12, fortPct: -6, onHitCond: 'alpha_mark', onHitStacks: 2 } }, {
        id: 'wendigo_ghoul', name: 'The Marrow-Gnawer Curse', title: 'Gaunt Flesh-Eater', icon: '🦴', riteName: 'Rite of the Starving Trench',
        riteReqDesc: 'Survive combat below 55% HP OR clear Room 16+', vectorRooms: [9, 16, 27, 32, 46, 47, 75, 76], vectorLabel: 'Turf-Zombies, Flesh-Hulks & Rimecrag Cannibals (Rms 9, 16, 27, 32, 46–47, 75–76)',
        lore: 'Synthesizing the Wendigo, Ghoul, and Corpse-Hunger curses: isolation and forbidden marrow-feasting warp you into a hyper-fast predator to whom normal rations taste like ash.',
        blessingDesc: '+10% Attack Haste, +12% Execute Potency, and Carnivore Feast (every monster kill & every 8th boss swing devours flesh to heal 14% Max HP + +2 Carrion stacks).',
        curseDesc: 'Rotten Palate: Normal Cooked Fish tastes like grave-rot and restores -45% less HP.',
        bonuses: { hastePct: 10, execPct: 12, carnivoreKillHealRatio: 0.14, foodHealMult: 0.55, onHitCond: 'carrion_feast', onHitStacks: 2 } }, {
        id: 'living_shrapnel', name: 'The Black-Ichor Symbiote', title: 'Living-Stone Host', icon: '🖤', riteName: 'Rite of the Weeping Slag',
        riteReqDesc: 'Infuse any Equipped Stone to Level +15 or higher', vectorRooms: [1, 10, 40, 47, 63, 72, 80, 99], vectorLabel: 'Tallow-Slimes, Nexus-Sires & Shifting Phantoms (Rms 1, 10, 40, 47, 63, 72, 80)',
        lore: 'Sentient, tar-black Great RuneStone particles bond to your skin, extruding shapeshifting tendrils and adaptive carapace armor while feeding on your adrenaline.',
        blessingDesc: '+14% Sub-Tick Flurry, +15% Thorns Retaliation, +10% Armor Rating & extrudes +2 stacks of your Primary Condition on hit.',
        curseDesc: 'Parasitic Metabolism: Drains 0.8% current HP/swing while above 70% HP to feed the living stone.',
        bonuses: { flurryPct: 14, thornsPct: 15, fortPct: 6, symbioteSelfPing: true, clonePrimaryStacks: 2 } }, {
        id: 'jekyll_split', name: 'The Dual-Psyche Serum', title: 'Alchemical Split-Self', icon: '🎭', riteName: 'Rite of the Fractured Retort',
        riteReqDesc: 'Reach Herblore Lvl 20+ OR brew any Elixir', vectorRooms: [15, 32, 56, 73, 76, 85], vectorLabel: 'Vial-Alchemists, Embalmers & Caustic-Vat Mutants (Rms 15, 32, 56, 73, 76, 85)',
        lore: 'A volatile Jorathian serum splits your psyche between a cold daytime savant and an uninhibited nocturnal monster when wounded or hunting in High-Risk zones.',
        blessingDesc: 'Savant (>=60% HP): +14% Accuracy, +14% Condition Rate & +12% Artisan Dust. Monster (<60% HP or High-Risk): +20% Max Hit & +18% Crit Damage!',
        curseDesc: 'Uninhibited Monster: While in Monster state, Accuracy is -7% and Evasion is -5%.', bonuses: { splitPsyche: true, salvagePct: 12 } }, {
        id: 'lich_phylactery', name: 'The Ossuary Lichdom', title: 'Undying Arch-Lich', icon: '💀', riteName: 'Rite of the Unsealed Phylactery',
        riteReqDesc: 'Reach Prayer Lvl 25+ OR clear Room 28+ (Ossuary)', vectorRooms: [28, 29, 30, 31, 33, 35, 36, 52, 90, 98],
        vectorLabel: 'Linen Liches, Floating Phylacteries & Arch-Necromancers (Rms 28–36, 52, 90, 98)',
        lore: 'Necromantic soul-rot strips warm flesh from your ribs, tethering your deathless mind to a hidden Soul-Vessel overflowing with grave-sorcery.',
        blessingDesc: '+15% Condition & Detonation Potency, -25% Prayer Drain, +2 Phylactery/Decay stacks on hit & 45s Phylactery Cheat-Death (restores 40% HP + 30 Prayer).',
        curseDesc: 'Withered Corpse-Frame: Base Maximum Hitpoints pool is reduced by -14%.',
        bonuses: { condPotencyPct: 15, detAmpPct: 15, prayerDrainMult: 0.75, maxHpMult: 0.86, lichCheatDeath: true, onHitCond: 'phylactery', onHitStacks: 2 } }, {
        id: 'oathbreaker_dk', name: "The Oathbreaker's Brand", title: 'Rime-Bound Death Knight', icon: '🥶', riteName: 'Rite of the Sundered Vow',
        riteReqDesc: 'Reach Defense Lvl 30+ OR clear Floor 7 (Oath-Broken Brothers)', vectorRooms: [4, 7, 31, 48, 49, 52, 71, 79],
        vectorLabel: 'Oath-Broken Brothers, Barrow-Lords & Rime-Draugr (Rms 4, 7, 31, 48–52, 71, 79)',
        lore: 'Breaking a sacred vow over a cursed Frosthold runeblade binds your soul to dark permafrost—granting crushing plate-strength while forcing you to deal pain to halt your own rot.',
        blessingDesc: '+10% Personal Fortification, +14% Defense Penetration, +12% Min Hit Floor & Crits/25-Bursts refund rot into +8% Crimson Ward.',
        curseDesc: 'Torment of the Forsworn: Drains 1.0% current HP per swing unless quenched by landing Critical Hits or Bursts.',
        bonuses: { fortPct: 10, defPenPct: 14, minFloorPct: 12, oathbreakerRot: true, onHitCond: 'grave_chill', onHitStacks: 2 } }, {
        id: 'eldritch_vessel', name: 'The Outer-Rift Stigma', title: 'Black-Eyed Void Vessel', icon: '👁️‍🗨️', riteName: 'Rite of the Lidless Star',
        riteReqDesc: 'Complete & Bind any Abyssal Covenant in the Guilds/Quests tab', vectorRooms: [50, 63, 69, 72, 82, 84, 86, 87, 89, 90],
        vectorLabel: 'Thousand-Eyed Beholders, Astel-Spawn & Firmament Callers (Rms 50, 63, 69, 82–90)',
        lore: 'Surviving a brush with an Outer Will blackens your eyes and wraps living shadows around your shoulders, trading slivers of sanity for reality-tearing blasts.',
        blessingDesc: '+16% Special Energy Regen, +14% Execute Potency & every 5th swing fires an Eldritch Rift-Beam (+35% Unmitigated Dmg & 1.5s Omni-Breach).',
        curseDesc: 'Alien Overwrite: Crowd-Control Tenacity is -10% and every 5th swing siphons 3 Prayer Points.',
        bonuses: { specRegenPct: 16, execPct: 14, eldritchFifthBeam: true, tenacityPct: -10, onHitCond: 'rift', onHitStacks: 2 } }, {
        id: 'wyrm_hoarder', name: 'The Wyrm-Heart Scale-Rot', title: 'Dragon-Blood Hoarder', icon: '🐉', riteName: 'Rite of Dragon Communion',
        riteReqDesc: 'Hold 50,000+ Liquid Gold OR defeat Floor 37+ Drake Boss', vectorRooms: [37, 38, 39, 53, 54, 56, 71, 91, 92, 97],
        vectorLabel: 'Black Wyrms, Magma-Drakes & Ancient Dragonlords (Rms 37–39, 53–56, 71, 91–97)',
        lore: 'Feasting on wyrm-hearts hardens your skin into slag-scales and kindles furnace-fire in your chest, while warping your mind with paranoid draconic gold-lust.',
        blessingDesc: '+8% Fortification, up to +16% Hoard-Scaled Max Hit (scales with Liquid Gold up to 500k GP) & every 4th swing exhales Wyrm-Fire (+4 Burn & +3 Dragonforge).',
        curseDesc: 'Paranoid Hoard-Sickness: Stone Infusion Gold Cost is +8% higher (reluctance to spend your hoard).',
        bonuses: { fortPct: 8, hoardGoldScale: true, wyrmFourthBreath: true, infuseGoldMult: 1.08, onHitCond: 'dragonforge', onHitStacks: 2 } }, {
        id: 'ring_wraith', name: 'The Shadow-Crown Wraith', title: 'Fading Ring-Specter', icon: '👑', riteName: 'Rite of the Unseen Band',
        riteReqDesc: 'Reach Thieving or Agility Lvl 35+', vectorRooms: [24, 25, 29, 35, 72, 83, 88, 89, 95], vectorLabel: 'Tallow-Shades, Soul-Specters & Black-Knife Assassins (Rms 24–29, 35, 72, 83, 89, 95)',
        lore: 'Sliding a soul-forged ring onto your finger fades your mortal silhouette into the unseen wraith-world—terrifying living prey as your physical body thins to cold mist.',
        blessingDesc: '+14% Evasion, +12% Crit Chance, +15% Thieving Double-Plunder & Terrifying Glare (-8% Enemy Outgoing Damage).',
        curseDesc: 'Fading Flesh: Maximum Hitpoints pool is -8% as your physical form slips into shadow.',
        bonuses: { evasionPct: 14, critChancePct: 12, plunderPct: 15, enemyAtkCutPct: 8, maxHpMult: 0.92, onHitCond: 'umbral', onHitStacks: 2 } }, {
        id: 'abyss_hunter', name: 'The Demon-Heart Infusion', title: 'Fel-Winged Fiend-Hunter', icon: '😈', riteName: 'Rite of the Devoured Fiend',
        riteReqDesc: 'Slay 8+ Superior Monsters across any rooms', vectorRooms: [34, 55, 57, 60, 62, 64, 77, 98], vectorLabel: 'Brimstone Horn-Demons, Ignis-Fiends & Awakened Daimons (Rms 34, 55–64, 77, 98)',
        lore: 'Consuming the heart of an abyssal fiend to hunt its brethren sprouts charred wings and spectral sight, forcing a ceaseless battle against the demon whispering in your skull.',
        blessingDesc: '+15% Damage vs Superiors & Bosses, +16% Crit Damage, ignores 50% Evasive dodge & Special Attacks unleash a +35% Fel-Nova.',
        curseDesc: 'Voice of the Fiend: Personal Fortification is -6% due to reckless demonic aggression.',
        bonuses: { bossSupDmgMult: 1.15, critDmgPct: 16, pierceHalfDodge: true, felSpecNova: true, fortPct: -6, onHitCond: 'blightfire', onHitStacks: 2 } }, {
        id: 'mutagen_stalker', name: 'The Trial of Bitter-Herbs', title: 'Pale-Eyed Mutagen Stalker', icon: '🧪', riteName: 'Rite of the Bitter Grasses',
        riteReqDesc: 'Reach Herblore Lvl 25+ & equip 3+ Potions on your Druid Belt', vectorRooms: [5, 14, 19, 32, 33, 40, 46, 54, 68, 76],
        vectorLabel: 'Chimeras, Cockatrices, Manticores & Hydras (Rms 5, 14, 32–33, 40, 46, 54, 68, 76)',
        lore: 'Surviving lethal mutagenic decoctions bleaches your eyes cat-amber, granting superhuman blade-reflexes, combat rune-signs, and extreme potion synergy.',
        blessingDesc: 'Multiplies Druid Belt Overload Potency by 1.5x (+18% Stats!), +8% Attack Haste, +10% Crit Chance & casts a Mutant Sign every 4th swing.',
        curseDesc: 'Accelerated Toxicity: Timed Druid Belt Elixirs tick down 20% faster.',
        bonuses: { beltOverloadBoost: true, hastePct: 8, critChancePct: 10, witcherFourthSign: true, beltDecayMult: 1.20, onHitCond: 'alch_vapor', onHitStacks: 2 } }, {
        id: 'scarlet_valkyrie', name: 'The Crimson Rot-Bloom', title: 'Unalloyed Rot-Valkyrie', icon: '🌺', riteName: 'Rite of the Unalloyed Needle',
        riteReqDesc: 'Inflict 25+ Venom, Miasma, or Decay stacks on an enemy', vectorRooms: [2, 11, 18, 39, 41, 42, 45, 91, 95, 96],
        vectorLabel: 'Spore-Matrons, Rot-Boughs & Halig-Rot Valkyries (Rms 2, 11, 39–45, 91, 95–96)',
        lore: 'A divine scarlet spore-canker roots in your lungs; gilded prosthetic blades replace lost limbs while every strike blooms with contagious miasma and rally-healing.',
        blessingDesc: '+18% Condition Tick Potency, +12% Flurry & Prosthetic Rally (striking foes heals +2.5% Life Steal & blooms +3 Miasma stacks).', curseDesc: 'Scarlet Canker: Maximum Hitpoints ceiling is -8%.',
        bonuses: { condPotencyPct: 18, flurryPct: 12, lifestealPct: 2.5, maxHpMult: 0.92, onHitCond: 'aeonia', onHitStacks: 3 } }, {
        id: 'frenzied_vessel', name: 'The Yellow-Ember Brand', title: 'Chaos-Flame Vessel', icon: '🔥', riteName: 'Rite of the Three Blistered Fingers',
        riteReqDesc: 'Trigger 5+ Condition 25-Stack Bursts in combat', vectorRooms: [3, 59, 63, 85, 92], vectorLabel: 'Mad Watchmen, Yellow-Ember Zealots & Madness Shriekers (Rms 3, 59, 63, 85, 92)',
        lore: 'Three searing finger-scars melt your irises into yellow chaos-flame, surging your maximum damage ceiling skyward at the price of self-scorching madness.',
        blessingDesc: '+16% Max Hit Roll Ceiling (106% -> 122%+), +16% Detonation Amplifier & +3 Frenzy/Volatility stacks on hit.',
        curseDesc: 'Searing Sockets: Every 25-stack Burst singes you for 3% current HP (soaked by Crimson Ward).',
        bonuses: { ceilingBonusPct: 16, detAmpPct: 16, frenzyBurstSelfSinge: true, onHitCond: 'frenzy', onHitStacks: 3 } }, {
        id: 'grafted_scion', name: 'The Golden-Wire Grafting', title: 'Multi-Limbed Grafted Scion', icon: '🦾', riteName: 'Rite of the Golden Suture',
        riteReqDesc: 'Promote any Equipped Stone to Tier 3 or higher', vectorRooms: [26, 32, 42, 46, 75, 93], vectorLabel: 'Stitched Hulks, Grafted Warlords & Multi-Armed Scions (Rms 26, 32, 42, 46, 75, 93)',
        lore: 'Suturing extra champion arms onto your shoulders with gold surgical wire lets you rain down multi-limbed flurries and bear heavier stone-plate.',
        blessingDesc: '+22% Sub-Tick Flurry Overflow, +9% Base Max Hit & +8% Armor/Off-Hand Step Scaling.', curseDesc: 'Cumbersome Grafts: Evasion Rating is -10%.',
        bonuses: { flurryPct: 22, maxHitPct: 9, gearStepMult: 1.08, evasionPct: -10, onHitCond: 'sever', onHitStacks: 2 } }, {
        id: 'hollow_arisen', name: 'The Heartless Sternum', title: 'Unbound Arisen Vessel', icon: '🫀', riteName: 'Rite of the Stolen Heart',
        riteReqDesc: 'Unlock 5+ Boss Floors OR complete 1 Sovereign/Regular Rebirth', vectorRooms: [37, 50, 67, 74, 91, 97, 98, 99],
        vectorLabel: 'Great Red Wyrms, Dark-Dragons & Threshold Wardens (Rms 37, 50, 67, 74, 91, 97–99)',
        lore: 'A great wyrm plucked your mortal heart from your chest and left a glowing scar; unburdened by a pulse, you command companions and pierce apex dragon-scales.',
        blessingDesc: '+20% Companion Pet Synergy, +12% Min Hit Floor, +10% Defense Penetration & +10% Gathering/Artisan Speed.',
        curseDesc: 'Pulse-Less Vein: Direct Food healing is -15% (favors Crimson Ward & Pet Symbiosis).',
        bonuses: { petSynergyPct: 20, minFloorPct: 12, defPenPct: 10, hstBonusPct: 10, foodHealMult: 0.85, onHitCond: 'grapple', onHitStacks: 2 } } ]; window.APEX_DUAL_MUTATIONS = [
      { pair: ['crimson_thirst', 'lunar_lycan'], name: 'Dusk-Fang Hybrid Sovereign', bonusDesc: '+10% Max Hit, +3% Life Steal & Full-Moon ignores Fortification penalty!' },
      { pair: ['lich_phylactery', 'oathbreaker_dk'], name: 'Dreadnought Lich-Monarch', bonusDesc: '+12% Defense Pen, +10% Ward Cap & Oathbreaker rot feeds Soul-Vessel!' },
      { pair: ['mutagen_stalker', 'living_shrapnel'], name: 'Black-Vial Symbiont', bonusDesc: '+15% Condition Potency, +12% Crit Dmg & 0% Belt Toxicity penalty!' },
      { pair: ['wyrm_hoarder', 'abyss_hunter'], name: 'Ruin-Scale Archfiend', bonusDesc: '+14% Boss/Superior Damage & Wyrm-Fire triggers Fel-Wing sparks!' },
      { pair: ['wendigo_ghoul', 'scarlet_valkyrie'], name: 'Carrion Rot-Valkyrie', bonusDesc: '+16% DoT Potency & Carnivore Feast restores +10% Crimson Ward!' },
      { pair: ['hollow_arisen', 'grafted_scion'], name: 'Hundred-Handed Arisen', bonusDesc: '+20% Flurry, +15% Pet Synergy & negates Grafted Evasion penalty!' },
      { pair: ['eldritch_vessel', 'frenzied_vessel'], name: 'Outer-Chaos Prophet', bonusDesc: '+18% Detonation Amp & Eldritch Beams apply +5 Frenzy/Rift stacks!' },
      { pair: ['ring_wraith', 'crimson_thirst'], name: 'Nosferatu Shadow-King', bonusDesc: '+12% Evasion, +15% Plunder & cancels Ring-Wraith Max HP penalty!' },
      { pair: ['jekyll_split', 'mutagen_stalker'], name: 'Master Alchemist Hyde', bonusDesc: '+15% All-State Max Hit & +15% Crafting/Herblore Output!' },
      { pair: ['wyrm_hoarder', 'hollow_arisen'], name: 'Dragon-Heart Reclaimer', bonusDesc: '+12% All-Style Damage & cancels Hoard Infusion Gold surcharge!' },
      { pair: ['lunar_lycan', 'wendigo_ghoul'], name: 'Apex Skinwalker', bonusDesc: '+14% Attack Haste & Carnivore Feast triggers every 5th Boss swing!' },
      { pair: ['lich_phylactery', 'eldritch_vessel'], name: 'Astral Lich-Sovereign', bonusDesc: '+15% Spec Regen & Eldritch Beam restores +6 Prayer instead of draining!' } ];
    window.ensureMutationState = function () { if (typeof state === 'undefined') return null; if (!state.mutationState) { state.mutationState = { completedRites: {},
          unlockedStrains: {}, activeStrains: [null, null], huntEnabled: true, strainKills: {}, riteMilestonesMet: {} }; }
      if (!Array.isArray(state.mutationState.activeStrains)) state.mutationState.activeStrains = [null, null]; return state.mutationState; };
    window.evaluateActiveMutations = function () { const ms = window.ensureMutationState ? window.ensureMutationState() : null; const cat = window.CRUCIBLE_MUTATIONS_CATALOG || [];
      if (!ms) return { count: 0, strains: [], scale: 1.0, chimeraName: 'Pure Mortal Vessel', apexMatch: null };
      const ids = [...new Set((ms.activeStrains || []).filter(Boolean))].slice(0, 2); const strains = ids.map(id => cat.find(m => m.id === id)).filter(Boolean);
      if (strains.length === 0) { return { count: 0, strains: [], scale: 1.0, chimeraName: 'Pure Mortal Vessel', apexMatch: null }; } if (strains.length === 1) {
        return { count: 1, strains, scale: 1.0, chimeraName: `${strains[0].icon} ${strains[0].title}`, apexMatch: null }; } const [s1, s2] = strains;
      const apex = (window.APEX_DUAL_MUTATIONS || []).find(a => (a.pair[0] === s1.id && a.pair[1] === s2.id) || (a.pair[0] === s2.id && a.pair[1] === s1.id) ) || null;
      const cName = apex ? `${s1.icon}${s2.icon} ${apex.name}` : `${s1.icon}${s2.icon} ${s1.title.split(' ')[0]}-${s2.title.split(' ').pop()} Chimera`;
      return { count: 2, strains, scale: 0.85, chimeraName: cName, apexMatch: apex }; }; if (Array.isArray(window.ABERRANT_COMBOS_CATALOG)) {
      window.ABERRANT_COMBOS_CATALOG.forEach(ac => { if (ac && ac.desc) ac.desc = ac.desc.split('2-Pure + 2-Hybrid Mutation:').join('2-Pure + 2-Hybrid Rite:'); }); }
    if (Array.isArray(window.DEV_ROADMAP_TODOS)) { window.DEV_ROADMAP_TODOS.forEach(td => { if (td && td.title) td.title = td.title.split('Crucible Mutations').join('Rites');
        if (td && td.notes) td.notes = td.notes.split('Crucible Mutations').join('Rites'); }); } window._rsExpandedRacesAndMutationsApplied = true; } finally { window._rsExpandedRacesInProgress = false; }
}

// 32. CRUCIBLE MUTATION RITES, COMBAT HOOKS & STRAIN SPLICING CONTROLLER
function handleCrucibleMutationAction(action, mutId = '', slotIdx = 0) {
  if (typeof applyExpandedRacesAndMutationsCatalog === 'function') {
    applyExpandedRacesAndMutationsCatalog();
  }
  const ms = typeof window.ensureMutationState === 'function' ? window.ensureMutationState() : null;
  if (!ms) return false;
  if (!ms.riteMilestonesMet) ms.riteMilestonesMet = {};
  window.checkMutationRiteEligibility = checkMutationRiteEligibility;

  if (!window._rsMutationCombatHooksBound && typeof window.processExpandedConditionsTickAndReactions === 'function') {
    window._rsMutationCombatHooksBound = true;
    const origProc = window.processExpandedConditionsTickAndReactions;
    const wrappedProc = function (phase, stepCtx) {
      const baseRes = origProc.apply(this, arguments) || {};
      const mState = window.ensureMutationState();
      const cmb = state.combat;
      if (!cmb || !mState) return baseRes;

      if (phase === 'TIMERS') {
        ['crimson_thirst', 'wendigo_ghoul', 'scarlet_valkyrie', 'frenzied_vessel'].forEach(k => checkMutationRiteEligibility(k));
        if ((cmb.lichCheatDeathCdSec || 0) > 0) {
          cmb.lichCheatDeathCdSec = Math.max(0, +(cmb.lichCheatDeathCdSec - ((stepCtx && stepCtx.tickDeltaSec) || 0.65)).toFixed(2));
        }
        return baseRes;
      }

      const tel = (stepCtx && stepCtx.tel) || {};
      const pPos = (stepCtx && stepCtx.pPos) || { x: 200, y: 140 };
      const pcStats = (tel.partyCombo && tel.partyCombo.stats) ? tel.partyCombo.stats : {};
      if (phase === 'DEFENSE' && stepCtx && !stepCtx.enemyMissed && ((pcStats.enemyAtkCutPct || 0) > 0 || (pcStats.enemyAccCutPct || 0) > 0)) {
        let incP = typeof baseRes.incoming === 'number' ? baseRes.incoming : (stepCtx.incoming || 1);
        if ((pcStats.enemyAtkCutPct || 0) > 0) {
          incP = Math.max(1, Math.round(incP * (1 - pcStats.enemyAtkCutPct / 100)));
        }
        if ((pcStats.enemyAccCutPct || 0) > 0 && Math.random() * 100 < pcStats.enemyAccCutPct) {
          if (cmb.hp < cmb.maxHp) cmb.hp = Math.min(cmb.maxHp, cmb.hp + 1);
          else {
            const wCapDef = Math.round((cmb.maxHp || 100) * (tel.crimsonWardCapRatio || 0.25));
            cmb.bloodWard = Math.min(wCapDef, (cmb.bloodWard || 0) + 1);
          }
          incP = 1;
          spawnSplat(pPos.x, pPos.y - 34, '🧪 MISFIRE', '#a3e635', false, 'miss');
        }
        baseRes.incoming = incP;
      }

      const rmTel = tel.raceMutTel || (typeof computeRacesAndMutationsTelemetry === 'function' ? computeRacesAndMutationsTelemetry() : null);
      if (!rmTel || !rmTel.mutEval || rmTel.mutEval.count === 0) return baseRes;

      const sc = rmTel.mutEval.scale || 1.0;
      const apexName = rmTel.mutEval.apexMatch?.name || '';
      const hasStrain = (id) => rmTel.mutEval.strains.some(x => x.id === id);
      const st = cmb.enemyStatuses || {};
      const safeMaxHp = Math.max(1, Number(cmb.maxHp) || 100);
      const safeMaxPray = Math.max(1, Number(cmb.maxPrayer) || 100);
      const maxWardCap = Math.round(safeMaxHp * (tel.crimsonWardCapRatio || 0.25));
      const targetPos = (stepCtx && stepCtx.targetPos) || { x: 320, y: 140 };

      if (phase === 'PRE_HIT') {
        if (rmTel.pierceHalfDodge) baseRes.extraDodgeReduction = (baseRes.extraDodgeReduction || 0) + 13;
        const isBossOrSup = cmb.isSuperior || ['boss', 'dungeon_contract', 'akaros_vault'].includes(state.stage.mode);
        if (isBossOrSup && (rmTel.bossSupDmgMult || 1) > 1) {
          baseRes.swingDirectMult = (baseRes.swingDirectMult || 1.0) * rmTel.bossSupDmgMult;
        }
        const sw = cmb.swingCounter || 1;
        if (hasStrain('wyrm_hoarder') && sw % 4 === 0) {
          const wfDmg = Math.max(1, Math.round((tel.maxHit || 10) * 0.28 * sc * (apexName === 'Ruin-Scale Archfiend' ? 1.25 : 1.0)));
          baseRes.extraConstructDmg = (baseRes.extraConstructDmg || 0) + wfDmg;
          st.burn = Math.min(200, (st.burn || 0) + 4); st.dragonforge = Math.min(200, (st.dragonforge || 0) + 3);
          if (apexName === 'Ruin-Scale Archfiend') st.blightfire = (st.blightfire || 0) + 3;
          spawnSplat(targetPos.x + 16, targetPos.y - 40, `🐉 WYRM -${wfDmg}`, '#f97316', false, 'crit');
        }
        if (hasStrain('eldritch_vessel') && sw % 5 === 0) {
          const ebDmg = Math.max(1, Math.round((tel.maxHit || 10) * 0.35 * sc));
          baseRes.extraConstructDmg = (baseRes.extraConstructDmg || 0) + ebDmg;
          cmb.discordOmniWeakSec = Math.max(cmb.discordOmniWeakSec || 0, 1.5);
          if (apexName === 'Astral Lich-Sovereign') cmb.prayer = Math.min(safeMaxPray, +((Number(cmb.prayer) || 0) + 6).toFixed(1));
          else cmb.prayer = Math.max(0, +((Number(cmb.prayer) || 0) - 3).toFixed(1));
          if (apexName === 'Outer-Chaos Prophet') { st.frenzy = (st.frenzy || 0) + 5; st.rift = (st.rift || 0) + 5; }
          spawnSplat(targetPos.x - 16, targetPos.y - 44, `👁️ RIFT -${ebDmg}`, '#c084fc', true, 'crit');
        }
        if (hasStrain('mutagen_stalker') && sw % 4 === 0) {
          const sgDmg = Math.max(1, Math.round((tel.maxHit || 10) * 0.25 * sc));
          baseRes.extraConstructDmg = (baseRes.extraConstructDmg || 0) + sgDmg;
          cmb.bloodWard = Math.min(maxWardCap, (Number(cmb.bloodWard) || 0) + Math.max(1, Math.round(safeMaxHp * 0.05 * sc)));
          st.burn = (st.burn || 0) + 3; st.torpor = (st.torpor || 0) + 3;
        }
        const feastMod = apexName === 'Apex Skinwalker' ? 5 : 8;
        if (hasStrain('wendigo_ghoul') && isBossOrSup && sw % feastMod === 0) {
          const curHp = Number.isFinite(Number(cmb.hp)) ? Number(cmb.hp) : safeMaxHp;
          const fHeal = Math.max(1, Math.round(safeMaxHp * 0.14 * sc));
          cmb.hp = Math.min(safeMaxHp, curHp + fHeal);
          if (apexName === 'Carrion Rot-Valkyrie') cmb.bloodWard = Math.min(maxWardCap, (Number(cmb.bloodWard) || 0) + Math.round(safeMaxHp * 0.10));
          st.carrion_feast = (st.carrion_feast || 0) + 2;
          spawnSplat(pPos.x, pPos.y - 38, `🦴 FEAST +${fHeal}`, '#4ade80', false, 'heal');
        }
      } else if (phase === 'POST_HIT_AND_PET') {
        (rmTel.onHitConds || []).forEach(oh => { st[oh.cond] = (st[oh.cond] || 0) + oh.stacks; });
        if (hasStrain('living_shrapnel')) {
          const pCond = tel.doctrineEval?.primaryCond || 'bleed';
          const curHp = Number.isFinite(Number(cmb.hp)) ? Number(cmb.hp) : safeMaxHp;
          st[pCond] = (st[pCond] || 0) + Math.max(1, Math.round(2 * sc));
          if (curHp > safeMaxHp * 0.70) {
            const drain = Math.max(1, Math.round(curHp * 0.008 * sc));
            cmb.hp = Math.max(1, curHp - drain);
            cmb.recentSoakedDmg = (Number(cmb.recentSoakedDmg) || 0) + drain;
          }
        }
        if (rmTel.inFullMoon) {
          const mStk = Math.max(1, Math.round(3 * sc));
          st.bleed = (st.bleed || 0) + mStk; st.alpha_mark = (st.alpha_mark || 0) + mStk;
        }
        if (hasStrain('oathbreaker_dk')) {
          const curHp = Number.isFinite(Number(cmb.hp)) ? Number(cmb.hp) : safeMaxHp;
          if (stepCtx && stepCtx.isCrit) {
            cmb.bloodWard = Math.min(maxWardCap, (Number(cmb.bloodWard) || 0) + Math.max(1, Math.round(safeMaxHp * 0.08 * sc)));
            if (apexName === 'Dreadnought Lich-Monarch') cmb.phylacteryPool = Math.min(Math.round(safeMaxHp * 0.50), (Number(cmb.phylacteryPool) || 0) + Math.round(safeMaxHp * 0.05));
          } else {
            const rot = Math.max(1, Math.round(curHp * 0.01 * sc));
            cmb.hp = Math.max(1, curHp - rot);
            if (apexName === 'Dreadnought Lich-Monarch') cmb.phylacteryPool = Math.min(Math.round(safeMaxHp * 0.50), (Number(cmb.phylacteryPool) || 0) + rot);
          }
        }
      } else if (phase === 'BURST_25') {
        if (hasStrain('oathbreaker_dk')) {
          cmb.bloodWard = Math.min(maxWardCap, (Number(cmb.bloodWard) || 0) + Math.max(1, Math.round(safeMaxHp * 0.08 * sc)));
        }
        if (hasStrain('frenzied_vessel')) {
          const curHp = Number.isFinite(Number(cmb.hp)) ? Number(cmb.hp) : safeMaxHp;
          const curWard = Math.max(0, Number(cmb.bloodWard) || 0);
          const singe = Math.max(1, Math.round(curHp * 0.03 * sc));
          if (curWard >= singe) {
            cmb.bloodWard = curWard - singe;
          } else {
            const remSinge = singe - curWard;
            cmb.bloodWard = 0;
            cmb.hp = Math.max(1, curHp - remSinge);
          }
        }
      } else if (phase === 'DEFENSE' && stepCtx && !stepCtx.enemyMissed) {
        let inc = typeof baseRes.incoming === 'number' ? baseRes.incoming : (stepCtx.incoming || 1);
        if ((rmTel.enemyAtkCutRatio || 0) > 0) inc = Math.max(1, Math.round(inc * (1 - rmTel.enemyAtkCutRatio)));
        if (state.stage.mode === 'monster' && (rmTel.enemyAccCutRatio || 0) > 0 && Math.random() < rmTel.enemyAccCutRatio) {
          const curHpDef = Number.isFinite(Number(cmb.hp)) ? Number(cmb.hp) : safeMaxHp;
          cmb.hp = Math.min(safeMaxHp, curHpDef + 1);
          inc = 1;
          spawnSplat(pPos.x, pPos.y - 28, '🧛 GAZE', '#fda4af', false, 'miss');
        }
        if (hasStrain('lich_phylactery') && ((Number(cmb.hp) || 0) + (Number(cmb.bloodWard) || 0) - inc) <= 0 && (cmb.lichCheatDeathCdSec || 0) <= 0) {
          cmb.lichCheatDeathCdSec = 45;
          cmb.hp = Math.max(2, Math.round(safeMaxHp * 0.40 * sc));
          cmb.prayer = Math.min(safeMaxPray, +((Number(cmb.prayer) || 0) + 30).toFixed(1));
          cmb.enemyHp = Math.max(0, (Number(cmb.enemyHp) || 0) - Math.round((tel.maxHit || 20) * 2.2 * sc));
          inc = 1;
          spawnSplat(pPos.x, pPos.y - 48, '💀 LICH UNDYING!', '#c084fc', true, 'crit');
          showToast('💀 Ossuary Phylactery Unsealed! Defied death (40% HP + 30 Prayer • 45s CD)!', 'border-purple-400');
        }
        baseRes.incoming = inc;
      }
      return baseRes;
    };
    window.processExpandedConditionsTickAndReactions = wrappedProc;

    const origAwardXp = window.awardCombatDamageXp;
    if (typeof origAwardXp === 'function') {
      const wrappedAwardXp = function (dmg) {
        const r = origAwardXp.apply(this, arguments);
        if (state.combat) state.combat._hpBeforeAutoEat = state.combat.hp;
        return r;
      };
      window.awardCombatDamageXp = wrappedAwardXp;
    }

    const origUpdateHud = window.updateHud;
    if (typeof origUpdateHud === 'function') {
      const wrappedUpdateHud = function () {
        if (state.combat && typeof state.combat._hpBeforeAutoEat === 'number') {
          const prevHp = state.combat._hpBeforeAutoEat;
          state.combat._hpBeforeAutoEat = null;
          if (state.combat.hp > prevHp && typeof computeRacesAndMutationsTelemetry === 'function') {
            const fMult = computeRacesAndMutationsTelemetry().foodHealMult || 1.0;
            if (fMult !== 1.0) {
              const adj = Math.max(1, Math.round((state.combat.hp - prevHp) * fMult));
              state.combat.hp = Math.min(state.combat.maxHp, prevHp + adj);
            }
          }
        }
        const hudRes = origUpdateHud.apply(this, arguments);
        if (!window._rsRitesTipScrubbed && typeof document !== 'undefined') {
          const pcBtn = document.querySelector('[onclick*="openPlayerCardModal"]');
          const qBtn = document.querySelector('[data-tab="quests"]');
          if (pcBtn) {
            const curDesc = pcBtn.getAttribute('data-tip-desc') || '';
            if (curDesc.includes('Crucible Mutations')) pcBtn.setAttribute('data-tip-desc', curDesc.split('Crucible Mutations').join('Rites'));
          }
          if (qBtn) {
            const qDesc = qBtn.getAttribute('data-tip-desc') || '';
            if (qDesc.includes('Mutation')) qBtn.setAttribute('data-tip-desc', qDesc.split('Crucible Mutation Rites').join('Rites').split('Crucible Mutations').join('Rites'));
          }
          if (pcBtn || qBtn) window._rsRitesTipScrubbed = true;
        }
        return hudRes;
      };
      window.updateHud = wrappedUpdateHud;
    }

    const origKill = window.handleMonsterKill;
    if (typeof origKill === 'function') {
      const wrappedKill = function (killTel) {
        const isContract = state.stage.mode === 'dungeon_contract';
        const isBossMode = state.stage.mode === 'boss';
        const roomNum = Math.max(1, Math.min(99, isContract ? (state.stage.contractFloor || 1) : isBossMode ? (state.selectedBossFloor || 1) : (state.stage.tier || 1)));
        const isSup = !!state.combat?.isSuperior;
        const wInfo = isContract ? getContractTotalWavesForFloor(roomNum) : null;
        const isBossKill = isBossMode || (isContract && (state.stage.contractWave || 1) >= (wInfo ? wInfo.bossWave : 999));
        const res = origKill.apply(this, arguments);
        const curMs = window.ensureMutationState();
        const rmNow = typeof computeRacesAndMutationsTelemetry === 'function' ? computeRacesAndMutationsTelemetry() : null;

        if (state.combat && rmNow && Array.isArray(rmNow.mutEval?.strains) && rmNow.mutEval.strains.some(s => s.id === 'wendigo_ghoul') && state.stage.mode !== 'akaros_vault') {
          const sc = rmNow.mutEval.scale || 1.0;
          const kMaxHp = Math.max(1, Number(state.combat.maxHp) || 100);
          const kCurHp = Number.isFinite(Number(state.combat.hp)) ? Number(state.combat.hp) : kMaxHp;
          const fHeal = Math.max(1, Math.round(kMaxHp * 0.14 * sc));
          state.combat.hp = Math.min(kMaxHp, kCurHp + fHeal);
          if (rmNow.mutEval.apexMatch?.name === 'Carrion Rot-Valkyrie') {
            state.combat.bloodWard = Math.min(Math.round(kMaxHp * 0.35), (Number(state.combat.bloodWard) || 0) + Math.round(kMaxHp * 0.10));
          }
        }

        if (['monster', 'boss', 'dungeon_contract'].includes(state.stage?.mode) && curMs && curMs.huntEnabled !== false) {
          const slayerT3Active = Boolean(state.guildJoined?.slayers && (state.guildQuestProgress?.slayers || 0) >= 3);
          const slayerT3Mult = slayerT3Active ? 1.10 : 1.0;
          (window.CRUCIBLE_MUTATIONS_CATALOG || []).forEach(m => {
            if (!curMs.completedRites[m.id] || curMs.unlockedStrains[m.id]) return;
            if (!Array.isArray(m.vectorRooms) || !m.vectorRooms.includes(roomNum)) return;
            curMs.strainKills[m.id] = (curMs.strainKills[m.id] || 0) + (slayerT3Active && Math.random() < 0.10 ? 2 : 1);
            const baseChance = (isBossKill ? (1 / 8) : isSup ? (1 / 16) : (1 / 55)) * slayerT3Mult;
            if (curMs.strainKills[m.id] >= 120 || Math.random() < baseChance) {
              curMs.unlockedStrains[m.id] = true;
              if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
              showToast(`🧬 RITE CONTAGION CONTRACTED: ${m.icon} ${m.name} (${m.title})! Splice in Quests -> Rites (Combine up to 2).`, 'border-[#ffff00]');
              addLog(`[Crucible Rite • Rm ${roomNum}] Unlocked ${m.name} (${m.title})! Ready to splice in Quests -> Rites.`, 'log');
            }
          });
        }
        return res;
      };
      window.handleMonsterKill = wrappedKill;
    }
  }

  if (action === 'INIT_HOOKS') return true;
  const mutObj = (window.CRUCIBLE_MUTATIONS_CATALOG || []).find(m => m.id === mutId);
  if (action === 'TOGGLE_HUNT') {
    ms.huntEnabled = ms.huntEnabled === false;
    if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
    showToast(`🧬 Monster Contagion Hunting: ${ms.huntEnabled ? 'ACTIVE (Vector Monsters roll Strain drops!)' : 'PAUSED'}`, 'border-emerald-500');
    renderActiveTab();
    return true;
  }
  if (action === 'PURGE') {
    const sIdx = slotIdx === 1 ? 1 : 0;
    if (!Array.isArray(ms.activeStrains)) ms.activeStrains = [null, null];
    ms.activeStrains[sIdx] = null;
    if (typeof computeTelemetry === 'function') computeTelemetry();
    showToast(`🧼 Purged Rite Slot #${sIdx + 1}!`, 'border-amber-400');
    saveGameStateToStorage(true);
    updateHud();
    renderActiveTab();
    return true;
  }
  if (action === 'SANDBOX_UNLOCK_ALL') {
    (window.CRUCIBLE_MUTATIONS_CATALOG || []).forEach(m => {
      ms.completedRites[m.id] = true;
      ms.unlockedStrains[m.id] = true;
    });
    showToast('🧬 Sandbox: Unlocked all 16 Rites & Strains (Zero Auto-Equip)! Open Quests -> Rites to splice.', 'border-[#ffff00]');
    saveGameStateToStorage(true);
    renderActiveTab();
    return true;
  }
  if (!mutObj) return false;

  if (action === 'COMPLETE_RITE') {
    if (!checkMutationRiteEligibility(mutObj.id)) {
      showToast(`🔒 Rite Requirement Not Met: ${mutObj.riteReqDesc}!`, 'border-red-500');
      return false;
    }
    ms.completedRites[mutObj.id] = true;
    showToast(`📜 Completed ${mutObj.riteName}! Slay Vector Monsters (${mutObj.vectorLabel}) to contract ${mutObj.name}!`, 'border-amber-400');
    addLog(`[Crucible Rite] Completed ${mutObj.riteName} — Vector Monsters in Rooms ${mutObj.vectorRooms.join(', ')} can now infect you with ${mutObj.name}!`, 'log');
    saveGameStateToStorage(true);
    renderActiveTab();
    return true;
  }

  if (action === 'HUNT_VECTOR') {
    const activeDuel = state.stage?.colosseumDuel?.active ? state.stage.colosseumDuel : (state.colosseumDuel?.active ? state.colosseumDuel : null);
    const arenaNoRetreat = state.stage?.mode === 'arena' && !!state.combat?.arenaRules?.noRetreat;
    if (activeDuel?.rules?.noRetreat || arenaNoRetreat) {
      showToast('🚫 Cannot travel to Vector Monsters while No Retreat Duel is active!', 'border-red-500');
      return false;
    }
    if (activeDuel) {
      if (state.stage?.colosseumDuel) state.stage.colosseumDuel.active = false;
      if (state.colosseumDuel) state.colosseumDuel.active = false;
    }
    if (state.combat) state.combat.arenaRules = null;
    const rooms = Array.isArray(mutObj.vectorRooms) && mutObj.vectorRooms.length ? mutObj.vectorRooms : [1];
    const isUnl = (r) => r <= 0 || typeof window.isCraterFloorUnlocked !== 'function' || window.isCraterFloorUnlocked(r);
    const targetRoom = rooms.find(isUnl);
    if (targetRoom === undefined) {
      showToast(`🔒 Unseal Floor ${rooms[0]} via Dungeon Contracts in Activities before hunting ${mutObj.icon} ${mutObj.name}!`, 'border-amber-400');
      return false;
    }
    if (window._rsAgiStepTimer) { clearTimeout(window._rsAgiStepTimer); window._rsAgiStepTimer = null; }
    state.agilityAutoRun = false;
    state.stage.onRooftop = false; state.stage.rooftopElevY = 0; state.stage._agiAnim = null; state.stage._agiAutoSynced = false; state.stage.agilityAutoRun = false; state.stage.rooftopAutoLap = false; state.stage.movePath = []; state.stage.pendingInteraction = null;
    if (state.stage.playerTile) state.stage.playerTile._walkPath = [];
    state.stage.activeAbyssalGateId = null;
    state.stage.mode = 'monster';
    state.stage.tier = targetRoom;
    state.autoActionMode = 2;
    setupStageEnemy();
    if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
    if (state.classicUiMode && typeof syncClassicUiLayout === 'function') syncClassicUiLayout('CLOSE_VIEWPORT');
    else if (state.classicUiMode && state.classicViewportTab) state.classicViewportTab = null;
    showToast(`🩸 Hunting Vector Monsters in Room ${targetRoom} (${MONSTER_ROOMS[targetRoom - 1]?.name || 'Crucible'}) for ${mutObj.icon} ${mutObj.name}!`, 'border-emerald-500');
    updateHud();
    renderActiveTab();
    return true;
  }

  if (action === 'SPLICE') {
    if (!ms.unlockedStrains[mutObj.id]) {
      showToast(`🔒 Complete ${mutObj.riteName} and slay Vector Monsters to contract ${mutObj.name} first!`, 'border-red-500');
      return false;
    }
    if (!Array.isArray(ms.activeStrains)) ms.activeStrains = [null, null];
    const targetSlot = slotIdx === 1 ? 1 : 0;
    const otherSlot = targetSlot === 0 ? 1 : 0;
    if (ms.activeStrains[otherSlot] === mutObj.id) ms.activeStrains[otherSlot] = null;
    ms.activeStrains[targetSlot] = mutObj.id;
    const ev = typeof window.evaluateActiveMutations === 'function' ? window.evaluateActiveMutations() : { chimeraName: mutObj.name };
    if (typeof computeTelemetry === 'function') computeTelemetry();
    showToast(`🧬 Spliced ${mutObj.icon} ${mutObj.name} into Slot #${targetSlot + 1} -> ${ev.chimeraName}!`, 'border-[#ffff00]');
    saveGameStateToStorage(true);
    updateHud();
    renderActiveTab();
    return true;
  }
  return false;
}

// 32. REGIONS I–XI WEIGHTED RELIC LOOT ENGINE & SOCKET 5–7 PARITY
function applyRelicParityAndRegionalLootCatalog() {
  if (window._rsRelicParityAndRegionalApplied || window._rsRelicParityInProgress) return;
  window._rsRelicParityInProgress = true;
  try {
    if (typeof applyOneTwentyEightConditionsLattice === 'function') {
      applyOneTwentyEightConditionsLattice();
    }
    if (typeof applyExpandedRacesAndMutationsCatalog === 'function') {
      applyExpandedRacesAndMutationsCatalog();
    }

    window.BOSS_HYBRID_COND_PAIRS = { ...DEFAULT_BOSS_HYBRID_COND_PAIRS };
    // Region I–XI Thematic 16-Group Relic Drop Weighting (Every Condition Group 0..15 appears in 2–3 Regions)
    window.REGION_RELIC_WEIGHTS = [
      { reg: 1, name: 'I. Rookhollow (Rms 1–9)', domRows: [0, 4, 9], bossDocs: ['BASTION', 'KINETIC', 'HEMORRHAGE'] },
      { reg: 2, name: 'II. Weepingfen (Rms 10–18)', domRows: [1, 8, 10], bossDocs: ['BLIGHT', 'PARASITIC', 'PRECISION_PACK'] },
      { reg: 3, name: 'III. Windscour (Rms 19–27)', domRows: [5, 8, 9], bossDocs: ['TEMPEST', 'PRECISION_PACK', 'KINETIC'] },
      { reg: 4, name: 'IV. Ossuary (Rms 28–36)', domRows: [7, 12, 15], bossDocs: ['RUIN_EXEC', 'PARASITIC', 'CURSE_FATE'] },
      { reg: 5, name: 'V. Gloomcanopy (Rms 37–45)', domRows: [1, 10, 13], bossDocs: ['BLIGHT', 'CURSE_FATE', 'PRECISION_PACK'] },
      { reg: 6, name: 'VI. Rimecrag (Rms 46–54)', domRows: [3, 6, 10], bossDocs: ['SHATTER', 'BASTION', 'KINETIC'] },
      { reg: 7, name: 'VII. Cindergorge (Rms 55–63)', domRows: [2, 4, 9], bossDocs: ['PYRE', 'MARTYR', 'SHATTER'] },
      { reg: 8, name: 'VIII. Brinechasm (Rms 64–72)', domRows: [5, 7, 12], bossDocs: ['TEMPEST', 'RUIN_EXEC', 'SHATTER'] },
      { reg: 9, name: 'IX. Bloodsanctum (Rms 73–81)', domRows: [0, 6, 15], bossDocs: ['HEMORRHAGE', 'PARASITIC', 'MARTYR'] },
      { reg: 10, name: 'X. Starfall (Rms 82–90)', domRows: [3, 11, 14], bossDocs: ['TEMPEST', 'CURSE_FATE', 'PYRE'] },
      { reg: 11, name: 'XI. Blightbastion & Gullet (Rms 91–99)', domRows: [2, 11, 13, 14], bossDocs: ['MARTYR', 'RUIN_EXEC', 'BASTION'], omniEndgame: true }
    ];

    window.getRegionRelicMeta = function (roomOrFloor = 1) {
      const rNum = Math.max(1, Math.min(99, roomOrFloor || 1));
      const regIdx = Math.min(10, Math.floor((rNum - 1) / 9));
      const cfg = window.REGION_RELIC_WEIGHTS[regIdx] || window.REGION_RELIC_WEIGHTS[0];
      const domains = window.CONDITION_GRID_DOMAINS || [];
      const domObjs = cfg.domRows.map(idx => domains[idx]).filter(Boolean);
      const domIds = domObjs.map(d => d.id);
      const badgeLabels = domObjs.map(d => `${d.icon || '💎'} ${String(d.name || d.id).replace(/^[IVX]+\.\s*/, '')}`);
      return { ...cfg, roomNum: rNum, domObjs, domIds, badgeLabels };
    };

    window.rollRegionalWeightedRelic = function (roomOrFloor = 1, poolKind = 'condition', activeDocs = []) {
      const meta = window.getRegionRelicMeta(roomOrFloor);
      const docs = Array.isArray(activeDocs) ? activeDocs : [];

      if (poolKind === 'boss') {
        const allBoss = RELIC_DATABASE.filter(r => r.tiered && r.socketGroup === 'boss');
        const regBoss = allBoss.filter(r => (r.doctrines || []).some(d => meta.bossDocs.includes(d)));
        const docBoss = docs.length > 0 ? allBoss.filter(r => (r.doctrines || []).some(d => docs.includes(d))) : [];
        const roll = Math.random();
        const chosenPool = (roll < 0.60 && regBoss.length > 0)
          ? regBoss
          : (roll < 0.85 && docBoss.length > 0)
          ? docBoss
          : allBoss;
        return chosenPool[Math.floor(Math.random() * chosenPool.length)] || allBoss[0];
      }

      if (poolKind === 'stat_def') {
        const statPool = RELIC_DATABASE.filter(r => r.tiered && (r.cat.includes('Single-Stat') || r.cat.includes('Defensive') || r.cat.includes('Artisan')));
        const docStat = docs.length > 0 ? statPool.filter(r => (r.doctrines || []).some(d => docs.includes(d))) : [];
        if (Math.random() < 0.35 && docStat.length > 0) {
          return docStat[Math.floor(Math.random() * docStat.length)];
        }
        return statPool[Math.floor(Math.random() * statPool.length)] || RELIC_DATABASE[0];
      }

      // Condition, Pet & Spawner Relics: 65% Region Featured Condition Groups, 20% Player Active Doctrine, 15% Full Pool (Omni on Fl. 96–99)
      const fullPool = RELIC_DATABASE.filter(r => r.tiered && (r.cat.includes('Condition') || r.socketGroup === 'pet' || r.cat.includes('Spawner')));
      const regPool = (meta.omniEndgame && meta.roomNum >= 96)
        ? fullPool
        : fullPool.filter(r => r.condGroup && meta.domIds.includes(r.condGroup));
      const docPool = docs.length > 0
        ? fullPool.filter(r => (r.doctrines || []).some(d => docs.includes(d)))
        : [];
      const rVal = Math.random();
      const pickFrom = (rVal < 0.65 && regPool.length > 0)
        ? regPool
        : (rVal < 0.85 && docPool.length > 0)
        ? docPool
        : fullPool;
      return pickFrom[Math.floor(Math.random() * pickFrom.length)] || fullPool[0] || RELIC_DATABASE[0];
    };

    window._rsRelicParityAndRegionalApplied = true;
  } finally {
    window._rsRelicParityInProgress = false;
  }
}

// 34. DETERMINISTIC MASTER CATALOG INITIALIZATION
// Ensures all 128 Condition Styles, 84 Signature Reactions, 28 Mortal Races,
// 16 Crucible Mutations, 204 Relic Stone Archetypes, 111 Special Attack Stones,
// and 10 Sovereign Vocations are populated immediately when data_catalogs.js loads,
// while leaving late-stage Wiki Codex & Engine V4 Boss Lore hooks open.
function initializeMasterDataCatalogs() {
  if (window._rsMasterDataCatalogsBootstrapped && window._rs99BossSpecsLoreLocked && window._rsThreeByThreeHerbloreApplied && window._rsPantheon16CovenantsApplied) return true;
  if (window._rsMasterDataCatalogsBootstrapping) return false;
  window._rsMasterDataCatalogsBootstrapping = true;
  try {
    applyPantheonAndSixteenCovenantsCatalog();
    applySixtyFourConditionsAndResonanceCatalogs();
    applyOneTwentyEightConditionsLattice();
    syncCreativeStylesDescriptionsCatalog();
    applyExpandedRacesAndMutationsCatalog();
    applyRelicParityAndRegionalLootCatalog();
    applyNinetyNineBossSpecsAndEquipGates();
    applySovereignVocationWeaponsCatalog();
    applyThreeByThreeHerbloreAndPotionsCatalog();
    if (typeof applyLongHaulTierInfusionPacing === 'function') applyLongHaulTierInfusionPacing();
    if (typeof SPECIAL_STONES !== 'undefined' && Array.isArray(SPECIAL_STONES)) {
      SPECIAL_STONES.forEach(sp => {
        if (sp && sp.comboSpec && sp.comboSpec.godId) sp.comboSpec.godId = normalizeGodId(sp.comboSpec.godId);
      });
    }
    scrubLegacyDeityNamesInCatalogs();
    window._rsMasterDataCatalogsBootstrapped = true;
    return true;
  } finally {
    window._rsMasterDataCatalogsBootstrapping = false;
  }
}

initializeMasterDataCatalogs();

function applyLongHaulTierInfusionPacing() {
  const tuned = [
    { tier: 1, maxLevel: 15, requiredIP: 2411, requiredGold: 2411, gatherAndBreakdownSec: 2.6, baseBreakdownDust: 12, dustRequirementMult: 1.15 },
    { tier: 2, maxLevel: 30, requiredIP: 13363, requiredGold: 13363, gatherAndBreakdownSec: 3.8, baseBreakdownDust: 26, dustRequirementMult: 2.1 },
    { tier: 3, maxLevel: 50, requiredIP: 101333, requiredGold: 101333, gatherAndBreakdownSec: 5.4, baseBreakdownDust: 58, dustRequirementMult: 3.8 },
    { tier: 4, maxLevel: 70, requiredIP: 737627, requiredGold: 737627, gatherAndBreakdownSec: 7.8, baseBreakdownDust: 130, dustRequirementMult: 7.2 },
    { tier: 5, maxLevel: 85, requiredIP: 3258594, requiredGold: 3258594, gatherAndBreakdownSec: 10.8, baseBreakdownDust: 285, dustRequirementMult: 13.2 },
    { tier: 6, maxLevel: 92, requiredIP: 6517253, requiredGold: 6517253, gatherAndBreakdownSec: 14.0, baseBreakdownDust: 580, dustRequirementMult: 21.5 },
    { tier: 7, maxLevel: 99, uncapped: true, requiredIP: 13034431, requiredGold: 13034431, post99Scaling: 0.25, gatherAndBreakdownSec: 17.5, baseBreakdownDust: 1180, dustRequirementMult: 34.0 }
  ];
  if (typeof TIER_INFUSION_CAPS !== 'undefined' && Array.isArray(TIER_INFUSION_CAPS)) {
    tuned.forEach((row, idx) => {
      if (TIER_INFUSION_CAPS[idx]) Object.assign(TIER_INFUSION_CAPS[idx], row);
    });
  }
}

function applyThreeByThreeHerbloreAndPotionsCatalog() {
  if (window._rsThreeByThreeHerbloreAppliedV2 && Array.isArray(window.PRIMARY_HERBS_CATALOG) && HERBLORE_RECIPES_CATALOG.length >= 12) {
    return true;
  }
  window._rsThreeByThreeHerbloreApplied = true;
  window._rsThreeByThreeHerbloreAppliedV2 = true;

  window.PRIMARY_HERBS_CATALOG = [
    { idx: 0, tier: 1, id: 'herb_1', name: 'Irate Leaf', icon: '🍁', img: 'herb_1.png', dropVar: 1, desc: 'Crimson Martial Herb (Var 1 Combat Drops & Whitecrag/Estate Greenhouse).' },
    { idx: 1, tier: 2, id: 'herb_2', name: 'Ransom Weed', icon: '🌿', img: 'herb_2.png', dropVar: 2, desc: 'Sylvan Vital Herb (Var 2 Combat Drops & Seerwood/Mariner Estate Greenhouse).' },
    { idx: 2, tier: 3, id: 'herb_3', name: 'Wrath-Stalk', icon: '🪻', img: 'herb_3.png', dropVar: 3, desc: 'Astral Arcane Herb (Var 3 Combat Drops & Frosthold/Riftway Estate Greenhouse).' }
  ];

  window.SECONDARY_INGREDIENTS_CATALOG = [
    { idx: 0, key: 'wyrmScaleDust', id: 'sec_wyrmScaleDust', name: 'Wyrm-Scale Dust', icon: '🐉', tier: 1, desc: 'Calcified drake scale reagent (Primary source: Thieving; minor trickle: Riftway Estate & Var 1 Superiors).' },
    { idx: 1, key: 'caveChitin', id: 'sec_caveChitin', name: 'Cave-Chitin', icon: '🪲', tier: 2, desc: 'Crushed subterranean carapace (Primary source: Thieving; minor trickle: Riftway Estate & Var 2 Superiors).' },
    { idx: 2, key: 'voidSporeAsh', id: 'sec_voidSporeAsh', name: 'Void-Spore Ash', icon: '🌑', tier: 3, desc: 'Abyssal fungal distillate (Primary source: Thieving; minor trickle: Riftway Estate & Var 3 Superiors).' }
  ];

  if (typeof THIEVING_SECONDARIES_CATALOG !== 'undefined' && Array.isArray(THIEVING_SECONDARIES_CATALOG)) {
    const syncSecEntries = [
      { id: 'wyrmScaleDust', name: 'Wyrm-Scale Dust', source: 'Thieving & Riftway Fence Niche Supply' },
      { id: 'caveChitin', name: 'Cave-Chitin', source: 'Thieving & Riftway Fence Niche Supply' },
      { id: 'voidSporeAsh', name: 'Void-Spore Ash', source: 'Thieving & Riftway Fence Niche Supply' },
      { id: 'alchemicalSolvent', name: 'Smuggled Alchemical Solvent', source: 'Thieving & Riftway Fence Catalyst (Dust Transmutation)' },
      { id: 'highCastFlux', name: 'High-Cast Spawner Flux', source: 'Thieving & Riftway Fence Catalyst (+2 Stone Spawns)' },
      { id: 'doubleJumpFlux', name: 'Critical-Yield Gather Flux', source: 'Thieving & Riftway Fence Catalyst (2x Critical Gather)' },
      { id: 'birdNests', name: 'Crushed Bird Nests', source: 'Legacy Reagent -> Maps to Cave-Chitin' },
      { id: 'nightshadeSpores', name: 'Nightshade Spores', source: 'Legacy Reagent -> Maps to Void-Spore Ash' },
      { id: 'bloodWine', name: 'Blood-Wine Distillate', source: 'Legacy Reagent -> Maps to Wyrm-Scale Dust' },
      { id: 'abyssalRoe', name: 'Abyssal Roe', source: 'Legacy Reagent -> Maps to Cave-Chitin' }
    ];
    THIEVING_SECONDARIES_CATALOG.length = 0;
    syncSecEntries.forEach(entry => THIEVING_SECONDARIES_CATALOG.push(entry));
  }

  window.LEGACY_SECONDARY_KEY_MAP = {
    wyrmScaleDust: 'wyrmScaleDust',
    bloodWine: 'wyrmScaleDust',
    caveChitin: 'caveChitin',
    birdNests: 'caveChitin',
    abyssalRoe: 'caveChitin',
    voidSporeAsh: 'voidSporeAsh',
    nightshadeSpores: 'voidSporeAsh',
    alchemicalSolvent: 'voidSporeAsh'
  };

  const recipes12 = [
    { id: 'overload', name: 'Overload Elixir', icon: '🧪', herbTier: 1, brewTier: 2, herbIdx: 0, herbName: 'Irate Leaf', herbQty: 1, secKey: 'wyrmScaleDust', secName: 'Wyrm-Scale Dust', secQty: 1, xp: 38, durationSec: 180, desc: '+15% All Combat Stats while active on Potion Belt (1x Irate Leaf + 1x Wyrm-Scale Dust).' },
    { id: 'superPrayer', name: 'Super Prayer Restore', icon: '✨', herbTier: 2, brewTier: 2, herbIdx: 1, herbName: 'Ransom Weed', herbQty: 1, secKey: 'caveChitin', secName: 'Cave-Chitin', secQty: 1, xp: 42, durationSec: 0, instantEffect: true, desc: 'Restores +120 Prayer Points on manual or Belt Auto-Sip (1x Ransom Weed + 1x Cave-Chitin).' },
    { id: 'harvesterDraught', name: "Harvester's Draught", icon: '⛏️', herbTier: 3, brewTier: 3, herbIdx: 2, herbName: 'Wrath-Stalk', herbQty: 1, secKey: 'voidSporeAsh', secName: 'Void-Spore Ash', secQty: 1, xp: 52, durationSec: 180, desc: '+15% Home Node Gathering Speed & +15% Double-Yield (1x Wrath-Stalk + 1x Void-Spore Ash).' },
    { id: 'alchemicalFluxElixir', name: 'Alchemical Artisan Flux', icon: '🔨', herbTier: 3, brewTier: 3, herbIdx: 2, herbName: 'Wrath-Stalk', herbQty: 2, secKey: 'wyrmScaleDust', secName: 'Wyrm-Scale Dust', secQty: 1, xp: 64, durationSec: 180, desc: '+18% Home Spawner & Bag Artisan Queue Speed (2x Wrath-Stalk + 1x Wyrm-Scale Dust).' },
    { id: 'shadowStrideTonic', name: 'Shadow-Stride Tonic', icon: '👟', herbTier: 2, brewTier: 4, herbIdx: 1, herbName: 'Ransom Weed', herbQty: 2, secKey: 'caveChitin', secName: 'Cave-Chitin', secQty: 2, xp: 78, durationSec: 180, desc: '-15% Monster Respawn Delay & +15% Thieving Double-Loot (2x Ransom Weed + 2x Cave-Chitin).' },
    { id: 'crimsonBastionBrew', name: 'Crimson Bastion Brew', icon: '🩸', herbTier: 1, brewTier: 4, herbIdx: 0, herbName: 'Irate Leaf', herbQty: 2, secKey: 'caveChitin', secName: 'Cave-Chitin', secQty: 2, xp: 84, durationSec: 180, desc: '+10% Max Crimson Ward Cap & +6% Fortification Soak (2x Irate Leaf + 2x Cave-Chitin).' },
    { id: 'executionerDraught', name: "Executioner's Draught", icon: '🗡️', herbTier: 1, brewTier: 5, herbIdx: 0, herbName: 'Irate Leaf', herbQty: 3, secKey: 'wyrmScaleDust', secName: 'Wyrm-Scale Dust', secQty: 2, xp: 98, durationSec: 180, desc: '+12% Crit Chance & +20% Wounded Execute Potency (3x Irate Leaf + 2x Wyrm-Scale Dust).' },
    { id: 'miasmaCatalyst', name: 'Miasma Catalyst', icon: '☣️', herbTier: 3, brewTier: 5, herbIdx: 2, herbName: 'Wrath-Stalk', herbQty: 3, secKey: 'voidSporeAsh', secName: 'Void-Spore Ash', secQty: 2, xp: 105, durationSec: 180, desc: '+22% Condition Apply Rate & 25-Stack Detonation Amp (3x Wrath-Stalk + 2x Void-Spore Ash).' },
    { id: 'tamerPheromone', name: "Tamer's Pheromone Vial", icon: '🐾', herbTier: 2, brewTier: 6, herbIdx: 1, herbName: 'Ransom Weed', herbQty: 3, secKey: 'voidSporeAsh', secName: 'Void-Spore Ash', secQty: 3, xp: 118, durationSec: 180, desc: '+25% Equipped Pet Damage & +20% Wild Pet Capture Lure (3x Ransom Weed + 3x Void-Spore Ash).' },
    { id: 'aetherfontElixir', name: 'Aetherfont Elixir', icon: '🔮', herbTier: 2, brewTier: 6, herbIdx: 1, herbName: 'Ransom Weed', herbQty: 4, secKey: 'caveChitin', secName: 'Cave-Chitin', secQty: 3, xp: 128, durationSec: 180, desc: '-30% Prayer Drain Rate & +20% Special Energy Regen (4x Ransom Weed + 3x Cave-Chitin).' },
    { id: 'crucibleBerserkDraught', name: 'Crucible Berserker Brew', icon: '🔥', herbTier: 1, brewTier: 7, herbIdx: 0, herbName: 'Irate Leaf', herbQty: 5, secKey: 'wyrmScaleDust', secName: 'Wyrm-Scale Dust', secQty: 3, xp: 142, durationSec: 180, desc: '+22% Max Hit & +18% Flurry Multi-Strike Chance (5x Irate Leaf + 3x Wyrm-Scale Dust).' },
    { id: 'sovereignPanacea', name: 'Sovereign Crucible Panacea', icon: '👑', herbTier: 1, brewTier: 7, herbIdx: 0, herbName: 'Irate Leaf', herbQty: 4, herb2Idx: 2, herb2Name: 'Wrath-Stalk', herb2Qty: 4, secKey: 'voidSporeAsh', secName: 'Void-Spore Ash', secQty: 4, xp: 160, durationSec: 240, desc: 'Apex Brew: +20% All Combat Stats, +15% Condition Amp & +8% Lifesteal (4x Irate + 4x Wrath + 4x Void-Spore).' }
  ];

  HERBLORE_RECIPES_CATALOG.length = 0;
  recipes12.forEach(r => HERBLORE_RECIPES_CATALOG.push(r));
  return true;
}

function ensureFishingAndPrivateerGuildsCatalog() {
  if (typeof GUILDS_DATA === 'undefined' || !Array.isArray(GUILDS_DATA)) return;
  if (typeof applyExpandedRacesAndMutationsCatalog === 'function') applyExpandedRacesAndMutationsCatalog();

  window.ESTATE_SLOT_REQUIREMENTS = [
    { estateNum: 1, hstLvl: 1, goldCost: 2500 },
    { estateNum: 2, hstLvl: 15, goldCost: 15000 },
    { estateNum: 3, hstLvl: 35, goldCost: 50000 },
    { estateNum: 4, hstLvl: 55, goldCost: 125000 },
    { estateNum: 5, hstLvl: 75, goldCost: 250000 }
  ];

  window.VELVET_VEIL_VITALITY_TIERS = [
    { id: 'tier_rose', name: 'Crimson Suite Hospitality', hostess: 'Courtesan Lyra', npcId: 'lyra', costGp: 25000, maxHpPct: 5, oocRegenPct: 0, wardCapRatio: 0, durationMs: 86400000, desc: '+5% Max HP for 24h (Suppressed in No-Drinks Staked Duels)' },
    { id: 'tier_silk', name: 'Velvet Canopy Suite', hostess: 'Hostess Camilla', npcId: 'camilla', costGp: 100000, maxHpPct: 10, oocRegenPct: 15, wardCapRatio: 0, durationMs: 86400000, desc: '+10% Max HP & +15% Out-of-Combat Regen for 24h' },
    { id: 'tier_imperial', name: 'Sovereign Boudoir Indulgence', hostess: 'Madame Seraphina', npcId: 'seraphina', costGp: 500000, maxHpPct: 15, oocRegenPct: 15, wardCapRatio: 0.05, durationMs: 86400000, desc: '+15% Max HP, +15% Out-of-Combat Regen & +5% Crimson Ward Cap for 24h' }
  ];

  if (!GUILDS_DATA.some(g => g.id === 'anglers')) {
    const anglersGuild = {
      id: 'anglers', name: 'Fishing Guild', styleKey: null, reachId: 'mariners_port', shopName: 'The Salt-Wharf Provisioner',
      reqText: "Requires Mariner's Port Estate Deed, Fishing Lvl 40+ & Cooking Lvl 35+",
      reqCheck: () => false, currencyKey: 'anglerMarks', currencyName: 'Angler Marks',
      passiveDesc: '+12% Deep-Wharf Catch Consistency, +10% Double-Catch Chance & Unlocks Sea-Spice Provisions',
      roomColor: '#0f2938', npcs: [],
      quests: [
        'Trial 1: Shallows Cast-Net Rite (+4% Catch Consistency Across All Tiers)',
        'Trial 2: Salt-Mire Harpoon Mastery (+5% Double Raw Fish Haul)',
        'Trial 3: Trench Lantern Lure (Unlocks Bonus Angler Marks on T4+ Catches)',
        'Trial 4: Abyssal Trawl Line (+6% Cooking Save & Rare Sea-Spice Chance)',
        'Trial 5: Leviathan Wharf Sovereign (+10% Global Cooked Food Healing Potency)'
      ],
      shop: []
    };
    const thvIdx = GUILDS_DATA.findIndex(g => g.id === 'thieves');
    if (thvIdx >= 0) GUILDS_DATA.splice(thvIdx, 0, anglersGuild);
    else GUILDS_DATA.push(anglersGuild);
  }

  if (!GUILDS_DATA.some(g => g.id === 'slayers')) {
    const slayersGuild = {
      id: 'slayers', name: "Slayer's Guild", styleKey: null, reachId: null, hubId: 'calderon', shopName: 'The Crucible Trophy & Rite Quartermaster',
      reqText: 'Open Enrollment — Crucible Slayer Lodge & Giant Cinder-Cask Pub (SW Calderon)',
      reqCheck: () => true, currencyKey: 'slayerPoints', currencyName: 'Slayer Points',
      passiveDesc: '+8% Slayer XP, +6% Boss/Superior Damage & Unlocks All 16 Crucible Rites (120 Dual-Strain Chimeras)',
      roomColor: '#3b1818', npcs: [],
      quests: [
        'Trial 1: Oath of the Cinder-Lodge (Unlocks Crucible Rite Initiation & Strain Splicing)',
        'Trial 2: Superior Stalker Charter (+4% Superior Monster Ambush Awareness)',
        'Trial 3: Blood-Vial Extraction (+10% Vector Strain Infection Progress per Kill)',
        'Trial 4: Crater Warden Commendation (+4% Damage vs Superior & Boss Sanctum Foes)',
        'Trial 5: Sovereign Chimera Mastery (+15% Bonus Slayer Points on Task Streaks)'
      ],
      shop: []
    };
    const dbIdx = GUILDS_DATA.findIndex(g => g.id === 'dark_brethren');
    if (dbIdx >= 0) GUILDS_DATA.splice(dbIdx, 0, slayersGuild);
    else GUILDS_DATA.push(slayersGuild);
  }

  if (typeof state !== 'undefined' && state) {
    if (state.guildJoined && state.guildJoined.slayers === undefined) state.guildJoined.slayers = false;
    if (state.guildQuestProgress && typeof state.guildQuestProgress.slayers !== 'number') state.guildQuestProgress.slayers = 0;
  }
  const hasEst = (id) => Boolean(typeof state !== 'undefined' && state.homesteadState?.ownedEstates?.[id]);
  const skLvl = (id) => (typeof state !== 'undefined' && state.skills?.[id]?.level) ? state.skills[id].level : 1;
  const bossCnt = () => (typeof state !== 'undefined' && Array.isArray(state.unlockedBossFloors)) ? state.unlockedBossFloors.length : 0;

  const fgt = GUILDS_DATA.find(g => g.id === 'fighters');
  if (fgt) {
    Object.assign(fgt, {
      reachId: 'whitecrag', shopName: 'The Iron Bastion Armory',
      reqText: 'Requires Whitecrag Estate Deed, Melee & Defense Lvl 35+ & 10+ Boss Floors Unsealed',
      reqCheck: () => Boolean(typeof state !== 'undefined' && (state.guildJoined?.fighters || (hasEst('whitecrag') && skLvl('melee') >= 35 && skLvl('defense') >= 35 && bossCnt() >= 10))),
      npcs: [{ name: 'Guildmaster Harlan', role: 'Defender Trial Master', gx: 27.5, gy: 5.5, color: '#f97316' }, { name: 'Quartermaster Bora', role: 'Iron Bastion Armory', gx: 30.5, gy: 5.5, color: '#fbbf24' }],
      shop: [
        { name: '100x Armor Dust Bundle', cat: 'Dust & Catalysts', desc: 'Universal Armor Stone infusion dust.', cost: 10, act: () => { state.dust.armor += 100; } },
        { name: '100x Off-Hand Dust Bundle', cat: 'Dust & Catalysts', desc: 'Universal Defender & Off-Hand dust.', cost: 10, act: () => { state.dust.offhand += 100; } },
        { name: 'Crimson Cleaver Relic Stone (+1)', cat: 'Relic & Special Stones', desc: 'T1 Hemorrhage Bleed Relic Stone.', cost: 20, act: () => addBagItem({ id: 'rel_cleaver', name: 'Crimson Cleaver Stone (Bleed)', icon: '🩸', kind: 'relic', slotIdx: 0, tier: 1, tiered: true, level: 1 }) }
      ]
    });
  }
  const arc = GUILDS_DATA.find(g => g.id === 'archers');
  if (arc) {
    Object.assign(arc, {
      reachId: 'seerwood', shopName: "The Hawkeye Fletcher's Post",
      reqText: 'Requires Seerwood Estate Deed, Archery Lvl 35+, Woodcutting/Fletching Lvl 30+ & 10+ Boss Floors',
      reqCheck: () => Boolean(typeof state !== 'undefined' && (state.guildJoined?.archers || (hasEst('seerwood') && skLvl('ranged') >= 35 && Math.max(skLvl('woodcutting'), skLvl('fletching')) >= 30 && bossCnt() >= 10))),
      npcs: [{ name: 'Master Ranger Lyra', role: 'Sight-Guard Trial Master', gx: 27.5, gy: 5.5, color: '#22c55e' }, { name: 'Fletcher Venn', role: "Hawkeye Fletcher's Post", gx: 30.5, gy: 5.5, color: '#4ade80' }],
      shop: [
        { name: '100x Off-Hand Dust Bundle', cat: 'Dust & Catalysts', desc: 'Universal Sight-Guard infusion dust.', cost: 10, act: () => { state.dust.offhand += 100; } },
        { name: '100x Armor Dust Bundle', cat: 'Dust & Catalysts', desc: 'Medium Hide Armor infusion dust.', cost: 10, act: () => { state.dust.armor += 100; } },
        { name: "Viper's Double-Draw Spec Stone (+1)", cat: 'Relic & Special Stones', desc: '25% Energy 2-hit Archery Venom Spec.', cost: 18, act: () => addBagItem({ id: 'spec_vipers_double', name: "Viper's Double-Draw Stone", icon: '🐍', kind: 'spec', specId: 'vipers_double', tier: 1, level: 1, count: 1, baseDust: 65 }) }
      ]
    });
  }
  const mag = GUILDS_DATA.find(g => g.id === 'mages');
  if (mag) {
    Object.assign(mag, {
      reachId: 'frosthold', shopName: 'The Astral Reliquary',
      reqText: 'Requires Frosthold Estate Deed, Magic Lvl 35+, Siphoning/Runecrafting Lvl 30+ & 10+ Boss Floors',
      reqCheck: () => Boolean(typeof state !== 'undefined' && (state.guildJoined?.mages || (hasEst('frosthold') && skLvl('magic') >= 35 && Math.max(skLvl('siphoning'), skLvl('runecrafting')) >= 30 && bossCnt() >= 10))),
      npcs: [{ name: 'Arch-Mage Zavros', role: 'Runic Tome Trial Master', gx: 27.5, gy: 5.5, color: '#818cf8' }, { name: 'Runesmith Celestine', role: 'Astral Reliquary', gx: 30.5, gy: 5.5, color: '#c084fc' }],
      shop: [
        { name: '100x Relic Dust Bundle', cat: 'Dust & Catalysts', desc: 'Universal Socket Relic infusion dust.', cost: 10, act: () => { state.dust.relic += 100; } },
        { name: '100x Off-Hand Dust Bundle', cat: 'Dust & Catalysts', desc: 'Runic Tome Off-Hand infusion dust.', cost: 10, act: () => { state.dust.offhand += 100; } },
        { name: 'Elemental Surge Spec Stone (+1)', cat: 'Relic & Special Stones', desc: '25% Energy Arcane Conflagration Spec.', cost: 18, act: () => addBagItem({ id: 'spec_elemental_surge', name: 'Elemental Surge Stone', icon: '⚡', kind: 'spec', specId: 'elemental_surge', tier: 1, level: 1, count: 1, baseDust: 65 }) }
      ]
    });
  }
  const ang = GUILDS_DATA.find(g => g.id === 'anglers');
  if (ang) {
    Object.assign(ang, {
      reachId: 'mariners_port', shopName: 'The Salt-Wharf Provisioner',
      reqText: "Requires Mariner's Port Estate Deed, Fishing Lvl 40+ & Cooking Lvl 35+",
      reqCheck: () => Boolean(typeof state !== 'undefined' && (state.guildJoined?.anglers || (hasEst('mariners_port') && skLvl('fishing') >= 40 && skLvl('cooking') >= 35))),
      npcs: [{ name: 'Harbormaster Corvus', role: 'Master Trawler & Trial Warden', gx: 26.5, gy: 5.5, color: '#38bdf8' }, { name: 'Salt-Cook Mira', role: 'Salt-Wharf Provisioner', gx: 29.5, gy: 5.5, color: '#2dd4bf' }],
      shop: [
        { name: '25x Raw Trench-Eel Stack (T4)', cat: 'Provisions & Reagents', desc: 'Mid-tier raw catch ready for Bag Cooking.', cost: 8, act: () => addBagItem({ id: 'raw_fish_4', name: 'Raw Trench-Eel', icon: '🦑', kind: 'raw_food', tier: 4, level: 1, count: 25 }) },
        { name: '5x Rare Sea-Spice Pouch', cat: 'Provisions & Reagents', desc: 'Boosts Bag Cooking save & healing potency.', cost: 10, act: () => addBagItem({ id: 'fish_spice', name: 'Abyssal Sea-Spice', icon: '🧂', kind: 'secondary', secKey: 'abyssalRoe', tier: 3, level: 1, count: 5 }) },
        { name: '120x Armor & Off-Hand Dust Barrel', cat: 'Dust & Catalysts', desc: '+120 Armor Dust & +120 Off-Hand Dust.', cost: 12, act: () => { state.dust.armor = (state.dust.armor || 0) + 120; state.dust.offhand = (state.dust.offhand || 0) + 120; } }
      ]
    });
  }
  const thv = GUILDS_DATA.find(g => g.id === 'thieves');
  if (thv) {
    Object.assign(thv, {
      reachId: 'riftway', shopName: 'The Riftway Fence',
      reqText: 'Requires Riftway Freeport Estate Deed, Thieving Lvl 40+ & Agility Lvl 35+',
      reqCheck: () => Boolean(typeof state !== 'undefined' && (state.guildJoined?.thieves || (hasEst('riftway') && skLvl('thieving') >= 40 && skLvl('agility') >= 35))),
      passiveDesc: "+10% Double-Plunder Chance & Unlocks Thieves' Guild Shipwright + The Riftway Fence & Arbitrage",
      npcs: [{ name: 'Corsair-Lord Vance', role: 'Master Shipwright & Grandmaster', gx: 26.5, gy: 6.5, color: '#c084fc' }, { name: 'Master Fence Talia', role: 'The Riftway Fence', gx: 29.5, gy: 6.5, color: '#fbbf24' }],
      shop: [
        { name: '6x Wyrm Scale Dust & Cave Chitin Pack', cat: 'Smuggled Reagents', desc: 'Smuggled Herblist secondary catalysts.', cost: 8, act: () => { if (typeof routeSecondaryDropToBag === 'function') { routeSecondaryDropToBag('wyrmScaleDust', 6); routeSecondaryDropToBag('caveChitin', 6); } } },
        { name: '6x Void Spore Ash Smuggled Pack', cat: 'Smuggled Reagents', desc: 'High-tier Herblist & Overload ash.', cost: 8, act: () => { if (typeof routeSecondaryDropToBag === 'function') routeSecondaryDropToBag('voidSporeAsh', 6); } },
        { name: '120x Universal Relic & Spec Dust Crate', cat: 'Smuggled Catalysts', desc: '+120 Relic Dust & +120 Special Dust.', cost: 12, act: () => { state.dust.relic = (state.dust.relic || 0) + 120; state.dust.spec = (state.dust.spec || 0) + 120; } }
      ]
    });
  }
  const sly = GUILDS_DATA.find(g => g.id === 'slayers');
  if (sly) {
    Object.assign(sly, {
      reachId: null, hubId: 'calderon', shopName: 'The Crucible Trophy & Rite Quartermaster',
      reqText: 'Open Enrollment — Crucible Slayer Lodge & Giant Cinder-Cask Pub (SW Calderon)',
      reqCheck: () => true,
      passiveDesc: '+8% Slayer XP, +6% Boss/Superior Damage & Unlocks All 16 Crucible Rites (120 Dual-Strain Chimeras)',
      npcs: [{ name: 'Marshal Kaelen', role: 'Slayer Grandmaster', gx: 48.0, gy: 78.0, color: '#f87171' }, { name: 'Vicar Malygos', role: 'Crucible Rite Alchemist', gx: 53.0, gy: 78.0, color: '#fb923c' }],
      shop: [
        { name: '150x Spec & Relic Dust Trophy Crate', cat: 'Slayer Quartermaster', desc: '+150 Special Dust & +150 Relic Dust.', cost: 45, act: () => { state.dust.spec = (state.dust.spec || 0) + 150; state.dust.relic = (state.dust.relic || 0) + 150; } },
        { name: "Warlord's Sundering Spec Stone (+1)", cat: 'Relic & Special Stones', desc: '50% Energy 2.2x Melee Corrosion & Stagger Spec.', cost: 60, act: () => addBagItem({ id: 'spec_sundering_slam', name: "Warlord's Sundering Special Stone", icon: '🔨', kind: 'spec', specId: 'sundering_slam', tier: 1, level: 1 }) },
        { name: '6x Alchemical Mutant Catalyst Pack', cat: 'Rite Reagents', desc: '+3 Wyrm Scale Dust & +3 Void Spore Ash.', cost: 35, act: () => { if (typeof routeSecondaryDropToBag === 'function') { routeSecondaryDropToBag('wyrmScaleDust', 3); routeSecondaryDropToBag('voidSporeAsh', 3); } } }
      ]
    });
  }
  const db = GUILDS_DATA.find(g => g.id === 'dark_brethren');
  if (db) {
    Object.assign(db, {
      reachId: 'sewers', hubId: 'basilica_crypt', shopName: 'The Crimson Ossuary',
      reqText: 'Requires Slaying Another Player in The Outer Marches & Slayer Lvl 45+',
      reqCheck: () => Boolean(typeof state !== 'undefined' && (state.guildJoined?.dark_brethren || ((state.pvpStats?.outerMarchesKills || 0) >= 1 && skLvl('slayer') >= 45))),
      passiveDesc: 'Unlocks Bounty Request Board, Abyssal Covenants & Earned Blood Emblem (+1 to +10) Scaling in Basilica Crypt',
      npcs: [{ name: 'Speaker Valen', role: 'Basilica Crypt Listener', gx: 15.5, gy: 7.5, color: '#ef4444' }, { name: 'Shadow-Smith Zarik', role: 'The Crimson Ossuary', gx: 20.5, gy: 7.5, color: '#f43f5e' }],
      shop: [
        { name: '120x Spec Dust Bundle', cat: 'Dust & Catalysts', desc: 'Accelerates Special Stone IP infusions.', cost: 12, act: () => { state.dust.spec = (state.dust.spec || 0) + 120; } },
        { name: 'Rending Claws Spec Stone (+1)', cat: 'Relic & Special Stones', desc: '25% Energy 4-hit Melee Bleed Spec.', cost: 18, act: () => addBagItem({ id: 'spec_rending_claws', name: 'Rending Claws Stone', icon: '🗡️', kind: 'spec', specId: 'rending_claws', tier: 1, level: 1, count: 1, baseDust: 65 }) },
        { name: 'Ruby Heart-Piercer Spec Stone (+1)', cat: 'Relic & Special Stones', desc: '50% Energy High-Burst Archery Spec.', cost: 22, act: () => addBagItem({ id: 'spec_ruby_piercer', name: 'Ruby Heart-Piercer Stone', icon: '💎', kind: 'spec', specId: 'ruby_piercer', tier: 1, level: 1, count: 1, baseDust: 85 }) }
      ]
    });
  }

  window.FIGHTER_MARK_SHOP_ITEMS = [];

  const hardReqMap = {
    crimson_thirst: "Join Slayer's Guild, unseal 25+ Boss Floors & reach Hitpoints Lvl 60+",
    lunar_lycan: "Join Slayer's Guild, reach Beastmastery Lvl 65+ & evolve any Wild Pet Stone to +50",
    wendigo_ghoul: "Join Slayer's Guild, unseal 35+ Boss Floors & reach Slayer Lvl 60+",
    living_shrapnel: "Join Slayer's Guild & infuse Equipped Weapon, Armor & Off-Hand Stones to +50+",
    jekyll_split: "Join Slayer's Guild & reach Herblist Lvl 65+ and Crafting Lvl 60+",
    lich_phylactery: "Join Slayer's Guild, reach Prayer & Magic Lvl 70+ & unseal 45+ Boss Floors",
    oathbreaker_dk: "Join Slayer's Guild, reach Defense Lvl 75+ & unseal 50+ Boss Floors",
    eldritch_vessel: "Join Slayer's Guild, complete 3+ Abyssal Covenants & unseal 60+ Boss Floors",
    wyrm_hoarder: "Join Slayer's Guild, hold 1,500,000+ Liquid Gold & unseal 65+ Boss Floors",
    ring_wraith: "Join Slayer's Guild & reach Thieving Lvl 75+ and Agility Lvl 70+",
    abyss_hunter: "Join Slayer's Guild, slay 75+ Superior Monsters & reach Slayer Lvl 70+",
    mutagen_stalker: "Join Slayer's Guild, reach Herblist Lvl 75+ & fill all 5 Druid Belt Slots",
    scarlet_valkyrie: "Join Slayer's Guild, inflict 75+ Venom/Miasma/Decay stacks & unseal 55+ Boss Floors",
    frenzied_vessel: "Join Slayer's Guild, trigger 50+ Condition 25-Stack Bursts & unseal 60+ Boss Floors",
    grafted_scion: "Join Slayer's Guild & promote any Stone to Tier 6+ (Rune/Dragon)",
    hollow_arisen: "Join Slayer's Guild & unseal 75+ Boss Floors or complete 1+ Rebirth"
  };
  (window.CRUCIBLE_MUTATIONS_CATALOG || []).forEach(m => { if (m && hardReqMap[m.id]) m.riteReqDesc = hardReqMap[m.id]; });
}

function checkMutationRiteEligibility(id) {
  if (typeof state === 'undefined') return false;
  const ms = typeof window.ensureMutationState === 'function' ? window.ensureMutationState() : null;
  if (!ms) return false;
  if (!ms._hardRitesV2Migrated) { ms._hardRitesV2Migrated = true; ms.riteMilestonesMet = {}; }
  if (!ms.riteMilestonesMet) ms.riteMilestonesMet = {};
  if (!ms._slayerGuildRitesMigrated && state.guildJoined) {
    ms._slayerGuildRitesMigrated = true;
    const hadAnyRite = Object.values(ms.completedRites || {}).some(Boolean) || Object.values(ms.unlockedStrains || {}).some(Boolean);
    if (state.guildJoined.dark_brethren || hadAnyRite) state.guildJoined.slayers = true;
  }
  if (ms.completedRites[id]) return true;
  if (!state.guildJoined?.slayers) return false;
  if (ms.riteMilestonesMet[id]) return true;

  const st = state.combat?.enemyStatuses || {}, sk = state.skills || {};
  const bossCnt = (state.unlockedBossFloors || []).length;
  const maxTier = typeof getPlayerMaxUnlockedStoneTier === 'function' ? getPlayerMaxUnlockedStoneTier() : 1;
  const covCnt = Object.values(state.abyssalState?.completedQuests || {}).filter(Boolean).length;
  const bursts = (state.combat?.pureBurstsTriggered || 0) + (state.combat?.hybridBurstsTriggered || 0);
  let met = false;
  if (id === 'crimson_thirst') met = bossCnt >= 25 && (sk.hitpoints?.level || 1) >= 60;
  else if (id === 'lunar_lycan') met = (sk.beastmastery?.level || 1) >= 65 && WILD_EVOLVING_PETS.some(p => p.unlocked && (p.level || 1) >= 50);
  else if (id === 'wendigo_ghoul') met = bossCnt >= 35 && (sk.slayer?.level || 1) >= 60;
  else if (id === 'living_shrapnel') met = ['weapon', 'armor', 'offhand'].every(k => (state.loadout?.[k]?.level || 1) >= 50);
  else if (id === 'jekyll_split') met = (sk.herblore?.level || 1) >= 65 && (sk.crafting?.level || 1) >= 60;
  else if (id === 'lich_phylactery') met = (sk.prayer?.level || 1) >= 70 && (sk.magic?.level || 1) >= 70 && bossCnt >= 45;
  else if (id === 'oathbreaker_dk') met = (sk.defense?.level || 1) >= 75 && bossCnt >= 50;
  else if (id === 'eldritch_vessel') met = covCnt >= 3 && bossCnt >= 60;
  else if (id === 'wyrm_hoarder') met = (state.gold || 0) >= 1500000 && bossCnt >= 65;
  else if (id === 'ring_wraith') met = (sk.thieving?.level || 1) >= 75 && (sk.agility?.level || 1) >= 70;
  else if (id === 'abyss_hunter') met = (state.combat?.superiorsKilled || 0) >= 75 && (sk.slayer?.level || 1) >= 70;
  else if (id === 'mutagen_stalker') met = (sk.herblore?.level || 1) >= 75 && (state.beltSlots || []).filter(Boolean).length >= 5;
  else if (id === 'scarlet_valkyrie') met = bossCnt >= 55 && ((st.venom || 0) >= 75 || (st.aeonia || 0) >= 75 || (st.decay || 0) >= 75);
  else if (id === 'frenzied_vessel') met = bursts >= 50 && bossCnt >= 60;
  else if (id === 'grafted_scion') met = maxTier >= 6;
  else if (id === 'hollow_arisen') met = bossCnt >= 75 || (state.rebirthCount || 0) >= 1;

  if (met) ms.riteMilestonesMet[id] = true;
  return met;
}

function ensureVocationState() {
  if (typeof state === 'undefined') return null;
  if (!state.vocationState) {
    const defBasic = state.identity?.starterVocation || (state.loadout?.style === 'ranged' ? 'strider' : state.loadout?.style === 'magic' ? 'mage' : 'fighter');
    state.vocationState = { activeVocation: state.charCreated ? defBasic : null, unlocked: state.charCreated ? { [defBasic]: true } : {}, vocationPoints: 0, ranks: {}, rankXp: {}, warfarerXp: 0, warfarerLevel: 1 };
  }
  const vs = state.vocationState;
  if (!vs.unlocked) vs.unlocked = {};
  if (!vs.ranks) vs.ranks = {};
  if (!vs.rankXp) vs.rankXp = {};
  if (vs.unlocked.fighter && vs.unlocked.strider) vs.unlocked.assassin = true;
  if (vs.unlocked.fighter && vs.unlocked.mage) vs.unlocked.magick_knight = true;
  if (vs.unlocked.strider && vs.unlocked.mage) vs.unlocked.mystic_archer = true;
  if (['fighter', 'strider', 'mage', 'warrior', 'ranger', 'sorcerer'].every(k => !!vs.unlocked[k])) vs.unlocked.warfarer = true;
  Object.keys(window.VOCATIONS_CATALOG).forEach(k => { if (!vs.ranks[k]) vs.ranks[k] = 1; if (!vs.rankXp[k]) vs.rankXp[k] = 0; });
  if (typeof xpForLevel === 'function' && (vs.warfarerXp || 0) > 0) {
    let wfLvl = 1; while (vs.warfarerXp >= xpForLevel(wfLvl + 1)) wfLvl++; vs.warfarerLevel = wfLvl;
  } else if (!vs.warfarerLevel) vs.warfarerLevel = 1;
  if (state.charCreated && (!vs.activeVocation || !vs.unlocked[vs.activeVocation])) {
    vs.activeVocation = Object.keys(vs.unlocked).find(k => vs.unlocked[k]) || 'fighter';
  }
  return vs;
}

function computeActiveVocationTelemetry() {
  if (typeof state !== 'undefined' && state.vocationState && state.vocationState.activeVocation === '' && Object.keys(state.vocationState.unlocked || {}).length === 0) {
    return { activeObj: null, rank: 1, warfarerLvl: 1, warfarerUnlocked: false, bonuses: {} };
  }
  const vs = ensureVocationState();
  if (!vs || !vs.activeVocation) return { activeObj: null, rank: 1, warfarerLvl: 1, warfarerUnlocked: false, bonuses: {} };
  const voc = window.VOCATIONS_CATALOG[vs.activeVocation] || window.VOCATIONS_CATALOG.fighter;
  const rank = Math.max(1, Math.min(9, vs.ranks[voc.id] || 1)), rankScale = 1 + (rank - 1) * 0.04;
  const bon = {};
  Object.entries(voc.passiveBonuses || {}).forEach(([k, v]) => { bon[k] = +(v * rankScale).toFixed(2); });
  if (voc.reqBasicForAdv && (vs.unlocked[voc.reqBasicForAdv] || vs.unlocked[voc.id]) && window.VOCATIONS_CATALOG[voc.reqBasicForAdv]) {
    const baseVoc = window.VOCATIONS_CATALOG[voc.reqBasicForAdv];
    const baseScale = 0.50 * (1 + (Math.max(1, Math.min(9, vs.ranks[baseVoc.id] || rank)) - 1) * 0.04);
    Object.entries(baseVoc.passiveBonuses || {}).forEach(([bk, bv]) => { bon[bk] = +((bon[bk] || 0) + bv * baseScale).toFixed(2); });
  } else if (voc.category === 'confluence' && Array.isArray(voc.reqBasics)) {
    voc.reqBasics.forEach(bId => {
      const bVoc = window.VOCATIONS_CATALOG[bId];
      if (!bVoc) return;
      const bScale = 0.25 * (1 + (Math.max(1, Math.min(9, vs.ranks[bId] || rank)) - 1) * 0.04);
      Object.entries(bVoc.passiveBonuses || {}).forEach(([bk, bv]) => { bon[bk] = +((bon[bk] || 0) + bv * bScale).toFixed(2); });
    });
  }
  ['warrior', 'ranger', 'sorcerer'].forEach(advId => {
    if (!vs.unlocked[advId]) return;
    const advObj = window.VOCATIONS_CATALOG[advId];
    if (advObj?.empowerConfluence && (advObj.empowerConfluence.targets.includes(voc.id) || voc.id === 'warfarer')) {
      Object.entries(advObj.empowerConfluence.bonuses).forEach(([bk, bv]) => { bon[bk] = +((bon[bk] || 0) + bv).toFixed(2); });
    }
  });
  const wfEff = (vs.unlocked.warfarer && typeof effectiveScaledLevel === 'function') ? effectiveScaledLevel(vs.warfarerLevel || 1) : 0;
  if (wfEff > 1) {
    const s = wfEff - 1;
    bon.maxHitPct = +((bon.maxHitPct || 0) + s * 0.35).toFixed(2); bon.flurryPct = +((bon.flurryPct || 0) + s * 0.25).toFixed(2);
    bon.condPotencyPct = +((bon.condPotencyPct || 0) + s * 0.25).toFixed(2); bon.detAmpPct = +((bon.detAmpPct || 0) + s * 0.25).toFixed(2);
    bon.fortPct = +((bon.fortPct || 0) + s * 0.20).toFixed(2);
  }
  return { activeObj: voc, rank, warfarerLvl: vs.warfarerLevel || 1, warfarerUnlocked: !!vs.unlocked.warfarer, bonuses: bon };
}

function unlockOrSwitchVocation(action, vocId) {
  const vs = ensureVocationState();
  const voc = vs && window.VOCATIONS_CATALOG?.[vocId];
  if (!voc) return;
  if (action === 'SWITCH') {
    if (!vs.unlocked[vocId]) { showToast(`🔒 Unlock ${voc.name} first!`, 'border-red-500'); return; }
    vs.activeVocation = vocId;
    if (typeof computeTelemetry === 'function') computeTelemetry();
    if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
    showToast(`${voc.icon} Switched Active Vocation to ${voc.name} (Rank ${vs.ranks[vocId] || 1}/9)!`, 'border-emerald-500');
    updateHud(); renderActiveTab(); return;
  }
  if (action === 'UNLOCK') {
    if (vs.unlocked[vocId]) { unlockOrSwitchVocation('SWITCH', vocId); return; }
    if (voc.category === 'confluence' || voc.category === 'apex') {
      showToast(`✨ ${voc.name} unlocks automatically once you own ${voc.reqBasics.map(b => window.VOCATIONS_CATALOG[b].name).join(' + ')}!`, 'border-amber-400'); return;
    }
    const curPts = Number.isFinite(vs.vocationPoints) ? Math.floor(vs.vocationPoints) : 0;
    if (curPts < 1) { showToast('🔒 Need 1 Rebirth Vocation Unlock Point!', 'border-red-500'); return; }
    if (voc.reqBasicForAdv && !vs.unlocked[voc.reqBasicForAdv]) {
      showToast(`🔒 Unlock [${window.VOCATIONS_CATALOG[voc.reqBasicForAdv].name}] before upgrading to ${voc.name}!`, 'border-red-500'); return;
    }
    vs.vocationPoints = Math.max(0, curPts - 1);
    vs.unlocked[vocId] = true;
    ensureVocationState();
    vs.activeVocation = voc.id;
    if (typeof computeTelemetry === 'function') computeTelemetry();
    showToast(`🔥 Unlocked Vocation: ${voc.icon} ${voc.name}!`, 'border-[#ffff00]');
    saveGameStateToStorage(true); updateHud(); renderActiveTab();
  }
}

function fuseBagWeaponStones(fromIdx, toIdx) {
  if (!Array.isArray(state.bagSlots) || fromIdx === toIdx || fromIdx == null || toIdx == null) return false;
  const a = state.bagSlots[fromIdx];
  const b = state.bagSlots[toIdx];
  if (!a || !b) return false;
  if (a.kind !== 'weapon' || b.kind !== 'weapon') {
    state.bagSlots[fromIdx] = b;
    state.bagSlots[toIdx] = a;
    renderActiveTab();
    return true;
  }
  if ((a.tier || 1) !== (b.tier || 1)) {
    state.bagSlots[fromIdx] = b;
    state.bagSlots[toIdx] = a;
    showToast('Swapped slots (Weapon Stones must be the same Tier to fuse).', 'border-amber-400');
    renderActiveTab();
    return true;
  }
  const stylesOf = (it) => it.vocationId ? (window.VOCATION_WEAPON_CATALOG[it.vocationId]?.styles || [it.style]) : [it.style || 'melee'];
  const mergedStyles = [...new Set([...stylesOf(a), ...stylesOf(b)])];
  if (mergedStyles.length <= Math.max(stylesOf(a).length, stylesOf(b).length)) {
    state.bagSlots[fromIdx] = b;
    state.bagSlots[toIdx] = a;
    renderActiveTab();
    return true;
  }

  let targetVocWep = null;
  if (mergedStyles.length === 3) targetVocWep = window.VOCATION_WEAPON_CATALOG.sun_stone;
  else if (mergedStyles.includes('melee') && mergedStyles.includes('ranged')) targetVocWep = window.VOCATION_WEAPON_CATALOG.assassin;
  else if (mergedStyles.includes('melee') && mergedStyles.includes('magic')) targetVocWep = window.VOCATION_WEAPON_CATALOG.magick_knight;
  else if (mergedStyles.includes('ranged') && mergedStyles.includes('magic')) targetVocWep = window.VOCATION_WEAPON_CATALOG.mystic_archer;
  if (!targetVocWep) return false;

  const vs = ensureVocationState();
  const reqVocObj = window.VOCATIONS_CATALOG[targetVocWep.reqVocationId];
  if (!vs?.unlocked?.[targetVocWep.reqVocationId]) {
    showToast(`🔒 Unlock the ${reqVocObj ? reqVocObj.name : targetVocWep.reqVocationId} Vocation in Skills first to fuse ${targetVocWep.name}!`, 'border-red-500');
    return false;
  }

  const aCnt = Math.max(1, Math.floor(Number(a.count) || 1));
  const bCnt = Math.max(1, Math.floor(Number(b.count) || 1));
  const needExtraSlot = aCnt > 1 && bCnt > 1;
  const emptyIdx = needExtraSlot ? state.bagSlots.findIndex(s => s === null) : -1;
  if (needExtraSlot && emptyIdx === -1) {
    showToast('🎒 Free 1 Bag slot first to fuse Weapon Stones from two multi-item stacks!', 'border-red-500');
    return false;
  }

  const tNum = Math.max(1, Math.min(7, Math.floor(Number(a.tier) || 1)));
  const fusedLvl = Math.max(1, Math.floor(Number(a.level) || 1), Math.floor(Number(b.level) || 1));
  const capObj = TIER_INFUSION_CAPS[tNum - 1] || TIER_INFUSION_CAPS[0];
  const primarySrc = (b.level || 1) >= (a.level || 1) ? b : a;
  const inheritedPerks = typeof cloneStonePerks === 'function' ? cloneStonePerks(primarySrc.perks || a.perks || b.perks) : null;
  const combinedInfused = (Number.isFinite(a.infusedDust) ? a.infusedDust : 0) + (Number.isFinite(b.infusedDust) ? b.infusedDust : 0);
  const forgedObj = {
    id: `voc_${targetVocWep.id}_${tNum}_${Date.now()}`,
    name: `${targetVocWep.tierNames[tNum - 1]} (+${fusedLvl})`,
    icon: targetVocWep.icon,
    kind: 'weapon',
    vocationId: targetVocWep.id,
    style: targetVocWep.styles[0],
    tier: tNum,
    level: fusedLvl,
    infusedDust: combinedInfused,
    chaotic: !!(a.chaotic || b.chaotic),
    untradable: true,
    count: 1,
    baseDust: Math.round((capObj.baseBreakdownDust || 12) * (targetVocWep.dustMult || 2.0))
  };
  if (inheritedPerks) forgedObj.perks = inheritedPerks;
  if (typeof ensureStonePerks === 'function') ensureStonePerks(forgedObj, 'weapon');

  if (aCnt > 1) a.count = aCnt - 1; else state.bagSlots[fromIdx] = null;
  if (bCnt > 1) {
    b.count = bCnt - 1;
    if (state.bagSlots[fromIdx] === null) state.bagSlots[fromIdx] = forgedObj;
    else state.bagSlots[emptyIdx] = forgedObj;
  } else {
    state.bagSlots[toIdx] = forgedObj;
  }
  if (typeof refreshBagEncumbranceState === 'function') refreshBagEncumbranceState();
  if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
  showToast(`${targetVocWep.icon} Fused ${forgedObj.name} in Inventory!`, 'border-[#ffff00]');
  updateHud();
  renderActiveTab();
  return true;
}

function getMilestoneQuestStatus(qId) {
  if (typeof state === 'undefined') return { eligible: false, claimed: false, progressTxt: '' };
  if (!state.milestoneQuestsClaimed) state.milestoneQuestsClaimed = {};
  const claimed = !!state.milestoneQuestsClaimed[qId], tf = state.uiTutorialFlags || {};
  const sk = state.skills || {}, totLvl = SKILLS_LIST.reduce((a, s) => a + (sk[s.id]?.level || 1), 0);
  const maxTier = typeof getPlayerMaxUnlockedStoneTier === 'function' ? getPlayerMaxUnlockedStoneTier() : 1;
  const bossCnt = (state.unlockedBossFloors || []).length;
  const cmbLvl = typeof computePlayerCombatLevel === 'function' ? computePlayerCombatLevel().combatLevel : 3;
  const guildsCnt = Object.values(state.guildJoined || {}).filter(Boolean).length;
  const trialsCnt = Object.values(state.guildQuestProgress || {}).reduce((a, v) => a + (Number(v) || 0), 0);
  const beltCnt = (state.beltSlots || []).filter(Boolean).length;
  const estCnt = Object.values(state.homesteadState?.ownedEstates || {}).filter(Boolean).length;
  const discCnt = Object.values(state.discoveredLocations || {}).filter(Boolean).length + Object.values(state.worldDiscovery?.wayshrines || {}).filter(Boolean).length;
  const vocCnt = Object.values(state.vocationState?.unlocked || {}).filter(Boolean).length;
  const ms = state.mutationState || {}, unlRites = Object.values(ms.unlockedStrains || {}).filter(Boolean).length;
  const actRites = (ms.activeStrains || []).filter(Boolean).length;
  const maxStoneLvl = Math.max(1, state.loadout?.weapon?.level || 1, state.loadout?.armor?.level || 1, ...(state.bagSlots || []).map(x => x?.level || 1));
  const bestWildPet = Math.max(0, ...WILD_EVOLVING_PETS.filter(p => p.unlocked).map(p => p.level || 1));
  const killsWilds = state.pvpStats?.outerMarchesKills || 0;
  let eligible = false, progressTxt = '';
  if (qId === 'mq_ui_loadout') { eligible = !!(state.loadout?.weapon && (tf.switchedStyleSlot || totLvl > 25)); progressTxt = state.loadout?.weapon ? 'Toggle ⚔️/🏹/🔮 Slot' : 'Equip Weapon'; }
  else if (qId === 'mq_ui_artisan') { eligible = !!(tf.usedArtisan || state.bagArtisanMode || maxStoneLvl >= 2); progressTxt = `Max Stone +${maxStoneLvl}/+2`; }
  else if (qId === 'mq_ui_bank_crate') { const vCnt = (state.bank?.vaultItems || []).length; eligible = !!(tf.usedBankOrCrate || vCnt > 0); progressTxt = `Vault Stacks ${vCnt}/1`; }
  else if (qId === 'mq_ui_foot_chart') { eligible = discCnt >= 2 || bossCnt >= 1; progressTxt = `Charted ${discCnt}/2`; }
  else if (qId === 'mq_ui_belt_prayer') { eligible = beltCnt >= 1 || (sk.prayer?.level || 1) >= 5; progressTxt = `Belt ${beltCnt}/1 • Pray ${sk.prayer?.level || 1}/5`; }
  else if (qId === 'mq_first_crucible') { eligible = (state.stage?.tier || 0) >= 10 || bossCnt >= 10 || totLvl >= 100; progressTxt = `Total Lvl ${totLvl}/100`; }
  else if (qId === 'mq_vault_ancients') { eligible = bossCnt >= 6 || maxTier >= 2; progressTxt = `Bosses ${bossCnt}/6 • Tier ${maxTier}/2`; }
  else if (qId === 'mq_first_guild') { eligible = guildsCnt >= 1 && trialsCnt >= 1; progressTxt = `Guilds ${guildsCnt}/1 • Trials ${trialsCnt}/1`; }
  else if (qId === 'mq_druids_sash') { const mx = Math.max(sk.herblore?.level || 1, sk.cooking?.level || 1); eligible = mx >= 30 && beltCnt >= 3; progressTxt = `Skill ${mx}/30 • Belt ${beltCnt}/3`; }
  else if (qId === 'mq_vocation_awaken') { eligible = vocCnt >= 2 || Boolean(state.loadout?.weapon?.vocationId); progressTxt = `Vocations ${vocCnt}/2`; }
  else if (qId === 'mq_trials_caldera') { eligible = bossCnt >= 25 && maxTier >= 4; progressTxt = `Bosses ${bossCnt}/25 • Tier ${maxTier}/4`; }
  else if (qId === 'mq_wild_menagerie') { eligible = (sk.beastmastery?.level || 1) >= 40 && bestWildPet >= 30; progressTxt = `BM ${sk.beastmastery?.level || 1}/40 • Pet +${bestWildPet}/+30`; }
  else if (qId === 'mq_second_estate') { const hT = state.stage?.houseTier || 1; eligible = estCnt >= 2 && hT >= 2; progressTxt = `Estates ${estCnt}/2 • Cabin T${hT}/2`; }
  else if (qId === 'mq_oath_high_orders') { eligible = guildsCnt >= 4 && cmbLvl >= 75; progressTxt = `Guilds ${guildsCnt}/4 • Cmb ${cmbLvl}/75`; }
  else if (qId === 'mq_crimson_initiation') { eligible = killsWilds >= 1 && !!state.guildJoined?.dark_brethren; progressTxt = `Marches Kills ${killsWilds}/1`; }
  else if (qId === 'mq_pact_and_rite') { eligible = Boolean(state.abyssalState?.boundId) && unlRites >= 1; progressTxt = `Covenant ${state.abyssalState?.boundId ? 1 : 0}/1 • Rites ${unlRites}/1`; }
  else if (qId === 'mq_edicts_kingdoms') { eligible = estCnt >= 3 && bossCnt >= 60; progressTxt = `Estates ${estCnt}/3 • Bosses ${bossCnt}/60`; }
  else if (qId === 'mq_dragon_forged') { eligible = bossCnt >= 85 && maxTier >= 7; progressTxt = `Bosses ${bossCnt}/85 • Tier ${maxTier}/7`; }
  else if (qId === 'mq_chimera_sovereign') { eligible = actRites >= 2 && totLvl >= 1600; progressTxt = `Active Rites ${actRites}/2 • Lvl ${totLvl}/1600`; }
  else if (qId === 'mq_ruinous_awakening') { eligible = (state.unlockedBossFloors || []).includes(99) || (state.rebirthCount || 0) >= 1; progressTxt = `Fl.99 / Rebirth ${state.rebirthCount || 0}/1`; }
  return { eligible, claimed, progressTxt };
}

function computeCompendiumMasteryBonus() {
  if (typeof state === 'undefined' || !state.milestoneQuestsClaimed) return 0;
  return +(window.MILESTONE_QUESTS_CATALOG || []).reduce((sum, mq) => sum + (state.milestoneQuestsClaimed[mq.id] ? mq.masteryPct : 0), 0).toFixed(2);
}

function claimMilestoneQuestReward(qId) {
  const mq = (window.MILESTONE_QUESTS_CATALOG || []).find(x => x.id === qId);
  if (!mq) return;
  if (state.milestoneQuestsClaimed?.[qId]) { showToast(`Already claimed ${mq.name}!`, 'border-amber-400'); return; }
  const st = typeof window.getMilestoneQuestStatus === 'function' ? window.getMilestoneQuestStatus(qId) : { claimed: false, eligible: false, progressTxt: '' };
  if (st.claimed) { showToast(`Already claimed ${mq.name}!`, 'border-amber-400'); return; }
  if (!st.eligible) { showToast(`🔒 Requirement not met: ${mq.reqDesc} (${st.progressTxt})`, 'border-red-500'); return; }
  if (!state.milestoneQuestsClaimed) state.milestoneQuestsClaimed = {};
  if (!state.dust) state.dust = {};
  state.milestoneQuestsClaimed[qId] = true;
  const goldRwd = Number.isFinite(mq.gold) ? Math.max(0, mq.gold) : 0;
  state.gold = (Number.isFinite(state.gold) ? state.gold : 0) + goldRwd;
  Object.entries(mq.dust || {}).forEach(([dk, amt]) => {
    const addDust = Number.isFinite(amt) ? Math.max(0, amt) : 0;
    state.dust[dk] = (Number.isFinite(state.dust[dk]) ? state.dust[dk] : 0) + addDust;
  });
  if (typeof syncDustSlotsInBag === 'function') syncDustSlotsInBag();
  if (typeof computeTelemetry === 'function') computeTelemetry();
  if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
  const totM = typeof window.computeCompendiumMasteryBonus === 'function' ? window.computeCompendiumMasteryBonus() : 0;
  showToast(`📜 Completed ${mq.name}! Claimed ${mq.rewardDesc} (Compendium Mastery: +${totM}% All Stats)!`, 'border-emerald-500');
  if (typeof addLog === 'function') addLog(`[Milestone Quest] Claimed ${mq.name} -> ${mq.rewardDesc}!`, 'log');
  if (typeof updateHud === 'function') updateHud();
  if (typeof renderActiveTab === 'function') renderActiveTab();
}

function ensureLawlessFrontierBountyState() {
  if (typeof state === 'undefined') return null;
  if (!state.bountyState) {
    state.bountyState = {
      skullSec: 0, skullType: 'none', redSkullLevel: 0, whiteKills: 0, bountyPoints: 0,
      shieldSec: 0, tripGoldEarned: 0, plunderGold: 0, plunderMarks: 0,
      pendingEmblem: 0, rogueKills: 0, outlawJumps: 0, counterKills: 0,
      activeHuntTarget: null, activeBountyTask: null, radarTargets: []
    };
  }
  const bs = state.bountyState;
  if (!bs.skullType) bs.skullType = (bs.skullSec || 0) > 0 ? ((state.stage?.bloodEmblem || 0) > 0 ? 'red' : 'white') : 'none';
  if (typeof bs.redSkullLevel !== 'number') bs.redSkullLevel = Math.max(0, Math.min(10, state.stage?.bloodEmblem || 0));
  if (typeof bs.whiteKills !== 'number') bs.whiteKills = 0;
  if (typeof bs.bountyPoints !== 'number') bs.bountyPoints = 0;
  if (bs.activeBountyTask === undefined) bs.activeBountyTask = null;
  if (!Array.isArray(bs.radarTargets)) bs.radarTargets = [];
  return bs;
}

function refreshFrontierBountyRadar() {
  if (typeof state === 'undefined') return [];
  const bs = window.ensureLawlessFrontierBountyState();
  if (!bs) return [];
  const myCmb = typeof computePlayerCombatLevel === 'function' ? computePlayerCombatLevel().combatLevel : 50;
  const myPr = typeof computePlayerPowerRating === 'function' ? computePlayerPowerRating() : { total: 1000, bracketMin: 750, bracketMax: 1250 };
  const now = Date.now();
  const validPvpModes = new Set(['wilds', 'monster', 'boss', 'dungeon_contract']);

  const livePeers = Object.values(window._rsRelayPeers || {})
    .filter(p => p && p.name && (now - (p.ts || 0) <= 30000) && (!p.inSafeZone || validPvpModes.has(p.stageMode)))
    .map((p, idx) => {
      const pMode = validPvpModes.has(p.stageMode) ? p.stageMode : (p.inSafeZone ? 'calderon' : 'wilds');
      const pPower = Number(p.powerRating) || Math.max(100, Math.round((p.level || myCmb) * 28));
      const inRange = pPower >= myPr.bracketMin && pPower <= myPr.bracketMax;
      const sType = p.skullType === 'red' ? 'red' : (p.skullType === 'white' ? 'white' : (p.skulled ? 'red' : 'none'));
      const rLvl = sType === 'red' ? Math.max(1, Math.min(10, Number(p.redSkullLevel || p.emblem) || 1)) : 0;
      return {
        id: `live_${idx}_${p.name}`,
        name: p.name,
        race: p.raceId || 'nord',
        gender: p.gender || 'male',
        style: p.style || 'melee',
        stageMode: pMode,
        isWilds: pMode === 'wilds',
        isDungeonZone: pMode === 'monster' || pMode === 'boss' || pMode === 'dungeon_contract',
        gx: typeof p.gx === 'number' ? p.gx : 120,
        gy: typeof p.gy === 'number' ? p.gy : 115,
        skulled: sType !== 'none',
        skullType: sType,
        redSkullLevel: rLvl,
        emblem: rLvl,
        room: typeof p.room === 'number' ? p.room : 0,
        lvl: p.level || myCmb,
        powerRating: pPower,
        inPowerRange: inRange,
        sackGold: Number(p.sackGold) || 0,
        carriedGold: Number(p.carriedGold) || 0,
        sackMarks: sType === 'red' ? (10 + rLvl * 4) : 8,
        isLivePlayer: true
      };
    })
    .sort((a, b) => (Number(b.inPowerRange) - Number(a.inPowerRange)) || (Math.abs(a.powerRating - myPr.total) - Math.abs(b.powerRating - myPr.total)));

  bs.radarTargets = livePeers;
  return bs.radarTargets;
}

function bankFrontierPlunderInKingdom(silent = false) {
  const bs = window.ensureLawlessFrontierBountyState();
  if (!bs) return false;
  bs.tripGoldEarned = 0;
  const g = Math.max(0, Math.floor(Number(bs.plunderGold) || 0));
  const m = Math.max(0, Math.floor(Number(bs.plunderMarks) || 0));
  const e = Math.max(0, Math.floor(Number(bs.pendingEmblem) || 0));
  const hadSkull = (bs.skullSec || 0) > 0 || (bs.skullType && bs.skullType !== 'none');
  if (g <= 0 && m <= 0 && e <= 0 && !hadSkull) return false;
  bs.plunderGold = 0;
  bs.plunderMarks = 0;
  bs.pendingEmblem = 0;
  bs.skullSec = 0;
  bs.skullType = 'none';
  state.gold = (Number(state.gold) || 0) + g;
  state.bloodMarks = (Number(state.bloodMarks) || 0) + m;
  const prevEmb = Math.max(0, Number(state.stage.bloodEmblem) || 0);
  if (e > 0) {
    state.stage.bloodEmblem = Math.min(10, prevEmb + e);
    bs.redSkullLevel = state.stage.bloodEmblem;
  }
  if (!silent && (g > 0 || m > 0 || e > 0)) {
    showToast(`🏰 Safe Zone Extraction! Banked +${g.toLocaleString()} Plunder GP${m > 0 ? ', +' + m + ' Blood Marks' : ''}${e > 0 ? ' & Red Skull Lv.' + prevEmb + ' -> Lv.' + state.stage.bloodEmblem : ''}!`, 'border-emerald-400');
    if (typeof addLog === 'function') addLog(`[Safe Zone Extraction] Secured Plunder Sack: +${g.toLocaleString()} GP, +${m} Blood Marks, Red Skull Lv.${state.stage.bloodEmblem}.`, 'log');
  }
  return true;
}

function getCloudRelayConfig() {
  try {
    return Object.assign({ url: '', room: 'crucible-global', autoConnect: true }, JSON.parse(localStorage.getItem('runestone_cloud_relay_cfg_v1') || '{}'));
  } catch (e) {
    return { url: '', room: 'crucible-global', autoConnect: true };
  }
}

function saveCloudRelayConfig(patch) {
  const nxt = Object.assign(window.getCloudRelayConfig(), patch || {});
  localStorage.setItem('runestone_cloud_relay_cfg_v1', JSON.stringify(nxt));
  return nxt;
}

function getCloudRelayStatus() {
  const now = Date.now();
  Object.keys(window._rsRelayPeers || {}).forEach(k => {
    const p = window._rsRelayPeers[k];
    if (p && !p.offlineIdle && now - (p.ts || 0) > 25000) delete window._rsRelayPeers[k];
  });
  const ws = window._rsWsRelay;
  const wsState = ws ? (ws.readyState === 1 ? 'connected' : ws.readyState === 0 ? 'connecting' : 'disconnected') : 'local_only';
  return {
    wsState,
    peerCount: Object.keys(window._rsRelayPeers || {}).length,
    peers: Object.values(window._rsRelayPeers || {}),
    latencyMs: window._rsRelayMeta.latencyMs || 0,
    lastErr: window._rsRelayMeta.lastErr || '',
    msgCount: window._rsRelayMeta.msgCount || 0,
    cfg: window.getCloudRelayConfig()
  };
}

function processIncomingRelayEnvelope(raw) {
  let msg = raw;
  if (typeof raw === 'string') { try { msg = JSON.parse(raw); } catch (e) { return; } }
  if (!msg || typeof msg !== 'object') return;
  const myName = (typeof state !== 'undefined' && (state.activeAccountUser || state.identity?.name)) || '';
  const myKey = String(myName).toLowerCase().replace(/[^a-z0-9_-]/g, '');

  if (msg.type === 'PONG' && msg.ts) { window._rsRelayMeta.latencyMs = Math.max(1, Date.now() - msg.ts); return; }
  if (msg.type === 'ROOM_SNAPSHOT' && Array.isArray(msg.actors)) {
    const snapRoom = msg.roomKey || '';
    const activeNames = new Set();
    msg.actors.forEach(a => {
      if (!a || a.usernameKey === myKey) return;
      const nm = String(a.displayName || a.usernameKey || '').trim();
      if (!nm) return;
      activeNames.add(nm);
      window._rsRelayPeers[nm] = {
        name: nm, style: a.style || 'melee', level: a.combatLevel || 75, raceId: a.race || 'nord', gender: a.gender || 'male',
        stageMode: a.stageMode || 'calderon', roomKey: a.roomKey || snapRoom || 'calderon', gx: Number.isFinite(a.gx) ? a.gx : 66, gy: Number.isFinite(a.gy) ? a.gy : 66,
        offlineIdle: Boolean(!a.isOnline && a.simActive), isLivePeer: true, ts: Date.now()
      };
    });
    if (snapRoom) {
      Object.keys(window._rsRelayPeers || {}).forEach(k => {
        const p = window._rsRelayPeers[k];
        if (p && p.roomKey === snapRoom && !activeNames.has(k)) delete window._rsRelayPeers[k];
      });
    }
    return;
  }
  if (msg.type === 'PEER_OFFLINE_IDLE' && msg.usernameKey && msg.usernameKey !== myKey) {
    const hit = Object.values(window._rsRelayPeers || {}).find(p => String(p.name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '') === msg.usernameKey);
    if (hit) { hit.gx = msg.gx ?? hit.gx; hit.gy = msg.gy ?? hit.gy; hit.offlineIdle = Boolean(msg.simActive); hit.ts = Date.now(); }
    return;
  }
  if (msg.type === 'ROOM_SIM_TICK' && Array.isArray(msg.events) && typeof state !== 'undefined') {
    const curRoom = typeof window.getCurrentStageRoomKey === 'function' ? window.getCurrentStageRoomKey() : (state.stage?.mode || '');
    if (msg.roomKey === curRoom) {
      msg.events.forEach(ev => {
        if (!ev || ev.uKey === myKey) return;
        if (window._rsRelayPeers[ev.name]) {
          if (Number.isFinite(ev.gx)) window._rsRelayPeers[ev.name].gx = ev.gx;
          if (Number.isFinite(ev.gy)) window._rsRelayPeers[ev.name].gy = ev.gy;
          window._rsRelayPeers[ev.name].lastSwingMs = Date.now();
          window._rsRelayPeers[ev.name].offlineIdle = true;
        }
        if (state.combat && (state.stage?.mode === 'monster' || state.stage?.mode === 'abyssal_gate') && Number.isFinite(ev.hit) && ev.hit > 0) {
          state.combat.enemyHp = Math.max(1, (Number.isFinite(state.combat.enemyHp) ? state.combat.enemyHp : 100) - Math.round(ev.hit));
          if (Array.isArray(state.combat.hitsplats)) {
            state.combat.hitsplats.push({ val: Math.round(ev.hit), isPlayerTarget: false, color: '#38bdf8', ts: Date.now() });
            if (state.combat.hitsplats.length > 24) state.combat.hitsplats.shift();
          }
        }
      });
    }
    return;
  }
  if (msg.type === 'OFFLINE_SIM_FLUSH' && msg.delta && Number.isFinite(msg.delta.ticks) && msg.delta.ticks > 0 && typeof state !== 'undefined') {
    const d = msg.delta;
    if (Number.isFinite(d.gold) && d.gold > 0) state.gold = (Number(state.gold) || 0) + Math.round(d.gold);
    if (Number.isFinite(d.dust) && d.dust > 0 && state.dust) { state.dust.armor = (Number(state.dust.armor) || 0) + Math.round(d.dust); if (typeof syncDustSlotsInBag === 'function') syncDustSlotsInBag(); }
    const xpFn = typeof grantSkillXp === 'function' ? grantSkillXp : (typeof window.addSkillXp === 'function' ? window.addSkillXp : null);
    if (d.xp && typeof d.xp === 'object' && xpFn) {
      Object.entries(d.xp).forEach(([sk, amt]) => { if (Number.isFinite(amt) && amt > 0) xpFn(sk, Math.round(amt)); });
    }
    if (typeof showToast === 'function') showToast(`24/7 Cloud Sim synced (${d.ticks}s live in room): +${(d.kills || 0).toLocaleString()} kills, +${(d.gold || 0).toLocaleString()} GP!`, 'border-emerald-400');
    if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
    if (typeof updateHud === 'function') updateHud();
    return;
  }

  if (!msg.evtType) return;
  if (msg.msgId) {
    if (window._rsRelaySeenIds.has(msg.msgId)) return;
    window._rsRelaySeenIds.add(msg.msgId);
    if (window._rsRelaySeenIds.size > 400) window._rsRelaySeenIds.delete(window._rsRelaySeenIds.values().next().value);
  }
  if (msg.evtType === 'PING_ECHO' && msg.sender === myName && msg.ts) { window._rsRelayMeta.latencyMs = Math.max(1, Date.now() - msg.ts); return; }
  if (msg.sender === myName) return;
  window._rsRelayMeta.msgCount = (window._rsRelayMeta.msgCount || 0) + 1;

  if (msg.evtType === 'PRESENCE' && msg.payload?.actor && typeof msg.payload.actor.name === 'string' && msg.payload.actor.name.trim()) {
    const act = msg.payload.actor;
    window._rsRelayPeers[act.name] = { ...act, isLivePeer: true, ts: Date.now() };
    if (typeof state !== 'undefined') {
      if (!Array.isArray(state.publicPartyMembers)) state.publicPartyMembers = [];
      const idx = state.publicPartyMembers.findIndex(p => p.name === act.name);
      if (idx >= 0) state.publicPartyMembers[idx] = act; else if (state.publicPartyMembers.length < 3) state.publicPartyMembers.push(act);
      if (state.bountyState && typeof window.refreshFrontierBountyRadar === 'function') window.refreshFrontierBountyRadar();
    }
  } else if (msg.evtType === 'CHAT' && msg.payload?.text && typeof state !== 'undefined' && Array.isArray(state.logs)) {
    if (msg.payload.source === 'discord' && Number(msg.ts || 0) > (window._rsLastDiscordChatTs || 0)) window._rsLastDiscordChatTs = Number(msg.ts);
    state.logs.push({ time: new Date().toTimeString().split(' ')[0], chan: msg.payload.chan || 'general', text: msg.payload.text });
    if (state.logs.length > 80) state.logs.shift();
    if (state.activeTab === 'chat' && typeof renderActiveTab === 'function') renderActiveTab();
    if (state.classicUiMode && typeof renderClassicMinimapAndOrbs === 'function') renderClassicMinimapAndOrbs();
  } else if (msg.evtType === 'GE_LISTING' && msg.payload?.listing && typeof state !== 'undefined' && Array.isArray(state.geListings)) {
    if (!state.geListings.some(x => x.id === msg.payload.listing.id)) {
      state.geListings.unshift(msg.payload.listing); if (state.geListings.length > 25) state.geListings.pop();
      if (state.activeTab === 'market' && typeof renderActiveTab === 'function') renderActiveTab();
    }
  } else if (msg.evtType === 'TRADE_COMPLETE' && msg.payload?.target === myName && typeof state !== 'undefined') {
    const gpRaw = Number(msg.payload.gold);
    const gp = (Number.isFinite(gpRaw) && gpRaw > 0) ? Math.floor(gpRaw) : 0;
    if (gp > 0) state.gold = (Number(state.gold) || 0) + gp;
    if (typeof showToast === 'function') showToast(`Received Player Trade from ${msg.sender} (+${gp.toLocaleString()} GP)!`, 'border-emerald-500');
    if (typeof updateHud === 'function') updateHud();
  } else if (msg.evtType === 'CLAN_SHARE' && typeof state !== 'undefined' && state.clan) {
    const reqShares = Math.max(1, state.clan.dailySharesRequired || 10);
    state.clan.dailySharesCompleted = Math.min(reqShares, (state.clan.dailySharesCompleted || 0) + 1);
    state.clan.integrity = Math.round((state.clan.dailySharesCompleted / reqShares) * 100);
    if (state.activeTab === 'clan' && typeof renderActiveTab === 'function') renderActiveTab();
  } else if (msg.evtType === 'CLAN_BOSS_HIT' && msg.payload?.dmg && typeof state !== 'undefined' && state.clan) {
    const dmgRaw = Number(msg.payload.dmg);
    if (Number.isFinite(dmgRaw) && dmgRaw > 0) {
      state.clan.bossHp = Math.max(1, (Number(state.clan.bossHp) || 500000) - Math.floor(dmgRaw));
      if (state.activeTab === 'clan' && typeof renderActiveTab === 'function') renderActiveTab();
    }
  } else if (msg.evtType === 'BOUNTY_SKULL_PING' && msg.payload && typeof window.refreshFrontierBountyRadar === 'function') {
    window.refreshFrontierBountyRadar();
  }
}

function disconnectCloudRelay(manual = true) {
  clearTimeout(window._rsWsReconnectTimer);
  if (manual) window.saveCloudRelayConfig({ autoConnect: false });
  if (window._rsWsRelay) {
    try { window._rsWsRelay.onclose = null; window._rsWsRelay.close(); } catch (e) {}
    window._rsWsRelay = null;
  }
  window._rsRelayMeta.status = 'local_only';
  if (typeof state !== 'undefined' && state.activeTab === 'settings' && typeof renderActiveTab === 'function') renderActiveTab();
}

function isRuneStoneLocalDevOrigin() {
  try {
    const proto = String((typeof window !== 'undefined' && window.location && window.location.protocol) || '');
    const host = String((typeof window !== 'undefined' && window.location && window.location.hostname) || '').toLowerCase();
    return proto === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch (e) { return false; }
}
if (typeof window !== 'undefined') window.isRuneStoneLocalDevOrigin = isRuneStoneLocalDevOrigin;

function connectCloudRelay(urlOverride) {
  clearTimeout(window._rsWsReconnectTimer);
  const cfg = window.getCloudRelayConfig();
  const isFileProtocol = typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
  const rawUrl = (urlOverride !== undefined ? urlOverride : cfg.url || '').trim();
  if (!rawUrl || isFileProtocol || /^file:/i.test(rawUrl)) { window.disconnectCloudRelay(false); return false; }
  const lowUrl = rawUrl.toLowerCase();
  if (!lowUrl.startsWith('wss://') && !lowUrl.startsWith('ws://')) {
    window._rsRelayMeta.lastErr = 'Relay URL must start with wss:// or ws://';
    if (typeof showToast === 'function') showToast('Relay URL must start with wss:// or ws://', 'border-red-500');
    return false;
  }
  let resolvedUrl = rawUrl;
  const isHttpsPage = typeof window !== 'undefined' && window.location && window.location.protocol === 'https:';
  if (isHttpsPage && /^ws:\/\//i.test(resolvedUrl)) {
    if (/^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(resolvedUrl)) {
      window._rsRelayMeta.lastErr = 'Insecure ws:// local relay blocked on HTTPS page (use wss://)';
      if (typeof showToast === 'function') showToast('Use a wss:// relay URL on HTTPS pages', 'border-red-500');
      return false;
    }
    resolvedUrl = resolvedUrl.replace(/^ws:\/\//i, 'wss://');
  }
  const activeRoom = (typeof window.getCurrentStageRoomKey === 'function' && typeof state !== 'undefined' && state.charCreated) ? window.getCurrentStageRoomKey() : (cfg.room || 'calderon');
  const uName = String((typeof state !== 'undefined' && (state.activeAccountUser || state.identity?.name)) || '').trim();
  if (!uName) return false;
  const uKey = uName.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  window.saveCloudRelayConfig({ url: resolvedUrl, autoConnect: true });
  if (window._rsWsRelay) { try { window._rsWsRelay.onclose = null; window._rsWsRelay.close(); } catch (e) {} }
  try {
    const sep = resolvedUrl.includes('?') ? '&' : '?';
    let storedWsTok = '';
    try { storedWsTok = localStorage.getItem('runestone_cloud_session_token_v1') || ''; } catch (e) {}
    const wsTok = window._rsCloudSessionToken || storedWsTok;
    const ws = new WebSocket(`${resolvedUrl}${sep}room=${encodeURIComponent(activeRoom)}&user=${encodeURIComponent(uKey)}${wsTok ? '&token=' + encodeURIComponent(wsTok) : ''}`);
    window._rsWsRelay = ws; window._rsWsConnectedRoom = activeRoom;
    window._rsRelayMeta.status = 'connecting'; window._rsRelayMeta.lastErr = '';
    ws.onopen = () => {
      if (window._rsWsRelay !== ws) return;
      window._rsRelayMeta.status = 'connected'; window._rsRelayMeta.reconnectAttempts = 0;
      const tel = typeof computeTelemetry === 'function' ? computeTelemetry() : { maxHit: 18, atkSpeedSec: 2.2 };
      try {
        ws.send(JSON.stringify({
          type: 'ACTOR_HEARTBEAT', usernameKey: uKey, claimOfflineDelta: true,
          payload: { name: uName, stageMode: state?.stage?.mode || 'calderon', gx: state?.stage?.playerTile?.x ?? 66, gy: state?.stage?.playerTile?.y ?? 66, race: state?.identity?.race || 'nord', gender: state?.identity?.gender || 'male', style: state?.loadout?.style || 'melee', weaponTier: state?.loadout?.weapon?.tier || 1, armorTier: state?.loadout?.armor?.tier || 1, maxHit: tel.maxHit || 18, atkIntervalMs: Math.round((tel.atkSpeedSec || 2.2) * 1000), isOnline: true, simActive: true }
        }));
      } catch (e) {}
      window.broadcastWorldEvent('PING_ECHO', { ping: true });
      if (typeof showToast === 'function') showToast(`Connected to 24/7 Live Room Server (${activeRoom})!`, 'border-emerald-400');
      if (typeof state !== 'undefined' && state.activeTab === 'settings' && typeof renderActiveTab === 'function') renderActiveTab();
    };
    ws.onmessage = (ev) => processIncomingRelayEnvelope(ev.data);
    ws.onerror = () => { window._rsRelayMeta.lastErr = 'WebSocket handshake/network error'; };
    ws.onclose = () => {
      if (window._rsWsRelay && window._rsWsRelay !== ws) return;
      window._rsWsRelay = null; window._rsRelayMeta.status = 'disconnected';
      const latestCfg = window.getCloudRelayConfig();
      if (latestCfg.autoConnect && latestCfg.url) {
        if (window._rsWsReconnectTimer) { clearTimeout(window._rsWsReconnectTimer); window._rsWsReconnectTimer = null; }
        const att = Math.min(5, (window._rsRelayMeta.reconnectAttempts || 0) + 1); window._rsRelayMeta.reconnectAttempts = att;
        window._rsWsReconnectTimer = setTimeout(() => window.connectCloudRelay(), Math.min(15000, 1500 * Math.pow(2, att - 1)));
      }
      if (typeof state !== 'undefined' && state.activeTab === 'settings' && typeof renderActiveTab === 'function') renderActiveTab();
    };
    return true;
  } catch (err) { window._rsRelayMeta.lastErr = err.message || 'Connection failed'; return false; }
}

function broadcastWorldEvent(evtType, payload) {
  const sender = (typeof state !== 'undefined' && (state.activeAccountUser || state.identity?.name)) || 'Adventurer';
  const env = { msgId: `${sender}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, evtType, payload, sender, room: window.getCloudRelayConfig().room, ts: Date.now() };
  window._rsRelaySeenIds.add(env.msgId);
  if (window._rsRelaySeenIds.size > 400) window._rsRelaySeenIds.delete(window._rsRelaySeenIds.values().next().value);
  if (window._rsMpChannel) {
    try { window._rsMpChannel.postMessage(env); } catch (e) {}
  }
  if (window._rsWsRelay && window._rsWsRelay.readyState === 1) {
    try { window._rsWsRelay.send(JSON.stringify(env)); } catch (e) {}
  }
}

function initLiveMultiplayerSyncEngine() {
  if (!window._rsMpChannel && typeof BroadcastChannel !== 'undefined') {
    try { const ch = new BroadcastChannel('runestone_world_sync_v1'); window._rsMpChannel = ch; ch.onmessage = (ev) => processIncomingRelayEnvelope(ev.data); } catch (e) {}
  }
  window.broadcastWorldEvent = broadcastWorldEvent;
  const getWorkerHttpBase = () => {
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') return '';
    const isNonWorkerScheme = (val) => /^(?:file|about|blob|data|chrome|chrome-extension|javascript):/i.test(String(val || '').trim());
    let raw = '';
    try {
      raw = String(localStorage.getItem('runestone_worker_http_url_v1') || '').trim();
      if (isNonWorkerScheme(raw)) {
        raw = '';
        try { localStorage.removeItem('runestone_worker_http_url_v1'); } catch (_rmErr) {}
      }
    } catch (e) {}
    const relayUrl = String((typeof window.getCloudRelayConfig === 'function' ? window.getCloudRelayConfig()?.url : '') || '').trim();
    const digestUrl = String(window._rsDigestWorkerUrl || '').trim();
    const candidates = [raw, relayUrl, digestUrl];
    const u = candidates.find((item) => item && !isNonWorkerScheme(item) && /^(?:https?:\/\/|wss?:\/\/)/i.test(item)) || '';
    if (!u) return '';
    const isHttpsPage = typeof window !== 'undefined' && window.location && window.location.protocol === 'https:';
    if (/^https?:\/\//i.test(u)) {
      if (isHttpsPage && /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(u)) return '';
      return u.replace(/\/(?:ws|party\/[^?]*|api\/.*)$/i, '').replace(/\/+$/, '');
    }
    if (!/^wss?:\/\//i.test(u)) return '';
    if (isHttpsPage && /^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(u)) return '';
    return u.replace(/^wss:/i, 'https:').replace(/^ws:/i, isHttpsPage ? 'https:' : 'http:').replace(/\/(?:ws|party\/[^?]*).*$/i, '').replace(/\/+$/, '');
  };
  window.getRuneStoneWorkerHttpBase = getWorkerHttpBase;
  window.cloudAuthLoginOrRegister = async function (username, password, mode = 'login', extraOpts = {}) {
    const httpBase = getWorkerHttpBase(); if (!httpBase) return { ok: false, unconfigured: true };
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
    try {
      let saveObj = {};
      try { const rawS = JSON.parse(localStorage.getItem('runestone_save_v2') || '{}'); if (rawS && typeof rawS === 'object' && !Array.isArray(rawS)) saveObj = rawS; } catch (e) {}
      const opts = (extraOpts && typeof extraOpts === 'object') ? extraOpts : {};
      const recoveryEmail = String(opts.recoveryEmail || opts.recovery_email || opts.email || '').trim().slice(0, 120);
      const authPayload = { username, password, mode, saveData: saveObj };
      if (recoveryEmail) authPayload.recoveryEmail = recoveryEmail;
      const res = await fetch(`${httpBase}/api/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(authPayload), ...(ctrl ? { signal: ctrl.signal } : {}) });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (data?.ok && data.sessionToken) {
        window._rsCloudSessionToken = data.sessionToken;
        try { localStorage.setItem('runestone_cloud_session_token_v1', data.sessionToken); } catch (e) {}
      }
      if (data?.ok && data.hiscore && typeof data.hiscore === 'object' && typeof state !== 'undefined' && state) {
        const hsKey = String(data.hiscore.username_key || data.username || username || '').trim().toLowerCase();
        if (hsKey) {
          if (!state.hiscoresBoard || typeof state.hiscoresBoard !== 'object') state.hiscoresBoard = {};
          const prevHs = state.hiscoresBoard[hsKey] || {};
          const rawSkills = (data.hiscore.skills_json && typeof data.hiscore.skills_json === 'object') ? data.hiscore.skills_json : {};
          const ext = (rawSkills._rs_metrics && typeof rawSkills._rs_metrics === 'object') ? rawSkills._rs_metrics : {};
          const cleanSkills = Object.assign({}, rawSkills);
          delete cleanSkills._rs_metrics;
          state.hiscoresBoard[hsKey] = Object.assign({}, prevHs, {
            name: data.hiscore.display_name || data.username || username || prevHs.name || hsKey,
            race: ext.race || prevHs.race || 'nord',
            combatLevel: Number(data.hiscore.combat_level ?? prevHs.combatLevel ?? 3),
            overall: Number(data.hiscore.total_level ?? prevHs.overall ?? 21),
            overallXp: Number(data.hiscore.total_xp ?? prevHs.overallXp ?? 0),
            power_rating: Number(ext.power_rating ?? prevHs.power_rating ?? 0),
            pvp_pickpockets: Number(ext.pvp_pickpockets ?? prevHs.pvp_pickpockets ?? 0),
            pvpPickpocketGold: Number(ext.pvpPickpocketGold ?? prevHs.pvpPickpocketGold ?? 0),
            outer_kills: Number(ext.outer_kills ?? prevHs.outer_kills ?? 0),
            duels_won: Number(ext.duels_won ?? prevHs.duels_won ?? 0),
            pet_battles_won: Number(ext.pet_battles_won ?? prevHs.pet_battles_won ?? 0),
            boss_floors: Number(ext.boss_floors ?? prevHs.boss_floors ?? 0),
            rebirths: Number(ext.rebirths ?? prevHs.rebirths ?? 0),
            abyssal_gates: Number(ext.abyssal_gates ?? prevHs.abyssal_gates ?? 0),
            collections: Number(ext.collections ?? prevHs.collections ?? 0),
            shipwright: Number(ext.shipwright ?? prevHs.shipwright ?? 0),
            boss_kills: Number(data.hiscore.boss_kills ?? prevHs.boss_kills ?? 0),
            bounties_claimed: Number(data.hiscore.bounty_kills ?? prevHs.bounties_claimed ?? 0),
            pvp_kills: Number(data.hiscore.pvp_kills ?? prevHs.pvp_kills ?? 0),
            skills: Object.keys(cleanSkills).length > 0 ? cleanSkills : (prevHs.skills || {}),
            updatedAt: Date.now()
          });
          try { localStorage.setItem('runestone_hiscores_v1', JSON.stringify(state.hiscoresBoard)); } catch (e) {}
        }
      }
      if (data?.ok && data.profile?.save_json && typeof data.profile.save_json === 'object' && !Array.isArray(data.profile.save_json) && Object.keys(data.profile.save_json).length > 0) {
        const merged = Object.assign({}, data.profile.save_json, { stageMode: data.profile.stage_mode || data.profile.save_json.stageMode, playerTileX: data.profile.gx ?? data.profile.save_json.playerTileX, playerTileY: data.profile.gy ?? data.profile.save_json.playerTileY });
        try { localStorage.setItem('runestone_save_v2', JSON.stringify(merged)); } catch (e) {}
        try {
          const accKey = String(data.username || username || '').trim().toLowerCase();
          if (accKey) {
            const rawAccs = JSON.parse(localStorage.getItem('runestone_accounts_v2') || '{}');
            if (rawAccs && typeof rawAccs === 'object' && !Array.isArray(rawAccs)) {
              const prevAcc = rawAccs[accKey] || { username: data.username || username || accKey, password: '' };
              rawAccs[accKey] = Object.assign({}, prevAcc, { username: data.username || prevAcc.username, saveData: merged, _fromCloud: true });
              localStorage.setItem('runestone_accounts_v2', JSON.stringify(rawAccs));
            }
          }
        } catch (e) {}
        if (typeof loadGameStateFromStorage === 'function') loadGameStateFromStorage();
        if (data.claimedDelta?.ticks > 0) processIncomingRelayEnvelope({ type: 'OFFLINE_SIM_FLUSH', delta: data.claimedDelta });
      }
      return data;
    } catch (e) { return { ok: false, error: e?.message || 'Auth request failed' }; } finally { if (tid) clearTimeout(tid); }
  };
  window.syncCloudProfileToWorker = async function (opts = {}) {
    const httpBase = getWorkerHttpBase(); if (!httpBase || typeof state === 'undefined' || !state.charCreated) return null;
    const roomKey = typeof window.getCurrentStageRoomKey === 'function' ? window.getCurrentStageRoomKey() : (state.stage?.mode || 'calderon');
    const tel = typeof computeTelemetry === 'function' ? computeTelemetry() : { maxHit: 18, atkSpeedSec: 2.2 };
    const cmb = typeof computePlayerCombatLevel === 'function' ? computePlayerCombatLevel() : { combatLevel: 3 };
    const uName = String(state.activeAccountUser || state.identity?.name || '').trim();
    if (!uName) return null;
    let saveObj = {};
    try {
      saveObj = JSON.parse(localStorage.getItem('runestone_save_v2') || '{}');
    } catch (e) { saveObj = {}; }
    if ((!saveObj || typeof saveObj !== 'object' || Array.isArray(saveObj) || Object.keys(saveObj).length === 0) && typeof saveGameStateToStorage === 'function') {
      try {
        saveGameStateToStorage(true);
        saveObj = JSON.parse(localStorage.getItem('runestone_save_v2') || '{}');
      } catch (_sErr) {}
    }
    if (typeof syncGlobalHiscoresLedger === 'function') {
      try { syncGlobalHiscoresLedger(false); } catch (e) {}
    }
    let hiscoreObj = (window._rsPendingHiscorePayload && typeof window._rsPendingHiscorePayload === 'object' && !Array.isArray(window._rsPendingHiscorePayload))
      ? Object.assign({}, window._rsPendingHiscorePayload)
      : null;
    if (!hiscoreObj && state.skills && typeof state.skills === 'object') {
      let totLvl = 0, totXp = 0;
      const skillMap = {};
      (typeof SKILLS_LIST !== 'undefined' ? SKILLS_LIST : []).forEach((s) => {
        const lv = state.skills[s.id]?.level || 1;
        const xp = Math.floor(state.skills[s.id]?.xp || 0);
        totLvl += lv;
        totXp += xp;
        skillMap[s.id] = { level: lv, xp };
      });
      const pStats = state.pvpStats || {};
      const bossTotal = state.bossKills ? Object.values(state.bossKills).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
      hiscoreObj = {
        combat_level: cmb.combatLevel || 3,
        total_level: totLvl > 0 ? totLvl : 21,
        total_xp: totXp,
        boss_kills: Number(bossTotal) || 0,
        bounty_kills: Math.max(Number(pStats.bountiesClaimed) || 0, Number(state.stage?.bountyKills) || 0),
        pvp_kills: (Number(pStats.outerMarchesKills) || 0) + (Number(pStats.duelsWon) || 0),
        skills_json: Object.assign({}, skillMap, { _rs_metrics: { race: state.identity?.race || 'nord' } })
      };
    }
    const boardEntry = state.hiscoresBoard?.[uName.toLowerCase()];
    const fallbackTotalLevel = Number.isFinite(Number(boardEntry?.overall)) ? Number(boardEntry.overall) : 21;
    const fallbackTotalXp = Number.isFinite(Number(boardEntry?.overallXp)) ? Number(boardEntry.overallXp) : 0;
    const resolvedPartyId = state.partyId || state.party?.id || null;
    const resolvedClanName = state.clan?.name || state.identity?.clan || null;
    const normalizedSave = (saveObj && typeof saveObj === 'object' && !Array.isArray(saveObj) && Object.keys(saveObj).length > 0)
      ? Object.assign({}, saveObj, { savedAt: Number.isFinite(Number(saveObj.savedAt)) ? Number(saveObj.savedAt) : Date.now() })
      : saveObj;
    const isLogoutFlag = Boolean(opts.isLogout);
    const keepaliveFlag = Boolean(opts.keepalive || isLogoutFlag);
    const body = {
      username: uName,
      roomKey, prevRoomKey: window._rsLastCloudSavedRoom || roomKey, stageMode: state.stage?.mode || 'calderon',
      gx: state.stage?.playerTile?.x ?? 66, gy: state.stage?.playerTile?.y ?? 66,
      combatLevel: cmb.combatLevel || 3,
      totalLevel: hiscoreObj?.total_level ?? fallbackTotalLevel,
      totalXp: hiscoreObj?.total_xp ?? fallbackTotalXp,
      autoActionMode: state.autoActionMode || 0,
      partyId: resolvedPartyId,
      clanName: resolvedClanName,
      isLogout: isLogoutFlag, simActive: Boolean(!isLogoutFlag && ((state.autoActionMode || 0) > 0 || ['monster', 'boss', 'dungeon_contract', 'abyssal_gate'].includes(state.stage?.mode))),
      actor: { race: state.identity?.race || 'nord', gender: state.identity?.gender || 'male', style: state.loadout?.style || 'melee', weaponTier: state.loadout?.weapon?.tier || 1, armorTier: state.loadout?.armor?.tier || 1, hp: state.combat?.hp || 1000, maxHp: state.combat?.maxHp || 1000, maxHit: tel.maxHit || 18, atkIntervalMs: Math.round((tel.atkSpeedSec || 2.2) * 1000), activeSkill: state.loadout?.style || 'melee', partyId: resolvedPartyId },
      saveData: normalizedSave,
      ...(hiscoreObj ? { hiscore: hiscoreObj } : {})
    };
    window._rsLastCloudSavedRoom = roomKey;
    const useAbort = !keepaliveFlag && typeof AbortController !== 'undefined';
    const ctrl = useAbort ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
    try {
      let storedTok = '';
      try { storedTok = localStorage.getItem('runestone_cloud_session_token_v1') || ''; } catch (e) {}
      const authTok = window._rsCloudSessionToken || storedTok;
      const saveHeaders = { 'Content-Type': 'application/json' };
      if (authTok) { saveHeaders['X-RS-Token'] = authTok; body.sessionToken = authTok; }
      const res = await fetch(`${httpBase}/api/save`, { method: 'POST', headers: saveHeaders, body: JSON.stringify(body), keepalive: keepaliveFlag, ...(ctrl ? { signal: ctrl.signal } : {}) });
      if (res.status === 401) { window._rsCloudSessionToken = ''; try { localStorage.removeItem('runestone_cloud_session_token_v1'); } catch (e) {} }
      const parsed = await res.json().catch(() => null);
      if (res.ok && parsed?.ok) {
        if (hiscoreObj) window._rsPendingHiscorePayload = null;
        try {
          const accKey = uName.toLowerCase();
          const parsedAccs = JSON.parse(localStorage.getItem('runestone_accounts_v2') || '{}');
          const rawAccs = (parsedAccs && typeof parsedAccs === 'object' && !Array.isArray(parsedAccs)) ? parsedAccs : {};
          if (accKey) {
            const existingAcc = (rawAccs[accKey] && typeof rawAccs[accKey] === 'object' && !Array.isArray(rawAccs[accKey]))
              ? rawAccs[accKey]
              : { username: uName, password: '' };
            rawAccs[accKey] = Object.assign({}, existingAcc, { username: existingAcc.username || uName, saveData: normalizedSave, updatedAt: Date.now(), _fromCloud: true });
            localStorage.setItem('runestone_accounts_v2', JSON.stringify(rawAccs));
          }
        } catch (_qErr) {}
      }
      return parsed;
    } catch (e) { return null; } finally { if (tid) clearTimeout(tid); }
  };
  if (!window._rsCloudUnloadBound && typeof window.addEventListener === 'function') {
    window._rsCloudUnloadBound = true;
    const flushHandoff = () => {
      if (typeof saveGameStateToStorage === 'function') saveGameStateToStorage(true);
      if (typeof window.syncCloudProfileToWorker === 'function') window.syncCloudProfileToWorker({ isLogout: true, keepalive: true });
    };
    window.addEventListener('pagehide', flushHandoff);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushHandoff(); });
  }
  const cfg = window.getCloudRelayConfig();
  const isFileOrigin = typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
  if (!isFileOrigin && cfg.autoConnect && cfg.url && !/^file:/i.test(String(cfg.url).trim()) && !window._rsWsRelay) window.connectCloudRelay(cfg.url);
  if (!window._rsPresenceHeartbeatTimer) {
    window._rsPresenceHeartbeatTimer = setInterval(() => {
      if (typeof state === 'undefined' || !state.charCreated) return;
      if (window._rsWasLoggedIn && !state.isLoggedIn && typeof window.syncCloudProfileToWorker === 'function') window.syncCloudProfileToWorker({ isLogout: true });
      window._rsWasLoggedIn = Boolean(state.isLoggedIn);
      if (!state.isLoggedIn) return;
      if (((window._rsCloudSaveTick = (window._rsCloudSaveTick || 0) + 1) % 5) === 0 && typeof window.syncCloudProfileToWorker === 'function') window.syncCloudProfileToWorker({ isLogout: false });
      const curRoom = typeof window.getCurrentStageRoomKey === 'function' ? window.getCurrentStageRoomKey() : (state.stage?.mode || 'calderon');
      if (window._rsWsRelay && window._rsWsRelay.readyState === 1 && window._rsWsConnectedRoom && window._rsWsConnectedRoom !== curRoom) {
        window.connectCloudRelay(); return;
      }
      const docEv = typeof evaluateRelicDoctrineBuild === 'function' ? evaluateRelicDoctrineBuild(state.loadout?.relics) : { mode: 'pure', primaryCond: 'bleed', secondaryCond: null };
      const bs = typeof window.ensureLawlessFrontierBountyState === 'function' ? window.ensureLawlessFrontierBountyState() : null;
      const inSafe = typeof isPlayerInSafeZone === 'function' ? isPlayerInSafeZone() : (state.stage.mode === 'home' || state.stage.mode === 'guild');
      const pr = typeof computePlayerPowerRating === 'function' ? computePlayerPowerRating() : { total: 1000 };
      const sType = (bs && (bs.skullSec || 0) > 0 && bs.skullType !== 'none') ? bs.skullType : 'none';
      const rLvl = sType === 'red' ? Math.max(1, Math.min(10, bs.redSkullLevel || state.stage?.bloodEmblem || 1)) : (state.stage?.bloodEmblem || 0);
      const uName = String(state.activeAccountUser || state.identity?.name || '').trim();
      if (!uName) return;
      const tel = typeof computeTelemetry === 'function' ? computeTelemetry() : { maxHit: 18, atkSpeedSec: 2.2 };
      window.broadcastWorldEvent('PRESENCE', {
        actor: {
          name: uName, style: state.loadout?.style || 'melee', level: typeof computePlayerCombatLevel === 'function' ? computePlayerCombatLevel().combatLevel : 75,
          powerRating: pr.total, raceId: state.identity?.race || 'nord', gender: state.identity?.gender || 'male', godId: state.identity?.god || 'malzorak',
          buildMode: docEv.mode, primaryCond: docEv.primaryCond, secondaryCond: docEv.secondaryCond, inSafeZone: inSafe,
          stageMode: state.stage?.mode || 'home', roomKey: curRoom, gx: state.stage?.playerTile?.x ?? 66, gy: state.stage?.playerTile?.y ?? 66,
          room: state.stage?.mode === 'boss' ? (state.selectedBossFloor || 1) : (state.stage?.mode === 'dungeon_contract' ? (state.stage?.contractFloor || 1) : (state.stage?.tier ?? 0)),
          skulled: sType !== 'none', skullType: sType, redSkullLevel: rLvl, emblem: state.stage?.bloodEmblem || 0,
          sackGold: bs ? (bs.plunderGold || 0) : 0, carriedGold: Math.max(0, Math.floor(state.gold || 0))
        }
      });
      if (window._rsWsRelay && window._rsWsRelay.readyState === 1) {
        const uKey = String(uName).toLowerCase().replace(/[^a-z0-9_-]/g, '');
        try { window._rsWsRelay.send(JSON.stringify({ type: 'ACTOR_HEARTBEAT', usernameKey: uKey, payload: { name: uName, stageMode: state.stage?.mode || 'calderon', gx: state.stage?.playerTile?.x ?? 66, gy: state.stage?.playerTile?.y ?? 66, race: state.identity?.race || 'nord', gender: state.identity?.gender || 'male', style: state.loadout?.style || 'melee', weaponTier: state.loadout?.weapon?.tier || 1, armorTier: state.loadout?.armor?.tier || 1, maxHit: tel.maxHit || 18, atkIntervalMs: Math.round((tel.atkSpeedSec || 2.2) * 1000), isOnline: true, simActive: true } })); } catch (e) {}
      }
    }, 4000);
  }
}

function normalizeGodId(godId) {
  const legacyMap = {
    guthirk: 'guthix',
    banjos: 'bandos',
    xar: 'zaros',
    vespera: 'seren',
    soladorn: 'saradomin',
    malzorak: 'zamorak',
    avidon: 'armadyl'
  };
  return legacyMap[godId] || godId || 'zamorak';
}

function getSheogorathDualAspect(nowMs) {
  const ts = typeof nowMs === 'number' ? nowMs : Date.now();
  const sec = Math.floor(ts / 1000);
  const phase = Math.floor(sec / 30) % 2;
  const remainingSec = 30 - (sec % 30);
  if (phase === 0) {
    return {
      id: 'bale',
      name: 'Bale',
      title: 'Frenzied Flame',
      icon: '🔥',
      remainingSec,
      summary: '+16% Max Hit, +12% Crit Dmg, +4 Frenzy/Burn stacks, -8% Fortification'
    };
  }
  return {
    id: 'orthos',
    name: 'Orthos',
    title: 'Gray Law',
    icon: '💎',
    remainingSec,
    summary: '+18% Min Hit Floor, +12% Fortification Soak, +4 Stasis/Petrify stacks'
  };
}

function applyPantheonAndSixteenCovenantsCatalog() {
  if (window._rsPantheon16CovenantsApplied) return true;

  const godUpdates = {
    guthirk: { id: 'guthix', name: 'Fallow', oldHuman: 'Guthrik' },
    guthix: { id: 'guthix', name: 'Fallow', oldHuman: 'Guthrik' },
    banjos: { id: 'bandos', name: 'Wroth', oldHuman: 'Gorrak' },
    bandos: { id: 'bandos', name: 'Wroth', oldHuman: 'Gorrak' },
    xar: { id: 'zaros', name: 'Nil', oldHuman: 'Nil' },
    zaros: { id: 'zaros', name: 'Nil', oldHuman: 'Nil' },
    vespera: { id: 'seren', name: 'Cyrene', oldHuman: 'Cyrene' },
    seren: { id: 'seren', name: 'Cyrene', oldHuman: 'Cyrene' },
    soladorn: { id: 'saradomin', name: 'Solon', oldHuman: 'Saradorn' },
    saradomin: { id: 'saradomin', name: 'Solon', oldHuman: 'Saradorn' },
    malzorak: { id: 'zamorak', name: 'Raze', oldHuman: 'Malzorak' },
    zamorak: { id: 'zamorak', name: 'Raze', oldHuman: 'Malzorak' },
    avidon: { id: 'armadyl', name: 'Kestrel', oldHuman: 'Avelon' },
    armadyl: { id: 'armadyl', name: 'Kestrel', oldHuman: 'Avelon' }
  };

  if (typeof GODS !== 'undefined' && Array.isArray(GODS)) {
    GODS.forEach(g => {
      const u = godUpdates[g.id];
      if (!u) return;
      g.id = u.id;
      g.name = u.name;
      if (g.names) g.names.human = u.name;
      if (g.desc && u.oldHuman !== u.name) g.desc = g.desc.split(u.oldHuman).join(u.name);
    });
  }

  window.CHIMERIC_GOD_BRIDGES_CATALOG = {
    guthix: { name: 'Chimeric Bridge: Edict of Living Equilibrium (Fallow)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Fallow sutures your odd pair via Blight/Parasitic harmony (+2.63x Burst & +12% Party Sustain).' },
    bandos: { name: 'Chimeric Bridge: Chord of the Meat-Grinder (Wroth)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Wroth welds your odd pair via Kinetic/Hemorrhage force (+2.63x Burst & +18% Boss Armor Pen).' },
    zaros: { name: 'Chimeric Bridge: Harmonic of Empty Fate (Nil)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Nil threads your odd pair via Ruin/Curse inevitability (+2.63x Burst & +15% Execute Potency).' },
    seren: { name: 'Chimeric Bridge: Spire of Refracted Glass (Cyrene)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Cyrene refracts your odd pair via Shatter/Tempest crystal (+2.63x Burst & +15% Min Hit Floor).' },
    saradomin: { name: 'Chimeric Bridge: Sanctuary of the White Boot (Solon)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Solon binds your odd pair in Bastion/Kinetic law (+2.63x Burst & +15% Party Fortification).' },
    zamorak: { name: 'Chimeric Bridge: Crucible of Stolen Blood (Raze)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Raze ignites your odd pair in Pyre/Martyr fury (+2.63x Burst & +18% Crit/Detonation Amp).' },
    armadyl: { name: 'Chimeric Bridge: Tailwind of the High Eyrie (Kestrel)', desc: '92% Asymmetric 4P Capstone (3P+1H / 1P+3H): Kestrel accelerates your odd pair via Precision/Tempest gale (+2.63x Burst & +12% Party Flurry).' }
  };

  if (typeof ALL_PRAYERS_CATALOG !== 'undefined' && Array.isArray(ALL_PRAYERS_CATALOG)) {
    const prayerRenames = {
      verdant_renewal: 'Verdant Renewal (Fallow 35)',
      sundering_roar: 'Sundering Roar (Wroth 65)',
      curse_empty_fate: 'Curse of Empty Fate (Nil 65)',
      prismatic_shatter: 'Prismatic Shatter (Cyrene 65)',
      divine_retribution: 'Divine Retribution (Solon 65)',
      flames_of_ruin: 'Flames of Ruin (Raze 65)',
      stormcallers_eye: "Stormcaller's Eye (Kestrel 65)"
    };
    ALL_PRAYERS_CATALOG.forEach(p => {
      if (prayerRenames[p.id]) p.name = prayerRenames[p.id];
    });
  }

  const wsUpdates = {
    akatosh: ['Akaros', 'Akaros (Dragon-God of Time & Crucible Wyrm)'],
    arkay: ['Ankou', 'Ankou (Warden of Burials & Rites)'],
    dibella: ['Charis', 'Charis (Muse of Grace & Super-Crits)'],
    julianos: ['Metis', 'Metis (Arbiter of Logic & Alchemy)'],
    kynareth: ['Imber', 'Imber (Sovereign of Wind & Velocity)'],
    mara: ['Vesta', 'Vesta (Mother of Sanctuary & Hearth)'],
    stendarr: ['Fortis', 'Fortis (Paladin of Righteous Might)'],
    zenithar: ['Kovar', 'Kovar (Forgemaster of Anvils & Vaults)'],
    talos: ['Marduk', 'Marduk (Ascended Hero-God of Conquest)']
  };
  if (typeof WAYSHRINES_DATA !== 'undefined' && Array.isArray(WAYSHRINES_DATA)) {
    WAYSHRINES_DATA.forEach(w => {
      const u = wsUpdates[w.id];
      if (!u) return;
      w.name = u[1];
      if (w.names) w.names.human = u[0];
    });
  }

  const covUpdates = {
    azura: ['Hespera', 'Twilight & Blind Glare'],
    boethiah: ['Iscar', 'Plots & Unseen Strikes'],
    clavicus: ['Obolus', 'Bargains & High-Cast'],
    hircine: ['Kern', 'The Great Hunt & Pack'],
    malacath: ['Skarn', 'The Spurned & Thorns'],
    dagon: ['Tarhun', 'Cataclysm & Ruin'],
    meridia: ['Oriel', 'Infinite Radiance & Overcharge'],
    molag_bal: ['Domar', 'Domination & Chains'],
    nocturnal: ['Sable', 'Night & Thieving Monopoly'],
    peryite: ['Murrain', 'Pestilence & Contagion'],
    sanguine: ['Ichor', 'Blood-Revelry & Crimson Ward'],
    vaermina: ['Mara', 'Nightmares & Pale Sleep']
  };
  if (typeof ABYSSAL_COVENANTS_DATA !== 'undefined' && Array.isArray(ABYSSAL_COVENANTS_DATA)) {
    ABYSSAL_COVENANTS_DATA.forEach(c => {
      const u = covUpdates[c.id];
      if (!u) return;
      c.roleTitle = u[1];
      c.name = `${u[0]} (${u[1]})`;
      if (c.names) c.names.human = u[0];
      if (c.id === 'vaermina') {
        c.trialDesc = 'Trial of Nightmares: Apply Torpor, Fear, Discord, or Umbral stacks in combat';
        c.domain = 'Nightmares, Velvet Torpor & Mind Leech ([CURSE_FATE] & [MARTYR])';
        c.buff = 'Hits against targets with 20+ Torpor, Fear, Discord, or Umbral stacks drain 8% enemy Attack, restore +4 Prayer & grant +12% [CURSE_FATE] / [MARTYR] Potency';
      }
    });

    const newCovenants = [
      {
        id: 'hermaeus_mora',
        trialDesc: 'Trial of the Sunken Ledger: Reach Runecrafting, Siphoning, or Herblore Lvl 45+, or apply 25+ Rift, Resonance, or Runebind stacks',
        name: 'Nabon Thal (The Sunken Ledger)',
        roleTitle: 'The Sunken Ledger',
        names: { human: 'Nabon Thal', elf: 'Thal-Vael', orc: 'Tide-Zul' },
        domain: 'Forbidden Lore, Primeval Current & Fate ([TEMPEST] & [SHATTER])',
        buff: '+12% [TEMPEST] & [SHATTER] Doctrine Potency; +10% Condition Application Rate vs Bosses; +10% Runecrafting, Siphoning & Herblore XP'
      },
      {
        id: 'mephala',
        trialDesc: 'Trial of the Webspinner: Apply 25+ Venom, Tether, Silence, or Sever stacks in combat, or reach Slayer Lvl 45+',
        name: 'Silene (The Webspinner)',
        roleTitle: 'The Webspinner',
        names: { human: 'Silene', elf: 'Veyl-Lyn', orc: 'Web-Skar' },
        domain: 'Whispered Murder, Silk Tethers & Venom ([BLIGHT] & [TEMPEST])',
        buff: '+12% [BLIGHT] & [TEMPEST] Doctrine Potency; attacks against Tethered, Silenced, or Venomed targets gain +14% Crit Damage and apply +2 bonus Venom stacks'
      },
      {
        id: 'namira',
        trialDesc: 'Trial of the Rot-Pit: Apply 25+ Aeonia, Putrefy, Decay, or Corruption stacks in combat, or reach Crafting Lvl 45+',
        name: 'Eresh (Mother of the Rot-Pit)',
        roleTitle: 'Mother of the Rot-Pit',
        names: { human: 'Eresh', elf: 'Aeo-Mire', orc: 'Mire-Gorg' },
        domain: 'Ancient Darkness, Carrion & Scarlet Rot ([BLIGHT] & [PARASITIC])',
        buff: '+12% [BLIGHT] & [PARASITIC] Doctrine Potency; +12% Salvage & Breakdown Dust Yield; drains 3% of active DoT damage as HP sustain'
      },
      {
        id: 'sheogorath',
        trialDesc: 'Trial of the Dual Tide: Apply 25+ Frenzy, Burn, Stasis, or Petrify stacks in combat, or clear Floor 15+',
        name: 'Bale / Orthos (Frenzied Flame & Gray Law)',
        roleTitle: 'Frenzied Flame & Gray Law',
        names: { human: 'Bale / Orthos', elf: 'Pyre-Calx', orc: 'Ash-Krag' },
        domain: 'Frenzied Flame & Crystalline Order ([PYRE] & [BASTION])',
        buff: '+12% [PYRE] & [BASTION] Potency + 30s Dual-Aspect Tide: Bale (Frenzied Flame: +16% Max Hit, +12% Crit Dmg, +4 Frenzy/Burn stacks, -8% Fort) <-> Orthos (Gray Law: +18% Min Hit Floor, +12% Fortification, +4 Stasis/Petrify stacks)'
      }
    ];
    newCovenants.forEach(nc => {
      if (!ABYSSAL_COVENANTS_DATA.some(x => x.id === nc.id)) ABYSSAL_COVENANTS_DATA.push(nc);
    });
  }

  if (typeof state !== 'undefined' && state && state.identity && state.identity.god) {
    state.identity.god = normalizeGodId(state.identity.god);
  }
  window._rsPantheon16CovenantsApplied = true;
  return true;
}

function scrubLegacyDeityText(txt) {
  if (typeof txt !== 'string' || !txt) return txt;
  const pairs = [
    [/\bGuthrik\b/g, 'Fallow'],
    [/\bGorrak\b/g, 'Wroth'],
    [/\bSaradorn\b/g, 'Solon'],
    [/\bMalzorak\b/g, 'Raze'],
    [/\bAvelon\b/g, 'Kestrel'],
    [/\bCaelus\b/g, 'Kestrel'],
    [/\bArkan\b/g, 'Ankou'],
    [/\bSybella\b/g, 'Charis'],
    [/\bJorath\b/g, 'Metis'],
    [/\bKynara\b/g, 'Imber'],
    [/\bAmara\b/g, 'Vesta'],
    [/\bStennar\b/g, 'Fortis'],
    [/\bZendar\b/g, 'Kovar'],
    [/\bTalus\b/g, 'Marduk'],
    [/\bMagnus\b/g, 'Marduk'],
    [/\bAzira\b/g, 'Hespera'],
    [/\bBaelor\b/g, 'Iscar'],
    [/\bClavius\b/g, 'Obolus'],
    [/\bHarkon\b/g, 'Kern'],
    [/\bMalgor\b/g, 'Skarn'],
    [/\bMorgon\b/g, 'Tarhun'],
    [/\bMeriel\b/g, 'Oriel'],
    [/\bMolarok\b/g, 'Domar'],
    [/\bNoctura\b/g, 'Sable'],
    [/\bPeryton\b/g, 'Murrain'],
    [/\bMohgar\b/g, 'Ichor'],
    [/\bVermina\b/g, 'Mara']
  ];
  let out = txt;
  for (let i = 0; i < pairs.length; i++) out = out.replace(pairs[i][0], pairs[i][1]);
  return out;
}

function scrubLegacyDeityNamesInCatalogs() {
  const fields = [
    'name', 'shortName', 'title', 'desc', 'lore', 'bonus', 'buff', 'domain',
    'tickEffect', 'burst25Effect', 'blessingDesc', 'curseDesc', 'riteName',
    'riteReqDesc', 'reqDesc', 'rewardDesc', 'dropPatternName', 'passiveDesc', 'effect'
  ];
  const v4Tag = window._rs99UpgradeV4Applied ? 10000 : 0;
  const scrubArr = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return;
    const sig = arr.length + v4Tag;
    if (arr._rsDeityScrubSig === sig) return;
    arr._rsDeityScrubSig = sig;
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      if (!it || typeof it !== 'object') continue;
      for (let f = 0; f < fields.length; f++) {
        const k = fields[f];
        if (typeof it[k] === 'string') it[k] = scrubLegacyDeityText(it[k]);
      }
      if (Array.isArray(it.monsters)) {
        for (let m = 0; m < it.monsters.length; m++) {
          const mob = it.monsters[m];
          if (mob && typeof mob.name === 'string') mob.name = scrubLegacyDeityText(mob.name);
          if (mob && typeof mob.shortName === 'string') mob.shortName = scrubLegacyDeityText(mob.shortName);
        }
      }
    }
  };
  if (typeof DAMAGE_CONDITION_STYLES !== 'undefined') scrubArr(DAMAGE_CONDITION_STYLES);
  if (typeof HYBRID_CONDITION_REACTIONS !== 'undefined') scrubArr(HYBRID_CONDITION_REACTIONS);
  if (typeof RELIC_DATABASE !== 'undefined') scrubArr(RELIC_DATABASE);
  if (typeof RACES !== 'undefined') scrubArr(RACES);
  if (typeof SPECIAL_STONES !== 'undefined') scrubArr(SPECIAL_STONES);
  if (typeof GUILDS_DATA !== 'undefined') scrubArr(GUILDS_DATA);
  if (typeof BOSS_DUNGEONS !== 'undefined') scrubArr(BOSS_DUNGEONS);
  if (typeof MONSTER_ZONES !== 'undefined') scrubArr(MONSTER_ZONES);
  scrubArr(window.CRUCIBLE_MUTATIONS_CATALOG);
  scrubArr(window.MILESTONE_QUESTS_CATALOG);
  scrubArr(window.CABIN_DECOR_CATALOG);
}

function syncCreativeStylesDescriptionsCatalog() {
  if (window._rsCreativeStylesDescSynced || typeof DAMAGE_CONDITION_STYLES === 'undefined' || !Array.isArray(DAMAGE_CONDITION_STYLES)) return;
  const overrides = {
    boiler_vent: {
      tickEffect: 'Thermal Redline Hysteresis: builds Boiler Heat (+7/swing) alongside +1.0% Haste & +1.2% Detonation Amp/stack. Holding the 65–92 Redline Window grants +16% Max Hit & +35% Detonation Amp; crossing 100 vents for 85% Max Hit + 8 Burn and enters 3.5s Cooling (+25% Spec Regen).',
      burst25Effect: 'Superheated Steam-Vent: Every 25 stacks vents scalding steam for 205% Max Hit + scaled Boiler Heat bonus, applies +12 Burn, and triggers 3.0s Cooling.'
    },
    umbral: {
      tickEffect: 'Fragile Perfection Streak: +1.0% Evasion/stack; dodges & clean swings build Perfection Streak (max 20: +1.2% Crit Chance & +1.5% Crit Dmg/streak; Ward soaks preserve streak, raw HP hits reset it) plus 18% Max Hit miss counters.',
      burst25Effect: 'Shadow-Step Assassination: Every 25 stacks strikes for 215% Max Hit ignoring 40% Armor and grants +1 Guaranteed Dodge Charge.'
    },
    fog_bank: {
      tickEffect: 'Fragile Perfection Mist: +1.0% Evasion/stack, -1.2% Enemy Accuracy/stack, and builds Perfection Streak (+1.2% Crit Chance & +1.5% Crit Dmg/streak until raw HP is damaged).',
      burst25Effect: 'Whiteout Ambush: Every 25 stacks strikes unseen for 195% Max Hit and locks your next swing to Maximum Roll Ceiling.'
    },
    blink_step: {
      tickEffect: 'Fragile Perfection Blink: +1.0% Evasion/stack, +1.0% Haste/stack, and builds Perfection Streak (+1.2% Crit Chance & +1.5% Crit Dmg/streak; resets on raw HP loss).',
      burst25Effect: 'Chrono-Slip Strike: Every 25 stacks blinks behind the foe for 195% Max Hit, +1 Dodge Charge, and -1.5s Spec Cooldown.'
    },
    crucible: {
      tickEffect: 'Style-Weave Primal Aspect: alternating Swing/Pet/Burst/Spec sources builds Weave Chain (max 10: +1.5% Max Hit/link), +0.8% Max Hit/stack, and +1.5%/stack chance for primal Horn (+4 Stagger), Tail (cleave), or Breath (+4 Burn) follow-ups.',
      burst25Effect: 'First-Age Vortex Slam: Every 25 stacks slams for 210% Max Hit scaled by Armor & Thorns rating and advances Weave Chain.'
    },
    tempo: {
      tickEffect: 'Metronome & Style-Weave: +1.0% Accuracy & Haste/stack, builds Style-Weave Chain (+1.5% Max Hit/link across Swing/Pet/Burst/Spec), and every 4th swing fires a Perfect Beat (0 Prayer/Food/Elixir cost).',
      burst25Effect: 'Crescendo Finale: Every 25 stacks unleashes a 4-beat combo, cuts Spec Cooldown by 2.0s, and advances Weave Chain.'
    },
    discord: {
      tickEffect: 'Triangle Rewrite & Style-Weave: shifts Combat Triangle matchups toward Advantage and builds Style-Weave Chain (+1.5% Max Hit/link when alternating combat sources).',
      burst25Effect: 'Prismatic Dissonance: Every 25 stacks deals 205% Max Hit and inflicts 4.0s of Omni-Triangle Breach (Weak to Melee, Archery & Magic).'
    },
    sabot_breach: {
      tickEffect: 'Anti-Crit Precision Lock (10+ stacks): suppresses random Crits and converts Accuracy >100%, Crit Chance & Crit Dmg into deterministic armor-piercing Minimum-Hit Floor overdrive (+0.6–1.4% Min Floor & +1.8% Def Pen/stack, -14% flat Fortress soak).',
      burst25Effect: 'Tungsten Core-Shot: Every 25 stacks punches straight through armor for 215% Max Hit + 115% Min Hit Floor unmitigated by Fortress soak.'
    },
    bell_dirge: {
      tickEffect: 'Harmonic Prayer-Drain Overdrive: deals 1.15% Base Hit/stack sonic DoT (+12%/active Prayer) and converts active Harmonic Prayer Drain into up to +32% Max Hit & periodic sonic pulses.',
      burst25Effect: 'Funeral Carillon: Every 25 stacks tolls for 195% Max Hit and restores +18 Prayer Points.'
    },
    choir_chorus: {
      tickEffect: 'Harmonic Prayer-Drain Choir: grants +0.6% Max Hit/stack per active Prayer, +1.0% Party Aura/stack, and scales up to +32% Max Hit from active Harmonic Prayer Drain.',
      burst25Effect: 'Cathedral Crescendo: Every 25 stacks unleashes a 3-voice chord for 200% Max Hit (+15% per active Prayer).'
    },
    inversion: {
      tickEffect: 'Profile Polarity Steal: steals 0.5%/stack (up to 22%) of the target active profile stat (Fortress -> Def Pen, Evasive -> Acc/Eva, Vitality -> Lifesteal, Standard -> Max Hit) while eroding their profile advantage.',
      burst25Effect: 'Polarity Inversion: Every 25 stacks deals 185% Max Hit and activates 4.0s True Profile Inversion (-38% Fortress soak, -40% Evasive dodge -> +35% Crit Chance, or Vitality regen inverted into damage).'
    },
    silence: {
      tickEffect: 'Arcane Nullification: grants +0.8% Def Pen/stack, +0.6% Spec Regen/stack, and suppresses 25% of enemy healing at 15+ stacks.',
      burst25Effect: 'Arcane Collapse: Every 25 stacks deals 190% Max Hit and applies 3.5s Silence Lock (-25% enemy outgoing damage & -25% enemy healing).'
    },
    tether: {
      tickEffect: 'Soul-Link Room Cleave: mirrors up to 45% of strike pressure across room foes (or grants up to +25% Min Hit Floor + 32% echo damage vs solo Bosses).',
      burst25Effect: 'Implosion: Every 25 stacks yanks all tethered targets inward for 225% Max Hit in Monster Rooms (210% Max Hit vs solo Bosses).'
    },
    curse: {
      tickEffect: 'True Double-Roll Disadvantage: +2.5% chance/stack (100% at 40) to roll enemy incoming damage twice and force the lower roll, refunding +4% Spec Energy on low rolls.',
      burst25Effect: 'Catastrophic Jinx: Every 25 stacks arms Jinx (next non-Akaros enemy attack deals 1 dmg and rebounds 180% Max Hit) plus guaranteed Crit next swing.'
    },
    torpor: {
      tickEffect: 'True Cadence Slow: slows enemy swing accumulator by 1.2%/stack (up to 35%), causing enemies to skip full counter-attack ticks completely.',
      burst25Effect: 'Temporal Collapse: Every 25 stacks resets enemy swing gauge, deals 155% Max Hit, and grants +15% Attack Haste & +10% Spec Energy for 4.0s.'
    },
    grave_chill: {
      tickEffect: 'Grave Cadence Slow: slows enemy swing accumulator by 1.2%/stack (skipping enemy ticks) while granting +1.2% Crit Damage/stack.',
      burst25Effect: 'Six-Foot Drag: Every 25 stacks deals 195% Max Hit and restores +15 Prayer Points.'
    },
    frenzy: {
      tickEffect: 'Chaos Acceleration: deals 1.0% Base Hit/stack DoT and accelerates the enemy swing accumulator (+0.8%/stack, up to double swings)—high-risk fuel for Impale & Thorns retaliation builds.',
      burst25Effect: 'Unendurable Psychotic Break: Every 25 stacks erupts for 210% Max Hit chaotic flame.'
    },
    impale: {
      tickEffect: 'Barbed Swing-Rip: drives barbs into the target (1.5% DoT) and rips for 2.5% Max Hit/stack every time the enemy swings (doubles when Frenzy forces rapid swings!).',
      burst25Effect: 'Skewer Rip-Cord: Every 25 stacks rips all barbs for 200% Max Hit and pins non-Akaros targets in 1.5s Stasis.'
    },
    prism: {
      tickEffect: 'True Multi-Hit Escalation: +1.5% chance/stack to fracture swings into 2–3 escalating sub-hits (42% -> 68% -> 95% ladder) that each roll Brand floor damage and Condition stack buildup.',
      burst25Effect: 'Prismatic Barrage: Every 25 stacks unleashes a true 5-hit micro-barrage where all 5 hits trigger Brand and apply primary Condition stacks.'
    },
    ricochet: {
      tickEffect: 'Chain Volley: +2.5% chance/stack for strikes to chain/echo for 1.45x damage across targets.',
      burst25Effect: 'Overload Arc: Every 25 stacks fires a true 4-hit chain volley where every bounce procs Brand and adds primary Condition stacks.'
    },
    cull: {
      tickEffect: 'Guillotine & Overkill Momentum: instant-kills mobs at <=0.4% HP/stack (up to 20%), grants +1.2% Execute/stack, and banks 75% of real lethal Overkill damage into your opening hit on the next spawn.',
      burst25Effect: 'Executioner Guillotine: Every 25 stacks drops for 200% Max Hit (300% below 35% HP) and feeds Overkill Momentum on lethal blows.'
    },
    ossuary_totem: {
      tickEffect: 'Bone Offerings & Overkill Momentum: gains Offerings from room kills (+1) AND every 10% Boss HP threshold broken (+2, max 20: +1.0% Max Hit & +0.8% Min Floor/stack), fires a scaled Bone-Spire pulse, and banks 75% lethal Overkill.',
      burst25Effect: 'Cairn Avalanche: Every 25 stacks buries the foe for 195% Max Hit (+4% per active Bone Offering).'
    },
    stampede: {
      tickEffect: 'Fortress Trample & Overkill Momentum: +1.2% Def Pen/stack, -1.0% flat Fortress soak/stack, and banks 75% of lethal Overkill damage into the next opening strike.',
      burst25Effect: 'Thunder-Hoof Trample: Every 25 stacks tramples for 205% Max Hit and applies +8 Stagger.'
    },
    rift: {
      tickEffect: 'Spatial Distance & Stride Bank: scales +0.35% dmg/stack per tile distance AND banks Kinetic Stride charge whenever you walk, blink, or grapple (up to +30% burst multiplier on contact).',
      burst25Effect: 'Dimensional Cleave: Every 25 stacks tears a spatial rift for 205% Max Hit and refills Kinetic Stride Bank.'
    },
    blast: {
      tickEffect: 'Volatile Shrapnel & Zone Detonator: +1.0% Detonation Amp/stack; Special Attacks at 10+ Blast detonate charges for +65% Max Hit.',
      burst25Effect: 'Shrapnel Detonation: Every 25 stacks detonates for 210% Max Hit PLUS consumes active 36x20 Stage Ground Zones for +35% Max Hit each.'
    },
    caltrops: {
      tickEffect: '36x20 Stage Hazard: deals 1.1% Base Hit/stack bleed (2x in Monster Rooms) and deploys persistent Caltrops Ground Zones on stage every 4th swing.',
      burst25Effect: 'Shrapnel Carpet: Every 25 stacks detonates for 190% Max Hit and strips 20% Evasion for 3.5s.'
    },
    mire_sink: {
      tickEffect: '36x20 Stage Sinkhole: deals 1.15% Base Hit/stack mire DoT, cuts Evasion 1.5%/stack, and deploys persistent Mire Ground Zones every 4th swing.',
      burst25Effect: 'Quicksand Undertow: Every 25 stacks swallows the tile for 195% Max Hit and applies +10 Corrosion.'
    },
    consecrate_ring: {
      tickEffect: '36x20 Warded Sanctum: while stationary, grants +1.0% Max Hit & +0.8% Fortification/stack and deploys a persistent Sanctum Ground Zone (+10% Max Hit & +8% Fort).',
      burst25Effect: 'Sanctified Pillar: Every 25 stacks ignites the ring for 195% Max Hit, heals 10% Max HP, and restores +12 Prayer.'
    },
    constellation: {
      tickEffect: 'Player-Pet Vector Triangulation: +1.2% Pet Synergy/stack, +0.8% Ward Cap/stack, and fires a live triangulation beam between You and your active Pet every tick.',
      burst25Effect: 'Zodiac Convergence: Every 25 stacks fires linked starlight beams for 200% Max Hit and heals 10% Max HP.'
    },
    soul_leash: {
      tickEffect: 'Triangulated Symbiont: Pet inherits +1.2%/stack of your Weapon Step, fires triangulation tether beams every tick, and diverts up to 20% incoming hits into Crimson Ward.',
      burst25Effect: 'Symbiotic Pulse: Every 25 stacks unleashes a 185% Max Hit wave and adds +20% Max HP Crimson Ward.'
    },
    war_cadence: {
      tickEffect: 'Escalating 4-Beat Ladder & Speed Loan: +1.1% Haste/stack while swings ramp 1.00x -> 1.12x -> 1.26x -> 1.55x across a 4-beat bar.',
      burst25Effect: 'Haste Loan Finale: Every 25 stacks unleashes 195% Max Hit and grants a 3-swing Speed Loan (+35% Haste & +40% Flurry) followed by a 2-swing recovery bar that refunds +25% Spec Energy.'
    },
    starfall: {
      tickEffect: 'Delayed Orbital Telemetry: +1.3% Detonation Amp/stack; every 3rd swing locks 35% of hit damage into an orbital meteor that detonates on the enemy next attack tick (+20% per active Stage Zone).',
      burst25Effect: 'Celestial Bombardment: Every 25 stacks drops all pending orbital meteors plus a 205% Max Hit impact wave.'
    },
    orbital_shards: {
      tickEffect: 'Orbiting Satellite Blades (0–6): +1.4% Flurry/stack; Crits & Flurries spin up orbiting flint blades (max 6). Incoming hits shatter 1 blade to block 18% damage and counter-slash for 45% Max Hit.',
      burst25Effect: 'Converging Blade-Storm: Every 25 stacks launches all orbiting blades at once for 185% Max Hit (+24% per active blade).'
    },
    wight_rot: {
      tickEffect: 'Armor-Plate Theft (0–6 Plates): 1.15% Base Hit/stack rust DoT; every 10 stacks peels a Rusted Plate (-3% enemy Fortress soak -> +2% personal Fortification & Crimson Ward, max 6).',
      burst25Effect: 'Shattered Plate-Mail: Every 25 stacks shatters all stolen Plates back into the foe for 185% Max Hit (+16% per Plate) and grants 10% Max HP Ward.'
    },
    charnel_pyre: {
      tickEffect: 'Crematorium Ash Engine: +1.2% Def Pen & +1.2% Cond Potency/stack; standing in active Charnel Ash Ground Zones grants +12% Spec Regen & +10% Lifesteal.',
      burst25Effect: 'DoT-to-Ash Cashout: Every 25 stacks cremates 40% of active Burn/Bleed/Wight-Rot stacks into true-damage ash (up to +160% Max Hit) and deploys a 7s Charnel Ash Zone.'
    },
    dissonance: {
      tickEffect: 'Mitigation Hijack Reservoir: +1.2% Cond Potency & -1.5% enemy heal/stack while siphoning enemy Fortress soak, dodges, and blocked heals into a Discordant Reservoir (up to 1.8x Max Hit).',
      burst25Effect: 'Harmonic Shatter-Rebound: Every 25 stacks discharges the full Discordant Reservoir as true sonic damage + 185% Max Hit and inflicts 3.5s Omni-Triangle Breach.'
    },
    shadow_stitch: {
      tickEffect: 'Shadow Echo Tether: 1.15% Base Hit/stack bleed, -1.2% enemy dodge/stack, and pins 20% of your direct hit damage over 4 swings onto the target shadow (replays un-dodgeably if they dodge).',
      burst25Effect: 'Rip the Stitch: Every 25 stacks rips the shadow tether for 185% Max Hit + 100% of stored Shadow Echo damage un-dodgeably.'
    },
    gravity_well: {
      tickEffect: 'Range-Inversion Singularity: +1.2% Min Floor & -2.0% enemy dodge/stack; pulls room/Abyssal Gate foes inward (+22% cleave pressure) and grants +20% close-pull damage to Ranged/Magic or gap-close momentum to Melee.',
      burst25Effect: 'Event Pull Implosion: Every 25 stacks collapses the gravity well for 205% Max Hit and grounds evasive foes for 4.0s.'
    },
    twin_moons: {
      tickEffect: 'Waxing/Waning Lunar Cycle: alternates every 6 swings between Waxing (+1.2% Max Hit/stack) and Waning (+1.6% Crit Dmg & +1.0% Spec Regen/stack).',
      burst25Effect: 'Lunar Eclipse Convergence: Every 25 stacks triggers 4.5s Total Eclipse activating BOTH Waxing & Waning simultaneously at 1.5x potency and empowering your next Special (+20% Spec Refund).'
    },
    hallucinate: {
      tickEffect: 'Mirage Decoy Pool (0–3, Boss-Viable): -1.3% enemy accuracy/stack and spins 1 Mirage Decoy every 5 swings or on dodge; enemy hits shatter 1 Decoy to shave 30% damage and rebound 55% Max Hit psychic recoil.',
      burst25Effect: 'Phantasm Collapse: Every 25 stacks detonates active Decoys (+35% Max Hit each) alongside 185% Max Hit and replenishes +2 Mirage Decoys.'
    },
    siren_lull: {
      tickEffect: 'Slumber Cadence: cuts enemy outgoing damage 1.1%/stack and evasion 1.0%/stack while priming a Wake-Up Slumber mark.',
      burst25Effect: 'Wake-Up Slumber Ambush: Every 25 stacks deals 175% Max Hit, briefly freezes non-Akaros foes, and arms Slumber so your very next Swing or Special wakes them for +65% Ambush damage.'
    }
  };

  Object.entries(overrides).forEach(([cid, patch]) => {
    const obj = DAMAGE_CONDITION_STYLES.find(c => c && c.id === cid);
    if (!obj) return;
    if (patch.tickEffect) obj.tickEffect = patch.tickEffect;
    if (patch.burst25Effect) obj.burst25Effect = patch.burst25Effect;
  });

  if (typeof HYBRID_CONDITION_REACTIONS !== 'undefined' && Array.isArray(HYBRID_CONDITION_REACTIONS)) {
    const rxOverrides = [
      { pair: ['warden', 'reflect'], effect: 'Combines Warden Fortress Slam with Reflect Iron-Maiden Rebound for a defense-scaled % Max Hit shockwave (+1.2% Max Hit per Armor & Thorns rating) and +18% Max HP Crimson Ward.' },
      { pair: ['vengeance', 'reflect'], effect: 'Combines Taste Vengeance with Iron-Maiden Thorns for a defense-scaled % Max Hit retaliatory shockwave and +18% Max HP Crimson Ward.' },
      { pair: ['vigil', 'leech'], effect: 'Crimson Ward and Prayer Ratio interlock into a dual-layer shield that detonates outward as % Max Hit scaled by both pools (+22% Ward & +20 Prayer).' },
      { pair: ['consecrate_ring', 'earth_totem'], effect: 'Warded ring and granite totem fuse into a 7.5s Sanctum Zone that rebounds defense-scaled % Max Hit Thorns, +22% Ward & +18 Prayer.' },
      { pair: ['orbital_shards', 'ley_spark'], effect: 'Electrifies all orbiting blades (+3 Blades immediately), restores +25% Spec Energy, and fires a charged converging volley with +3 Blitz Floor swings.' },
      { pair: ['bell_dirge', 'requiem_knell'], effect: 'Consumes stored Requiem Verses in a room-wide sonic toll (+8% Max Hit per spent Verse) while restoring +28 Prayer Points.' },
      { pair: ['war_cadence', 'shatter_aria'], effect: 'Triggers an instant Haste Loan (+35% Haste), shatters Fortress mitigation for 4.5s, and guarantees a Min-Hit-Floor Critical strike.' },
      { pair: ['siren_lull', 'dissonance'], effect: 'Freezes non-Akaros targets, inflicts 4.0s Omni-Triangle Breach, discharges the Discordant Reservoir, and arms +65% Wake-Up Slumber Ambush.' },
      { pair: ['mirror_shard', 'phantom_swap'], effect: 'Consumes all stored Mirror Shards into explosive clones (+14% Max Hit per spent Shard) while granting +2 Guaranteed Dodge Charges.' },
      { pair: ['smoke_shroud', 'shadow_stitch'], effect: 'Pins the foe in black-powder smoke, rips 100% of stored Shadow Echo damage un-dodgeably, locks 2 Max-Ceiling Crit swings, and mints bonus Room Gold.' },
      { pair: ['hallucinate', 'puppet_string'], effect: 'Arms Catastrophic Jinx, spawns +2 Mirage Decoys, and detonates all Decoys with Execute-scaled recoil damage.' },
      { pair: ['twin_moons', 'constellation'], effect: 'Triggers 5.0s Lunar Eclipse Convergence (both Waxing & Waning at 1.5x), fires Pet triangulation beams, heals 15% Max HP, and adds +20% Spec Energy.' },
      { pair: ['soul_gem', 'phylactery'], effect: 'Spends up to 6 Trapped Souls (+18% Max Hit each) and discharges the Soul-Vessel simultaneously while healing 25% Max HP.' },
      { pair: ['wight_rot', 'bone_cage'], effect: 'Shatters all stolen Rusted Plates into defense-scaled % Max Hit bone shrapnel (+16% per Plate) and grants +20% Max HP Crimson Ward.' },
      { pair: ['charnel_pyre', 'spirit_wisp'], name: 'Crematorium Wisp-Storm', effect: 'Cremates 40% of active Burn/Bleed/Wight-Rot stacks into true pyre damage, drops a Charnel Ash Zone, and restores +24 Prayer Points.' }
    ];
    rxOverrides.forEach(ov => {
      const rx = HYBRID_CONDITION_REACTIONS.find(r =>
        r && Array.isArray(r.pair) && ((r.pair[0] === ov.pair[0] && r.pair[1] === ov.pair[1]) || (r.pair[1] === ov.pair[0] && r.pair[0] === ov.pair[1]))
      );
      if (!rx) return;
      if (ov.name) rx.name = ov.name;
      if (ov.effect) rx.effect = ov.effect;
    });
  }
  window._rsCreativeStylesDescSynced = true;
}

function normalizeRaceId(raceId) {
  applyRaceLanguagesCatalog();
  if (!raceId) return 'nord';
  const key = String(raceId).toLowerCase().trim();
  const aliasMap = {
    oni: 'omenborn',
    omen: 'omenborn',
    khalin: 'malkin',
    leonari: 'beastren',
    drakari: 'drakekin',
    dwarf: 'dwarven',
    jotun: 'tarnished',
    dune: 'corsair'
  };
  const mapped = aliasMap[key] || key;
  return RACES.some(r => r.id === mapped) ? mapped : 'nord';
}

function applyTwentyEightRacesCatalog() {
  if (typeof RACES === 'undefined' || !Array.isArray(RACES)) return false;
  window._rsExtraRacePalettes = {
    kynari:     { skin: ['#3d3833', '#6b635a', '#9c9286'], hair: ['#1d1c1b', '#383633', '#5c5954'], armor: ['#1f241d', '#374033', '#5d6b57'], cloak: '#161a14', trim: '#b08940', feat: 'cat', iris: '#facc15' },
    omenborn:   { skin: ['#4a2420', '#7d3d36', '#ad5b52'], hair: ['#0f0e10', '#242226', '#423e45'], armor: ['#241410', '#45261e', '#734134'], cloak: '#1a0c0a', trim: '#c79a38', feat: 'omen', iris: '#fde047' },
    redcap:     { skin: ['#363b2b', '#596147', '#828c69'], hair: ['#1a1714', '#332d27', '#544a40'], armor: ['#331010', '#5e1d1d', '#943232'], cloak: '#240a0a', trim: '#a34836', feat: 'orc', iris: '#ef4444' },
    satyr:      { skin: ['#4d3828', '#805e44', '#b08666'], hair: ['#2e1d12', '#523420', '#7d5235'], armor: ['#1b2919', '#314a2d', '#53784d'], cloak: '#141f12', trim: '#b89448', feat: 'horns', iris: '#fbbf24' },
    pix:        { skin: ['#565266', '#8d86a6', '#c2bae0'], hair: ['#4a5e78', '#7c9bc2', '#b3d1f5'], armor: ['#1a2938', '#2f4963', '#527aa1'], cloak: '#111d29', trim: '#7dd3fc', feat: 'star_elf', iris: '#38bdf8' },
    puck:       { skin: ['#443a4d', '#736382', '#a492b5'], hair: ['#241630', '#422957', '#6a468a'], armor: ['#1c172e', '#332a52', '#574a87'], cloak: '#130f21', trim: '#c084fc', feat: 'elf', iris: '#e879f9' },
    boggart:    { skin: ['#2d332d', '#4c574d', '#718072'], hair: ['#141714', '#262b26', '#424a42'], armor: ['#1c1821', '#332c3d', '#544a63'], cloak: '#141017', trim: '#7c658f', feat: 'delf', iris: '#a855f7' },
    dryad:      { skin: ['#3a3224', '#63563f', '#8f7e5f'], hair: ['#16301b', '#285431', '#458251'], armor: ['#1d2e1b', '#334f2f', '#527d4c'], cloak: '#132112', trim: '#65a358', feat: 'elf', iris: '#4ade80' },
    naiad:      { skin: ['#2c4a52', '#4c7c8a', '#7ab0bf'], hair: ['#5c6f78', '#92aebd', '#c7e0ed'], armor: ['#122633', '#21455c', '#3b7194'], cloak: '#0c1b24', trim: '#38bdf8', feat: 'elf', iris: '#67e8f9' },
    oread:      { skin: ['#4d4a46', '#7d7872', '#b0aaa2'], hair: ['#2b2824', '#4a453f', '#736c63'], armor: ['#26221e', '#453e37', '#70665b'], cloak: '#1a1714', trim: '#c4a459', feat: 'lithic', iris: '#fde047' },
    gnome:      { skin: ['#523c2f', '#876450', '#b89079'], hair: ['#575961', '#8f929e', '#c7cbd9'], armor: ['#192b30', '#2e4e57', '#4e7e8c'], cloak: '#111f24', trim: '#c78c38', feat: 'dwarf', iris: '#38bdf8' },
    gremlin:    { skin: ['#2f3827', '#505e42', '#788c65'], hair: ['#1a1916', '#302e29', '#4f4c44'], armor: ['#262118', '#453c2c', '#706249'], cloak: '#1a1610', trim: '#84cc16', feat: 'orc', iris: '#bef264' },
    leprechaun: { skin: ['#573e2e', '#8f684e', '#c29476'], hair: ['#6e240e', '#ab3b18', '#de5c2f'], armor: ['#10301c', '#1e5733', '#368a54'], cloak: '#0b2113', trim: '#facc15', feat: 'dwarf', iris: '#4ade80' },
    firbolg:    { skin: ['#3d4745', '#687875', '#96aba7'], hair: ['#2e241b', '#524030', '#7d644d'], armor: ['#1f2922', '#37473c', '#5a7362'], cloak: '#151c17', trim: '#94a36e', feat: 'scar', iris: '#86efac' },
    cherufe:    { skin: ['#1a1414', '#302424', '#4d3a3a'], hair: ['#6e2508', '#b54110', '#ed6c24'], armor: ['#291108', '#4d2010', '#80381e'], cloak: '#1a0a04', trim: '#f97316', feat: 'magma', iris: '#fde047' }
  };
  if (window.GRIMDARK_RACE_PALETTES) Object.assign(window.GRIMDARK_RACE_PALETTES, window._rsExtraRacePalettes);
  if (window._rsTwentyEightRacesApplied && RACES.length === 28) {
    const rc = RACES.find(r => r.id === 'redcap');
    if (rc && rc.lore) rc.lore = rc.lore.replace(/iron caps/g, 'knit caps');
    return true;
  }
  const roster28 = [
    { id: 'nord', name: 'Nord', heritage: 'Human', lineageGroup: 'human', lineageGroups: ['human'], style: 'Melee • [SHATTER] & [KINETIC]', doctrines: ['SHATTER', 'KINETIC'], prefStyle: 'melee', prefStyles: ['melee'], recBiome: 'whitecrag', recPet: 'frost_imp', lore: 'Frost-hardened northern warriors built to trade heavy blows, fracture brittle armor, and work the Whitecrag forge.', bonus: '+6% Vitality, +5% Smithing & Homestead Speed, +8% Potency & +10% Stack Application to [SHATTER] & [KINETIC] Doctrine Relic Stones', tag: 'shatter_kinetic', sigConds: ['brittle', 'lodestone', 'resolve'], stats: { vitality: 6, hstSpeed: 5 } },
    { id: 'corsair', name: 'Corsair', heritage: 'Human', lineageGroup: 'human', lineageGroups: ['human'], style: 'Melee / Archery • [HEMORRHAGE] & [TEMPEST]', doctrines: ['HEMORRHAGE', 'TEMPEST'], prefStyle: 'melee', prefStyles: ['melee', 'ranged'], recBiome: 'mariners_port', recPet: 'fire_imp', lore: 'Salt-hardened privateers and coastal raiders who weave boarding cutlasses with deckhand volleys, dominating sea-lanes and Calderon trade ledgers.', bonus: '+5% Attack Haste, +7% Sub-Tick Flurry, -50% Market Square Tax (1% total), +8% Potency & +10% Stack Application to [HEMORRHAGE] & [TEMPEST] Doctrine Relic Stones', tag: 'hemorrhage_tempest', sigConds: ['bleed', 'blitz', 'ricochet'], stats: { haste: 5, flurry: 7, marketTaxHalf: true } },
    { id: 'highelf', name: 'High Elf', heritage: 'Elf', lineageGroup: 'elf', lineageGroups: ['elf'], style: 'Magic • [PYRE] & [TEMPEST]', doctrines: ['PYRE', 'TEMPEST'], prefStyle: 'magic', prefStyles: ['magic'], recBiome: 'frosthold', recPet: 'fire_imp', lore: 'Golden-eyed spire scholars whose mastery of pure energy fuels chaining tempest arcs and searing pyre cataclysms.', bonus: '+6% Base Max Hit, +8% Max Prayer, +5% Siphoning Speed, +8% Potency & +10% Stack Application to [PYRE] & [TEMPEST] Doctrine Relic Stones', tag: 'pyre_tempest', sigConds: ['volatility', 'prism', 'overcharge'], stats: { maxHitPct: 6, prayerMax: 8, siphonSpeed: 5 } },
    { id: 'woodelf', name: 'Wood Elf', heritage: 'Elf', lineageGroup: 'elf', lineageGroups: ['elf'], style: 'Archery • [BLIGHT] & [PRECISION_PACK]', doctrines: ['BLIGHT', 'PRECISION_PACK'], prefStyle: 'ranged', prefStyles: ['ranged'], recBiome: 'seerwood', recPet: 'moss_imp', lore: 'Silent canopy hunters who carve deadly bows in Seerwood, strike weak points, and spread virulent blight.', bonus: '+6% Crit Chance, +6% Woodcutting & Gathering Yield, +8% Potency & +10% Stack Application to [BLIGHT] & [PRECISION_PACK] Doctrine Relic Stones', tag: 'blight_precision', sigConds: ['venom', 'expose', 'umbral'], stats: { critChance: 6, hstGather: 6 } },
    { id: 'darkelf', name: 'Dark Elf', heritage: 'Elf', lineageGroup: 'elf', lineageGroups: ['elf'], style: 'Melee / Magic • [PYRE] & [PARASITIC]', doctrines: ['PYRE', 'PARASITIC'], prefStyle: 'magic', prefStyles: ['melee', 'magic'], recBiome: 'frosthold', recPet: 'fire_imp', lore: 'Ash-born spellblades who weave explosive pyre detonations with parasitic vitality and defense drain.', bonus: '+4.5% Life Steal, +4% Base Max Hit, +8% Potency & +10% Stack Application to [PYRE] & [PARASITIC] Doctrine Relic Stones', tag: 'pyre_parasitic', sigConds: ['blightfire', 'cauterize', 'leech'], stats: { lifesteal: 4.5, maxHitPct: 4 } },
    { id: 'snowelf', name: 'Snow Elf', heritage: 'Elf', lineageGroup: 'elf', lineageGroups: ['elf'], style: 'Archery / Magic • [SHATTER] & [BLIGHT]', doctrines: ['SHATTER', 'BLIGHT'], prefStyle: 'ranged', prefStyles: ['ranged', 'magic'], recBiome: 'seerwood', recPet: 'frost_imp', lore: 'Glacial survivors whose high-velocity bolts and rime-casting calcify, corrode, and shatter hardened enemy carapaces.', bonus: '+8% Minimum Hit Floor, +5% Homesteading Speed, +8% Potency & +10% Stack Application to [SHATTER] & [BLIGHT] Doctrine Relic Stones', tag: 'shatter_blight', sigConds: ['stasis', 'runebind', 'corrosion'], stats: { minFloor: 8, hstSpeed: 5 } },
    { id: 'orc', name: 'Orc', heritage: 'Beastfolk / Elf', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk', 'elf'], style: 'Melee • [KINETIC] & [MARTYR]', doctrines: ['KINETIC', 'MARTYR'], prefStyle: 'melee', prefStyles: ['melee'], recBiome: 'whitecrag', recPet: 'fire_imp', lore: 'Once proud scions of an ancient Elven bloodline, now twisted by Crucible torment and descended into tusked, iron-clad degeneracy; they thrive on low-HP Martyr overdrive and concussive Kinetic slams.', bonus: '+8% Armor & Fortification, +6% Mining Yield, +8% Potency & +10% Stack Application to [KINETIC] & [MARTYR] Doctrine Relic Stones', tag: 'kinetic_martyr', sigConds: ['vengeance', 'scar', 'stagger'], stats: { armorSoak: 8, miningYield: 6 } },
    { id: 'saurian', name: 'Saurian', heritage: 'Beastfolk', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk'], style: 'Archery / Magic • [BLIGHT] & [CURSE_FATE]', doctrines: ['BLIGHT', 'CURSE_FATE'], prefStyle: 'ranged', prefStyles: ['ranged', 'magic'], recBiome: 'mariners_port', recPet: 'moss_imp', lore: 'Cold-blooded marsh alchemists whose metabolism stretches Druid Belt elixirs, loosing venom-dipped darts and cursing foes with blight and misfortune.', bonus: '+6% Herblore Yield, +5% Fishing & Cooking, +12% Druid Belt Elixir Duration, +8% Potency & +10% Stack Application to [BLIGHT] & [CURSE_FATE] Doctrine Relic Stones', tag: 'blight_curse', sigConds: ['discord', 'putrefy', 'stigmata'], stats: { herbloreYield: 6, fishCook: 5, elixirDurPct: 12 } },
    { id: 'malkin', name: 'Kha’lin', heritage: 'Beastfolk', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk'], style: 'Melee / Archery • [HEMORRHAGE] & [CURSE_FATE]', doctrines: ['HEMORRHAGE', 'CURSE_FATE'], prefStyle: 'ranged', prefStyles: ['melee', 'ranged'], recBiome: 'riftway', recPet: 'fire_imp', lore: 'Agile Kha’lin feline cutthroats from the Riftway cisterns who bend fortune and inflict deep arterial hemorrhage with claws and shortbows.', bonus: '+12% Crit Damage, +5% Plunder & Thieving Yield, +8% Potency & +10% Stack Application to [HEMORRHAGE] & [CURSE_FATE] Doctrine Relic Stones', tag: 'hemorrhage_curse', sigConds: ['umbral', 'karma', 'cauterize'], stats: { critDmg: 12, plunder: 5 } },
    { id: 'beastren', name: 'Leonari', heritage: 'Beastfolk', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk'], style: 'Melee • [PRECISION_PACK] & [KINETIC]', doctrines: ['PRECISION_PACK', 'KINETIC'], prefStyle: 'melee', prefStyles: ['melee'], recBiome: 'whitecrag', recPet: 'fire_imp', fallbackRace: 'malkin', lore: 'Golden-maned Leonari pride-warriors of the Windscour mesas who hunt colossal quarry in synchronized cadence, roaring to rally companions and maul staggered foes.', bonus: '+7% Companion Pet Synergy, +6% Slayer XP, +8% Potency & +10% Stack Application to [PRECISION_PACK] & [KINETIC] Doctrine Relic Stones', tag: 'precision_kinetic', sigConds: ['alpha_mark', 'war_cadence'], stats: { petSynergy: 7, slayerXp: 6 } },
    { id: 'drakekin', name: 'Drakari', heritage: 'Beastfolk', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk'], style: 'Melee / Magic • [PYRE] & [SHATTER]', doctrines: ['PYRE', 'SHATTER'], prefStyle: 'magic', prefStyles: ['melee', 'magic'], recBiome: 'frosthold', recPet: 'fire_imp', fallbackRace: 'saurian', lore: 'Horned, dragon-blooded scions of the First-Age furnaces whose ember-lit blades and solar-pyre casts crack armored shells and reduce ruined steel to salvage dust.', bonus: '+5% Base Max Hit, +7% Crafting Salvage Dust Yield, +8% Potency & +10% Stack Application to [PYRE] & [SHATTER] Doctrine Relic Stones', tag: 'pyre_shatter', sigConds: ['dragonforge', 'solar_corona'], stats: { maxHitPct: 5, salvageDust: 7 } },
    { id: 'kynari', name: 'Kynari', heritage: 'Beastfolk', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk'], style: 'Melee / Archery • [PRECISION_PACK] & [HEMORRHAGE]', doctrines: ['PRECISION_PACK', 'HEMORRHAGE'], prefStyle: 'ranged', prefStyles: ['melee', 'ranged'], recBiome: 'seerwood', recPet: 'fire_imp', fallbackRace: 'beastren', lore: 'Keen-scented lupine trackers of the border marches who run quarry to exhaustion, harrying flanks with rapid blades and pack-timed volleys.', bonus: '+7% Accuracy Rating, +5% Attack Haste, +8% Potency & +10% Stack Application to [PRECISION_PACK] & [HEMORRHAGE] Doctrine Relic Stones', tag: 'precision_hemorrhage', sigConds: ['alpha_mark', 'bleed', 'expose'], stats: { accuracy: 7, haste: 5 } },
    { id: 'omenborn', name: 'Oni', heritage: 'Beastfolk', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk'], style: 'Melee • [MARTYR] & [CURSE_FATE]', doctrines: ['MARTYR', 'CURSE_FATE'], prefStyle: 'melee', prefStyles: ['melee'], recBiome: 'whitecrag', recPet: 'fire_imp', fallbackRace: 'orc', lore: 'Iron-horned Oni juggernauts of the mountain shrines whose cursed blood boils hotter under punishment, shrugging off shackles to retaliate with vengeful melee fury.', bonus: '+7% Vitality (Max HP), +10% CC Tenacity, +8% Potency & +10% Stack Application to [MARTYR] & [CURSE_FATE] Doctrine Relic Stones', tag: 'martyr_curse', sigConds: ['vengeance', 'berserk'], stats: { vitality: 7, tenacity: 10 } },
    { id: 'redcap', name: 'Redcap', heritage: 'Beastfolk / Fae', lineageGroup: 'beastfolk', lineageGroups: ['beastfolk', 'fae'], style: 'Melee / Archery • [HEMORRHAGE] & [RUIN_EXEC]', doctrines: ['HEMORRHAGE', 'RUIN_EXEC'], prefStyle: 'melee', prefStyles: ['melee', 'ranged'], recBiome: 'riftway', recPet: 'fire_imp', fallbackRace: 'orc', lore: 'Wicked goblin-kin of ancient Fae bloodline descended into murderous degeneracy; they dye their knit caps in fresh blood and cull weakened prey with jagged blades and ambush darts.', bonus: '+7% Execute Potency, +6% Plunder & Thieving Yield, +8% Potency & +10% Stack Application to [HEMORRHAGE] & [RUIN_EXEC] Doctrine Relic Stones', tag: 'hemorrhage_ruin', sigConds: ['cull', 'bleed', 'sever'], stats: { execPotency: 7, plunder: 6 } },
    { id: 'satyr', name: 'Satyr', heritage: 'Fae', lineageGroup: 'fae', lineageGroups: ['fae'], style: 'Archery / Magic • [TEMPEST] & [MARTYR]', doctrines: ['TEMPEST', 'MARTYR'], prefStyle: 'ranged', prefStyles: ['ranged', 'magic'], recBiome: 'seerwood', recPet: 'moss_imp', fallbackRace: 'woodelf', lore: 'Cloven-hoofed woodland revellers who dance on the razor edge of frenzy, loosing wild thorn-arrows and manic tempest piping.', bonus: '+8% Special Energy Regen, +6% Evasion Rating, +8% Potency & +10% Stack Application to [TEMPEST] & [MARTYR] Doctrine Relic Stones', tag: 'tempest_martyr', sigConds: ['frenzy', 'blitz', 'torpor'], stats: { specRegen: 8, evasion: 6 } },
    { id: 'pix', name: 'Pix', heritage: 'Fae', lineageGroup: 'fae', lineageGroups: ['fae'], style: 'Magic • [TEMPEST] & [PRECISION_PACK]', doctrines: ['TEMPEST', 'PRECISION_PACK'], prefStyle: 'magic', prefStyles: ['magic'], recBiome: 'frosthold', recPet: 'frost_imp', fallbackRace: 'highelf', lore: 'Darting lantern-winged fae sprites whose refracted prism-bolts and razor-sharp aim overwhelm lumbering foes before a blade can land.', bonus: '+7% Evasion Rating, +6% Condition Application Rate, +8% Potency & +10% Stack Application to [TEMPEST] & [PRECISION_PACK] Doctrine Relic Stones', tag: 'tempest_precision', sigConds: ['prism', 'ricochet', 'mirror_shard'], stats: { evasion: 7, condApply: 6 } },
    { id: 'puck', name: 'Puck', heritage: 'Fae', lineageGroup: 'fae', lineageGroups: ['fae'], style: 'Any Style • [CURSE_FATE] & [RUIN_EXEC]', doctrines: ['CURSE_FATE', 'RUIN_EXEC'], prefStyle: 'magic', prefStyles: ['melee', 'ranged', 'magic'], recBiome: 'riftway', recPet: 'moss_imp', fallbackRace: 'darkelf', lore: 'Mercurial nocturnal tricksters who slip between sword, sling, and hex at whim, rigging probability until every prank ends in sudden ruin.', bonus: '+5% Crit Chance, +8% Detonation & Reaction Amplifier, +8% Potency & +10% Stack Application to [CURSE_FATE] & [RUIN_EXEC] Doctrine Relic Stones', tag: 'curse_ruin', sigConds: ['karma', 'discord', 'cull'], stats: { critChance: 5, detAmp: 8 } },
    { id: 'boggart', name: 'Boggart', heritage: 'Fae', lineageGroup: 'fae', lineageGroups: ['fae'], style: 'Melee / Magic • [PARASITIC] & [RUIN_EXEC]', doctrines: ['PARASITIC', 'RUIN_EXEC'], prefStyle: 'magic', prefStyles: ['melee', 'magic'], recBiome: 'riftway', recPet: 'moss_imp', fallbackRace: 'darkelf', lore: 'Hearth-stalking shadow-fae born of peat-mire and dread; they tear at prey with iron claws while thickening crimson wards and rotting foes from within with fatal curses.', bonus: '+6% Crimson Ward Cap, +7% Condition Potency, +8% Potency & +10% Stack Application to [PARASITIC] & [RUIN_EXEC] Doctrine Relic Stones', tag: 'parasitic_ruin', sigConds: ['wight_rot', 'fear', 'leech'], stats: { wardCapPct: 6, condPotency: 7 } },
    { id: 'dryad', name: 'Dryad', heritage: 'Nymph', lineageGroup: 'nymph', lineageGroups: ['nymph'], style: 'Archery / Magic • [BLIGHT] & [BASTION]', doctrines: ['BLIGHT', 'BASTION'], prefStyle: 'magic', prefStyles: ['ranged', 'magic'], recBiome: 'seerwood', recPet: 'moss_imp', fallbackRace: 'woodelf', lore: 'Heartwood nymphs clad in living iron-bark who root down like ancient oaks, entangling intruders in venomous briars and spore-tipped shafts.', bonus: '+6% Armor & Fortification, +6% Herblore Yield, +5% Gathering Yield, +8% Potency & +10% Stack Application to [BLIGHT] & [BASTION] Doctrine Relic Stones', tag: 'blight_bastion', sigConds: ['venom', 'warden', 'tether'], stats: { armorSoak: 6, herbloreYield: 6, hstGather: 5 } },
    { id: 'naiad', name: 'Naiad', heritage: 'Nymph', lineageGroup: 'nymph', lineageGroups: ['nymph'], style: 'Magic • [TEMPEST] & [PARASITIC]', doctrines: ['TEMPEST', 'PARASITIC'], prefStyle: 'magic', prefStyles: ['magic'], recBiome: 'mariners_port', recPet: 'frost_imp', fallbackRace: 'snowelf', lore: 'Tide-spring nymphs of the drowned aqueducts who drench targets in conductive surges and siphon spirit-tide to sustain endless prayers.', bonus: '+8% Prayer Efficiency, +7% Fishing & Cooking Consistency, +8% Potency & +10% Stack Application to [TEMPEST] & [PARASITIC] Doctrine Relic Stones', tag: 'tempest_parasitic', sigConds: ['drench', 'vigil', 'siphon'], stats: { prayerEff: 8, fishCook: 7 } },
    { id: 'oread', name: 'Oread', heritage: 'Nymph', lineageGroup: 'nymph', lineageGroups: ['nymph'], style: 'Melee / Magic • [BASTION] & [KINETIC]', doctrines: ['BASTION', 'KINETIC'], prefStyle: 'melee', prefStyles: ['melee', 'magic'], recBiome: 'whitecrag', recPet: 'frost_imp', fallbackRace: 'dwarven', lore: 'Crystalline crag-nymphs sculpted from Kovar basalt seams whose stone-fisted blows and mineral hide rebound every strike as tectonic shockwaves.', bonus: '+11% Thorns Retaliation, +6% Mining Yield, +8% Potency & +10% Stack Application to [BASTION] & [KINETIC] Doctrine Relic Stones', tag: 'bastion_kinetic', sigConds: ['petrify', 'tectonic_fault', 'reflect'], stats: { thorns: 11, miningYield: 6 } },
    { id: 'dwarven', name: 'Dwarf', heritage: 'Halfling', lineageGroup: 'halfling', lineageGroups: ['halfling'], style: 'Melee / Archery • [BASTION] & [SHATTER]', doctrines: ['BASTION', 'SHATTER'], prefStyle: 'melee', prefStyles: ['melee', 'ranged'], recBiome: 'whitecrag', recPet: 'frost_imp', fallbackRace: 'nord', lore: 'Broad-shouldered subterranean runesmiths and siege engineers who hammer stone-plate on Kovar’s deep anvils and sight heavy breaching crossbows.', bonus: '+8% Home Spawner Haste, +6% Material Rationing, +8% Potency & +10% Stack Application to [BASTION] & [SHATTER] Doctrine Relic Stones', tag: 'bastion_shatter', sigConds: ['sentry_turret', 'sabot_breach'], stats: { spawnerHaste: 8, matRation: 6 } },
    { id: 'gnome', name: 'Gnome', heritage: 'Halfling', lineageGroup: 'halfling', lineageGroups: ['halfling'], style: 'Archery / Magic • [RUIN_EXEC] & [SHATTER]', doctrines: ['RUIN_EXEC', 'SHATTER'], prefStyle: 'magic', prefStyles: ['ranged', 'magic'], recBiome: 'frosthold', recPet: 'moss_imp', fallbackRace: 'dwarven', lore: 'Burrow-born clockwork tinkers and alembic scholars who crack armored shells with runebound bolts and arcane gadgets while stretching every drop of alchemical brew.', bonus: '+7% Condition Application Rate, +8% Druid Belt Free-Sip Chance, +8% Potency & +10% Stack Application to [RUIN_EXEC] & [SHATTER] Doctrine Relic Stones', tag: 'ruin_shatter', sigConds: ['alch_vapor', 'runebind', 'sabot_breach'], stats: { condApply: 7, freeSip: 8 } },
    { id: 'gremlin', name: 'Gremlin', heritage: 'Halfling', lineageGroup: 'halfling', lineageGroups: ['halfling'], style: 'Melee / Archery • [RUIN_EXEC] & [BLIGHT]', doctrines: ['RUIN_EXEC', 'BLIGHT'], prefStyle: 'melee', prefStyles: ['melee', 'ranged'], recBiome: 'riftway', recPet: 'moss_imp', fallbackRace: 'orc', lore: 'Wire-limbed cellar saboteurs who strip salvage from ruined gear, coat jagged shivs and darts in caustic grease, and dismantle armored foes piece by piece.', bonus: '+6% Defense Penetration, +7% Crafting Salvage Dust Yield, +8% Potency & +10% Stack Application to [RUIN_EXEC] & [BLIGHT] Doctrine Relic Stones', tag: 'ruin_blight', sigConds: ['corrosion', 'cull', 'sever'], stats: { defPen: 6, salvageDust: 7 } },
    { id: 'leprechaun', name: 'Leprechaun', heritage: 'Halfling', lineageGroup: 'halfling', lineageGroups: ['halfling'], style: 'Any Style • [CURSE_FATE] & [PRECISION_PACK]', doctrines: ['CURSE_FATE', 'PRECISION_PACK'], prefStyle: 'ranged', prefStyles: ['melee', 'ranged', 'magic'], recBiome: 'riftway', recPet: 'fire_imp', fallbackRace: 'dwarven', lore: 'Sharp-eyed keepers of hidden crucible troves who turn every coin invested in Gold Buffs into compounding fortune across any fighting discipline.', bonus: 'Unique Gold Buff: +8% Potency to all 24 Gold Buff Pillars & +10% Escrow Deposit Progress, +6% Plunder Yield, +8% Potency & +10% Stack Application to [CURSE_FATE] & [PRECISION_PACK] Doctrine Relic Stones', tag: 'curse_precision', sigConds: ['greed', 'karma', 'command'], stats: { goldBuffPotency: 8, goldBuffEscrowBonus: 10, plunder: 6 } },
    { id: 'tarnished', name: 'Jotun', heritage: 'Giant', lineageGroup: 'giant', lineageGroups: ['giant'], style: 'Melee • [MARTYR] & [BASTION]', doctrines: ['MARTYR', 'BASTION'], prefStyle: 'melee', prefStyles: ['melee'], recBiome: 'whitecrag', recPet: 'frost_imp', fallbackRace: 'nord', lore: 'Towering, frost-veined Jotun of the high Whitecrag peaks descended from First-Age mountain colossi; their dense giant-marrow hardens under punishment and cleaves mortal steel.', bonus: '+6% Execute Potency, +6% Defense Penetration, +8% Potency & +10% Stack Application to [MARTYR] & [BASTION] Doctrine Relic Stones', tag: 'martyr_bastion', sigConds: ['crucible', 'resolve'], stats: { execPotency: 6, defPen: 6 } },
    { id: 'firbolg', name: 'Firbolg', heritage: 'Giant', lineageGroup: 'giant', lineageGroups: ['giant'], style: 'Melee / Magic • [KINETIC] & [PARASITIC]', doctrines: ['KINETIC', 'PARASITIC'], prefStyle: 'melee', prefStyles: ['melee', 'magic'], recBiome: 'seerwood', recPet: 'moss_imp', fallbackRace: 'tarnished', lore: 'Moss-shouldered forest giants and primal grove-shamans who crush threats with gnarled greatstaves while drawing living vitality back from the soil.', bonus: '+6% Vitality (Max HP), +3.0% Life Steal, +5% Gathering Yield, +8% Potency & +10% Stack Application to [KINETIC] & [PARASITIC] Doctrine Relic Stones', tag: 'kinetic_parasitic', sigConds: ['vigil', 'grapple', 'stagger'], stats: { vitality: 6, lifesteal: 3.0, hstGather: 5 } },
    { id: 'cherufe', name: 'Cherufe', heritage: 'Giant', lineageGroup: 'giant', lineageGroups: ['giant'], style: 'Melee / Magic • [PYRE] & [MARTYR]', doctrines: ['PYRE', 'MARTYR'], prefStyle: 'magic', prefStyles: ['melee', 'magic'], recBiome: 'whitecrag', recPet: 'fire_imp', fallbackRace: 'omenborn', lore: 'Towering volcanic magma-giants born from the Cindergorge vents whose slag-plated hides soak punishment as they crush foes with molten fists and erupt in pyre detonations.', bonus: '+7% Armor Soak, +8% Detonation Amplifier, +8% Potency & +10% Stack Application to [PYRE] & [MARTYR] Doctrine Relic Stones', tag: 'pyre_martyr', sigConds: ['boiler_vent', 'burn', 'cauterize'], stats: { armorSoak: 7, detAmp: 8 } }
  ];
  RACES.splice(0, RACES.length, ...roster28);
  window._rsTwentyEightRacesApplied = true;
  return true;
}

function applyPartyComboHierarchyCatalogs() {
  if (window._rsPartyComboHierarchyV2Applied) return true;
  window.ABERRANT_DUO_CATALOG = [
    { id: 'abr_duo_covenant_splice', name: 'Covenant Axis Splice', desc: 'Pure primary splices across Hybrid dual-axis via Abyssal Covenant (+6% Cond Potency, +0.25x Spliced Primer & +3 Secondary Carry).' },
    { id: 'abr_duo_cross_graft', name: 'Cross-Doctrine Graft', desc: 'Pure specialist anchors a Hybrid catalyst into asymmetric reaction overdrive (+6% Cond Potency, +0.25x Spliced Primer & +3 Secondary Carry).' },
    { id: 'abr_duo_void_catalyst', name: 'Void-Vector Splice', desc: '1P+1H vector bridge channels deep Pure stacks into Dual-Condition bursts (+6% Cond Potency, +0.25x Spliced Primer & +3 Secondary Carry).' },
    { id: 'abr_duo_rift_seam', name: 'Rift-Seam Synthesis', desc: 'Pure/Hybrid fracture seam converts surplus stack pressure into spliced detonations (+6% Cond Potency, +0.25x Spliced Primer & +3 Secondary Carry).' }
  ];
  window.CONFLUX_TRIO_CATALOG = {
    '3P':   { id: 'conflux_3p',   name: 'Harmonic Conflux',   desc: '3 Pure oscillators sustain a 3-Wave Standing Resonance (+12% Min Hit Floor, +4 Primary Stack Carry & +4% Fortification).' },
    '2P1H': { id: 'conflux_2p1h', name: 'Driven Conflux',     desc: '2 Pure waves driven by 1 Hybrid splicer (+14% Boss Pierce, +6% Min Hit Floor, +6% Cond Potency & +0.35x Spliced Shockwave).' },
    '1P2H': { id: 'conflux_1p2h', name: 'Grafted Conflux',    desc: '1 Pure anchor stabilizes 2 Hybrids (-5% Enemy Damage, +8% Cond Potency, +6% Max HP Crimson Ward & +10 Prayer on Burst).' },
    '3H':   { id: 'conflux_3h',   name: 'Pan-Hybrid Conflux', desc: '3 Hybrids weave 4–6 conditions across the 16×8 lattice (+12% Cond Apply Rate, +12% Spec Regen & +10% Detonation Amp).' }
  };
  window.PARAMETRIC_RESONANCE_CATALOG = [
    { id: 'pr_harmonic_anvil',   name: 'Harmonic Anvil',   desc: '4-Pure 2:1 Parametric Pump (+0.15x/+0.30x/+0.45x cycling burst, +16% Min Floor, +5 Stack Carry & +6% Fortification).' },
    { id: 'pr_iron_pendulum',    name: 'Iron Pendulum',    desc: '4-Pure phase-locked pendulum amplification (+0.15x/+0.30x/+0.45x cycling burst, +16% Min Floor, +5 Stack Carry & +6% Fortification).' },
    { id: 'pr_standing_aegis',   name: 'Standing Aegis',   desc: '4-Pure constructive wave wall (+0.15x/+0.30x/+0.45x cycling burst, +16% Min Floor, +5 Stack Carry & +6% Fortification).' },
    { id: 'pr_phase_cathedral',  name: 'Phase Cathedral',  desc: '4-Pure resonant choir harmonics (+0.15x/+0.30x/+0.45x cycling burst, +16% Min Floor, +5 Stack Carry & +6% Fortification).' },
    { id: 'pr_resonant_overtone', name: 'Resonant Overtone', desc: '4-Pure octave-doubled strike cadence (+0.15x/+0.30x/+0.45x cycling burst, +16% Min Floor, +5 Stack Carry & +6% Fortification).' },
    { id: 'pr_cryo_monolith',    name: 'Basalt Monolith',  desc: '4-Pure crystalline lattice lock (+0.15x/+0.30x/+0.45x cycling burst, +16% Min Floor, +5 Stack Carry & +6% Fortification).' }
  ];
  window.RESONANCE_CATASTROPHE_CATALOG = [
    { id: 'rc_structural_failure', name: 'Structural Failure', desc: '3P+1H forcing oscillator snaps boss armor past tensile limit (+24% Boss Pierce, +0.45x Structural Shatter, +10% Execute & +10% Ward).' },
    { id: 'rc_faultline_collapse', name: 'Faultline Collapse', desc: '3P+1H driven shear wave collapses fortified targets (+24% Boss Pierce, +0.45x Structural Shatter, +10% Execute & +10% Ward).' },
    { id: 'rc_harmonic_fracture',  name: 'Harmonic Fracture',  desc: '3P+1H over-driven standing wave shatters guard (+24% Boss Pierce, +0.45x Structural Shatter, +10% Execute & +10% Ward).' },
    { id: 'rc_siege_overpressure', name: 'Siege Overpressure', desc: '3P+1H pressure spike turns armor into Crimson Ward (+24% Boss Pierce, +0.45x Structural Shatter, +10% Execute & +10% Ward).' }
  ];
  window.BLACK_SWAN_COMBOS_CATALOG = [
    { id: 'bs_fat_tail_singularity', name: 'Fat-Tail Singularity', desc: '2P+2H outlier engine (+12% Roll Ceiling, +10% Crit Chance, every 3rd burst +0.90x Outlier Surge +15 Spec/Prayer & +4 Dual Carry).' },
    { id: 'bs_asymmetric_rupture',   name: 'Asymmetric Rupture',   desc: '2P+2H rare-event spike cascade (+12% Roll Ceiling, +10% Crit Chance, every 3rd burst +0.90x Outlier Surge +15 Spec/Prayer & +4 Dual Carry).' },
    { id: 'bs_paradox_horizon',      name: 'Paradox Horizon',      desc: '2P+2H Resonance × Heterosis crossover (+12% Roll Ceiling, +10% Crit Chance, every 3rd burst +0.90x Outlier Surge +15 Spec/Prayer & +4 Dual Carry).' },
    { id: 'bs_black_vault_event',    name: 'Black Vault Event',    desc: '2P+2H extreme-tail burst convergence (+12% Roll Ceiling, +10% Crit Chance, every 3rd burst +0.90x Outlier Surge +15 Spec/Prayer & +4 Dual Carry).' }
  ];
  window.OUTBREEDING_DEPRESSION_CATALOG = [
    { id: 'od_maladaptive_blight', name: 'Maladaptive Blight', desc: '1P+3H projects genomic overload onto the enemy (-10% Enemy Dmg, -8% Enemy Acc, +12% Cond Potency, 3s Omni-Weak & +12% Heal/Ward +12 Prayer).' },
    { id: 'od_genetic_collapse',   name: 'Genomic Collapse',   desc: '1P+3H Pure anchor shields allies while crippling boss offense (-10% Enemy Dmg, -8% Enemy Acc, +12% Cond Potency, 3s Omni-Weak & +12% Heal/Ward +12 Prayer).' },
    { id: 'od_chimeric_rejection', name: 'Chimeric Rejection', desc: '1P+3H hostile graft strips enemy precision and power (-10% Enemy Dmg, -8% Enemy Acc, +12% Cond Potency, 3s Omni-Weak & +12% Heal/Ward +12 Prayer).' },
    { id: 'od_trophic_decay',      name: 'Trophic Decay',      desc: '1P+3H contagious strain siphons vitality from weakened bosses (-10% Enemy Dmg, -8% Enemy Acc, +12% Cond Potency, 3s Omni-Weak & +12% Heal/Ward +12 Prayer).' }
  ];
  window.HETEROBELTIOSIS_COMBOS_CATALOG = [
    { id: 'hbt_crucible_genesis',     name: 'Crucible Genesis',     desc: '4-Hybrid better-parent synthesis (20% Spec Refund, +15% Cond Apply, +12% Detonation Amp, +0.30x Burst & +2 stacks to top 4 conditions).' },
    { id: 'hbt_hollow_apotheosis',    name: 'Hollow Apotheosis',    desc: '4-Hybrid ward & resonance synthesis (20% Spec Refund, +15% Cond Apply, +12% Detonation Amp, +0.30x Burst & +2 stacks to top 4 conditions).' },
    { id: 'hbt_nine_stone_eclipse',   name: 'Nine-Stone Eclipse',   desc: '4-Hybrid cross-domain eclipse (20% Spec Refund, +15% Cond Apply, +12% Detonation Amp, +0.30x Burst & +2 stacks to top 4 conditions).' },
    { id: 'hbt_crimson_eschaton',     name: 'Crimson Eschaton',     desc: '4-Hybrid multi-strain rupture (20% Spec Refund, +15% Cond Apply, +12% Detonation Amp, +0.30x Burst & +2 stacks to top 4 conditions).' },
    { id: 'hbt_astral_ouroboros',     name: 'Astral Ouroboros',     desc: '4-Hybrid spec-tempo loop (25% Spec Refund, +15% Cond Apply, +12% Detonation Amp, +0.15x Burst & +2 stacks to top 4 conditions).' },
    { id: 'hbt_kaleidoscope_horizon', name: 'Kaleidoscope Horizon', desc: '4-Hybrid prismatic barrage (20% Spec Refund, +15% Cond Apply, +12% Detonation Amp, +0.30x Burst & +2 stacks to top 4 conditions).' }
  ];
  window._rsPartyComboHierarchyV2Applied = true;
  return true;
}

function applyRaceLanguagesCatalog() {
  if (typeof RACES === 'undefined' || !Array.isArray(RACES) || RACES._languagesApplied) return;
  const LANG_DEFS = {
    calderic:  { name: 'Calderic',  root: 'human', desc: "The coastal and capital trade tongue of Calderon, Mariner's Port, and Riftway." },
    skaldic:   { name: 'Skaldic',   root: 'human', desc: 'Northern forge-and-sea chant tongue of Whitecrag.' },
    aelish:    { name: 'Aelish',    root: 'elf',   desc: 'The archaic elven mother tongue; High Elves use the formal spire register while Snow Elves preserve the older glacial form.' },
    velari:    { name: 'Velari',    root: 'elf',   desc: 'Divergent ash-land elven tongue shaped by volcanic isolation and spellblade liturgy.' },
    sylvani:   { name: 'Sylvani',   root: 'elf',   desc: 'Shared tongue of the deep Seerwood, spoken by the canopy hunters, arboreal nymphs, and woodland giants who inhabit it.' },
    feyric:    { name: 'Feyric',    root: 'elf',   desc: 'Musical, wordplay-heavy language shared by the core Fae courts and fae-blooded halflings.' },
    mirek:     { name: 'Mirek',     root: 'orc',   desc: 'Separate bog-and-barrow dialect, too warped and guttural to be mutually intelligible with Feyric.' },
    imcandic:  { name: 'Imcandic',  root: 'human', desc: "Precise, technical language rooted in Zendar's subterranean Imcando runesmithing and artificer halls." },
    kragish:   { name: 'Kragish',   root: 'orc',   desc: 'Harsh, consonant-heavy war tongue shared by the mountain and cistern bruiser lineages.' },
    khalish:   { name: 'Kha’lish',  root: 'orc',   desc: 'Shared feline beastfolk language, split between Riftway urban slang (Kha’lin) and mesa pride cadence (Leonari).' },
    skrit:     { name: 'Skrit',     root: 'orc',   desc: 'Fast, clipped scavenger tongue shared by the small, feral goblinoid kin.' },
    sauric:    { name: 'Sauric',    root: 'orc',   desc: 'Sibilant, breath-controlled language native to the marsh alchemists.' },
    drakish:   { name: 'Drakish',   root: 'orc',   desc: 'Ancient, ember-throated tongue tied to First-Age dragon-bloodlines.' },
    avelic:    { name: 'Avelic',    root: 'orc',   desc: "High-register, whistling avian language built to carry across Avelon's updrafts." },
    thalassic: { name: 'Thalassic', root: 'elf',   desc: 'Flowing, vowel-heavy language of rivers, tides, and deep harbors.' },
    lithic:    { name: 'Lithic',    root: 'human', desc: 'Low, resonant mineral language tied to mountain ore-seams.' },
    jotunic:   { name: 'Jotunic',   root: 'human', desc: 'Booming First-Age colossus tongue carved into Whitecrag monoliths.' },
    cindric:   { name: 'Cindric',   root: 'orc',   desc: 'Crackling, caldera-born language of the Cindergorge vents.' }
  };
  const RACE_TO_LANG = {
    nord: 'skaldic',
    corsair: 'calderic',
    highelf: 'aelish',
    woodelf: 'sylvani',
    darkelf: 'velari',
    snowelf: 'aelish',
    orc: 'kragish',
    saurian: 'sauric',
    malkin: 'khalish',
    beastren: 'khalish',
    drakekin: 'drakish',
    kynari: 'avelic',
    omenborn: 'kragish',
    redcap: 'skrit',
    satyr: 'feyric',
    pix: 'feyric',
    puck: 'feyric',
    boggart: 'mirek',
    dryad: 'sylvani',
    naiad: 'thalassic',
    oread: 'lithic',
    dwarven: 'imcandic',
    gnome: 'imcandic',
    gremlin: 'skrit',
    leprechaun: 'feyric',
    tarnished: 'jotunic',
    firbolg: 'sylvani',
    cherufe: 'cindric'
  };
  for (let i = 0; i < RACES.length; i++) {
    const r = RACES[i];
    if (!r || !r.id) continue;
    const langKey = RACE_TO_LANG[r.id];
    const def = langKey ? LANG_DEFS[langKey] : null;
    if (def) {
      r.language = def.name;
      r.languageRoot = def.root;
      r.languageDesc = def.desc;
    }
  }
  if (RACES.length >= 28) RACES._languagesApplied = true;
}

function applyPantheon18LanguageNames() {
  if (window._rsPantheon18LangsCoreApplied) return;
  const GOD_NAMES_18 = {
    guthix:    { calderic: 'Fallow',  skaldic: 'Vardr',    aelish: 'Caelmora',  velari: 'Velmora',  sylvani: 'Sylvara',  feyric: 'Bramble',  mirek: 'Bogrot',   imcandic: 'Kaldun',   kragish: 'Gotthul',  khalish: 'Sahrin',   skrit: 'Grub',    sauric: 'Sesketh',  drakish: 'Vyrath',   avelic: 'Kaelir',  thalassic: 'Nereia',   lithic: 'Orom',    jotunic: 'Ymirn',   cindric: 'Ashvar' },
    bandos:    { calderic: 'Wroth',   skaldic: 'Hrodgar',  aelish: 'Vaelkrag',  velari: 'Kragash',  sylvani: 'Thornmaw', feyric: 'Redhorn',  mirek: 'Gorgul',   imcandic: 'Brakmar',  kragish: 'Bangrosh', khalish: 'Rakhsha',  skrit: 'Krak',    sauric: 'Krassk',   drakish: 'Drakgor',  avelic: 'Talonor', thalassic: 'Maelor',   lithic: 'Cragor',  jotunic: 'Thrym',   cindric: 'Slagok' },
    zaros:     { calderic: 'Nil',     skaldic: 'Nidr',     aelish: 'Xarvael',   velari: 'Zareth',   sylvani: 'Duskroot', feyric: 'Hollow',   mirek: 'Vokzul',   imcandic: 'Nulkar',   kragish: 'Vokzul',   khalish: 'Shadira',  skrit: 'Nyxit',   sauric: 'Zessil',   drakish: 'Vexar',    avelic: 'Umbril',  thalassic: 'Abyssa',   lithic: 'Obsid',   jotunic: 'Ginnung', cindric: 'Cinderil' },
    seren:     { calderic: 'Cyrene',  skaldic: 'Glitra',   aelish: 'Seralyn',   velari: 'Pyralyn',  sylvani: 'Dewglint', feyric: 'Lustra',   mirek: 'Mireglas', imcandic: 'Krystor',  kragish: 'Vespkora', khalish: 'Zafira',   skrit: 'Shink',   sauric: 'Syriss',   drakish: 'Aurex',    avelic: 'Aetheri', thalassic: 'Pelagia',  lithic: 'Quartza', jotunic: 'Isra',    cindric: 'Vitra' },
    saradomin: { calderic: 'Solon',   skaldic: 'Tyrval',   aelish: 'Solaethel', velari: 'Aethelor', sylvani: 'Sunbough', feyric: 'Gildor',   mirek: 'Paleman',  imcandic: 'Thulgar',  kragish: 'Thulsar',  khalish: 'Solvani',  skrit: 'Brite',   sauric: 'Soliss',   drakish: 'Aurion',   avelic: 'Heliar',  thalassic: 'Thalor',   lithic: 'Monolith',jotunic: 'Baldrin', cindric: 'Fulgor' },
    zamorak:   { calderic: 'Raze',    skaldic: 'Surtr',    aelish: 'Malpyre',   velari: 'Zamoril',  sylvani: 'Wildfire', feyric: 'Spite',    mirek: 'Rotflame', imcandic: 'Brimkar',  kragish: 'Zulmarak', khalish: 'Kharaz',   skrit: 'Skorch',  sauric: 'Szarok',   drakish: 'Ignath',   avelic: 'Searing', thalassic: 'Scalda',   lithic: 'Magmor',  jotunic: 'Logi',    cindric: 'Pyrokh' },
    armadyl:   { calderic: 'Kestrel', skaldic: 'Vindr',    aelish: 'Aelmyr',    velari: 'Galevyr',  sylvani: 'Windleaf', feyric: 'Zephyr',   mirek: 'Squall',   imcandic: 'Vantur',   kragish: 'Kradon',   khalish: 'Rihaan',   skrit: 'Swish',   sauric: 'Ssyra',    drakish: 'Aeron',    avelic: 'Avelon',  thalassic: 'Boreas',   lithic: 'Strata',  jotunic: 'Hraes',   cindric: 'Updraft' }
  };
  const WS_NAMES_18 = {
    akatosh:  { calderic: 'Akaros', skaldic: 'Akrir',   aelish: 'Aethelon', velari: 'Drakvel', sylvani: 'Chronbough', feyric: 'Tideclock', mirek: 'Oldwyrm', imcandic: 'Akarim', kragish: 'Drakmal',  khalish: 'Qadim',   skrit: 'Tickjaw', sauric: 'Akariss', drakish: 'Akaros', avelic: 'Eonwing', thalassic: 'Kronos',  lithic: 'Epoch',   jotunic: 'Tidur',  cindric: 'Caldera' },
    arkay:    { calderic: 'Ankou',  skaldic: 'Helvar',  aelish: 'Moravael', velari: 'Ashveil', sylvani: 'Wiltroot',   feyric: 'Tollman',   mirek: 'Morzul',  imcandic: 'Gravik', kragish: 'Morzul',   khalish: 'Mautir',  skrit: 'Bonebit', sauric: 'Sskarn',  drakish: 'Mortis', avelic: 'Karrion', thalassic: 'Lethe',   lithic: 'Cairn',   jotunic: 'Daudr',  cindric: 'Ashen' },
    dibella:  { calderic: 'Charis', skaldic: 'Freyja',  aelish: 'Syrabane', velari: 'Velora',  sylvani: 'Blossom',    feyric: 'Mirth',     mirek: 'Glim',    imcandic: 'Gilda',  kragish: 'Shurakor', khalish: 'Jamila',  skrit: 'Shiny',   sauric: 'Ssybel',  drakish: 'Radian', avelic: 'Pluma',   thalassic: 'Sirena',  lithic: 'Opalis',  jotunic: 'Sifra',  cindric: 'Embra' },
    julianos: { calderic: 'Metis',  skaldic: 'Mimir',   aelish: 'Thraslyn', velari: 'Vaelor',  sylvani: 'Lorebark',   feyric: 'Riddler',   mirek: 'Knitwit', imcandic: 'Logar',  kragish: 'Zulgath',  khalish: 'Hakim',   skrit: 'Brainz',  sauric: 'Joriss',  drakish: 'Savant', avelic: 'Clarix',  thalassic: 'Nautil',  lithic: 'Facet',   jotunic: 'Runir',  cindric: 'Smelt' },
    kynareth: { calderic: 'Imber',  skaldic: 'Skadi',   aelish: 'Galemyr',  velari: 'Ashwind', sylvani: 'Canopy',     feyric: 'Breeze',    mirek: 'Gust',    imcandic: 'Ventra', kragish: 'Roarthul', khalish: 'Nasim',   skrit: 'Zipp',    sauric: 'Kyniss',  drakish: 'Tempra', avelic: 'Kynara',  thalassic: 'Galene',  lithic: 'Rift',    jotunic: 'Kari',   cindric: 'Plume' },
    mara:     { calderic: 'Vesta',  skaldic: 'Frigga',  aelish: 'Almora',   velari: 'Hearth',  sylvani: 'Mothersap',  feyric: 'Kindle',    mirek: 'Barrow',  imcandic: 'Hestia', kragish: 'Matragor', khalish: 'Amina',   skrit: 'Nanna',   sauric: 'Mariss',  drakish: 'Matron', avelic: 'Nestia',  thalassic: 'Tethys',  lithic: 'Bedrock', jotunic: 'Jord',   cindric: 'Hearthok' },
    stendarr: { calderic: 'Fortis', skaldic: 'Stuhn',   aelish: 'Stuhnael', velari: 'Wardor',  sylvani: 'Ironbark',   feyric: 'Buckler',   mirek: 'Brak',    imcandic: 'Bastor', kragish: 'Brakthul', khalish: 'Hafiz',   skrit: 'Clank',   sauric: 'Sstenk',  drakish: 'Aegis',  avelic: 'Bulwar',  thalassic: 'Breakw',  lithic: 'Granit',  jotunic: 'Skjold', cindric: 'Basalt' },
    zenithar: { calderic: 'Kovar',  skaldic: 'Smidr',   aelish: 'Xenvahl',  velari: 'Forgel',  sylvani: 'Carver',     feyric: 'Tinker',    mirek: 'Scrap',   imcandic: 'Zendar', kragish: 'Zunkrag',  khalish: 'Tajar',   skrit: 'Clink',   sauric: 'Zzenk',   drakish: 'Vulcan', avelic: 'Anvilis', thalassic: 'Anchor',  lithic: 'Orevein', jotunic: 'Brokk',  cindric: 'Crucib' },
    talos:    { calderic: 'Marduk', skaldic: 'Ysmir',   aelish: 'Talvael',  velari: 'Conqur',  sylvani: 'Highstag',   feyric: 'Crowned',   mirek: 'Warlord', imcandic: 'Talgar', kragish: 'Wulfgar',  khalish: 'Malik',   skrit: 'Bossk',   sauric: 'Ttalos',  drakish: 'Imperx', avelic: 'Sovran',  thalassic: 'Triton',  lithic: 'Apex',    jotunic: 'Valkyr', cindric: 'Tecton' }
  };
  if (typeof GODS !== 'undefined' && Array.isArray(GODS)) {
    GODS.forEach(g => {
      const m = GOD_NAMES_18[g.id];
      if (m) g.names = Object.assign({}, m);
    });
  }
  if (typeof WAYSHRINES_DATA !== 'undefined' && Array.isArray(WAYSHRINES_DATA)) {
    WAYSHRINES_DATA.forEach(w => {
      const m = WS_NAMES_18[w.id];
      if (m) w.names = Object.assign({}, m);
    });
  }
  window._rsPantheon18LangsCoreApplied = true;
}

function applyCovenants18LanguageNames() {
  if (window._rsCovenants18LangsApplied) return;
  if (typeof ABYSSAL_COVENANTS_DATA === 'undefined' || !Array.isArray(ABYSSAL_COVENANTS_DATA)) return;
  const COV_NAMES_18 = {
    azura:         { calderic: 'Hespera',       skaldic: 'Skumr',     aelish: 'Aelnoctis', velari: 'Duskvel',  sylvani: 'Gloamleaf', feyric: 'Twilit',     mirek: 'Mireglare', imcandic: 'Vesper',   kragish: 'Zulnyx',    khalish: 'Shafaq',   skrit: 'Blinky',   sauric: 'Sshasp',   drakish: 'Eclipsa',  avelic: 'Duskwin',  thalassic: 'Tidedusk', lithic: 'Umbrax',  jotunic: 'Rokr',    cindric: 'Ashglow' },
    boethiah:      { calderic: 'Iscar',         skaldic: 'Nidhog',    aelish: 'Xarthorn',  velari: 'Veylkar',  sylvani: 'Briarstab', feyric: 'Backbite',   mirek: 'Bogknife',  imcandic: 'Kragin',   kragish: 'Skarzul',   khalish: 'Khandar',  skrit: 'Shivv',    sauric: 'Sskarl',   drakish: 'Vexis',    avelic: 'Shrike',   thalassic: 'Undertow', lithic: 'Fracta',  jotunic: 'Svik',    cindric: 'Slitash' },
    clavicus:      { calderic: 'Obolus',        skaldic: 'Guldrik',   aelish: 'Miservael', velari: 'Vaelcoin', sylvani: 'Barteroak', feyric: 'Trickster',  mirek: 'Grubgilt',  imcandic: 'Bullion',  kragish: 'Zunvile',   khalish: 'Qirsh',    skrit: 'Shinies',  sauric: 'Ssold',    drakish: 'Avaris',   avelic: 'Magpix',   thalassic: 'Wreckage', lithic: 'Pyrite',  jotunic: 'Kaup',    cindric: 'Brimcoin' },
    hircine:       { calderic: 'Kern',          skaldic: 'Ulfr',      aelish: 'Taurvael',  velari: 'Ashhound', sylvani: 'Staglord',  feyric: 'Wildhunt',   mirek: 'Fenfang',   imcandic: 'Houndar',  kragish: 'Fangrosh',  khalish: 'Sayyad',   skrit: 'Sniffer',  sauric: 'Sstalk',   drakish: 'Apexis',   avelic: 'Raptor',   thalassic: 'Sharkin',  lithic: 'Craghunt',jotunic: 'Varg',    cindric: 'Pyrefang' },
    malacath:      { calderic: 'Skarn',         skaldic: 'Bitter',    aelish: 'Maldorn',   velari: 'Cinderor', sylvani: 'Bramblek',  feyric: 'Grudge',     mirek: 'Spitebog',  imcandic: 'Slagorn',  kragish: 'Mauloch',   khalish: 'Khaib',    skrit: 'Sorehead', sauric: 'Sskarn',   drakish: 'Brimax',   avelic: 'Brokenw',  thalassic: 'Barnacl',  lithic: 'Jagged',  jotunic: 'Hatr',    cindric: 'Slagthorn' },
    dagon:         { calderic: 'Tarhun',        skaldic: 'Ragnar',    aelish: 'Ignisvael', velari: 'Pyrevel',  sylvani: 'Crownfire', feyric: 'Ruinspark',  mirek: 'Rotblast',  imcandic: 'Blastor',  kragish: 'Dagmarak',  khalish: 'Jahim',    skrit: 'Boomer',   sauric: 'Sscorch',  drakish: 'Cataclys', avelic: 'Firegal',  thalassic: 'Tsunam',   lithic: 'Quakor',  jotunic: 'Muspel',  cindric: 'Eruptor' },
    meridia:       { calderic: 'Oriel',         skaldic: 'Solvi',     aelish: 'Caellux',   velari: 'Searvel',  sylvani: 'Sunbeam',   feyric: 'Dazzle',     mirek: 'Blinder',   imcandic: 'Lumen',    kragish: 'Luxkrag',   khalish: 'Noor',     skrit: 'Flashy',   sauric: 'Ssolar',   drakish: 'Solarix',  avelic: 'Zenith',   thalassic: 'Glint',    lithic: 'Prismor', jotunic: 'Ljosa',   cindric: 'Flare' },
    molag_bal:     { calderic: 'Domar',         skaldic: 'Jarn',      aelish: 'Maldom',    velari: 'Chainvel', sylvani: 'Strangle',  feyric: 'Shackle',    mirek: 'Drownor',   imcandic: 'Fetter',   kragish: 'Molagros',  khalish: 'Qahir',    skrit: 'Whipper',  sauric: 'Sbind',    drakish: 'Tyrann',   avelic: 'Cagewin',  thalassic: 'Riptide',  lithic: 'Crusher', jotunic: 'Banda',   cindric: 'Ironvent' },
    nocturnal:     { calderic: 'Sable',         skaldic: 'Natt',      aelish: 'Noctlyn',   velari: 'Shadvel',  sylvani: 'Nightcan',  feyric: 'Moonveil',   mirek: 'Peatdark',  imcandic: 'Deepdelv', kragish: 'Nyxthul',   khalish: 'Layla',    skrit: 'Sneaky',   sauric: 'Sshade',   drakish: 'Nyxis',    avelic: 'Owling',   thalassic: 'Abyssal',  lithic: 'Cavern',  jotunic: 'Myrkr',   cindric: 'Sootveil' },
    peryite:       { calderic: 'Murrain',       skaldic: 'Sott',      aelish: 'Morapox',   velari: 'Blightel', sylvani: 'Canker',    feyric: 'Mildew',     mirek: 'Bogsick',   imcandic: 'Rustor',   kragish: 'Rotgorg',   khalish: 'Waba',     skrit: 'Sneezy',   sauric: 'Sspox',    drakish: 'Miasma',   avelic: 'Plaguew',  thalassic: 'Redtide',  lithic: 'Corrode', jotunic: 'Pestir',  cindric: 'Fume' },
    sanguine:      { calderic: 'Ichor',         skaldic: 'Blod',      aelish: 'Sangvael',  velari: 'Crimvel',  sylvani: 'Redvine',   feyric: 'Revel',      mirek: 'Leechbog',  imcandic: 'Meadkeg',  kragish: 'Thulsang',  khalish: 'Khamr',    skrit: 'Sipper',   sauric: 'Ssang',    drakish: 'Sanguis',  avelic: 'Scarlet',  thalassic: 'Brinecup', lithic: 'Cinnab',  jotunic: 'Mjod',    cindric: 'Boilcup' },
    vaermina:      { calderic: 'Mara',          skaldic: 'Martr',     aelish: 'Chaosvael', velari: 'Dreadvel', sylvani: 'Nightcap',  feyric: 'Badream',    mirek: 'Mirefear',  imcandic: 'Torpor',   kragish: 'Madgorg',   khalish: 'Kabus',    skrit: 'Spooky',   sauric: 'Ssleep',   drakish: 'Phobis',   avelic: 'Harrow',   thalassic: 'Drowndr',  lithic: 'Stasis',  jotunic: 'Draum',   cindric: 'Fumehaze' },
    hermaeus_mora: { calderic: 'Nabon Thal',    skaldic: 'Sogur',     aelish: 'Thalvael',  velari: 'Tomevel',  sylvani: 'Deeproot',  feyric: 'Oldtale',    mirek: 'Sinkbook',  imcandic: 'Ledger',   kragish: 'Tidezul',   khalish: 'Maktub',   skrit: 'Scribbl',  sauric: 'Sscroll',  drakish: 'Archiv',   avelic: 'Quillw',   thalassic: 'Trench',   lithic: 'Tablet',  jotunic: 'Viti',    cindric: 'Ashlog' },
    mephala:       { calderic: 'Silene',        skaldic: 'Vefr',      aelish: 'Veyllyn',   velari: 'Silkvel',  sylvani: 'Gossamer',  feyric: 'Spinner',    mirek: 'Bogweb',    imcandic: 'Tether',   kragish: 'Webskar',   khalish: 'Ankabut',  skrit: 'Skitter',  sauric: 'Ssilk',    drakish: 'Arachn',   avelic: 'Snarew',   thalassic: 'Netter',   lithic: 'Veinweb', jotunic: 'Spinna',  cindric: 'Glassweb' },
    namira:        { calderic: 'Eresh',         skaldic: 'Rota',      aelish: 'Aeomire',   velari: 'Ashrot',   sylvani: 'Mulch',     feyric: 'Maggot',     mirek: 'Miregorg',  imcandic: 'Sludge',   kragish: 'Miregorg',  khalish: 'Afan',     skrit: 'Rotten',   sauric: 'Sscay',    drakish: 'Necros',   avelic: 'Vultur',   thalassic: 'Silt',     lithic: 'Erode',   jotunic: 'Funi',    cindric: 'Cinderot' },
    sheogorath:    { calderic: 'Bale / Orthos', skaldic: 'Galdr',     aelish: 'Pyrecalx',  velari: 'Frenzvel', sylvani: 'Thornlaw',  feyric: 'Madcap',     mirek: 'Bogmad',    imcandic: 'Gears',    kragish: 'Ashkrag',   khalish: 'Majnun',   skrit: 'Zany',     sauric: 'Ssplit',   drakish: 'Discord',  avelic: 'Spiral',   thalassic: 'Maelstr',  lithic: 'Crystal', jotunic: 'Odr',     cindric: 'Meltlaw' }
  };
  ABYSSAL_COVENANTS_DATA.forEach(c => {
    const m = COV_NAMES_18[c.id];
    if (m) c.names = Object.assign({}, m);
  });
  if (ABYSSAL_COVENANTS_DATA.length >= 16) window._rsCovenants18LangsApplied = true;
}

function ensureStonePerksCatalog() {
  if (!Array.isArray(window.STONE_PERK_SLOT_BASES)) {
    window.STONE_PERK_SLOT_BASES = [25000, 75000, 200000];
  }
  if (typeof window.STONE_PERK_GROWTH_MULT !== 'number') {
    window.STONE_PERK_GROWTH_MULT = 2.0;
  }
  if (!Array.isArray(window.WEAPON_STONE_PERKS)) {
    window.WEAPON_STONE_PERKS = [
      { id: 'wep_first_strike', name: 'First-Strike Edge', icon: '⚡', shortDesc: '+22% dmg on first hit vs fresh enemy' },
      { id: 'wep_bossbreaker', name: 'Bossbreaker', icon: '💀', shortDesc: '+12% dmg vs Bosses & Superiors' },
      { id: 'wep_momentum', name: 'Momentum', icon: '🔥', shortDesc: '+2% dmg per consecutive hit (max +16%, resets on kill)' },
      { id: 'wep_executioner', name: "Executioner's Edge", icon: '🪓', shortDesc: '+18% dmg vs enemies below 35% HP' },
      { id: 'wep_armor_sunder', name: 'Armor-Sunder', icon: '🔨', shortDesc: '+10% Defense Pen & +3% extra Fortification pierce' },
      { id: 'wep_overclocked', name: 'Overclocked Edge', icon: '⏱️', shortDesc: '+7% Attack Haste & +8% Sub-Tick Flurry' },
      { id: 'wep_razor_precision', name: 'Razor Precision', icon: '🎯', shortDesc: '+8% Crit Chance & +12% Crit Damage' },
      { id: 'wep_spec_conduit', name: 'Spec Conduit', icon: '🔋', shortDesc: '+14% Spec Energy Regen & +8% Spec Damage' },
      { id: 'wep_steady_floor', name: 'Steady Floor', icon: '⚖️', shortDesc: '+12% Minimum Hit Floor' },
      { id: 'wep_rupture_catalyst', name: 'Rupture Catalyst', icon: '💥', shortDesc: '+12% Condition Rate & +10% Detonation Amp' }
    ];
  }
  if (!Array.isArray(window.ARMOR_STONE_PERKS)) {
    window.ARMOR_STONE_PERKS = [
      { id: 'arm_bulwark_plating', name: 'Bulwark Plating', icon: '🛡️', shortDesc: '+6% Fortification Soak & +6% Max HP' },
      { id: 'arm_second_wind', name: 'Second Wind', icon: '💚', shortDesc: 'Below 30% HP restores 18% Max HP (30s CD)' },
      { id: 'arm_aegis_shell', name: 'Aegis Shell', icon: '🔷', shortDesc: '10% Max HP Crimson Ward on fight start / 15s vs Boss' },
      { id: 'arm_juggernaut_poise', name: 'Juggernaut Poise', icon: '🗿', shortDesc: '+15% Tenacity & -10% incoming Boss/Superior dmg' },
      { id: 'arm_phantom_weave', name: 'Phantom Weave', icon: '💨', shortDesc: '+8% Evasion; dodging restores +4% Spec Energy' },
      { id: 'arm_spiked_carapace', name: 'Spiked Carapace', icon: '🌵', shortDesc: '+18% Thorns & reflected hits slow enemy swings 2%' },
      { id: 'arm_sanguine_lining', name: 'Sanguine Lining', icon: '🩸', shortDesc: '+2.5% Life Steal & +10% Food/Elixir healing' },
      { id: 'arm_sanctified_trim', name: 'Sanctified Trim', icon: '🙏', shortDesc: '-12% Prayer Drain & +10% Max Prayer' },
      { id: 'arm_gilded_filigree', name: 'Gilded Filigree', icon: '🪙', shortDesc: '+10% Double-Plunder/Gold & +10% Salvage Dust' },
      { id: 'arm_packguard', name: 'Packguard', icon: '🐾', shortDesc: '+14% Pet Synergy & Pet absorbs 6% incoming dmg' }
    ];
  }
  return { weapon: window.WEAPON_STONE_PERKS, armor: window.ARMOR_STONE_PERKS };
}

function getStonePerkSlotCount(kind, tier) {
  if (kind !== 'weapon' && kind !== 'armor') return 0;
  return Math.max(0, Math.min(3, (Number(tier) || 1) - 4));
}

function getStonePerkPool(kind) {
  const cats = ensureStonePerksCatalog();
  if (kind === 'weapon') return cats.weapon;
  if (kind === 'armor') return cats.armor;
  return [];
}

function getStonePerkDef(kind, perkId) {
  if (!perkId) return null;
  const cats = ensureStonePerksCatalog();
  if (kind === 'weapon') return cats.weapon.find(p => p.id === perkId) || null;
  if (kind === 'armor') return cats.armor.find(p => p.id === perkId) || null;
  return cats.weapon.find(p => p.id === perkId) || cats.armor.find(p => p.id === perkId) || null;
}

function getStonePerkRerollCost(slotIdx, rerolls) {
  ensureStonePerksCatalog();
  const sIdx = Math.max(0, Math.min(2, Number(slotIdx) || 0));
  const count = Math.max(0, Math.floor(Number(rerolls) || 0));
  const base = window.STONE_PERK_SLOT_BASES[sIdx] || 25000;
  return Math.round(base * Math.pow(window.STONE_PERK_GROWTH_MULT || 2.0, count));
}

function rollRandomStonePerkId(kind, excludeIds) {
  const pool = getStonePerkPool(kind);
  if (!pool.length) return null;
  const excluded = new Set(Array.isArray(excludeIds) ? excludeIds : []);
  const avail = pool.filter(p => !excluded.has(p.id));
  const pickFrom = avail.length ? avail : pool;
  return pickFrom[Math.floor(Math.random() * pickFrom.length)].id;
}

function cloneStonePerks(perks) {
  if (!Array.isArray(perks) || perks.length === 0) return undefined;
  return perks
    .filter(p => p && typeof p.id === 'string')
    .map(p => ({ id: p.id, rerolls: Math.max(0, Math.floor(Number(p.rerolls) || 0)) }));
}

function ensureStonePerks(stone, kindOverride) {
  if (!stone || typeof stone !== 'object') return [];
  const kind = kindOverride || stone.kind;
  const targetCount = getStonePerkSlotCount(kind, stone.tier);
  if (targetCount <= 0) return Array.isArray(stone.perks) ? stone.perks : [];

  const pool = getStonePerkPool(kind);
  if (!pool.length) return [];
  const validIds = new Set(pool.map(p => p.id));
  const seen = new Set();
  const cleaned = [];

  if (Array.isArray(stone.perks)) {
    for (let i = 0; i < stone.perks.length && cleaned.length < targetCount; i++) {
      const entry = stone.perks[i];
      if (!entry || typeof entry.id !== 'string' || !validIds.has(entry.id) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      cleaned.push({ id: entry.id, rerolls: Math.max(0, Math.floor(Number(entry.rerolls) || 0)) });
    }
  }

  while (cleaned.length < targetCount) {
    const nextId = rollRandomStonePerkId(kind, Array.from(seen));
    if (!nextId) break;
    seen.add(nextId);
    cleaned.push({ id: nextId, rerolls: 0 });
  }

  stone.perks = cleaned;
  return stone.perks;
}

function rerollStonePerkInPlace(stone, slotIdx, kindOverride) {
  if (!stone || typeof stone !== 'object') return null;
  const kind = kindOverride || stone.kind;
  const perks = ensureStonePerks(stone, kind);
  const idx = Math.floor(Number(slotIdx));
  if (idx < 0 || idx >= perks.length) return null;

  const prevEntry = perks[idx];
  const excludeIds = perks.map(p => p.id);
  const nextId = rollRandomStonePerkId(kind, excludeIds);
  if (!nextId) return null;

  const nextRerolls = (prevEntry.rerolls || 0) + 1;
  perks[idx] = { id: nextId, rerolls: nextRerolls };
  return { prevId: prevEntry.id, nextId, rerolls: nextRerolls, def: getStonePerkDef(kind, nextId) };
}

function formatStonePerksTooltipText(stone, kindOverride) {
  if (!stone || !Array.isArray(stone.perks) || stone.perks.length === 0) return '';
  const kind = kindOverride || stone.kind;
  const parts = stone.perks.map(p => {
    const def = getStonePerkDef(kind, p.id);
    return def ? `${def.icon} ${def.name}` : p.id;
  });
  return `Perks (${parts.length}): ${parts.join(' • ')}`;
}

function getPetBattleMoveProfile(petItemOrId, levelOverride) {
  const rawId = typeof petItemOrId === 'object' && petItemOrId ? (petItemOrId.petId || petItemOrId.id) : String(petItemOrId || 'fire_imp');
  const cleanId = String(rawId).replace(/^pet_/, '');
  const cat = [...(typeof STARTER_PETS !== 'undefined' ? STARTER_PETS : []), ...(typeof WILD_EVOLVING_PETS !== 'undefined' ? WILD_EVOLVING_PETS : [])];
  const baseDef = cat.find(p => p.id === cleanId) || cat[0] || { id: 'fire_imp', name: 'Fire Imp Pet Stone', baseTier: 1, doctrines: ['PYRE', 'MARTYR'], statusType: 'burn', color: '#f97316' };
  const lvl = Math.max(1, Number(levelOverride ?? (typeof petItemOrId === 'object' ? petItemOrId?.level : baseDef.level)) || 1);
  const evo = typeof getPetEvolutionState === 'function' ? getPetEvolutionState({ petId: baseDef.id, level: lvl }) : null;
  const effTier = Math.max(baseDef.baseTier || 1, evo?.currentTier || (typeof petItemOrId === 'object' ? petItemOrId?.tier : 1) || 1);
  const dispName = (evo?.stageName || (typeof petItemOrId === 'object' && petItemOrId?.name) || baseDef.name || 'Pet Stone').replace(/\s*\(\+\d+\)\s*$/, '');
  const primaryDoc = (baseDef.doctrines && baseDef.doctrines[0]) || 'PYRE';
  const statusId = baseDef.statusType || (primaryDoc === 'PYRE' ? 'burn' : primaryDoc === 'SHATTER' ? 'brittle' : 'bleed');
  const maxHp = Math.round(95 + effTier * 36 + lvl * 3.4);
  const atk = Math.round(16 + effTier * 7.5 + lvl * 0.72);
  const def = Math.round(12 + effTier * 6.0 + lvl * 0.55);
  const spd = Math.round(14 + effTier * 4.5 + lvl * 0.48 + (primaryDoc === 'TEMPEST' || primaryDoc === 'PRECISION_PACK' ? 8 : 0));
  const beatMap = {
    PYRE: ['BLIGHT', 'PARASITIC'], SHATTER: ['PYRE', 'HEMORRHAGE'], BLIGHT: ['BASTION', 'TEMPEST'],
    TEMPEST: ['SHATTER', 'RUIN_EXEC'], HEMORRHAGE: ['CURSE_FATE', 'BLIGHT'], BASTION: ['HEMORRHAGE', 'PRECISION_PACK'],
    CURSE_FATE: ['BASTION', 'PYRE'], RUIN_EXEC: ['CURSE_FATE', 'MARTYR'], MARTYR: ['SHATTER', 'TEMPEST'],
    PARASITIC: ['RUIN_EXEC', 'BASTION'], PRECISION_PACK: ['TEMPEST', 'PARASITIC']
  };
  return {
    petId: baseDef.id, name: dispName, level: lvl, tier: effTier, color: baseDef.color || '#38bdf8',
    primaryDoc, doctrines: baseDef.doctrines || [primaryDoc], statusType: statusId,
    maxHp, atk, def, spd, strongVs: beatMap[primaryDoc] || [],
    moves: [
      { id: 'strike', name: 'Primal Fang', kind: 'dmg', mult: 1.0, acc: 0.96, desc: 'Reliable physical Pet Stone strike.' },
      { id: 'doctrine', name: `${primaryDoc.replace('_', ' ')} Surge`, kind: 'spec', mult: 1.28, acc: 0.90, status: statusId, cooldown: 2, desc: `Unleashes [${primaryDoc}] energy & inflicts ${statusId.toUpperCase()} (2t CD).` },
      { id: 'guard', name: 'Stone Carapace', kind: 'guard', healPct: 0.18, dmgCut: 0.45, cooldown: 3, desc: 'Restores 18% HP & halves incoming damage this turn (3t CD).' }
    ]
  };
}

function getDarkBrethrenPrinceShrines() {
  const covs = (typeof ABYSSAL_COVENANTS_DATA !== 'undefined' && Array.isArray(ABYSSAL_COVENANTS_DATA)) ? ABYSSAL_COVENANTS_DATA : [];
  const raceId = (typeof state !== 'undefined' && state?.identity?.race) ? state.identity.race : 'nord';
  const coords = [
    [8.0, 4.2], [11.8, 3.6], [15.2, 3.4], [20.8, 3.4], [24.2, 3.6], [28.0, 4.2],
    [6.0, 7.6], [6.0, 10.8], [6.0, 14.0], [30.0, 7.6], [30.0, 10.8], [30.0, 14.0],
    [15.0, 15.4], [19.0, 15.8], [23.0, 15.4], [26.5, 14.8]
  ];
  const princeCols = {
    azura: '#f59e0b', molag_bal: '#dc2626', hircine: '#22c55e', sheogorath: '#f97316',
    hermaeus_mora: '#14b8a6', boethiah: '#e11d48', nocturnal: '#6366f1', sanguine: '#be123c',
    malacath: '#d97706', meridia: '#fde047', vaermina: '#a855f7', namira: '#84cc16',
    mephala: '#9333ea', clavicus: '#2dd4bf', peryite: '#65a30d', dagon: '#ef4444', mehrunes_dagon: '#ef4444'
  };
  return covs.map((cv, idx) => {
    const pos = coords[idx] || [8.0 + (idx % 6) * 4.0, 4.0 + Math.floor(idx / 6) * 4.0];
    const locName = typeof getLocalizedDeityName === 'function' ? getLocalizedDeityName(cv, raceId, true) : cv.name;
    return {
      idx, covId: cv.id, name: locName, shortName: String(locName || cv.name).split(' (')[0],
      buff: cv.buff || '', trialDesc: cv.trialDesc || 'Fulfill Outer-Will combat trial',
      col: cv.col || cv.color || princeCols[cv.id] || '#c084fc',
      gx: pos[0], gy: pos[1]
    };
  });
}
