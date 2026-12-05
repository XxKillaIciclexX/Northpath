# ASA DevKit creature Data Table

The shared creature resolver uses `DT_IcePackCreaturesSoft` for both spawn paths. The command takes a table row name, a level from 1 to 150, and the survivor’s numeric Specimen Implant ID.

See the [player effects DevKit guide](player-effects.md) for the separate gift effects command and play tests.

## Wild and tamed dinosaur rewards

The dashboard saves **Wild** or **Tamed** on dinosaur actions in Gift Rules and Kits. Hosted delivery sends both command forms. The [hosted tame catalog](../relay/hosted-tames.json) defines which creatures the dashboard offers as tamed rewards. The local Custom Rules engine handles wild delivery.

| Reward | Script command | In-game result |
| --- | --- | --- |
| Wild | `IcePackSpawn,Parasaur,25,12345` | A wild level-25 Parasaur beside the specified survivor. |
| Tamed | `IcePackSpawnTamed,Parasaur,25,12345` | A Parasaur with base level 25 and ARK's taming bonus applied, owned according to the specified survivor's normal survivor and tribe ownership rules. |

Both commands should use `DT_IcePackCreaturesSoft`, the existing level validation and spawn placement, and the same cooldown. Only the tamed case needs the matched controller and an extra post-spawn taming step. Use the controller returned by `IcePack_FindEffectSurvivor` for tamed requests, so the mod knows which survivor receives ownership even when several players are online.

### Add the targeted tame command

1. In **`BP_IcePackCommandHandler`**, add two inputs to the entry for `IcePack_PerformSpawn`. Add `TameSpawn` (**Boolean**) and `TameController` (**ShooterPlayerController Object Reference**). On both existing wild call sites, leave `TameSpawn` unchecked and `TameController` empty.
2. In **`IcePack_OnScriptCommand`**, add `IcePackSpawnTamed` to the command-name switch. Reuse the existing targeted spawn validation and creature resolver. The array must have exactly four fields. Index `1` is the creature token, index `2` is the level (`1–150`), and index `3` is the required numeric Specimen Implant ID. A three-field tame command ends before spawning.
3. On the new command's validated path, call `IcePack_FindEffectSurvivor` with index `3`. Continue on **Found**. Feed **Survivor** into the same spawn placement logic as the targeted wild path. At the shared `IcePack_PerformSpawn` call, check `TameSpawn` and wire **`IcePack_FindEffectSurvivor` → Controller → TameController**. Compile so you can verify the call pins. Use the controller from this request throughout the taming path.

### Wire Tame Dino inside the shared spawn entry

