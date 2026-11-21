/**
 * Fails when a recommended Biome rule that defaults to `info` severity isn't named in `biome.jsonc` — enforcing the
 * note at the top of that file's `linter` block.
 *
 * `pnpm lint` passes `--error-on-warnings`, but Biome has no equivalent for `info`: a recommended rule at that severity
 * prints its diagnostic and lets the run pass. So every such rule is listed in `biome.jsonc` at `error` (or turned off,
 * with a reason). Biome adds rules in minor releases, and without this check a Dependabot bump would quietly introduce
 * a rule that reports without failing.
 *
 * The rule list comes from the installed package's configuration schema; each rule's default severity and whether it's
 * recommended come from `biome explain`, which is the only place Biome publishes either. A rule counts as listed when
 * its name appears as a key in `biome.jsonc` — rule names are unique across groups, so that's unambiguous.
 *
 * Asking Biome about ~800 rules takes a few seconds, and the answer depends only on the installed Biome version, so
 * it's cached under `node_modules/.cache/` keyed on that version. That makes the check near-instant on a repeat run,
 * which is what lets it sit inside `pnpm check`. The comparison against `biome.jsonc` always reruns, so removing a
 * listed rule fails at once. CI starts from a clean `node_modules` and so always asks Biome fresh.
 */
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

/** `execFile`, awaited. */
const run = promisify(execFile);

/** The project's Biome binary, so the check reads the version the lockfile pins. */
const BIOME: string = path.join(process.cwd(), "node_modules", ".bin", "biome");

/** Where the version-keyed answer is kept between runs. Inside `node_modules`, so a reinstall discards it. */
const CACHE_FILE: string = path.join(process.cwd(), "node_modules", ".cache", "civic-ledger", "biome-info-rules.json");

/** The cached answer: which rules the given Biome version reports at `info` by default while recommending them. */
type InfoRulesCache = {
  /** The Biome version the list was computed against. */
  version: string;
  /** Every recommended rule that defaults to `info`, as `group/ruleName`. */
  rules: string[];
};

/** The slice of Biome's configuration schema this check reads: one definition per rule group. */
type ConfigurationSchema = {
  /** Every named definition, including one per rule group (`A11y`, `Complexity`, …). */
  $defs: Record<string, { properties?: Record<string, unknown> }>;
};

/** The rule groups whose definitions list rules, as the schema names them. */
const RULE_GROUPS: readonly string[] = [
  "A11y",
  "Complexity",
  "Correctness",
  "Nursery",
  "Performance",
  "Security",
  "Style",
  "Suspicious",
];

/**
 * Matches a rule name, as opposed to a key that configures the whole group (`preset`, and `recommended`/`all` in older
 * schemas). Every Biome lint rule is named `no…` or `use…`.
 */
const RULE_NAME: RegExp = /^(no|use)[A-Z]/;

/**
 * Every lint rule the installed Biome knows, as `group/ruleName`.
 *
 * @returns The rule names, sorted.
 */
function allRules(): string[] {
  const schema: ConfigurationSchema = JSON.parse(
    readFileSync(path.join(process.cwd(), "node_modules", "@biomejs", "biome", "configuration_schema.json"), "utf8"),
  ) as ConfigurationSchema;

  return RULE_GROUPS.flatMap((group: string): string[] =>
    Object.keys(schema.$defs[group]?.properties ?? {})
      .filter((key: string): boolean => RULE_NAME.test(key))
      .map((rule: string): string => `${group.toLowerCase()}/${rule}`),
  ).sort();
}

/**
 * Whether a rule is recommended and defaults to `info`, which is the combination `pnpm lint` can't fail on.
 *
 * @param rule - The rule, as `group/ruleName`.
 * @returns `true` for a recommended rule at `info` severity.
 */
async function isRecommendedInfo(rule: string): Promise<boolean> {
  const { stdout } = await run(BIOME, ["explain", rule.slice(rule.indexOf("/") + 1)]);
  return stdout.includes("Default severity: info") && stdout.includes("This rule is recommended");
}

/**
 * Runs `test` over every item with at most `limit` in flight, keeping the items it accepts. Unbounded, ~800 `biome
 * explain` processes would start at once.
 *
 * @param items - The items to test.
 * @param limit - The most tests running at one time.
 * @param test - The predicate.
 * @returns The accepted items, in their original order.
 */
async function filterConcurrently(
  items: readonly string[],
  limit: number,
  test: (item: string) => Promise<boolean>,
): Promise<string[]> {
  const accepted: boolean[] = new Array<boolean>(items.length).fill(false);
  let next: number = 0;

  const worker: () => Promise<void> = async (): Promise<void> => {
    while (next < items.length) {
      const index: number = next++;
      accepted[index] = await test(items[index] as string);
    }
  };

  await Promise.all(Array.from({ length: limit }, worker));
  return items.filter((_item: string, index: number): boolean => accepted[index] === true);
}

/**
 * The installed Biome's version, read from its package manifest rather than `biome --version` to skip a process.
 *
 * @returns The version string, e.g. `2.6.8`.
 */
function biomeVersion(): string {
  const manifest: { version: string } = JSON.parse(
    readFileSync(path.join(process.cwd(), "node_modules", "@biomejs", "biome", "package.json"), "utf8"),
  ) as { version: string };
  return manifest.version;
}

/**
 * Every recommended rule that defaults to `info` for the installed Biome, from the cache when it matches the version.
 *
 * @returns The rules, as `group/ruleName`, and whether they came from the cache.
 */
async function recommendedInfoRules(): Promise<{ rules: string[]; cached: boolean }> {
  const version: string = biomeVersion();

  try {
    const cache: InfoRulesCache = JSON.parse(readFileSync(CACHE_FILE, "utf8")) as InfoRulesCache;
    if (cache.version === version) return { rules: cache.rules, cached: true };
  } catch {
    // No cache yet, or an unreadable one: compute it below.
  }

  const rules: string[] = await filterConcurrently(allRules(), availableParallelism(), isRecommendedInfo);
  mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify({ version, rules } satisfies InfoRulesCache));
  return { rules, cached: false };
}

/** `biome.jsonc` as text: only the presence of each rule name as a key is checked, so comments needn't be parsed. */
const config: string = readFileSync(path.join(process.cwd(), "biome.jsonc"), "utf8");

/** Every recommended rule that defaults to `info`, and whether the list came from the cache. */
const { rules: infoRules, cached } = await recommendedInfoRules();

/** The ones `biome.jsonc` doesn't name. */
const unlisted: string[] = infoRules.filter((rule: string): boolean => !config.includes(`"${rule.split("/")[1]}":`));

if (unlisted.length > 0) {
  console.error(
    [
      "These recommended Biome rules default to `info`, which `pnpm lint` prints without failing:",
      ...unlisted.map((rule: string): string => `  ${rule}`),
      "",
      'List each in its group in biome.jsonc as "error" (or "off", with a comment saying why).',
    ].join("\n"),
  );
  process.exit(1);
}

console.log(
  `All ${infoRules.length} recommended info-severity Biome rules are set explicitly in biome.jsonc` +
    `${cached ? " (rule list cached for this Biome version)" : ""}.`,
);
