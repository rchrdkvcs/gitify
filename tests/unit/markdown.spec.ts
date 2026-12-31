import { Markdown } from "@comark/vue";
import { test } from "@japa/runner";
import { Suspense, createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { absolutizeMarkdown, readmePlugins } from "../../inertia/utils/markdown.js";

const repo = { ownerName: "owner", name: "repo", branch: "main" };

test.group("README links", () => {
  test("resolves relative images and documents on GitHub", ({ assert }) => {
    const source = [
      "![logo](./docs/logo.png)",
      "[guide](docs/GUIDE.md)",
      '<img src="assets/banner.svg" width="200">',
      '<a href="LICENSE">license</a>',
    ].join("\n");
    assert.equal(
      absolutizeMarkdown(source, repo),
      [
        "![logo](https://raw.githubusercontent.com/owner/repo/main/docs/logo.png)",
        "[guide](https://github.com/owner/repo/blob/main/docs/GUIDE.md)",
        '<img src="https://raw.githubusercontent.com/owner/repo/main/assets/banner.svg" width="200">',
        '<a href="https://github.com/owner/repo/blob/main/LICENSE">license</a>',
      ].join("\n"),
    );
  });

  test("keeps absolute URLs, anchors and mail links", ({ assert }) => {
    const source = "[a](https://x.dev) [b](#install) [c](mailto:a@b.c) ![d](//cdn.dev/i.png)";
    assert.equal(absolutizeMarkdown(source, repo), source);
  });
});

test.group("README rendering", () => {
  test("drops active content and keeps ordinary HTML", async ({ assert }) => {
    const value = [
      '<p align="center"><img src="https://x.dev/logo.png" onerror="alert(1)" width="100"></p>',
      "<script>alert(2)</script>",
      '<iframe src="https://evil.dev"></iframe>',
      "<style>body { display: none }</style>",
      '<form action="https://evil.dev"><input name="password"></form>',
      '<a href="javascript:alert(3)">link</a>',
      "**bold** [guide](https://x.dev/guide)",
    ].join("\n\n");
    const html = await renderToString(
      createSSRApp(() => h(Suspense, () => h(Markdown, { value, plugins: readmePlugins }))),
    );
    assert.notMatch(html, /onerror|javascript:|alert|<(script|iframe|style|form)/);
    assert.include(html, '<img src="https://x.dev/logo.png" width="100">');
    assert.include(html, "<strong>bold</strong>");
    assert.include(html, 'href="https://x.dev/guide"');
  });
});
