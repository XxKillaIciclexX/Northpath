# Ice Pack Companion DevKit guide

Build the player effects in the current `IcePackCompanion` mod project. Start with **Launch** to prove that the new command reaches the right survivor. The other effects use the same command and lookup. These are Blueprint build instructions. The command generator is ready to use, and each effect becomes playable after you wire and compile its branch.

## 1. Find the command handler

1. In the ARK DevKit **Content Browser**, open your current IcePackCompanion project and double-click **`BP_IcePackCommandHandler`**.
2. Open **Event Graph**, then locate **`IcePack_OnScriptCommand`**. If you need to find it, open **Find in Blueprints** and search for `IcePack_OnScriptCommand` or `IcePackSpawn`.
3. Follow the white execution wire through the existing command checks to the **Switch on String** that has an `IcePackSpawn` output. On that node, click **Add Pin** and set the new case's **Pin Name** in **Details** to `IcePackEffect`. Build the steps below off that new white pin.

Use an active survivor’s actual ID in place of `12345`. The part after `ScriptCommand` is the data the handler receives.

```text
cheat ScriptCommand IcePackEffect,launch,0,12345
```

| Array index | Field | Launch example |
| --- | --- | --- |
| `0` | Command | `IcePackEffect` |
| `1` | Effect | `launch` |
| `2` | Effect value | `0` |
| `3` | Specimen Implant ID | `12345` |

## 2. Read the effect and its target

### A. Split the command and check its length

1. In **`IcePack_OnScriptCommand`**, find the String output that feeds the existing spawn parser. In the supplied Blueprint snapshot it is **Event Custom String**. Drag from that pin and add **Parse Into Array**. Put `,` in **Delimiter** and uncheck **Cull Empty Strings**. This parser supplies the effect branch.
2. Drag from **Parse Into Array → Return Value** and add the array **Length** node. Drag from the integer output of **Length**, search `==`, and pick **Equal (Integer)**. Set the free integer input to `4`.
3. Add a **Branch**. Connect the command switch’s white **IcePackEffect** output to the Branch’s white input. Connect the Boolean from **Equal (Integer)** to **Condition**. Connect the white **False** pin to **Print String** with `IcePackEffect expects four fields`.
4. Drag from the same **Parse Into Array → Return Value** three more times. Each time, choose **Get (a copy)**. Set the three **Index** inputs to `1`, `2`, and `3` respectively. The outputs are String values. With the sample command, index `1` gives `launch`, index `2` gives `0`, and index `3` gives `12345`.
5. Check the wiring before building the lookup. Temporarily wire the length Branch’s white **True** pin to a **Print String** and wire **Get [3]** to its **In String**. In Play In Editor, run `cheat ScriptCommand IcePackEffect,launch,0,12345`. Expect `12345` on screen. This is a parser test, so the placeholder works here. Replace the temporary Print String with the lookup call in part C.

### B. Reuse the existing survivor lookup

1. In **My Blueprint → Functions**, add a function named `IcePack_FindEffectSurvivor`. Select its purple entry node. In **Details**, add a **String** input named `SurvivorId` and these outputs. Compile so the pins appear when you place the function call later.

   | Output | Blueprint type |
   | --- | --- |
   | `Found` | Boolean |
   | `Controller` | ShooterPlayerController Object Reference |
   | `Survivor` | ShooterCharacter Object Reference |

