// Every pixelfx effect in this repository (src/fx/<category>/<name>.js; files starting with "_" are helpers), imported
// one by one: static imports only, so the single-file build carries them all and nothing is fetched while it runs.
// The battle's own moves use the first of these (moves.js, world.js); the showcase draws on all of them (flair.js,
// through the slots of fxregistry.js). Generated list: add an effect under src/fx and it needs a line here and below.

import * as moves_arrow_shot from "../../../src/fx/moves/arrow-shot.js";
import * as moves_dash_strike from "../../../src/fx/moves/dash-strike.js";
import * as moves_earth_stomp from "../../../src/fx/moves/earth-stomp.js";
import * as moves_fireball_throw from "../../../src/fx/moves/fireball-throw.js";
import * as moves_ground_pound from "../../../src/fx/moves/ground-pound.js";
import * as moves_holy_smite from "../../../src/fx/moves/holy-smite.js";
import * as moves_ice_lance_throw from "../../../src/fx/moves/ice-lance-throw.js";
import * as moves_lightning_call from "../../../src/fx/moves/lightning-call.js";
import * as moves_meteor_call from "../../../src/fx/moves/meteor-call.js";
import * as moves_pistol_shots from "../../../src/fx/moves/pistol-shots.js";
import * as moves_rocket_launcher from "../../../src/fx/moves/rocket-launcher.js";
import * as moves_sword_combo from "../../../src/fx/moves/sword-combo.js";
import * as melee_claw_swipe from "../../../src/fx/melee/claw-swipe.js";
import * as melee_dagger_flurry from "../../../src/fx/melee/dagger-flurry.js";
import * as melee_double_slash from "../../../src/fx/melee/double-slash.js";
import * as melee_hammer_smash from "../../../src/fx/melee/hammer-smash.js";
import * as melee_heavy_cleave from "../../../src/fx/melee/heavy-cleave.js";
import * as melee_scythe_reap from "../../../src/fx/melee/scythe-reap.js";
import * as melee_spear_sweep from "../../../src/fx/melee/spear-sweep.js";
import * as melee_spin_slash from "../../../src/fx/melee/spin-slash.js";
import * as melee_sword_slash from "../../../src/fx/melee/sword-slash.js";
import * as melee_thrust from "../../../src/fx/melee/thrust.js";
import * as melee_uppercut from "../../../src/fx/melee/uppercut.js";
import * as melee_whip_crack from "../../../src/fx/melee/whip-crack.js";
import * as impacts_blunt_hit from "../../../src/fx/impacts/blunt-hit.js";
import * as impacts_crit_hit from "../../../src/fx/impacts/crit-hit.js";
import * as impacts_ground_slam from "../../../src/fx/impacts/ground-slam.js";
import * as impacts_hit_spark from "../../../src/fx/impacts/hit-spark.js";
import * as impacts_parry from "../../../src/fx/impacts/parry.js";
import * as impacts_shield_block from "../../../src/fx/impacts/shield-block.js";
import * as fire_fireball from "../../../src/fx/fire/fireball.js";
import * as fire_fire_ring from "../../../src/fx/fire/fire-ring.js";
import * as fire_flame_pillar from "../../../src/fx/fire/flame-pillar.js";
import * as fire_meteor from "../../../src/fx/fire/meteor.js";
import * as fire_fire_breath from "../../../src/fx/fire/fire-breath.js";
import * as fire_campfire from "../../../src/fx/fire/campfire.js";
import * as fire_brazier from "../../../src/fx/fire/brazier.js";
import * as fire_torch from "../../../src/fx/fire/torch.js";
import * as fire_spirit_flame from "../../../src/fx/fire/spirit-flame.js";
import * as explosions_small_explosion from "../../../src/fx/explosions/small-explosion.js";
import * as explosions_big_explosion from "../../../src/fx/explosions/big-explosion.js";
import * as explosions_barrel_explosion from "../../../src/fx/explosions/barrel-explosion.js";
import * as explosions_dirt_explosion from "../../../src/fx/explosions/dirt-explosion.js";
import * as explosions_grenade from "../../../src/fx/explosions/grenade.js";
import * as explosions_nuke from "../../../src/fx/explosions/nuke.js";
import * as explosions_plasma_explosion from "../../../src/fx/explosions/plasma-explosion.js";
import * as explosions_smoke_bomb from "../../../src/fx/explosions/smoke-bomb.js";
import * as explosions_implosion from "../../../src/fx/explosions/implosion.js";
import * as ice_frost_nova from "../../../src/fx/ice/frost-nova.js";
import * as ice_ice_lance from "../../../src/fx/ice/ice-lance.js";
import * as ice_snowflake_burst from "../../../src/fx/ice/snowflake-burst.js";
import * as ice_ice_spikes from "../../../src/fx/ice/ice-spikes.js";
import * as ice_icicle_fall from "../../../src/fx/ice/icicle-fall.js";
import * as ice_ice_shatter from "../../../src/fx/ice/ice-shatter.js";
import * as ice_frost_breath from "../../../src/fx/ice/frost-breath.js";
import * as lightning_lightning_strike from "../../../src/fx/lightning/lightning-strike.js";
import * as lightning_chain_lightning from "../../../src/fx/lightning/chain-lightning.js";
import * as lightning_thunderclap from "../../../src/fx/lightning/thunderclap.js";
import * as lightning_zap_hit from "../../../src/fx/lightning/zap-hit.js";
import * as arcane_spell_charge from "../../../src/fx/arcane/spell-charge.js";
import * as arcane_arcane_missiles from "../../../src/fx/arcane/arcane-missiles.js";
import * as arcane_magic_circle_cast from "../../../src/fx/arcane/magic-circle-cast.js";
import * as arcane_mana_burst from "../../../src/fx/arcane/mana-burst.js";
import * as arcane_star_fall from "../../../src/fx/arcane/star-fall.js";
import * as arcane_blink_in from "../../../src/fx/arcane/blink-in.js";
import * as holy_smite from "../../../src/fx/holy/smite.js";
import * as holy_holy_pillar from "../../../src/fx/holy/holy-pillar.js";
import * as holy_heal from "../../../src/fx/holy/heal.js";
import * as holy_divine_shield from "../../../src/fx/holy/divine-shield.js";
import * as holy_feather_burst from "../../../src/fx/holy/feather-burst.js";
import * as shadow_black_hole from "../../../src/fx/shadow/black-hole.js";
import * as shadow_curse from "../../../src/fx/shadow/curse.js";
import * as shadow_dark_explosion from "../../../src/fx/shadow/dark-explosion.js";
import * as shadow_grasping_hands from "../../../src/fx/shadow/grasping-hands.js";
import * as shadow_hex_sigil from "../../../src/fx/shadow/hex-sigil.js";
import * as shadow_life_steal from "../../../src/fx/shadow/life-steal.js";
import * as shadow_shadow_flames from "../../../src/fx/shadow/shadow-flames.js";
import * as shadow_shadow_tendrils from "../../../src/fx/shadow/shadow-tendrils.js";
import * as shadow_void_orb from "../../../src/fx/shadow/void-orb.js";
import * as shadow_necro_skulls from "../../../src/fx/shadow/necro-skulls.js";
import * as status_burning from "../../../src/fx/status/burning.js";
import * as status_frozen from "../../../src/fx/status/frozen.js";
import * as status_poisoned from "../../../src/fx/status/poisoned.js";
import * as status_stunned from "../../../src/fx/status/stunned.js";
import * as status_cursed from "../../../src/fx/status/cursed.js";
import * as status_rage from "../../../src/fx/status/rage.js";
import * as status_bleeding from "../../../src/fx/status/bleeding.js";
import * as nature_acid_splash from "../../../src/fx/nature/acid-splash.js";
import * as nature_boulder from "../../../src/fx/nature/boulder.js";
import * as nature_earth_spike from "../../../src/fx/nature/earth-spike.js";
import * as nature_quake from "../../../src/fx/nature/quake.js";
import * as nature_spore_burst from "../../../src/fx/nature/spore-burst.js";
import * as nature_thorns from "../../../src/fx/nature/thorns.js";
import * as nature_vine_whip from "../../../src/fx/nature/vine-whip.js";
import * as nature_poison_cloud from "../../../src/fx/nature/poison-cloud.js";
import * as projectiles_arrow from "../../../src/fx/projectiles/arrow.js";
import * as projectiles_bullet_tracer from "../../../src/fx/projectiles/bullet-tracer.js";
import * as projectiles_muzzle_pistol from "../../../src/fx/projectiles/muzzle-pistol.js";
import * as projectiles_muzzle_shotgun from "../../../src/fx/projectiles/muzzle-shotgun.js";
import * as projectiles_rocket from "../../../src/fx/projectiles/rocket.js";
import * as projectiles_plasma_shot from "../../../src/fx/projectiles/plasma-shot.js";
import * as projectiles_laser_bolt from "../../../src/fx/projectiles/laser-bolt.js";
import * as spawn_spawn_portal from "../../../src/fx/spawn/spawn-portal.js";
import * as spawn_summon_rise from "../../../src/fx/spawn/summon-rise.js";
import * as spawn_respawn_beam from "../../../src/fx/spawn/respawn-beam.js";
import * as spawn_soul_rise from "../../../src/fx/spawn/soul-rise.js";
import * as spawn_poof from "../../../src/fx/spawn/poof.js";
import * as ui_damage_number from "../../../src/fx/ui/damage-number.js";
import * as ui_crit_number from "../../../src/fx/ui/crit-number.js";
import * as critters_slime from "../../../src/fx/critters/slime.js";
import * as critters_bat from "../../../src/fx/critters/bat.js";
import * as critters_ghost from "../../../src/fx/critters/ghost.js";
import * as critters_flying_skull from "../../../src/fx/critters/flying-skull.js";
import * as critters_eyeball from "../../../src/fx/critters/eyeball.js";
import * as critters_snake from "../../../src/fx/critters/snake.js";
import * as critters_wisp from "../../../src/fx/critters/wisp.js";
import * as critters_bird from "../../../src/fx/critters/bird.js";
import * as critters_butterfly from "../../../src/fx/critters/butterfly.js";
import * as water_splash from "../../../src/fx/water/splash.js";
import * as water_geyser from "../../../src/fx/water/geyser.js";
import * as projectiles_energy_disc from "../../../src/fx/projectiles/energy-disc.js";
import * as arcane_blink_out from "../../../src/fx/arcane/blink-out.js";
import * as shadow_soul_drain from "../../../src/fx/shadow/soul-drain.js";
import * as nature_root_snare from "../../../src/fx/nature/root-snare.js";
import * as status_petrified from "../../../src/fx/status/petrified.js";
import * as arcane_arcane_beam from "../../../src/fx/arcane/arcane-beam.js";
import * as arcane_arcane_orb from "../../../src/fx/arcane/arcane-orb.js";
import * as arcane_portal from "../../../src/fx/arcane/portal.js";
import * as arcane_rune_circle from "../../../src/fx/arcane/rune-circle.js";
import * as arcane_time_stop from "../../../src/fx/arcane/time-stop.js";
import * as critters_fish_school from "../../../src/fx/critters/fish-school.js";
import * as critters_frog from "../../../src/fx/critters/frog.js";
import * as critters_jellyfish from "../../../src/fx/critters/jellyfish.js";
import * as explosions_cartoon_pow from "../../../src/fx/explosions/cartoon-pow.js";
import * as explosions_firework_burst from "../../../src/fx/explosions/firework-burst.js";
import * as explosions_firework_rocket from "../../../src/fx/explosions/firework-rocket.js";
import * as fire_candle from "../../../src/fx/fire/candle.js";
import * as fire_fire_tornado from "../../../src/fx/fire/fire-tornado.js";
import * as fire_flamethrower from "../../../src/fx/fire/flamethrower.js";
import * as holy_blessing from "../../../src/fx/holy/blessing.js";
import * as holy_halo from "../../../src/fx/holy/halo.js";
import * as holy_heal_aoe from "../../../src/fx/holy/heal-aoe.js";
import * as holy_resurrection from "../../../src/fx/holy/resurrection.js";
import * as holy_sunburst from "../../../src/fx/holy/sunburst.js";
import * as ice_blizzard_vortex from "../../../src/fx/ice/blizzard-vortex.js";
import * as ice_freeze from "../../../src/fx/ice/freeze.js";
import * as ice_ice_crystal from "../../../src/fx/ice/ice-crystal.js";
import * as impacts_bullet_impact from "../../../src/fx/impacts/bullet-impact.js";
import * as impacts_heavy_landing from "../../../src/fx/impacts/heavy-landing.js";
import * as impacts_hit_flash from "../../../src/fx/impacts/hit-flash.js";
import * as impacts_impact_frame from "../../../src/fx/impacts/impact-frame.js";
import * as impacts_ricochet from "../../../src/fx/impacts/ricochet.js";
import * as lightning_ball_lightning from "../../../src/fx/lightning/ball-lightning.js";
import * as lightning_charge_up from "../../../src/fx/lightning/charge-up.js";
import * as lightning_electrified from "../../../src/fx/lightning/electrified.js";
import * as lightning_plasma_ball from "../../../src/fx/lightning/plasma-ball.js";
import * as lightning_spark_arc from "../../../src/fx/lightning/spark-arc.js";
import * as lightning_storm_cloud from "../../../src/fx/lightning/storm-cloud.js";
import * as lightning_tesla_coil from "../../../src/fx/lightning/tesla-coil.js";
import * as nature_healing_bloom from "../../../src/fx/nature/healing-bloom.js";
import * as nature_leaf_storm from "../../../src/fx/nature/leaf-storm.js";
import * as nature_tornado from "../../../src/fx/nature/tornado.js";
import * as nature_toxic_puddle from "../../../src/fx/nature/toxic-puddle.js";
import * as pickups_chest_open from "../../../src/fx/pickups/chest-open.js";
import * as pickups_coin_spin from "../../../src/fx/pickups/coin-spin.js";
import * as pickups_collect_burst from "../../../src/fx/pickups/collect-burst.js";
import * as pickups_crystal_shard from "../../../src/fx/pickups/crystal-shard.js";
import * as pickups_gem_spin from "../../../src/fx/pickups/gem-spin.js";
import * as pickups_heart_pickup from "../../../src/fx/pickups/heart-pickup.js";
import * as pickups_key_glint from "../../../src/fx/pickups/key-glint.js";
import * as pickups_loot_beam from "../../../src/fx/pickups/loot-beam.js";
import * as pickups_potion from "../../../src/fx/pickups/potion.js";
import * as pickups_power_star from "../../../src/fx/pickups/power-star.js";
import * as pickups_xp_orb from "../../../src/fx/pickups/xp-orb.js";
import * as projectiles_cannonball from "../../../src/fx/projectiles/cannonball.js";
import * as projectiles_flare from "../../../src/fx/projectiles/flare.js";
import * as projectiles_homing_missile from "../../../src/fx/projectiles/homing-missile.js";
import * as projectiles_magic_missile from "../../../src/fx/projectiles/magic-missile.js";
import * as projectiles_muzzle_smg from "../../../src/fx/projectiles/muzzle-smg.js";
import * as scifi_emp_blast from "../../../src/fx/scifi/emp-blast.js";
import * as scifi_energy_core from "../../../src/fx/scifi/energy-core.js";
import * as scifi_force_field from "../../../src/fx/scifi/force-field.js";
import * as scifi_glitch from "../../../src/fx/scifi/glitch.js";
import * as scifi_hologram from "../../../src/fx/scifi/hologram.js";
import * as scifi_jetpack from "../../../src/fx/scifi/jetpack.js";
import * as scifi_laser_grid from "../../../src/fx/scifi/laser-grid.js";
import * as scifi_scanner from "../../../src/fx/scifi/scanner.js";
import * as scifi_teleporter_pad from "../../../src/fx/scifi/teleporter-pad.js";
import * as scifi_tractor_beam from "../../../src/fx/scifi/tractor-beam.js";
import * as scifi_warp_in from "../../../src/fx/scifi/warp-in.js";
import * as scifi_warp_out from "../../../src/fx/scifi/warp-out.js";
import * as shadow_eclipse from "../../../src/fx/shadow/eclipse.js";
import * as spawn_coin_drop from "../../../src/fx/spawn/coin-drop.js";
import * as spawn_disintegrate from "../../../src/fx/spawn/disintegrate.js";
import * as spawn_dissolve_burn from "../../../src/fx/spawn/dissolve-burn.js";
import * as spawn_egg_hatch from "../../../src/fx/spawn/egg-hatch.js";
import * as spawn_shatter_death from "../../../src/fx/spawn/shatter-death.js";
import * as status_charmed from "../../../src/fx/status/charmed.js";
import * as status_confused from "../../../src/fx/status/confused.js";
import * as status_haste from "../../../src/fx/status/haste.js";
import * as status_sleep from "../../../src/fx/status/sleep.js";
import * as status_slowed from "../../../src/fx/status/slowed.js";
import * as transitions_blinds from "../../../src/fx/transitions/blinds.js";
import * as transitions_burn_away from "../../../src/fx/transitions/burn-away.js";
import * as transitions_crt_off from "../../../src/fx/transitions/crt-off.js";
import * as transitions_diamond_wipe from "../../../src/fx/transitions/diamond-wipe.js";
import * as transitions_glitch_wipe from "../../../src/fx/transitions/glitch-wipe.js";
import * as transitions_iris from "../../../src/fx/transitions/iris.js";
import * as transitions_pixel_dissolve from "../../../src/fx/transitions/pixel-dissolve.js";
import * as transitions_shatter_wipe from "../../../src/fx/transitions/shatter-wipe.js";
import * as transitions_slash_wipe from "../../../src/fx/transitions/slash-wipe.js";
import * as transitions_star_iris from "../../../src/fx/transitions/star-iris.js";
import * as ui_achievement from "../../../src/fx/ui/achievement.js";
import * as ui_coin_collect from "../../../src/fx/ui/coin-collect.js";
import * as ui_combo_counter from "../../../src/fx/ui/combo-counter.js";
import * as ui_confetti from "../../../src/fx/ui/confetti.js";
import * as ui_countdown from "../../../src/fx/ui/countdown.js";
import * as ui_exclamation from "../../../src/fx/ui/exclamation.js";
import * as ui_health_bar_hit from "../../../src/fx/ui/health-bar-hit.js";
import * as ui_heart_lost from "../../../src/fx/ui/heart-lost.js";
import * as ui_level_up from "../../../src/fx/ui/level-up.js";
import * as ui_quest_complete from "../../../src/fx/ui/quest-complete.js";
import * as water_bubbles from "../../../src/fx/water/bubbles.js";
import * as water_drip from "../../../src/fx/water/drip.js";
import * as water_fountain from "../../../src/fx/water/fountain.js";
import * as water_rain_splash from "../../../src/fx/water/rain-splash.js";
import * as water_ripples from "../../../src/fx/water/ripples.js";
import * as water_water_jet from "../../../src/fx/water/water-jet.js";
import * as water_water_orb from "../../../src/fx/water/water-orb.js";
import * as water_waterfall from "../../../src/fx/water/waterfall.js";
import * as water_wave_crash from "../../../src/fx/water/wave-crash.js";
import * as water_whirlpool from "../../../src/fx/water/whirlpool.js";
import * as weather_aurora from "../../../src/fx/weather/aurora.js";
import * as weather_blizzard from "../../../src/fx/weather/blizzard.js";
import * as weather_cherry_blossoms from "../../../src/fx/weather/cherry-blossoms.js";
import * as weather_clouds from "../../../src/fx/weather/clouds.js";
import * as weather_falling_leaves from "../../../src/fx/weather/falling-leaves.js";
import * as weather_fireflies from "../../../src/fx/weather/fireflies.js";
import * as weather_fog from "../../../src/fx/weather/fog.js";
import * as weather_god_rays from "../../../src/fx/weather/god-rays.js";
import * as weather_rain from "../../../src/fx/weather/rain.js";
import * as weather_shooting_stars from "../../../src/fx/weather/shooting-stars.js";
import * as weather_snow from "../../../src/fx/weather/snow.js";
import * as weather_storm from "../../../src/fx/weather/storm.js";

