/**
 * The demo's theme settings, shared by its page and the boot script its build
 * inlines. It follows the docs page framing it, under a key of its own.
 */
import { themeSettings, themes } from "../theme.ts";

export const demoThemeSettings = {
  ...themeSettings,
  key: "cardstock-demo:theme",
  themes,
  followHost: true,
};