1. Follow the existing **Spawn Actor from Class** execution through its initial level setup. Insert a **Branch** with `TameSpawn` as **Condition**, before the existing success message. Use **False** for the original spawn completion. Use **True** for taming.
2. Route **True → Is Valid**, with the spawn node's blue **Return Value** as **Input Object**. If needed, continue the valid path through **Cast To PrimalDinoCharacter** and use **As PrimalDinoCharacter**. From the typed creature pin, look for **Can Tame**. If exposed, pass `TameController`, leave its tame-limit override off, and only call **Tame Dino** when eligible. On a rejection, **Destroy Actor** targets the spawn node's return value and the debug log reports the failed tame.
3. Wire the spawned creature reference into **Tame Dino → Target** and `TameController` into **For PC**. Set the pins as shown below. [ASA taming call and eligibility check](https://arkserverapi.wiki/asa/struct_a_primal_dino_character.html)

   | Pin | First PIE test setting |
   | --- | --- |
   | **Ignore Max Tame Limit** | Unchecked |
   | **Override Taming Team ID** | `0`, the default shown in the DevKit |
   | **Prevent Name Dialog** | Checked |
   | **Skip Adding Tamed Levels** | Unchecked for the cook candidate. ARK can add bonus levels to the requested base level. |
   | **Suppress Notifications** | Unchecked |
   | **Prevent Dossier and Milestones** | Unchecked |

4. **Tame Dino** has a white completion pin. For the first PIE check, connect it to a temporary `Tame Dino called` print, then verify ownership and the actual level in ARK. For live delivery, use an exposed tamed-state or ownership getter to confirm the result before reporting success, and remove the spawned actor on failure.

### Diagnose a tamed request that produces a wild creature

1. In `IcePack_PerformSpawn`, temporarily print `Wild path` on the mode Branch's **False** output and keep `Tame Dino called` after the taming node. On **True**, validate `TameController` before the tame call. Print `Tame controller missing` on **Is Not Valid**. A tamed command that prints `Wild path` needs the **Tame Spawn** input checked on its call node. A missing controller needs **IcePack_FindEffectSurvivor → Controller** wired to that call's **Tame Controller** input.
2. In the first test, `Tame Dino called` printed and the new Parasaur stayed wild. The PIE HUD showed **Team: 1** while aiming at the Parasaur. To read the survivor's tribe team in the same HUD, place a foundation with the test survivor while they are in a tribe. Run `setcheatplayer true` in PIE, then aim at the tribe-owned foundation and record its **Team**. Aim at the new Parasaur afterward to compare. Run `setcheatplayer false` when finished. [ARK console command reference](https://ark.wiki.gg/wiki/Console_commands)
3. For a dynamic Blueprint read, search **Targeting Team** from `TameController` with **Context Sensitive** enabled. If a getter is available, convert the integer to a string and print it before taming. Compare it with the foundation's team from the HUD. If the controller getter is unavailable, try the same search from the matched survivor cast to **ShooterCharacter**. [ASA controller team field](https://arkserverapi.wiki/asa/struct_a_shooter_player_controller.html)
4. For the next PIE test, use the verified survivor team in the exposed **Tame Dino → Override Taming Team ID** pin and keep **Ignore Max Tame Limit** unchecked. Use the printed team getter output if available, or enter the test tribe's team as a temporary literal for a single PIE session. Check the new creature's ownership and tame state in game. The override is an experiment with the available Blueprint pin. The native spawn-and-tame helper initializes **Taming Team ID** and tribe taming settings before calling `TameDino`; if the override alone fails, check those native preparation steps separately. [ASA spawn-and-tame helper](https://arkserverapi.wiki/asa/_ark_api_utils_8h_source.html)
5. The manual team override tamed the Parasaur on spawn in PIE. Replace the test literal with the matched controller's effective **Targeting Team**. Use the matched survivor's **Targeting Team** if the controller getter is unavailable and the survivor getter matches the team's HUD reading. Keep **For PC** connected to the matched controller and **Ignore Max Tame Limit** unchecked. The user's single-survivor and two-survivor tests passed with dynamic ownership before enabling tamed bonus levels. [ASA controller team field](https://arkserverapi.wiki/asa/struct_a_shooter_player_controller.html) · [ASA character team field](https://arkserverapi.wiki/asa/struct_a_shooter_character.html)

### Retire the spawn format that omits the survivor ID

1. In **`IcePack_OnScriptCommand`**, require the comma-split **Length = 4** for both `IcePackSpawn` and `IcePackSpawnTamed`. Send a missing-ID request to a diagnostic such as `Spawn requires a Specimen Implant ID`, then end that path. Preserve the targeted wild branch and its call into `IcePack_PerformSpawn` with **Tame Spawn** unchecked.
2. Remove the **three-field** path's call to `IcePack_FindSingleSurvivor`. Search the Blueprint for remaining references to the old lookup. Remove the definition and any wiring used only by that path once the search shows no remaining calls. Keep the targeted spawn lookup, the shared player-effects lookup, and `IcePackListPlayers`.
3. Compile and save. Check that both command forms with a valid ID still work. With one survivor online, the old three-field forms should spawn zero creatures. The Windows custom-rules engine and the hosted relay already send explicit IDs.

### Expected tamed request behavior

- Validate the explicit survivor ID and the class and level before spawning. Give the taming node the **matched controller** and the **spawned creature** so it can assign ownership directly.
- Respect ARK's taming eligibility and tame limit. If taming fails after creation, remove the actor created for that request and report the failure. Leave the original wild path available for explicit Wild rewards.
- In PIE, run `cheat ScriptCommand IcePackSpawn,Parasaur,25,12345` and `cheat ScriptCommand IcePackSpawnTamed,Parasaur,25,12345` at least six seconds apart. Use your actual implant ID. Confirm the wild spawn remains level 25 and record the tame's actual level and owner. Repeat the tamed reward with base level `150` and record its final level before the cook. ARK's bonus depends on taming effectiveness, so verify that the fresh-spawn tame actually gains levels with this call. [ARK taming bonus reference](https://ark.wiki.gg/wiki/Taming)
- Repeat the tamed command for two survivors in different tribes. Then try a missing ID, an unlisted ID, and base level `151`. The rejected commands should produce zero creatures.
- Recheck both modes and ownership in the same unpublished Nitrado cook as the verified player effects. An RCON acknowledgement alone confirms the server received a command.

Hosted delivery checks the owner's per-creature permissions and compares the requested base level to the owner's cap before dispatch. Taming bonus levels can take a tame above that cap. The shared Data Table verifies the spawn class. To check taming for another class on the current cook, try `ScriptCommand IcePackSpawnTamed,Ankylosaurus,25,12345` and `ScriptCommand IcePackSpawnTamed,Argentavis,25,12345` directly over test server RCON. Replace the example ID, wait at least six seconds between commands, and verify ownership and the final level in ARK.

## Reimport the full dashboard catalog

Use the [full soft-reference CSV](DT_IcePackCreaturesSoft.csv) with a **Soft Class Reference** field. A hard class field eagerly loads the referenced assets. A soft field stores the paths so the resolver can load the requested class when a spawn command runs. The full hard-reference reimport caused the editor to freeze. [Unreal asset reference documentation](https://dev.epicgames.com/documentation/unreal-engine/referencing-assets-in-unreal-engine)

The full CSV has **537 rows** from the dashboard’s reviewed catalog. All 537 generated class paths match the reviewed **Ark Official** ASA export. The 49 earlier inferred records now use Beacon’s paths and are marked verified in the dashboard catalog. Quetzal, Woolly Rhino, and Angler each have a second row name that resolves to the same class. [Beacon snapshot API](https://api.usebeacon.app/v4/deltas/7)

Beacon complete snapshot SHA-256 `a4f848340aa373f3f1a249d475b4f77228c0932fc4cd426c16fbc995bd519810`.

| Dashboard pack | Rows |
| --- | ---: |
| Base Game + Free Expansions | 381 |
| Astraeos | 62 |
| Bob’s Tall Tales | 6 |
| Dragontopia | 3 |
| Fantastic Tames | 5 |
| Lost Colony | 77 |
| Tides of Fortune | 3 |

1. In PowerShell, update your Northpath checkout.

   ```powershell
   git switch development
   git pull --ff-only origin development
   ```

2. Open the last working mod project. In its Content folder, create a Blueprint **Structure** named `ST_IcePackCreatureSoftRow`. Add a field named `SoftSpawnClass`. Search the type picker for **PrimalDinoCharacter** and choose its **Soft Class Reference** subtype. Save the structure.
3. Import `mod-devkit\DT_IcePackCreaturesSoft.csv` as a **new DataTable** using `ST_IcePackCreatureSoftRow`. Name the asset `DT_IcePackCreaturesSoft`. Open the table and check for **537 rows** and the **SoftSpawnClass** column. Use **Export as CSV** to save `DT_IcePackCreaturesSoft-export.csv` in your Northpath checkout. Run the comparison before starting the cook.

   ```powershell
   node .\scripts\Prepare-IcePackSpawnBatch.mjs --check-csv .\DT_IcePackCreaturesSoft-export.csv
   ```

   Expect `PASS: 537 Data Table rows match the expected generated class paths.` The audit checks the saved paths. Verify the row field’s **Soft Class Reference** type in the structure editor. In the table’s **Reference Viewer**, check that creature assets appear as soft dependencies.
4. Connect the resolver using the steps below, then start a fresh play session. Test one earlier creature such as Parasaur and the six below. Test a representative creature from each mounted DLC pack you plan to use. Use an open area for flyers and water for aquatic creatures. Verify actual species and placement in the game.
5. After the DevKit audit and play tests pass, [test one cooked build on Nitrado](#test-the-cooked-build-on-nitrado).

### Load a creature on demand

Open `BP_IcePackCommandHandler → IcePack_ResolveDinoClass`. Keep the existing function pins `CreatureToken` (String), `Found` (Boolean), and `SpawnClass` (PrimalDinoCharacter Class Reference).

1. Replace the old **Get Data Table Row** node with a fresh one set to `DT_IcePackCreaturesSoft`. Connect the function’s execution input and the existing **String to Name** result as before. Right-click **Out Row** and choose **Split Struct Pin** to expose `SoftSpawnClass`.
2. Drag from `SoftSpawnClass` and add **Class Asset Resolve** from **Primal Assets**. Connect `SoftSpawnClass` to its soft class input.
3. If the resolver has only data pins, wire **Row Found** directly to the Return node. If it has white execution pins, wire **Row Found** through those pins to Return. Connect the resolved class to `SpawnClass`. Add **Class Is Child Of** with the resolved class as **Test Class** and **PrimalDinoCharacter** as **Parent Class**. Connect its Boolean output to `Found`. The caller takes the unsupported-creature path if the class is empty or fails the type check.
4. Wire **Row Not Found** to the failure Return node with `Found = false` and `SpawnClass = None`. Compile and save. Both survivor lookup paths use the same function outputs.

**Class Asset Resolve** loads the requested class synchronously, so the handler can start survivor lookup as soon as the function returns. The first spawn can pause briefly while the class and its dependencies load. [ASA DevKit class loading](https://hypernatrema.com/ark/devkit/multiplayer/pie-vs-server#it-works-in-the-devkit-and-is-dead-in-the-cooked-game) · [Class validity check](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Utilities/ClassIsChildOf)

### Six additional play tests

Generate the test commands from Northpath. Replace `12345` with the active survivor’s ID and leave at least six seconds between commands.

```powershell
node .\scripts\Prepare-IcePackSpawnBatch.mjs --batch 02 --player-id 12345
```

| Row token | Expected creature at level 25 |
| --- | --- |
| `Ankylosaurus` | Ankylosaurus |
| `Argentavis` | Argentavis |
| `Doedicurus` | Doedicurus |
| `Stegosaurus` | Stegosaurus |
| `Iguanodon` | Iguanodon |
| `Carno` | Carnotaurus |

For paid packs, use `cheat ScriptCommand IcePackSpawn,<TOKEN>,25,12345` in the DevKit console. Replace `<TOKEN>` and `12345` with the row token and survivor ID. These are representative rows to test before the same cook.

| Dashboard pack | Row token |
| --- | --- |
| Astraeos | `AstralArgentavis` |
| Bob’s Tall Tales | `Cosmo` |
| Dragontopia | `Lumina` |
| Fantastic Tames | `Pyromane` |
| Lost Colony | `Desmodus` |
| Tides of Fortune | `Parrot` |

### Export a subset

To test the free catalog independently, generate a separate file and reimport that file into the **soft-reference** table. Verify an export of that table with the matching pack flag.

```powershell
node .\scripts\Prepare-IcePackSpawnBatch.mjs --csv --pack base-game |
  Set-Content -Encoding ascii .\DT_IcePackCreaturesSoft-base-game.csv
node .\scripts\Prepare-IcePackSpawnBatch.mjs --check-csv .\DT_IcePackCreaturesSoft-export.csv --pack base-game
```

`--csv --batch 01` generates the original six rows as soft references. Use `--csv --batch 02` for the original six plus the six additional play tests. The same batch flag is available on `--check-csv`. `--csv --batch 01 --hard-class` generates the CSV for the original hard-reference table.

## Original six-row hard-reference setup

| Batch 01 row name | Class picker | Expected targeted test |
| --- | --- | --- |
| `Parasaur` | `Para_Character_BP` | One wild Parasaur, level 25 |
| `Triceratops` | `Trike_Character_BP` | One wild Triceratops, level 75 |
| `Pteranodon` | `Ptero_Character_BP` | One wild Pteranodon, level 150 |

The batch uses the reviewed catalog paths for the standard versions of each creature. The DevKit play test verifies the class references on the installed game build.

## Apply the Blueprint edit

### Create and import the creature table

1. In the **IcePackCompanion** mod’s Content folder, create a Blueprint **Structure** named `ST_IcePackCreatureRow`. Add one field named `SpawnClass`. Set its type to **PrimalDinoCharacter Class Reference**, the same type as `RequestedDinoClass` in `BP_IcePackCommandHandler`. Save the structure.
2. In the same folder, import [DT_IcePackCreatures.csv](DT_IcePackCreatures.csv) as a **DataTable**, then choose `ST_IcePackCreatureRow` as the row structure. Open `DT_IcePackCreatures` and confirm every row has a populated **SpawnClass**. The CSV uses generated class paths ending in `_C`. The audit above lists references to correct if the importer reports an empty class.

### Wire the resolver into targeted spawns

1. In **BP_IcePackCommandHandler**, add a Blueprint function named `IcePack_ResolveDinoClass`. Add a **String** input named `CreatureToken`. Add a **Boolean** output named `Found` and a **PrimalDinoCharacter Class Reference** output named `SpawnClass`.
2. Inside the function, connect **String to Name** on `CreatureToken` to **Get Data Table Row → Row Name** and select `DT_IcePackCreatures` on the lookup node. Right-click **Out Row** and choose **Split Struct Pin** to expose `SpawnClass`. From **Row Found**, return its `SpawnClass` and **Found = true**. From **Row Not Found**, return **Found = false** and **SpawnClass = None**. The caller uses `Found` and a nonempty `SpawnClass` before it assigns the class.
3. In the **Event Graph**, find the targeted **Switch on String** node with **Dodo**, **Raptor**, and **Rex** pins. Trace back from **IcePack_FindTargetSurvivor** through **Set Requested Dino Class**. Replace the creature switch’s incoming execution and **Selection** wires with a call to `IcePack_ResolveDinoClass` using the same token wire.
4. On the valid resolver output, set `RequestedDinoClass` from the returned class and call the targeted survivor lookup. Route resolver failures to the unsupported-creature message. The targeted lookup feeds `IcePack_PerformSpawn` to apply the existing spawn cooldown and placement. The command-name switch still dispatches commands such as `IcePackPing` and `IcePackSpawn`.
5. **Compile** and **Save** the Blueprint. Start **Play** in the DevKit with one survivor and run `cheat ScriptCommand IcePackListPlayers` for the session ID.

To regenerate the full soft-reference CSV from the [reviewed dashboard catalog](../companion/src/reviewed-catalog.json), run this from Northpath in PowerShell.

```powershell
node .\scripts\Prepare-IcePackSpawnBatch.mjs --csv |
  Set-Content -Encoding ascii .\mod-devkit\DT_IcePackCreaturesSoft.csv
```

## Verify the DevKit and server builds

For the original **batch 01** regression tests, run the command generator. Replace `12345` with the active survivor’s ID.

```powershell
git switch development
git pull --ff-only origin development
node .\scripts\Prepare-IcePackSpawnBatch.mjs --player-id 12345
```

- Run each targeted test separately, at least **six seconds** apart. Confirm the creature appears beside the correct survivor at the expected level. The first three commands cover Dodo, Raptor, and Rex as regression checks.
- With exactly one survivor, run the missing-ID commands and confirm they produce zero spawns. The unknown-species and level-151 commands should also yield zero spawns. With a second survivor online, repeat a targeted test using each player’s ID and confirm each spawn goes to the selected survivor.
- Once the DevKit checks pass, cook the updated mod under the existing **CurseForge project 1814233**. Wait for the **WindowsServer** build and install the development build on the Nitrado test server. Repeat the targeted tests using the server RCON section of the command generator and that server’s survivor ID. Verify each spawn in ARK because an RCON acknowledgment only confirms receipt of the command.

Report the targeted and missing-ID results and whether Dodo, Raptor, and Rex passed. The dedicated-server test verifies the installed build against the reviewed catalog before hosted rollout.

## Test the cooked build on Nitrado

### Cook and install the development build

1. In the DevKit, compile and save `BP_IcePackCommandHandler`, `BP_IcePackLivePingRequest`, and the effect assets in the current IcePackCompanion project. Use **Save All** to include the creature Data Table. Go to **UGC → Share Mod**, select **IcePackCompanion** and the existing CurseForge project **1814233**, and upload using the project's current platform setting. In **CurseForge → Files**, confirm the **WindowsServer** and client platform packages finished cooking. Record the file version and use that unpublished build for this test. [Wildcard cooking guide](https://devkit.studiowildcard.com/getting-started/cooking-publishing)
2. In the Nitrado test server's **CurseForge Mods → Active Mods (IDs)**, set the Ice Pack Companion entry to `1814233-dev`. Use a single entry for the project and keep the other mod entries in order. Save and restart the test server. In ARK, open **Mods List → My Mods** with your linked CurseForge account, install or update the dev build, and join. Each tester needs access to the unpublished build. [Nitrado mod installation](https://server.nitrado.net/en-US/guides/installing-ark-survival-ascended-mods-guide) · [CurseForge server testing guide](https://support.curseforge.com/support/solutions/articles/9000232861-how-to-test-your-new-ark-mod-on-all-platforms)
3. Run `cheat ScriptCommand IcePackListPlayers` from the in-game admin console. Use the IDs from the Nitrado session. Run the commands below in **RCON** exactly as shown, with the example IDs replaced. Verify each result in the game. RCON acknowledgement confirms receipt of the command.

### Verify wild and tamed spawns

Run each spawn command separately and wait at least six seconds between attempts. Test with two survivors in different tribes and stand them apart.

| RCON command | Check in ARK |
| --- | --- |
| `ScriptCommand IcePackSpawn,Parasaur,25,12345` | One wild level-25 Parasaur beside the first survivor. |
| `ScriptCommand IcePackSpawnTamed,Parasaur,25,12345` | One owned tame beside the first survivor. Record the final level after bonus levels. |
| `ScriptCommand IcePackSpawnTamed,Parasaur,25,67890` | One owned tame beside the second survivor. Verify the second tribe owns it. |
| `ScriptCommand IcePackSpawnTamed,Parasaur,150,12345` | One owned tame beside the first survivor. Record the final level at the maximum base level. |
| `ScriptCommand IcePackSpawn,Parasaur,25` and `ScriptCommand IcePackSpawnTamed,Parasaur,25` | Run each separately. Zero spawns even with only one survivor online. |
| `ScriptCommand IcePackSpawn,IcePackUnknownSpecies,25,12345` | Zero spawns for the unknown token. |

Repeat the wild level-25 check with `Dodo`, `Ankylosaurus`, and `Argentavis`, plus one representative creature from each paid pack available on the test server. In Northpath's **Companion → Connections → Your server access**, choose **Wild Raptor** under **Test reward** and click **Send test reward**. Use the approval for the same server and survivor. Confirm the spawn in ARK and the result in the owner's **Delivery history**. [Hosted reward testing](../relay/README.md#test-hosted-dinosaurs-and-kits)

### Verify player effects in the same cook

Use the format `ScriptCommand IcePackEffect,<effect>,<value>,12345`. Keep a second survivor nearby to verify targeting. Use a disposable survivor and inventory for the last two rows.

| Effect | Value | Check in ARK |
| --- | --- | --- |
| `launch` | `0` | The linked survivor launches up and forward while standing on open ground. |
| `force-poop` | `0` | The linked survivor performs the effect. |
| `damage`, then `heal` | `25` each | The linked survivor loses and regains health. |
| `freeze` | `3` | The ice and HUD appear, and movement returns when the effect expires. |
| `force-sleep` | `5` | With no starting torpor, the linked survivor falls unconscious and wakes. |
| `live-ping` | `0` | With the two players aimed at different objects, the marker follows the linked survivor's crosshair and native Quick Ping visibility. In a separate-client check, target the other survivor's ID. |
| `random-buff` | `0` | The linked survivor receives one buff from the configured pool. |
| `clear-inventory` | `2`, then `all` after restocking | Two whole carried stacks disappear first. `all` removes the remaining eligible carried inventory. Verify that equipped gear, the implant, and the other survivor's inventory stay in place. |
| `kill` | `0` | Only the linked test survivor dies and reaches the normal respawn screen. Run this last. |

Record the cooked file version, both ownership results, the final levels for bases `25` and `150`, and any effect that behaves differently from PIE. Use those results to connect verified actions to Companion Gift Rules. Apply the owner's level cap to the requested base level before ARK adds taming bonuses.