/** Effect modules by pixelfx id. */
export const FX = {
  "moves/arrow-shot": moves_arrow_shot,
  "moves/dash-strike": moves_dash_strike,
  "moves/earth-stomp": moves_earth_stomp,
  "moves/fireball-throw": moves_fireball_throw,
  "moves/ground-pound": moves_ground_pound,
  "moves/holy-smite": moves_holy_smite,
  "moves/ice-lance-throw": moves_ice_lance_throw,
  "moves/lightning-call": moves_lightning_call,
  "moves/meteor-call": moves_meteor_call,
  "moves/pistol-shots": moves_pistol_shots,
  "moves/rocket-launcher": moves_rocket_launcher,
  "moves/sword-combo": moves_sword_combo,
  "melee/claw-swipe": melee_claw_swipe,
  "melee/dagger-flurry": melee_dagger_flurry,
  "melee/double-slash": melee_double_slash,
  "melee/hammer-smash": melee_hammer_smash,
  "melee/heavy-cleave": melee_heavy_cleave,
  "melee/scythe-reap": melee_scythe_reap,
  "melee/spear-sweep": melee_spear_sweep,
  "melee/spin-slash": melee_spin_slash,
  "melee/sword-slash": melee_sword_slash,
  "melee/thrust": melee_thrust,
  "melee/uppercut": melee_uppercut,
  "melee/whip-crack": melee_whip_crack,
  "impacts/blunt-hit": impacts_blunt_hit,
  "impacts/crit-hit": impacts_crit_hit,
  "impacts/ground-slam": impacts_ground_slam,
  "impacts/hit-spark": impacts_hit_spark,
  "impacts/parry": impacts_parry,
  "impacts/shield-block": impacts_shield_block,
  "fire/fireball": fire_fireball,
  "fire/fire-ring": fire_fire_ring,
  "fire/flame-pillar": fire_flame_pillar,
  "fire/meteor": fire_meteor,
  "fire/fire-breath": fire_fire_breath,
  "fire/campfire": fire_campfire,
  "fire/brazier": fire_brazier,
  "fire/torch": fire_torch,
  "fire/spirit-flame": fire_spirit_flame,
  "explosions/small-explosion": explosions_small_explosion,
  "explosions/big-explosion": explosions_big_explosion,
  "explosions/barrel-explosion": explosions_barrel_explosion,
  "explosions/dirt-explosion": explosions_dirt_explosion,
  "explosions/grenade": explosions_grenade,
  "explosions/nuke": explosions_nuke,
  "explosions/plasma-explosion": explosions_plasma_explosion,
  "explosions/smoke-bomb": explosions_smoke_bomb,
  "explosions/implosion": explosions_implosion,
  "ice/frost-nova": ice_frost_nova,
  "ice/ice-lance": ice_ice_lance,
  "ice/snowflake-burst": ice_snowflake_burst,
  "ice/ice-spikes": ice_ice_spikes,
  "ice/icicle-fall": ice_icicle_fall,
  "ice/ice-shatter": ice_ice_shatter,
  "ice/frost-breath": ice_frost_breath,
  "lightning/lightning-strike": lightning_lightning_strike,
  "lightning/chain-lightning": lightning_chain_lightning,
  "lightning/thunderclap": lightning_thunderclap,
  "lightning/zap-hit": lightning_zap_hit,
  "arcane/spell-charge": arcane_spell_charge,
  "arcane/arcane-missiles": arcane_arcane_missiles,
  "arcane/magic-circle-cast": arcane_magic_circle_cast,
  "arcane/mana-burst": arcane_mana_burst,
  "arcane/star-fall": arcane_star_fall,
  "arcane/blink-in": arcane_blink_in,
  "holy/smite": holy_smite,
  "holy/holy-pillar": holy_holy_pillar,
  "holy/heal": holy_heal,
  "holy/divine-shield": holy_divine_shield,
  "holy/feather-burst": holy_feather_burst,
  "shadow/black-hole": shadow_black_hole,
  "shadow/curse": shadow_curse,
  "shadow/dark-explosion": shadow_dark_explosion,
  "shadow/grasping-hands": shadow_grasping_hands,
  "shadow/hex-sigil": shadow_hex_sigil,
  "shadow/life-steal": shadow_life_steal,
  "shadow/shadow-flames": shadow_shadow_flames,
  "shadow/shadow-tendrils": shadow_shadow_tendrils,
  "shadow/void-orb": shadow_void_orb,
  "shadow/necro-skulls": shadow_necro_skulls,
  "status/burning": status_burning,
  "status/frozen": status_frozen,
  "status/poisoned": status_poisoned,
  "status/stunned": status_stunned,
  "status/cursed": status_cursed,
  "status/rage": status_rage,
  "status/bleeding": status_bleeding,
  "nature/acid-splash": nature_acid_splash,
  "nature/boulder": nature_boulder,
  "nature/earth-spike": nature_earth_spike,
  "nature/quake": nature_quake,
  "nature/spore-burst": nature_spore_burst,
  "nature/thorns": nature_thorns,
  "nature/vine-whip": nature_vine_whip,
  "nature/poison-cloud": nature_poison_cloud,
  "projectiles/arrow": projectiles_arrow,
  "projectiles/bullet-tracer": projectiles_bullet_tracer,
  "projectiles/muzzle-pistol": projectiles_muzzle_pistol,
  "projectiles/muzzle-shotgun": projectiles_muzzle_shotgun,
  "projectiles/rocket": projectiles_rocket,
  "projectiles/plasma-shot": projectiles_plasma_shot,
  "projectiles/laser-bolt": projectiles_laser_bolt,
  "spawn/spawn-portal": spawn_spawn_portal,
  "spawn/summon-rise": spawn_summon_rise,
  "spawn/respawn-beam": spawn_respawn_beam,
  "spawn/soul-rise": spawn_soul_rise,
  "spawn/poof": spawn_poof,
  "ui/damage-number": ui_damage_number,
  "ui/crit-number": ui_crit_number,
  "critters/slime": critters_slime,
  "critters/bat": critters_bat,
  "critters/ghost": critters_ghost,
  "critters/flying-skull": critters_flying_skull,
  "critters/eyeball": critters_eyeball,
  "critters/snake": critters_snake,
  "critters/wisp": critters_wisp,
  "critters/bird": critters_bird,
  "critters/butterfly": critters_butterfly,
  "water/splash": water_splash,
  "water/geyser": water_geyser,
  "projectiles/energy-disc": projectiles_energy_disc,
  "arcane/blink-out": arcane_blink_out,
  "shadow/soul-drain": shadow_soul_drain,
  "nature/root-snare": nature_root_snare,
  "status/petrified": status_petrified,
  "arcane/arcane-beam": arcane_arcane_beam,
  "arcane/arcane-orb": arcane_arcane_orb,
  "arcane/portal": arcane_portal,
  "arcane/rune-circle": arcane_rune_circle,
  "arcane/time-stop": arcane_time_stop,
  "critters/fish-school": critters_fish_school,
  "critters/frog": critters_frog,
  "critters/jellyfish": critters_jellyfish,
  "explosions/cartoon-pow": explosions_cartoon_pow,
  "explosions/firework-burst": explosions_firework_burst,
  "explosions/firework-rocket": explosions_firework_rocket,
  "fire/candle": fire_candle,
  "fire/fire-tornado": fire_fire_tornado,
  "fire/flamethrower": fire_flamethrower,
  "holy/blessing": holy_blessing,
  "holy/halo": holy_halo,
  "holy/heal-aoe": holy_heal_aoe,
  "holy/resurrection": holy_resurrection,
  "holy/sunburst": holy_sunburst,
  "ice/blizzard-vortex": ice_blizzard_vortex,
  "ice/freeze": ice_freeze,
  "ice/ice-crystal": ice_ice_crystal,
  "impacts/bullet-impact": impacts_bullet_impact,
  "impacts/heavy-landing": impacts_heavy_landing,
  "impacts/hit-flash": impacts_hit_flash,
  "impacts/impact-frame": impacts_impact_frame,
  "impacts/ricochet": impacts_ricochet,
  "lightning/ball-lightning": lightning_ball_lightning,
  "lightning/charge-up": lightning_charge_up,
  "lightning/electrified": lightning_electrified,
  "lightning/plasma-ball": lightning_plasma_ball,
  "lightning/spark-arc": lightning_spark_arc,
  "lightning/storm-cloud": lightning_storm_cloud,
  "lightning/tesla-coil": lightning_tesla_coil,
  "nature/healing-bloom": nature_healing_bloom,
  "nature/leaf-storm": nature_leaf_storm,
  "nature/tornado": nature_tornado,
  "nature/toxic-puddle": nature_toxic_puddle,
  "pickups/chest-open": pickups_chest_open,
  "pickups/coin-spin": pickups_coin_spin,
  "pickups/collect-burst": pickups_collect_burst,
  "pickups/crystal-shard": pickups_crystal_shard,
  "pickups/gem-spin": pickups_gem_spin,
  "pickups/heart-pickup": pickups_heart_pickup,
  "pickups/key-glint": pickups_key_glint,
  "pickups/loot-beam": pickups_loot_beam,
  "pickups/potion": pickups_potion,
  "pickups/power-star": pickups_power_star,
  "pickups/xp-orb": pickups_xp_orb,
  "projectiles/cannonball": projectiles_cannonball,
  "projectiles/flare": projectiles_flare,
  "projectiles/homing-missile": projectiles_homing_missile,
  "projectiles/magic-missile": projectiles_magic_missile,
  "projectiles/muzzle-smg": projectiles_muzzle_smg,
  "scifi/emp-blast": scifi_emp_blast,
  "scifi/energy-core": scifi_energy_core,
  "scifi/force-field": scifi_force_field,
  "scifi/glitch": scifi_glitch,
  "scifi/hologram": scifi_hologram,
  "scifi/jetpack": scifi_jetpack,
  "scifi/laser-grid": scifi_laser_grid,
  "scifi/scanner": scifi_scanner,
  "scifi/teleporter-pad": scifi_teleporter_pad,
  "scifi/tractor-beam": scifi_tractor_beam,
  "scifi/warp-in": scifi_warp_in,
  "scifi/warp-out": scifi_warp_out,
  "shadow/eclipse": shadow_eclipse,
  "spawn/coin-drop": spawn_coin_drop,
  "spawn/disintegrate": spawn_disintegrate,
  "spawn/dissolve-burn": spawn_dissolve_burn,
  "spawn/egg-hatch": spawn_egg_hatch,
  "spawn/shatter-death": spawn_shatter_death,
  "status/charmed": status_charmed,
  "status/confused": status_confused,
  "status/haste": status_haste,
  "status/sleep": status_sleep,
  "status/slowed": status_slowed,
  "transitions/blinds": transitions_blinds,
  "transitions/burn-away": transitions_burn_away,
  "transitions/crt-off": transitions_crt_off,
  "transitions/diamond-wipe": transitions_diamond_wipe,
  "transitions/glitch-wipe": transitions_glitch_wipe,
  "transitions/iris": transitions_iris,
  "transitions/pixel-dissolve": transitions_pixel_dissolve,
  "transitions/shatter-wipe": transitions_shatter_wipe,
  "transitions/slash-wipe": transitions_slash_wipe,
  "transitions/star-iris": transitions_star_iris,
  "ui/achievement": ui_achievement,
  "ui/coin-collect": ui_coin_collect,
  "ui/combo-counter": ui_combo_counter,
  "ui/confetti": ui_confetti,
  "ui/countdown": ui_countdown,
  "ui/exclamation": ui_exclamation,
  "ui/health-bar-hit": ui_health_bar_hit,
  "ui/heart-lost": ui_heart_lost,
  "ui/level-up": ui_level_up,
  "ui/quest-complete": ui_quest_complete,
  "water/bubbles": water_bubbles,
  "water/drip": water_drip,
  "water/fountain": water_fountain,
  "water/rain-splash": water_rain_splash,
  "water/ripples": water_ripples,
  "water/water-jet": water_water_jet,
  "water/water-orb": water_water_orb,
  "water/waterfall": water_waterfall,
  "water/wave-crash": water_wave_crash,
  "water/whirlpool": water_whirlpool,
  "weather/aurora": weather_aurora,
  "weather/blizzard": weather_blizzard,
  "weather/cherry-blossoms": weather_cherry_blossoms,
  "weather/clouds": weather_clouds,
  "weather/falling-leaves": weather_falling_leaves,
  "weather/fireflies": weather_fireflies,
  "weather/fog": weather_fog,
  "weather/god-rays": weather_god_rays,
  "weather/rain": weather_rain,
  "weather/shooting-stars": weather_shooting_stars,
  "weather/snow": weather_snow,
  "weather/storm": weather_storm,
};

/** The module for an id, or a clear error. */
export function fx(id) {
  const m = FX[id];
  if (!m) throw new Error(`pixelfx effect not bundled: ${id}`);
  return m;
}
