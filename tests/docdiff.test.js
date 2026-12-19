import { expect, fixtureSync, html, waitUntil } from "@open-wc/testing";
import { DocDiffAddon } from "../src/docdiff";

describe("Doc diff addon", () => {
  it("invalid configuration disables the addon", () => {
    expect(
      DocDiffAddon.isEnabled({
        addons: {
          doc_diff: {
            enabled: true,
          },
        },
      }),
    ).to.be.false;
  });

  it("is disabled with valid data", () => {
    expect(
      DocDiffAddon.isEnabled({
        addons: {
          options: {
            root_selector: "[role=main]",
          },
          doc_diff: {
            enabled: false,
            base_url: "http://project.readthedocs.io/en/latest/index.html",
          },
        },
      }),
    ).to.be.false;
  });

  it("is enabled with valid data", () => {
    expect(
      DocDiffAddon.isEnabled({
        addons: {
          options: {
            root_selector: "[role=main]",
          },
          doc_diff: {
            enabled: true,
            base_url: "http://project.readthedocs.io/en/latest/index.html",
          },
        },
      }),
    ).to.be.true;
  });

  it("updates the highlight colors when the documentation theme changes", async () => {
    const originalStyleSheets = [...document.adoptedStyleSheets];
    const root = document.documentElement;
    root.dataset.theme = "light";

    const content = fixtureSync(html`
      <main>
        <p class="doc-diff-chunk-selected">
          Selected <ins class="doc-diff-added">Added</ins>
          <del class="doc-diff-removed">Removed</del>
        </p>
      </main>
    `);
    const addon = new DocDiffAddon({
      addons: {
        options: { root_selector: "main" },
        doc_diff: {
          enabled: true,
          base_url: "http://project.readthedocs.io/en/latest/index.html",
        },
      },
    });

    try {
      const highlights = content.querySelectorAll("p, ins, del");
      const backgroundColors = () =>
        Array.from(
          highlights,
          (element) => getComputedStyle(element).backgroundColor,
        );

      await waitUntil(
        () => getComputedStyle(highlights[0]).colorScheme === "light",
      );
      expect(backgroundColors()).to.deep.equal([
        "rgba(254, 250, 212, 0.6)",
        "rgb(171, 242, 188)",
        "rgba(255, 129, 130, 0.4)",
      ]);

      root.dataset.theme = "dark";
      await waitUntil(
        () => getComputedStyle(highlights[0]).colorScheme === "dark",
      );
      expect(backgroundColors()).to.deep.equal([
        "rgb(74, 58, 22)",
        "rgb(23, 63, 44)",
        "rgb(80, 44, 52)",
      ]);
    } finally {
      addon.elements[0].remove();
      delete root.dataset.theme;
      document.adoptedStyleSheets = originalStyleSheets;
    }
  });
});
