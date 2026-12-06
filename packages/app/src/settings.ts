/**
 * The Settings page at `/settings`, behind the app bar's gear: whether cards
 * play sound on this device. The mode stays in the app bar alone.
 */
import { Effect } from "effect";
import { GwSettingRow, GwSwitch } from "./groundwork.ts";
import { phGear } from "./icons.ts";
import { readMuted, saveMuted } from "./sound.ts";

const page = document.querySelector("gw-stack.settings");
const soundSwitch = page?.querySelector(".settings-sound");
const soundRow = page?.querySelector(".settings-sound-row");

page?.querySelector("gw-page-header")?.setAttribute("icon", phGear);

document.title = "Settings · Cardstock";

// Card sounds, the other way round from the viewer's mute button
if (soundSwitch instanceof GwSwitch) {
  soundSwitch.checked = !(await Effect.runPromise(readMuted));

  // The row stands in skeletons until the switch shows how it's set
  if (soundRow instanceof GwSettingRow) soundRow.loading = false;

  soundSwitch.addEventListener("change", () => {
    void Effect.runPromise(saveMuted(!soundSwitch.checked));
  });
}