2. In the function’s **Local Variables**, add `MatchCount` (**Integer**, default `0`), `MatchedController` (**ShooterPlayerController Object Reference**), and `MatchedSurvivor` (**ShooterCharacter Object Reference**).
3. Add **Get All Actors of Class** and set **Actor Class** to `ShooterPlayerController`. Connect **Self** to **World Context Object** if you see that pin. Wire the function entry’s white output to the node, then wire the node’s white output to **For Each Loop**. Wire **Out Actors** to the loop’s **Array** input.
4. From **For Each Loop → Array Element**, add **Linked Player ID String**. Connect the loop’s white **Loop Body** pin to the white input on **Linked Player ID String**. If **Array Element** shows a generic **Actor Object Reference**, route those two wires through **Cast To ShooterPlayerController** and use **As ShooterPlayerController** for the ID and pawn nodes below. The supplied Blueprint uses **Linked Player ID String** for the spawn lookup too. [ASA controller reference](https://arkserverapi.wiki/asa/struct_a_shooter_player_controller.html)
5. Compare **Linked Player ID String → Return Value** and the purple entry’s **SurvivorId** with **Equal (String)**. Wire that Boolean to a new **Branch → Condition**. Wire the white output of **Linked Player ID String** to the Branch’s white input. Leave **False** open so the loop can check the next controller.
6. Drag from the controller reference and add **Get Controlled Pawn**. Wire its **Return Value** to **Cast To ShooterCharacter → Object**. Wire the ID Branch’s white **True** pin into the cast. If you already have an execution-style **Is Valid** checking the pawn, route **True → Is Valid → Cast To ShooterCharacter**. Use `As ShooterCharacter` for the living-survivor check. Search **Is Dead** from that pin and continue on **False**, or use **Get Health > 0** if that is the available node. [Get Controlled Pawn reference](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Pawn/GetControlledPawn) · [ASA character reference](https://arkserverapi.wiki/asa/struct_a_primal_character.html)
7. On the living path, chain **Set MatchedController → Set MatchedSurvivor → Set MatchCount**. Feed the controller reference into the first Set and **As ShooterCharacter** into the second. Use **Get MatchCount → Add (Integer)** with `1` as the other input, then feed the sum into **Set MatchCount**. Leave the final white output open so the loop can continue.
8. From **For Each Loop → Completed**, wire a white line to a final **Branch**. Its **Condition** is **Get MatchCount → Equal (Integer)** with `1` as the other value. On **True**, use a **Return Node** with **Found** checked and `MatchedController` and `MatchedSurvivor` connected. On **False**, add a second **Return Node** with **Found** unchecked and the object pins empty. Compile.

### C. Connect the lookup to the effect switch

1. Back in **Event Graph**, remove the temporary Print String from A. Drag **`IcePack_FindEffectSurvivor`** from **My Blueprint** into the graph. Wire the length Branch’s **True** to its white input. Wire **Get [3]** to **SurvivorId**.
2. Add another **Branch**. Wire the lookup call’s white output to this Branch’s white input and **Found** to **Condition**. Wire **False** to **Print String** with `IcePackEffect survivor not found`.
3. Wire **True** to a new **Switch on String** and wire **Get [1]** to its **Selection**. Add a case named `launch`. Temporarily connect its white output to **Print String** with `Launch target found`. Compile and start Play In Editor.
4. Run the sample again with your actual ID from `cheat ScriptCommand IcePackListPlayers`. Expect `Launch target found`. Try an unlisted ID and expect `IcePackEffect survivor not found`. The `Controller` and `Survivor` pins on the lookup call feed Step 3. **Get [2]** feeds Step 3’s value check.

## 3. Wire Launch pin by pin

### A. Gate the Launch case

1. Compare **Get [2]** to the string `0` with **Equal (String)**. Connect the result to a **Branch** after the white `launch` pin. Only **True** continues.
2. From `Survivor`, get **Character Movement**, then **Is Moving on Ground**. Use that Boolean as the next branch condition. Use the survivor's mounted-state check as well. `Get Riding Dino` is a native candidate on **ShooterCharacter**. If your DevKit exposes it, use **Is Valid** on its result and continue only when there's no valid mount. [ASA survivor reference](https://arkserverapi.wiki/asa/struct_a_shooter_character.html)

### B. Build the launch velocity

In the **Event Graph**, drag from the blue **Survivor** output on the **`IcePack_FindEffectSurvivor`** call. Release in empty space and search **Launch Character** with **Context Sensitive** checked. The node’s target is a **Character**. If the pin tooltip shows a generic **Pawn** or **Actor** reference, use **Cast To Character** on that reference, then search from **As Character**. You can also right-click empty graph space, turn **Context Sensitive** off, and search again to check whether your DevKit lists the node. [Unreal Launch Character reference](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Character/LaunchCharacter)

The data wires decide the direction. The white execution wire fires **Launch Character** only after the checks above.

| From | To | Set in the node |
| --- | --- | --- |
| `Controller` | **Get Control Rotation → Target** | |
| **Get Control Rotation → Return Value** | **Break Rotator → Rotation** | |
| **Break Rotator → Z (Yaw)** | **Make Rotator → Z (Yaw)** | Roll and Pitch `0` |
| **Make Rotator → Return Value** | **Get Forward Vector** rotation input | |
| **Get Forward Vector → Return Value** | **Break Vector** | |
| **Break Vector → X** | First numeric **Multiply**, then **Make Vector → X** | Multiply by `900` |
| **Break Vector → Y** | Second numeric **Multiply**, then **Make Vector → Y** | Multiply by `900` |
| Manual value | **Make Vector → Z** | `850` |
| `Survivor` | **Launch Character → Target** | Enable **XY Override** and **Z Override** |
| **Make Vector → Return Value** | **Launch Character → Launch Velocity** | |
| White execution wire after the ground and mount checks | **Launch Character** white input | |

`900` is forward speed and `850` is upward speed, both in centimeters per second. Yaw gives the player’s horizontal facing, so tilting the camera up or down keeps the upward launch strength consistent. [Unreal Launch Character reference](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Character/LaunchCharacter)

If **Launch Character** is missing from your DevKit, try **Character Movement → Add Impulse**. Search from the **Character Movement** component's output and choose the node whose target is **Character Movement Component**. Wire the **Make Vector** result into **Impulse** and check **Velocity Change**. An impulse adds to current velocity, so start the test standing still. This alternative needs a play test in the ARK DevKit. [Unreal Add Impulse reference](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Pawn/Components/CharacterMovement/AddImpulse)

### C. Run the first test

1. Click **Compile**, then **Save**. Start **Play In Editor (PIE)** and stand on open, level ground on a test survivor.
2. Open the **ARK console** and run `cheat ScriptCommand IcePackListPlayers`. Find your numeric survivor ID.
3. Run the command below with that ID. Wait until you land, turn about 90 degrees, and run it again. Then repeat while looking up. Expect forward and upward movement, with horizontal direction changing when you turn.

   ```text
   cheat ScriptCommand IcePackEffect,launch,0,12345
   ```

4. Run a test with an unlisted ID and another with `launch,1` in place of `launch,0`. Both should produce zero launches. With a second survivor online, target each ID in turn and confirm the other survivor stays put.

| Symptom | First place to check |
| --- | --- |
| The command never enters the effect branch | Add a temporary **Print String** directly off the white `IcePackEffect` pin. Verify the switch receives index `0` and that you compiled and saved the Blueprint used by the play session. |
| The effect reports an unmatched survivor | Compare **Get [3]** with the ID from `IcePackListPlayers`. Check that the same controller list and ID source as targeted spawn feed the lookup. |
| Launch executes but goes straight up | Inspect **Make Vector → X** and **Y**. At least one should be nonzero when you are facing a fixed direction. |
| The motion goes in the wrong horizontal direction | Confirm that **Make Rotator** receives **Z (Yaw)** from the matched survivor's controller. |

## 4. Add the other branches

Each effect below uses the same `Survivor`, `Controller`, and **Get [2]** value. The ARK native names are search terms to try from the typed pin with **Context Sensitive** enabled. A native API entry can exist even when the corresponding Blueprint node is unavailable in your DevKit. Validate each branch in PIE before treating it as ready for the cooked build.

### Force Poop, Damage, Heal, and Kill

Add **`force-poop`** to the same effect **Switch on String** as `launch`. Wire that case's white pin into a new **Branch**, then feed **Get [2] → Equal (String)** with the other input set to `0` into **Condition**. Search for **Poop** from the lookup call's blue **Survivor** pin. On the **Poop** node, connect **Survivor → Target**, check **Force Poop**, and connect the Branch's white **True** output to the node's execution input. Compile and test `cheat ScriptCommand IcePackEffect,force-poop,0,12345` with your active survivor's ID. Expect one dropping from that survivor. The ASA native method is documented, and its Blueprint exposure still needs confirmation in the installed DevKit. [ASA character reference](https://arkserverapi.wiki/asa/struct_a_primal_character.html) · [ARK Blueprint example](https://wiki.arkmodding.net/index.php?title=Create_and_Implement_a_New_Buff)

| Switch case | Wiring to try | Test in PIE |
| --- | --- | --- |
| `force-poop` · `0` | Drag from `Survivor` and look for **Poop**. If exposed, call it with **Force Poop** on. | See one normal animation and one dropping. |
| `damage` · `1–100` HP | From the survivor's status component, look for **Modify Current Status Value**. Select **Health**, set **Amount** to negative points, turn off percentage inputs and **Set Value**, and enable **Damage Don't Kill** if exposed. | With sufficient health, test `25`. Then test at low health and confirm the survivor stays alive. |
| `heal` · `1–100` HP | Use the health modification branch with a positive **Amount**. | At less than full health, test `25`. Verify the gain clamps to the survivor's actual maximum. |
| `kill` · `0` | Use ARK's native death path from the survivor or status component. Check whether the health damage path with **Damage Don't Kill** disabled triggers normal death in your build. Actor destruction alone bypasses the normal death flow. | Use a disposable survivor. Verify death, the respawn screen, and the ability to respawn. |

[ASA character reference](https://arkserverapi.wiki/asa/struct_a_primal_character.html) · [ASA status component reference](https://arkserverapi.wiki/asa/struct_u_primal_character_status_component.html)

#### Wire Damage and Heal

1. In **My Blueprint → Functions**, add `IcePack_ChangeSurvivorHealth`. Give it three inputs, `Survivor` (**ShooterCharacter Object Reference**, matching the lookup output type), `AmountText` (**String**), and `IsDamage` (**Boolean**).
2. From **AmountText**, add **String To Integer**. Wire the result to **In Range (Integer) → Value**. Set **Min** to `1`, **Max** to `100`, and check both inclusive options. Also feed the parsed integer into **To String (Integer)** and compare that result with **AmountText** using **Equal (String)**. Use **AND (Boolean)** to combine the range and string checks. Wire the function's white entry output into a **Branch**, then connect **AND** to **Condition**. This rejects decimals, extra characters, and values outside 1–100. [Unreal integer range node](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Math/Integer/InRange_Integer)
3. Drag from the blue **Survivor** pin and search **My Character Status Component**. Drag from that component's blue output and look for **Modify Current Status Value**. The target subtitle should name the status component. Wire the validation Branch's white **True** through an execution-style **Is Valid** check on the component, then into the health node. Native function names and pins still need confirmation in the current DevKit. [ASA status component reference](https://arkserverapi.wiki/asa/struct_u_primal_character_status_component.html)
4. Multiply the parsed integer by `-1`. Add **Select Int**. Connect the negative value to **A**, the original positive integer to **B**, and **IsDamage** to **Pick A**. Feed the selected value into **Modify Current Status Value → Amount**. Set **Value Type** to **Health**. Keep **Percent of Max**, **Percent of Current**, **Set Value**, and **Force Set Value** off. Check **Damage Don't Kill**. If that pin is hidden, expand the node's advanced pins. If the node lacks the pin entirely, verify which health node you have before wiring Damage.
5. In **Event Graph**, add `damage` and `heal` to the effect switch. Place one `IcePack_ChangeSurvivorHealth` call for each case. Wire the case's white output to its call, the lookup's **Survivor** to the blue input, and array **Get [2]** to **AmountText** on both calls. Check **IsDamage** for `damage` and leave it unchecked for `heal`.
6. Compile and test **Damage 25**, then **Heal 25** on the same survivor. Check that Heal tops out at the survivor's maximum and that valid damage greater than remaining HP leaves the survivor alive. Try `25abc` and `101` and confirm both leave HP alone.

#### Wire Kill

1. Add a `kill` case to the effect **Switch on String**. Wire its white output to a **Branch**. Use **Equal (String)** to compare array **Get [2]** with `0` and connect its result to **Condition**.
2. From the lookup's blue **Survivor** output, get **My Character Status Component**. Drag from that component and add a separate **Modify Current Status Value** node. Route the Branch's white **True** through **Is Valid** on the component, then into the health node. Set **Value Type** to **Health**, uncheck **Damage Don't Kill** for this node, and leave **Percent of Max**, **Percent of Current**, **Set Value**, and **Force Set Value** unchecked. Use the same **Damage Type Class** and remaining settings as the tested Damage node.
3. From **Survivor**, add **Get Health**. Connect its output to **Add (Float)** with `1.0` as the other input. Multiply the sum by `-1.0` and connect the result to **Amount**. The decrement is the survivor's current health plus one point. [ASA character reference](https://arkserverapi.wiki/asa/struct_a_primal_character.html) · [ASA status component reference](https://arkserverapi.wiki/asa/struct_u_primal_character_status_component.html)
4. Compile and use a disposable test survivor. First run `cheat ScriptCommand IcePackEffect,kill,1,12345` with the actual test ID. Expect no death. Then run `cheat ScriptCommand IcePackEffect,kill,0,12345`. Check that the selected survivor reaches the normal ARK respawn screen and can respawn. After respawning, repeat the nonlethal Damage check to catch any regression.

### Freeze and Force Sleep

The `Disable Movement` prototype set **Movement Mode** to **None**, but the survivor could still walk in the DevKit test. Test the Snow Owl's native buff for immobilization and HUD feedback. [Snow Owl fixed-time buff from the ASA DevKit](https://hypernatrema.com/ark/browse/buffs/encapsulatefixedtime)

#### Test the Snow Owl buff

1. In the Content Browser, search for `Buff_EncapsulateFixedTime`. It is the timed target buff. `Buff_Encapsulated` has a two-minute default, so the fixed-time variant is the short test. [Fixed-time Encapsulate](https://hypernatrema.com/ark/browse/buffs/encapsulatefixedtime) · [Encapsulated](https://hypernatrema.com/ark/browse/buffs/encapsulated)
2. In `BP_IcePackCommandHandler`, add **Static Add Buff** on the `freeze` branch's server execution path. For this test, wire the duration check's white **True** directly into **Static Add Buff**. Choose `Buff_EncapsulateFixedTime` under **Buff Class**, connect the lookup's **Survivor** to **For Character**, and leave **Force On Client** unchecked. Test with the native default and check that the return value is valid. [ASA buff API](https://arkserverapi.wiki/asa/struct_a_primal_buff.html)
3. Run `cheat ScriptCommand IcePackEffect,freeze,5,12345` and check whether the survivor stops walking, the frozen HUD icon appears, and movement returns. The test applies the buff's native **2.5-second** setting and includes its native healing and cooling. Compare the appearance with a regular Snow Owl freeze. Direct application without an owl still needs DevKit verification.
4. The DevKit test passed for immobilization, the frozen HUD indicator, and ice on the survivor. Continue with a child asset for configurable duration and standalone Freeze behavior.

#### Make the Freeze duration configurable

1. In the Content Browser, right-click `Buff_EncapsulateFixedTime`, select **Create Child Blueprint Class**, and save it under the IcePackCompanion mod as `Buff_IcePackFreeze`. In the child's **Class Defaults**, uncheck **Add Character Values** to remove the inherited per-second healing and cooling. Keep the inherited frozen HUD and ice settings. Set **Deactivate After Time** to `5` as a default and compile the child. Test once at less than full health to verify the child retains the freeze and both visuals without the owl's health change. [ASA buff authoring and HUD defaults](https://hypernatrema.com/ark/devkit/make/buff) · [Snow Owl fixed-time buff](https://hypernatrema.com/ark/browse/buffs/encapsulatefixedtime)
2. The first runtime setter test kept the five-second class duration. Verify the setter from **Static Add Buff → Return Value**, where the blue pin is still a generic **Primal Buff Object Reference**. With **Context Sensitive** on, look for **Set Deactivate After Time** and **Get Deactivate After Time** from that pin. Use the setter that accepts the generic reference. Feed it the validated seconds and print the value from the generic getter immediately after the setter on the same instance. If an eight-second command reads back `8` and lasts eight seconds, the native duration works. If the getter reads `8` and the freeze still lasts five seconds, use the buff-owned timer below. If you can find only the setter that requires **Buff Frozen Effect Base**, copy that node and paste its Blueprint text to inspect the `VariableReference` member name and owner class. [ASA DevKit PrimalBuff fields](https://hypernatrema.com/ark/devkit/reference/buff)

#### Set up a buff-owned timer if native expiry stays fixed

1. On `Buff_IcePackFreeze`, create `ExpireFreeze` with no inputs or outputs. Drag from a reference to **Self** and search **BPDeactivate**, whose subtitle is **Target is Primal Buff** in the current DevKit graph. Wire the function entry into that node, with **Target = Self**. Test that it runs ARK's normal cleanup before changing the class duration. [ASA buff deactivation API](https://arkserverapi.wiki/asa/struct_a_primal_buff.html)
2. On the same buff, create `ArmFreezeTimer` with a **Float** input named `Seconds`. Wire the function entry into **Set Timer by Function Name**. Set **Object = Self**, **Function Name = ExpireFreeze**, **Time = Seconds**, and leave **Looping** unchecked. In `BP_IcePackCommandHandler`, find the active **duration Branch → Static Add Buff → Is Valid → Set Deactivate After Time** path. Move the **Is Valid** success wire to a new **Cast To Buff_IcePackFreeze**, using **Static Add Buff → Return Value** as the cast's **Object**. From **As Buff Ice Pack Freeze**, add **Arm Freeze Timer** and wire the cast's white success pin to its white input. Move the validated amount wire from the setter to **Seconds**. The old component lookup path is disconnected from this command in the current graph. [Unreal timer reference](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/Kismet/UKismetSystemLibrary/K2_SetTimer?application_version=5.5)
3. With the five-second class default still set, test `freeze,3`. Confirm movement returns about three seconds after the command and the HUD and ice clear through normal deactivation. After this passes, add **Event BeginPlay → Parent: BeginPlay → Switch Has Authority → Arm Freeze Timer** on the child with **Seconds = 15**. Then set the child's **Deactivate After Time** default to `0` so the separate class timeout does not cut off longer requests. BeginPlay arms a bounded timer for a new buff instance, and the command updates it on the same object. Repeat with `freeze,8`. Check duration on a connected client as well as the host. [ASA DevKit buff timing](https://hypernatrema.com/ark/devkit/lessons)
4. For repeats, look for **Get Buff** from the matched **Survivor**. Select `Buff_IcePackFreeze` as the class. If the returned instance is valid and **Deactivated** is false, cast that instance and call **Arm Freeze Timer** directly. If no instance is active, go through **Static Add Buff** as above. Calling **Set Timer by Function Name** for the same object and function refreshes the timer. Test an eight-second freeze followed by a three-second freeze about two seconds later. Expect movement to return three seconds after the second command. [ASA character buff API](https://arkserverapi.wiki/asa/struct_a_primal_character.html)

#### Match the HUD countdown to the requested duration

The three-second buff timer passed the first play test while ARK's HUD still showed five seconds. In `BP_IcePackCommandHandler`, wire **Cast To Buff_IcePackFreeze → Success → Set Deactivate After Time → Arm Freeze Timer**. Use the same buff instance as each **Target** and the same validated seconds for the setter and timer. The next play test checks whether the native HUD uses the updated duration. Leave the buff's BeginPlay timer call on **Arm Freeze Timer** so its default arming does not change the HUD duration before the command applies the requested value. [ASA DevKit PrimalBuff fields](https://hypernatrema.com/ark/devkit/reference/buff)

Run `freeze,3` and `freeze,8` separately. At each duration, check both the visible countdown and elapsed time until movement returns. When testing a refresh, check that the countdown restarts too. If movement timing is correct and the native countdown stays stale, **Hide Timer from HUD** on the child can suppress the number while keeping the frozen status icon. [ASA buff HUD defaults](https://hypernatrema.com/ark/devkit/make/buff)

#### Remove the retired Freeze component wiring

The Snow Owl buff handles the confirmed Freeze duration, HUD, and thaw. In `BP_IcePackCommandHandler → Event Graph`, remove these nodes from the disconnected movement-mode prototype.

- **Get Component by Class** with **Component Class = BP_IcePackFreezeComponent**.
- The middle **Is Valid** whose **Input Object** comes from that component lookup.
- **Add BP Ice Pack Freeze Component** and both **Start Freeze** calls targeting that component.
- Loose reroute nodes and temporary prints used only by the old prototype. Follow each reroute before removing it so shared survivor and seconds wires stay connected.

Check the active **Freeze** path by following the duration validation Branch's white **True** wire through **Static Add Buff → Is Valid → Cast To Buff_IcePackFreeze → Set Deactivate After Time → Arm Freeze Timer**. Any working active-buff refresh path also uses the buff instance and **Arm Freeze Timer**. The valid-object check on **Static Add Buff → Return Value** belongs to that path. In `Buff_IcePackFreeze`, **ArmFreezeTimer** starts the timer and **ExpireFreeze → BPDeactivate** clears the effect.

Compile and save the command handler. In a fresh DevKit play session, retest `freeze,3`, `freeze,8`, and a refresh. Verify the HUD, ice, and time until movement returns.

#### Force Sleep through torpor

Use ARK's torpor knockout and its native ragdoll and unconscious HUD. The Simple Bed's inspected defaults exposed no pose or audio settings. The first test uses a fresh survivor with zero torpor. [ARK torpidity and recovery](https://ark.wiki.gg/wiki/Torpidity)

1. In `BP_IcePackCommandHandler → Event Graph`, add `force-sleep` to the same effect switch as `freeze`. Reuse the whole-number duration check from **1 to 15**. Follow its white **True** pin on the server path.
2. From the lookup's blue **Survivor** pin, get **My Character Status Component** and use an execution-style **Is Valid** check. Add **Modify Current Status Value** from the component pin. Copy the pin settings from the working Heal node, choose **Value Type = Torpidity**, and set **Amount = 60.0**. Leave **Percent of Max**, **Percent of Current**, **Set Value**, and **Force Set Value** unchecked. Keep the blue status component connected to **Target**. This is a 60-point addition for the prototype. [ASA status component reference](https://arkserverapi.wiki/asa/struct_u_primal_character_status_component.html)
3. Wire the first node's white output to **Delay**. Connect the parsed seconds to **Duration**. From **Completed**, validate the same status component again and call a second **Modify Current Status Value** with the same settings and **Amount = -60.0**. This tests natural waking after the temporary torpor change on the controlled survivor. Run one test command at a time so the shared command graph's output pins remain tied to that survivor during the delay. [Unreal Delay node](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/FlowControl/Delay)
4. Compile and run `cheat ScriptCommand IcePackEffect,force-sleep,5,12345` with the test ID. Check for immediate ragdoll and the unconscious HUD. Movement should return after the five-second delay, allowing for ARK's normal wake update. Check that a later ordinary knockout still works.
5. The prototype passed the knockout and timed wake test. Move the timer to the original survivor for independent targets and repeat handling.

#### Give each survivor a wake timer

1. Create an **Actor Component** Blueprint named `BP_IcePackSleepComponent`. Add a `SleepActive` **Boolean**, default `false`, and a `SleepStatus` **PrimalCharacterStatusComponent Object Reference**. Create a `StartSleep` function with a **Float** input named `Seconds` and a `WakeSurvivor` function with no inputs or outputs.
2. In `StartSleep`, branch on **Get SleepActive**. On **False**, use the **Actor Component** version of **Get Owner** and cast to **ShooterCharacter**. Get and validate **My Character Status Component**, then store it in `SleepStatus`. Call the tested **Modify Current Status Value** on **Torpidity** with `+60.0`, then set `SleepActive` to `true`.
3. Wire both **Set SleepActive** and the initial Branch's **True** path to **Set Timer by Function Name**. Set **Object = Self**, **Function Name = WakeSurvivor**, and connect **Seconds → Time** with **Looping** off. The active path restarts the existing timer without adding another 60 torpor. [Unreal timer reference](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/Kismet/UKismetSystemLibrary/K2_SetTimer?application_version=5.5)
4. In `WakeSurvivor`, branch on `SleepActive` and clear it on **True**. Check the component's owner is still a living, possessed survivor and `SleepStatus` is valid. For the controlled test, apply the tested `-60.0` torpor change to **SleepStatus**. In the component's **Event Graph**, wire **EndPlay → Clear Timer by Function Name**, with **Object = Self** and **Function Name = WakeSurvivor**.
5. In the `force-sleep` command case, route the duration validation's **True** path into **Is Valid**, using **Get Component by Class** on **Survivor** with class `BP_IcePackSleepComponent`. On **Is Valid**, call **StartSleep** on the returned component. On **Is Not Valid**, use **Add Component by Class** with **Target = Survivor** and **Class = BP_IcePackSleepComponent**, then call **StartSleep** on its return value. Wire validated seconds to both calls. This path replaces the command graph's Delay.
6. Repeat an eight-second sleep with a three-second command after roughly two seconds. Verify one torpor application and a wake roughly three seconds after the repeat. In a two-survivor session, overlap a shorter and a longer sleep and verify each survivor wakes on their own timer. Test respawn during the timer.

The per-survivor timing worked in the user's controlled DevKit test. Exact separation of the gift's torpor from gameplay torpor still needs verification. From a **My Character Status Component** output, check for a numeric **Get Current Status Value** or a **Current Status Values** getter. ARK's native array uses index `2` for Torpidity. A numeric read can verify the actual applied change and the lower bound for cleanup, while distinguishing new torpor and natural decay requires a separate source or modifier hook. [ASA status component reference](https://arkserverapi.wiki/asa/struct_u_primal_character_status_component.html) · [ASA status values](https://arkserverapi.wiki/asa/namespace_e_primal_character_status_value.html)

### Live Ping at the crosshair

#### A. Confirm the command reaches the correct controller

1. In **`BP_IcePackCommandHandler` → Event Graph**, add `live-ping` to the switch that already has `clear-inventory`. Wire its white output into a **Branch**. Set **Condition** to **Equal Exactly (String)** with **Get [2]** on one input and `0` on the other. Leave **False** open.
2. Wire **True → Is Valid** and the blue **Controller** output from `IcePack_FindEffectSurvivor` to **Input Object**. Temporarily wire **Is Valid → Print String** with `Live Ping target found`. Compile and save.
3. In PIE, replace `12345` in `cheat ScriptCommand IcePackEffect,live-ping,0,12345` with the linked survivor's ID. The valid command prints `Live Ping target found`. A value of `1` or an unlisted target ID should skip that print. This verifies the command route before the marker is connected.

#### B. Wire Smart Ping and test it locally

The user's DevKit exposes **Try Create Team Ping Type** with **Smart Ping** in its dropdown, and the local ping test passed. [ASA controller reference](https://arkserverapi.wiki/asa/struct_a_shooter_player_controller.html) · [ASA team ping types](https://arkserverapi.wiki/asa/namespace_e_team_ping_type.html)

1. In `BP_IcePackCommandHandler`, disconnect `Live Ping target found` from the white **Is Valid** output in part A. Wire **Is Valid → Try Create Team Ping Type**. Connect the blue **`IcePack_FindEffectSurvivor` → Controller** to the node's **Target**. Set **Ping Type = Smart Ping**.
2. Connect **Try Create Team Ping Type**'s white output to a **Branch**. Connect its red Boolean **Return Value → Condition**. On **True**, print `Smart Ping returned true`. On **False**, print `Smart Ping returned false`. Compile and save.
3. In a **Standalone** PIE session or as the host of a **Listen Server** PIE session, use the same local survivor for the manual ping and the command. While standing outside build mode, aim at an object away from the survivor and press ARK's manual **Quick Ping**. Once that marker clears, aim at the same spot and run `cheat ScriptCommand IcePackEffect,live-ping,0,12345` with your real survivor ID. Compare the print, marker position, and appearance. Repeat facing a different object. [Wildcard Quick Ping patch notes](https://survivetheark.com/index.php?%2Fforums%2Ftopic%2F708761-asa-pc-patch-notes-client-v989-updated-11192026%2F=&comment=3625322&do=findComment)
4. If the command prints `true`, also verify that an actual marker appeared and moved with the aim point. If it prints `false`, verify that manual **Quick Ping** works in that same session at that same target. Record whether the node printed `true` or `false` and whether the marker matched the manual ping.

#### C. Run Smart Ping on the linked player's client

Use a short-lived replicated Actor for each command. The server assigns the matched controller as the Actor's owner when spawning it. The owning client receives the Actor and calls Smart Ping from its **BeginPlay** with that controller. The local-controller check also covers the listen-server host when the host is the selected survivor. [Unreal owning connection reference](https://dev.epicgames.com/documentation/unreal-engine/actor-owner-and-owning-connection-in-unreal-engine)

1. In your mod's **Content Browser**, create a **Blueprint Class → Actor** named `BP_IcePackLivePingRequest`. In **Class Defaults**, enable **Replicates** and **Only Relevant to Owner**. Leave **Always Relevant** and **Replicate Movement** off. Set **Initial Life Span** to `10.0` seconds so the server cleans up each request. No additional components are needed. [Unreal replication flow](https://dev.epicgames.com/documentation/unreal-engine/detailed-actor-replication-flow-in-unreal-engine)
2. In the new Actor's **Event Graph**, wire **Event BeginPlay → Cast To ShooterPlayerController**. Connect **Get Owner → Return Value** to the cast's **Object** input. From **As ShooterPlayerController**, add **Is Local Controller**. Connect the cast's success execution to a **Branch** and **Is Local Controller → Condition**. Leave **False** and **Cast Failed** open.
3. From **As ShooterPlayerController**, add **Get Controlled Pawn**. Wire the local-controller Branch's **True** into an execution-style **Is Valid**, with the pawn as **Input Object**. Wire **Is Valid → Try Create Team Ping Type**, **As ShooterPlayerController → Target**, and select **Smart Ping**. Reuse the Boolean print from the local test while testing multiplayer. Compile and save this Actor.
4. Back in `BP_IcePackCommandHandler`, replace the direct Smart Ping call in the `live-ping` case with **Spawn Actor from Class → BP_IcePackLivePingRequest**. From the case's controller **Is Valid** output, use **Switch Has Authority → Authority** to execute the spawn. Expand the spawn node's advanced pins. Connect the lookup's **Controller → Owner** on the spawn node. Connect **Survivor → Get Actor Transform → Spawn Transform**, and select **Always Spawn, Ignore Collisions**. This gives each request its owner during spawn. Compile and save the handler.

#### D. Check the remote survivor's aim

1. Start PIE with **Number of Players = 2** and **Net Mode = Play As Listen Server**. In the host window, run `cheat ScriptCommand IcePackListPlayers` to identify the **remote** survivor's ID. Use a session where manual Quick Ping works and confirm its visibility first.
2. Keep the host and remote survivor aimed at different landmarks. From the host, run `cheat ScriptCommand IcePackEffect,live-ping,0,12345` using the **remote** survivor's ID. Check for one marker at the remote crosshair. A teammate may see that same marker if the native ping shows it to them. Repeat aimed at another landmark.
3. Repeat using the **host's** ID and verify the marker now follows the host's crosshair. Check the same no-hit case used with manual Quick Ping. If screen debug messages appear in multiple editor windows, identify which camera the marker followed or rerun with **Run Under One Process** disabled. [Unreal multiplayer PIE settings](https://dev.epicgames.com/documentation/unreal-engine/play-in-editor-multiplayer-options-in-unreal-engine)

### Random Buff

1. In `BP_IcePackCommandHandler`, add a variable named `RandomBuffClasses`. Select **Primal Buff → Class Reference**, then set its container type to **Array**. Compile to expose its defaults and add `Buff_FocalChili`, `Buff_CalienSoup`, and `Buff_LazarusChowder`. This first pool uses beneficial base-game effects with their native durations. [Focal Chili](https://hypernatrema.com/ark/browse/buffs/focalchili) · [Calien Soup](https://hypernatrema.com/ark/browse/items/soup-caliensoup) · [Lazarus Chowder](https://hypernatrema.com/ark/browse/items/soup-lazaruschowder)
2. Add `random-buff` to the effect switch. Use **Equal (String)** to check **Get [2] = `0`** and **Length > 0** on the array. Connect both results to **AND → Branch Condition** and wire the `random-buff` white pin to the Branch.
3. Drag from **Get RandomBuffClasses** and add **Random Array Item**. Wire **Out Item → Static Add Buff → Buff Class** and the linked **Survivor → For Character**. Uncheck **Force On Client** and wire the validation Branch's white **True** into **Static Add Buff**. One command rolls one class. For a debug log, read the class of **Static Add Buff → Return Value** after checking that it is valid. This logs the applied buff without evaluating the random node again. [Unreal Random Array Item reference](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Utilities/Array/RandomArrayItem) · [ASA buff API](https://arkserverapi.wiki/asa/struct_a_primal_buff.html)
4. Run `cheat ScriptCommand IcePackEffect,random-buff,0,12345` with the test survivor's ID and check the HUD for one buff from the pool. Repeat in fresh play sessions to check that the result can vary. A repeat can roll the same class and follow ARK's rules for that buff. Run with value `1` and verify zero new buffs. In a two-player session, confirm the selected survivor receives the buff.

### Clear Inventory

`clear-inventory` takes a number from `1` through `100`, or the exact word `all`. It removes whole stacks from the linked survivor's carried inventory in inventory order. Equipped gear, the Specimen Implant, and learned engram entries stay in place. The removal creates no dropped items.

#### A. Add the command case and validate the value

1. In **`BP_IcePackCommandHandler` → Event Graph**, add `clear-inventory` to the same **Switch on String** as `random-buff`. Use the **Survivor** output from `IcePack_FindEffectSurvivor` and **Get [2]** from the four-field parser.
2. Wire **Get [2] → Equal Exactly (String)** and set the other input to `all`. This Boolean becomes **ClearAll**. From **Get [2]**, also add **String To Integer**. Feed the resulting integer into **In Range (Integer)** with **Min = 1**, **Max = 100**, and both inclusive boxes checked.
3. Feed the parsed integer into **To String (Integer)**, then use a second **Equal Exactly (String)** to compare that string with **Get [2]**. Connect the comparison and the range result to **AND**. Connect that **AND** and **ClearAll** to **OR**. Wire `clear-inventory`'s white pin to a **Branch** and **OR → Condition**. The **False** path ends here. The round trip rejects partial numbers such as `2x`.
4. Create a function named `IcePack_ClearInventory` with inputs **Survivor** (ShooterCharacter Object Reference), **ClearAll** (Boolean), **Limit** (Integer), and output **RemovedCount** (Integer). Compile to expose the pins. In the Event Graph, wire the validation Branch's white **True** into the function call. Wire the lookup's **Survivor** to **Survivor**, the first string comparison to **ClearAll**, and the parsed integer to **Limit**.

#### B. Collect the stack IDs before removing anything

1. Inside `IcePack_ClearInventory`, create the local Integer `RemovedStacks` with default `0`. From the function entry's **Survivor** pin, search for **My Inventory Component**. Wire the entry's white pin into an execution-style **Is Valid** and the inventory reference into **Input Object**. Connect **Is Not Valid** to a **Return Node** with **RemovedCount = 0**.
2. Drag from the inventory reference for **Inventory Items** and **Equipped Items**. Wire **Is Valid → For Each Loop** and **Inventory Items → Array**. From this loop's **Array Element**, get **Item ID**. Its type is the `Item Net ID` struct. Add a local variable named `StackIDs` of that struct type and set its container to **Array**. You can use **Promote to Local Variable** on the item ID pin to find the struct type and then change the variable to an array. [DevKit inventory fields](https://hypernatrema.com/ark/devkit/reference/inventory) · [DevKit item fields](https://hypernatrema.com/ark/devkit/reference/item)
3. Route the loop's white **Loop Body → Is Valid**, using **Array Element** as its **Input Object**. From the valid path, add a **Branch** with these three checks combined with **AND**. Each test supplies a `NOT` output to the `AND`.

   | Check | Pins to wire |
   | --- | --- |
   | Equipped gear | **Equipped Items → Contains Item → Target Array**, **Array Element → Item** |
   | Specimen Implant | **Array Element → Get Class → Class Is Child Of → Test Class**, with **Parent Class** set to `PrimalItem_StartingNote` |
   | Engram entry | **Array Element → Is Engram**. A carried blueprint item is a separate item type and can remain eligible for removal. |

4. On the Branch's white **True**, use **Add** on the local `StackIDs` array and connect **Item ID** to **New Item**. Leave the invalid and false execution paths open so the loop advances. This first loop reads the inventory and only changes the local array. [Specimen Implant class](https://wikily.gg/ark-survival-ascended/items/specimen-implant)

#### C. Remove one stack per ID and count successful calls

1. Connect the first loop's white **Completed → For Each Loop with Break**. Connect **Get StackIDs → Array**. Connect **Loop Body → Branch**. For **Condition**, use **OR** with **ClearAll** and **Less (Integer)** comparing **Get RemovedStacks < Limit**. Connect **False → Break** on this same loop.
2. Drag from the **My Inventory Component** object reference with **Context Sensitive** enabled and search **Remove Item**. Check the node's subtitle or its **Target** pin type for **Primal Inventory Component**. The Unreal node with a **Target Array** pin is **Utilities → Array → Remove Item**. It only removes a value from an array, so its result would report whether an ID was removed from `StackIDs`. Delete that node if you added it. ARK's native inventory API documents a remove-by-ID call, but its availability as a callable node in this DevKit graph still needs confirmation. If the context-sensitive search shows only array utilities or no matches, leave the Branch's **True** pin open until a Blueprint inventory call is identified. [Unreal Array Remove Item](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/Utilities/Array/RemoveItem) · [ASA inventory API](https://arkserverapi.wiki/asa/struct_u_primal_inventory_component.html)
3. If the inventory node is available with the native signature, wire the Branch's white **True** into it, **My Inventory Component → Target**, and the second loop's **Array Element → Item ID**. Set **Do Drop**, **Secondary Action**, **Force Removal**, and **Show HUD Message** to `false`.
4. From the inventory **Remove Item**'s white output, add a **Branch** on its Boolean **Return Value**. Wire **True → Set RemovedStacks** and give it **Get RemovedStacks + 1**. Leave **False** open so the next stack can be tried. Wire the second loop's **Completed** to a **Return Node** and **Get RemovedStacks → RemovedCount**.
5. For the first PIE run, wire the function call's white output in the Event Graph to **Print String**, with **RemovedCount → To String (Integer) → In String**. Compile and save once the node and its pins are confirmed.

#### D. Test in Play In Editor

Use a disposable survivor and get its ID with `cheat ScriptCommand IcePackListPlayers`. Equip a piece of armor and create three separate carried stacks such as 7 Stone, 20 Wood, and 60 Fiber. Replace `12345` below with the test survivor's ID.

| Command | Expected result |
| --- | --- |
| `cheat ScriptCommand IcePackEffect,clear-inventory,2,12345` | Prints `2`. Two whole stacks disappear and the third keeps its original quantity. |
| `cheat ScriptCommand IcePackEffect,clear-inventory,all,12345` | After restocking, prints `3`. All three carried stacks disappear. Armor and the implant remain, with no bags or items on the ground. |
| `cheat ScriptCommand IcePackEffect,clear-inventory,100,12345` | With one eligible stack, prints `1` and removes that stack. |
| `cheat ScriptCommand IcePackEffect,clear-inventory,0,12345` | Inventory stays the same. Repeat with `2x`, `ALL`, an empty value, and an unlisted survivor ID. |

The user's PIE checks passed for the counted and `all` variants. In a two-player PIE session, verify that only the linked survivor loses items.

## 5. Copy the test commands

Use the current test survivor's ID in place of `12345`. Run only cases you have wired and compiled. Use a disposable survivor and inventory for Kill and Clear Inventory.

```text
cheat ScriptCommand IcePackListPlayers
cheat ScriptCommand IcePackEffect,launch,0,12345
cheat ScriptCommand IcePackEffect,force-poop,0,12345
cheat ScriptCommand IcePackEffect,damage,25,12345
cheat ScriptCommand IcePackEffect,heal,25,12345
cheat ScriptCommand IcePackEffect,freeze,5,12345
cheat ScriptCommand IcePackEffect,force-sleep,5,12345
cheat ScriptCommand IcePackEffect,live-ping,0,12345
cheat ScriptCommand IcePackEffect,random-buff,0,12345
cheat ScriptCommand IcePackEffect,clear-inventory,2,12345
cheat ScriptCommand IcePackEffect,clear-inventory,all,12345
cheat ScriptCommand IcePackEffect,kill,0,12345
```

To generate the DevKit and Nitrado RCON versions for an individual effect, run these from Northpath **PowerShell**.

```powershell
node .\scripts\Prepare-IcePackPlayerEffect.mjs --list
node .\scripts\Prepare-IcePackPlayerEffect.mjs --effect launch --player-id 12345
node .\scripts\Prepare-IcePackPlayerEffect.mjs --effect clear-inventory --value 2 --player-id 12345
```

### Before the effects cook

- [ ] Each implemented effect passed in PIE on the selected survivor, with a second survivor present for the targeting check.
- [ ] Bad input, an unknown effect, and an unmatched ID produced zero effects.
- [x] The local Smart Ping test passed.
- [ ] Freeze and Sleep cleanup were checked. Live Ping matched a manual ping at the linked aim point in multiplayer.
- [x] Clear Inventory count and `all` passed the user's PIE checks.
- [ ] Kill took the player through normal respawn and Clear Inventory targeted only the linked survivor in the multiplayer check.
- [ ] Wild and tamed creature commands reach the specified survivor. Commands missing an ID produce zero spawns.

## 6. Show a private announcement to the linked survivor

Add a case for `IcePackAnnounce` in the current `BP_IcePackCommandHandler`. The hosted relay uses this command after ARK acknowledges a mapped reward. The relay fills any viewer or reward placeholders before sending the message.

```text
cheat ScriptCommand IcePackAnnounce,12345,You're frozen, brave survivor!
```

| Field | Example |
| --- | --- |
| Command name | `IcePackAnnounce` |
| Specimen Implant ID | `12345` |
| Message | `You're frozen, brave survivor!` |

### Look up the controller by implant ID

Create `IcePack_FindAnnouncementController` using the controller lookup from `IcePack_FindEffectSurvivor`. Loop over **ShooterPlayerController** instances and compare each **Linked Player ID String** to the supplied ID. Count exact matches and return the saved controller only when the loop completes with one match and a valid controller. Use the controller directly so a missing pawn, such as after **Kill player**, can still leave a valid notification target.

### White execution path

1. In `IcePack_OnScriptCommand`, route the new case through the existing server and command authorization checks. Use the command-name switch before the four-field check for `IcePackEffect`.
2. From the `IcePackAnnounce` pin, add a **Branch** whose condition is the **AND** of both **Split → Return Value** Booleans and a **Len** check for a message of 1–200 characters.
3. On **True**, call `IcePack_FindAnnouncementController` with the ID from the second split. Run **Is Valid** on the returned **Controller**.
4. From the valid controller, drag off the **ShooterPlayerController** reference and search for **Client Server Notification**. Connect the valid execution output to that call. End the branch if parsing or lookup fails. The DevKit build and multiplayer test confirm whether the client node is exposed and renders the message. [ASA controller notification signature](https://arkserverapi.wiki/asa/struct_a_shooter_player_controller.html)

### Data connections

1. On the first **Split**, use the original **Event Custom String** as the input, `,` as the delimiter, and **From Start**. Its **Left** output is the command name and its **Right** output is the remaining string.
2. On the second **Split**, use the first split’s **Right** output and the same delimiter and direction. Wire its **Left** output to **SurvivorId**. The second split’s **Right** output is the entire message, including any additional commas.
3. Wire the found **Controller** into **Target** and the message into **Message Text**. Start with a white message color, display scale `1.0`, and display time `3.0` seconds. Leave optional icon and sound pins empty.

### Verify before cooking

1. Run a two-client PIE session and use each player’s actual implant ID. Send the command to survivor A and confirm it appears only on A’s HUD. Switch the ID to survivor B and repeat.
2. Use an unmatched ID and then an empty message. Confirm both clients stay clear. Use a message containing a comma and verify the full text appears.
3. Cook the updated mod, update the test server, and repeat the two-survivor check over Nitrado RCON before enabling the website feature.
4. Also test the HUD during respawn if you plan to attach an announcement to **Kill player**.
