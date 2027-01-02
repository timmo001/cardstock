/** The Cardstock docs site, built on the shared docs-kit defaults. */
import { docsConfig } from "@timmo001/docs-kit/blume";
import { defineConfig } from "blume";

export default defineConfig(
  docsConfig({
    title: "Cardstock",
    description:
      "Greeting cards an agent makes from a description, opened by link as a 3D paper card.",
    site: "cardstock.timmo.dev",
    github: { owner: "timmo001", repo: "cardstock" },
    // The repository doesn't cut releases, so there's no changelog to read
    releases: false,
    // In the Markdown for agents, the home page's live link has no value to show
    agents: {
      markdownComponents: {
        CardLink: () =>
          "The web page shows it, with what's in it. `cardstock card link` makes one.",
      },
    },
    navigation: {
      sidebar: [
        "/",
        "/demo",
        "/making-a-card",
        "/pictures",
        "/tunes",
        "/links-and-privacy",
        "/web-app",
        "/cli",
        "/agents",
        "/designs",
        "/privacy",
      ],
    },
  }),
);
