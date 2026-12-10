# PvZ gameplay map: actual Cocos engine code

This maps the existing source in this repository. It is not a new game and does not describe the removed substitute simulation.

| Part | Actual code and data | Existing behavior |
| --- | --- | --- |
| Board/map lanes | mods/pvz-base/gameplay/definitions/boards.json; assets/scripts/client/level/LevelGeometry.ts | Lawn rows, positions and planting cells |
| Adventure levels | mods/pvz-base/gameplay/levels.json; assets/scripts/server/level/level.ts | Wave timing, seed choices, intro and win/loss flow |
| Plants | mods/pvz-base/gameplay/definitions/plants.json; assets/scripts/server/plants/ | Plant behavior, target selection, cooldowns |
| Zombies | mods/pvz-base/gameplay/definitions/zombies.json; assets/scripts/server/zombies/ | Movement, armor, damage, AI |
| Shots | assets/scripts/server/plants/Shooter.ts | Burst timing, projectile creation, target selection |
| Projectile hit/damage | assets/scripts/server/projectiles/Projectile.ts | Actual projectile launch, hit detection, damage |
| Zombie groups | assets/scripts/server/level/waves.ts; assets/scripts/server/zombies/spawn.ts | Wave planning and actual spawn |
| Cocos game scene | assets/scenes/scene.scene; assets/scripts/app/GameApp.ts | Main Cocos application, UI and play scene |
| Animated views | assets/scripts/client/level/LevelEntityRenderer.ts; assets/scripts/client/plants/; assets/scripts/client/zombies/ | Character instances and animations |
| Drawing resources | assets/scripts/client/content/ModResources.ts; tools/pvz/importer.py | Loads images and animation tracks from the game asset ZIP |
| Mod #1 | mods/powershots/src/server/index.ts; mods/powershots/assets/gameplay/levels.json | Separate shot count per shooter and 200 x 50 buckethead challenge |

The code's actual shoot path is Shooter.attack -> launchProjectile -> Projectile.launch. The Power Shots Mod intercepts the per-projectile launch and changes the projectile's own damage while keeping the game's original map and character logic.

### The unavoidable media dependency

Cocos source and character definitions do not encode their pictures. The importer needs images and reanimation tracks to produce assets/resources/base.zip. A compiled Cocos application without this pack cannot draw the original map, plant or zombie images. This is why the repository cannot publish the original-looking game with source code alone.

The build script fails rather than displaying another game or pretending to be playable.
