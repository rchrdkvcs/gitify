import logger from "@adonisjs/core/services/logger";
import db from "@adonisjs/lucid/services/db";
import type GitHubSyncService from "#services/github/github_sync_service";
import type { ShowcaseLanguageResult } from "#shared/types/index";
import gitifyConfig from "#config/gitify";
import Project from "#models/project";
import { listedProjects, projectCardColumns } from "#services/feeds/visible_projects";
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
    const picks = await Promise.all(
      gitifyConfig.showcase.languages.map(async (language) => {
        if (serverToken) {
          await this.refreshSearch(language, serverToken);
        }
        return { language, ids: this.pickRandom(await this.pool(language)) };
      }),
    );
    const cards = await this.cards(picks.flatMap(({ ids }) => ids));
    const selections = picks.map(({ language, ids }) => ({
      language,
      projects: ids.flatMap((id) => cards.get(id) ?? []),
    }));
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

  private async pool(language: string): Promise<Project["id"][]> {
    const projects = await listedProjects({ languages: [language], level: "all" })
      .select("id")
      .orderBy("stars", "desc")
      .limit(gitifyConfig.showcase.pool);
    return projects.map((project) => project.id);
  }

  private async cards(ids: Project["id"][]): Promise<Map<Project["id"], Project>> {
    const ranked = db
      .from("contributors")
      .select("id")
      .select(
        db.raw(
          "row_number() over (partition by project_id order by contributions desc, id) as rank",
        ),
      )
      .whereIn("project_id", ids)
      .as("ranked");
    const projects = await Project.query()
      .select(projectCardColumns)
      .whereIn("id", ids)
      .preload("contributors", (query) =>
        query
          .whereIn(
            "id",
            db
              .from(ranked)
              .select("id")
              .where("rank", "<=", gitifyConfig.showcase.topContributorsDisplay),
          )
          .orderBy("contributions", "desc")
          .orderBy("id", "asc"),
      );
    return new Map(projects.map((project) => [project.id, project]));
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
