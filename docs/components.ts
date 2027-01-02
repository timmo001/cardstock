/** Layout overrides from docs-kit. Blume reads this file without running it, so import components directly. */
import DemoFrame from "@timmo001/docs-kit/blume/demo-frame.astro";
import DemoStage from "@timmo001/docs-kit/blume/demo-stage.astro";
import Feature from "@timmo001/docs-kit/blume/feature.astro";
import FeatureGrid from "@timmo001/docs-kit/blume/feature-grid.astro";
import HomeBanner from "@timmo001/docs-kit/blume/home-banner.astro";
import InstallOption from "@timmo001/docs-kit/blume/install-option.astro";
import InstallSwitch from "@timmo001/docs-kit/blume/install-switch.astro";
import LandingOpening from "@timmo001/docs-kit/blume/landing-opening.astro";
import Question from "@timmo001/docs-kit/blume/question.astro";
import { defineComponents } from "blume";
import CardLink from "./card-link.astro";
import HeaderSearch from "./header-search.astro";

export default defineComponents({
  layout: {
    PageHeader: HomeBanner,
    Search: HeaderSearch,
  },
  mdx: {
    CardLink,
    DemoFrame,
    DemoStage,
    Feature,
    FeatureGrid,
    InstallOption,
    InstallSwitch,
    LandingOpening,
    Question,
  },
});
