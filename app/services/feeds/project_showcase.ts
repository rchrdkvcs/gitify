import logger from "@adonisjs/core/services/logger";
import type Project from "#models/project";
import type GitHubSyncService from "#services/github/github_sync_service";
import type { ShowcaseLanguageResult } from "#shared/types/index";
import gitifyConfig from "#config/gitify";
import { listedProjectCards } from "#services/feeds/visible_projects";
import { backgroundRefreshes } from "#services/search_freshness/background_refreshes";
import { SearchPermits } from "#services/search_freshness/search_permits";
import ShowcaseProjectTransformer from "#transformers/showcase_project_transformer";

type ShowcaseSync = Pick<
  GitHubSyncService,
  "revalidateSearch" | "needsDetailsFetch" | "fetchProjectDetails"
>;

export type RandomSource = () => number;

const detailsPermits = new SearchPermits(gitifyConfig.showcase.detailsRefreshLimit);

export default class ProjectShowcase {
  constructor(
    private readonly sync: ShowcaseSync,
    private readonly random: RandomSource = Math.random,
  ) {}

  async languages(serverToken?: string | null): Promise<ShowcaseLanguageResult[]> {
    const selections = await Promise.all(
      gitifyConfig.showcase.languages.map(async (language) => {
        if (serverToken) {
          await this.refreshSearch(language, serverToken);
        }
        return { language, projects: this.pickRandom(await this.pool(language)) };
      }),
    );
    if (serverToken) {
      this.refreshDetails(
        selections.flatMap(({ projects }) => projects),
        serverToken,
      );
    }
    return selections
      .filter(({ projects }) => projects.length > 0)
      .map(({ language, projects }) => ({
        language,
        projects: projects.map((project) => new ShowcaseProjectTransformer(project).toObject()),
      }));
  }

  private async refreshSearch(language: string, token: string): Promise<void> {
    await this.sync
      .revalidateSearch({ language, difficulty: gitifyConfig.showcase.seederDifficulty, token })
      .catch((error) => logger.error({ err: error, language }, "Showcase search refresh failed"));
  }

  private pool(language: string): Promise<Project[]> {
    return listedProjectCards({ languages: [language], level: "all" })
      .orderBy("stars", "desc")
      .limit(gitifyConfig.showcase.pool)
      .preload("contributors", (query) =>
        query.orderBy("contributions", "desc").orderBy("id", "asc"),
      );
  }

  private refreshDetails(projects: Project[], token: string): void {
    for (const project of projects) {
      const key = `project-details:${project.id}`;
      if (backgroundRefreshes.isRunning(key) || !this.sync.needsDetailsFetch(project)) {
        continue;
      }
      if (!detailsPermits.tryAcquire()) {
        return;
      }
      backgroundRefreshes.run(key, () =>
        this.sync
          .fetchProjectDetails(project, token)
          .catch((error) =>
            logger.error({ err: error, projectId: project.id }, "Showcase details refresh failed"),
          )
          .finally(() => detailsPermits.release()),
      );
    }
  }

  private pickRandom<T>(items: T[]): T[] {
    return items
      .map((item) => ({ item, sort: this.random() }))
      .sort((a, b) => a.sort - b.sort)
      .slice(0, gitifyConfig.showcase.perLanguage)
      .map(({ item }) => item);
  }
}
