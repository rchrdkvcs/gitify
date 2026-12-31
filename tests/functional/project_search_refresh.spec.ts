import testUtils from "@adonisjs/core/services/test_utils";
import { test } from "@japa/runner";
import { DateTime } from "luxon";
import type { ShowcaseLanguageResult } from "#shared/types/index";
import gitifyConfig from "#config/gitify";
import GithubFetchCache from "#models/github_fetch_cache";
import ProjectCatalogue from "#services/feeds/project_catalogue";
import ProjectShowcase from "#services/feeds/project_showcase";
import { GitHubRateLimitError, GitHubUnavailableError } from "#services/github/github_errors";
import GitHubSyncService from "#services/github/github_sync_service";
import { backgroundRefreshes } from "#services/search_freshness/background_refreshes";
import {
  FakeGitHubAdapter,
  githubContributor,
  githubRepository,
  repositorySnapshot,
} from "#tests/helpers/fake_github_adapter";
import { feedFor } from "#tests/helpers/feed";
import { restoreGitHub, swapGitHub } from "#tests/helpers/github_container";
import { gate, within } from "#tests/helpers/search_freshness";

const token = "test-token";
const now = DateTime.fromISO("2026-10-12T12:00:00Z");

test.group("Project search refresh", (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction());
  group.each.teardown(() => restoreGitHub());

  test("abundant expired stock and a missing language both refresh after normalizing legacy choices", async ({
    assert,
  }) => {
    const github = new FakeGitHubAdapter();
    github.repos = Array.from({ length: 30 }, (_, index) => githubRepository({ id: 8000 + index }));
    let clock = now;
    const sync = new GitHubSyncService(github, () => clock);
    await sync.fetchAndStore("typescript", "expert", token);
    clock = now.plus({ hours: 24 });
    github.repos = [githubRepository({ id: 8100, name: "new-snapshot" })];
    const catalogue = new ProjectCatalogue(sync);
    const criteria = {
      difficulty: "expert" as const,
      languages: [" TypeScript ", "typescript", "RUST", "invalid"],
    };
    const stale = await feedFor(catalogue, "no-user", criteria, token);
    assert.equal(stale.refreshState, "refreshing");
    assert.equal(stale.available, 30);
    await backgroundRefreshes.settled();
    const feed = await feedFor(catalogue, "no-user", criteria, token);
    assert.deepEqual(
      github.searchCalls.map((call) => call.language),
      ["typescript", "typescript", "rust"],
    );
    assert.equal(feed.available, 1);
    assert.equal(feed.projects[0].name, "new-snapshot");
  });

  test("showcase refresh preserves canonical search coverage for the expert feed", async ({
    assert,
  }) => {
    class PagedAdapter extends FakeGitHubAdapter {
      async searchRepositories(...args: Parameters<FakeGitHubAdapter["searchRepositories"]>) {
        const repos = await super.searchRepositories(...args);
        return repos.slice(0, args[3]);
      }
    }
    const github = new PagedAdapter();
    github.repos = Array.from({ length: 100 }, (_, index) =>
      githubRepository({ id: 9000 + index, name: `coverage-${index}` }),
    );
    const sync = new GitHubSyncService(github, () => now);
    for (const language of gitifyConfig.showcase.languages.filter(
      (candidate) => candidate !== "typescript",
    )) {
      await GithubFetchCache.create({
        language,
        difficulty: "expert",
        totalStored: 0,
        fetchedAt: now,
      });
    }
    await new ProjectShowcase(sync).languages(token);
    await backgroundRefreshes.settled();
    const result = await feedFor(
      new ProjectCatalogue(sync),
      "no-user",
      { languages: ["typescript"], difficulty: "expert" },
      token,
    );
    assert.equal(result.available, 100);
    assert.lengthOf(result.projects, gitifyConfig.feed.pageSize);
    assert.deepEqual(
      github.searchCalls.map((call) => call.perPage),
      [100],
    );
  });

  test("failed refreshes preserve cached coverage and share an expiring retry cooldown", async ({
    assert,
  }) => {
    let clock = now;
    const github = new FakeGitHubAdapter();
    github.repos = [githubRepository({ id: 9500, name: "previous-search" })];
    const sync = new GitHubSyncService(github, () => clock);
    const feed = new ProjectCatalogue(sync);
    const preferences = { languages: ["typescript"], difficulty: "expert" as const };
    await sync.ensureSearchFresh({ language: "typescript", difficulty: "expert", token });
    github.searchCalls = [];
    clock = now.plus({ hours: 24 });
    github.searchError = new GitHubRateLimitError(403, null);
    await feedFor(feed, "no-user", preferences, token);
    await backgroundRefreshes.settled();
    for (let index = 0; index < 2; index++) {
      const result = await feedFor(feed, "no-user", preferences, token);
      assert.equal(result.refreshState, "degraded");
      assert.equal(result.projects[0].name, "previous-search");
    }
    const otherGithub = new FakeGitHubAdapter();
    const other = new GitHubSyncService(otherGithub, () => clock);
    await assert.rejects(
      () => other.ensureSearchFresh({ language: "typescript", difficulty: "expert", token }),
      /retry deferred/,
    );
    assert.isEmpty(otherGithub.searchCalls);
    assert.lengthOf(github.searchCalls, 1);
    const cache = await GithubFetchCache.findByOrFail("language", "typescript");
    assert.equal(cache.fetchedAt?.toMillis(), now.toMillis());
    assert.equal(cache.totalStored, 1);
    clock = clock.plus({ seconds: 60 });
    github.searchError = undefined;
    github.repos = [githubRepository({ id: 9501, name: "recovered-search" })];
    await feedFor(feed, "no-user", preferences, token);
    await backgroundRefreshes.settled();
    const recovered = await feedFor(feed, "no-user", preferences, token);
    assert.equal(recovered.refreshState, "ready");
    assert.equal(recovered.projects[0].name, "recovered-search");
    await cache.refresh();
    assert.isNull(cache.retryAfter);
    assert.equal(cache.fetchedAt?.toMillis(), clock.toMillis());
  });

  test("a small recent showcase does not repeatedly import and missing details are bounded", async ({
    assert,
  }) => {
    const github = new FakeGitHubAdapter();
    github.repos = [8200, 8201, 8202].map((id) => githubRepository({ id, name: `repo-${id}` }));
    const sync = new GitHubSyncService(github, () => now);
    for (const language of gitifyConfig.showcase.languages) {
      await sync.fetchAndStore(language, "expert", token);
    }
    github.searchCalls = [];
    const showcase = new ProjectShowcase(sync);
    const first = await showcase.languages(token);
    await backgroundRefreshes.settled();
    assert.lengthOf(github.snapshotCalls, 2);
    const second = await showcase.languages(token);
    await backgroundRefreshes.settled();
    assert.lengthOf(github.searchCalls, 0);
    assert.lengthOf(first[0].projects, 3);
    assert.lengthOf(second[0].projects, 3);
    assert.lengthOf(github.snapshotCalls, 3);
    assert.lengthOf(new Set(github.snapshotCalls.map((call) => call.repoName)), 3);
  });

  test("showcase keeps its cached presentation when remote search and details are unavailable", async ({
    assert,
  }) => {
    const github = new FakeGitHubAdapter();
    github.repos = [githubRepository({ id: 8300, name: "cached-showcase" })];
    let clock = now;
    const sync = new GitHubSyncService(github, () => clock);
    await sync.fetchAndStore("typescript", "expert", token);
    clock = now.plus({ hours: 24 });
    github.searchError = new GitHubUnavailableError(null, "search unavailable");
    github.snapshotError = new GitHubUnavailableError(503);
    const showcase = await new ProjectShowcase(sync).languages(token);
    assert.equal(
      showcase.find((entry) => entry.language === "typescript")?.projects[0].name,
      "cached-showcase",
    );
  });

  test("a failed details refresh is not retried by the showcase before its cooldown", async ({
    assert,
  }) => {
    const github = new FakeGitHubAdapter();
    github.repos = [githubRepository({ id: 8350, name: "failing-details" })];
    github.snapshotError = new GitHubUnavailableError(null, "GitHub request timed out");
    let clock = now;
    const sync = new GitHubSyncService(github, () => clock);
    for (const language of gitifyConfig.showcase.languages) {
      await sync.fetchAndStore(language, "expert", token);
    }
    const visit = async () => {
      await new ProjectShowcase(sync).languages(token);
      await backgroundRefreshes.settled();
    };

    await visit();
    await visit();
    assert.lengthOf(github.snapshotCalls, 1);

    clock = clock.plus({ seconds: gitifyConfig.cache.detailsRetrySeconds });
    await visit();
    assert.lengthOf(github.snapshotCalls, 2);
  });

  test("the home page renders while GitHub never answers, then shows the refreshed details", async ({
    client,
    assert,
  }) => {
    const github = swapGitHub({ serverToken: token });
    github.repos = [githubRepository({ id: 8400, name: "slow-details" })];
    github.snapshot = repositorySnapshot({ contributors: [githubContributor(8401)] });
    await new GitHubSyncService(github).fetchAndStore("typescript", "expert", token);
    const answer = gate();
    const search = github.searchRepositories.bind(github);
    const snapshot = github.getRepositorySnapshot.bind(github);
    github.searchRepositories = async (...args) => {
      await answer.pass();
      return search(...args);
    };
    github.getRepositorySnapshot = async (...args) => {
      await answer.pass();
      return snapshot(...args);
    };
    const visit = async () => {
      const response = await client.get("/").withInertia();
      response.assertStatus(200);
      const { languages } = response.inertiaProps as { languages: ShowcaseLanguageResult[] };
      return languages.find((entry) => entry.language === "typescript")!.projects[0];
    };

    try {
      const cached = await within(visit(), "the home page waited for GitHub");
      assert.equal(cached.name, "slow-details");
      assert.isEmpty(cached.contributors);
    } finally {
      answer.open();
    }
    await backgroundRefreshes.settled();

    const refreshed = await visit();
    assert.equal(refreshed.contributors[0].login, "contributor-8401");
  });

  test("simultaneous visitors share one bounded set of details refreshes", async ({ assert }) => {
    const github = new FakeGitHubAdapter();
    github.repos = Array.from({ length: 5 }, (_, index) =>
      githubRepository({ id: 8500 + index, name: `shared-${index}` }),
    );
    const sync = new GitHubSyncService(github, () => now);
    for (const language of gitifyConfig.showcase.languages) {
      await sync.fetchAndStore(language, "expert", token);
    }
    const answer = gate();
    const snapshot = github.getRepositorySnapshot.bind(github);
    let running = 0;
    let peak = 0;
    github.getRepositorySnapshot = async (...args) => {
      peak = Math.max(peak, ++running);
      await answer.opened;
      return snapshot(...args).finally(() => running--);
    };
    const showcase = new ProjectShowcase(sync);

    try {
      await within(
        Promise.all(Array.from({ length: 4 }, () => showcase.languages(token))),
        "the showcase waited for GitHub",
      );
      assert.equal(running, gitifyConfig.showcase.detailsRefreshLimit);
    } finally {
      answer.open();
    }
    await backgroundRefreshes.settled();
    for (let visit = 0; visit < 2; visit++) {
      await showcase.languages(token);
      await backgroundRefreshes.settled();
    }

    assert.equal(peak, gitifyConfig.showcase.detailsRefreshLimit);
    assert.sameMembers(
      github.snapshotCalls.map((call) => call.repoName),
      github.repos.map((repo) => repo.name),
    );
  });
});
