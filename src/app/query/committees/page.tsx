import type { Metadata } from "next";
import type { JSX } from "react";

import { COMMITTEES_METADATA, renderCommitteesRoute } from "@/app/committees/render";
import type { RouteSearchParams } from "@/lib/routing/search-params";

/** The same metadata as `/committees`, canonical path included. */
export const metadata: Metadata = COMMITTEES_METADATA;

/** Params for the query-carrying twin of `/committees`. */
type QueryCommitteesPageProps = {
  /** The query string, read only by this on-demand twin. */
  searchParams: Promise<RouteSearchParams>;
};

/**
 * `/committees` with a directory view in its query, reached only through a rewrite.
 *
 * @param props - {@link QueryCommitteesPageProps}.
 * @returns The directory page, narrowed to whatever the URL asked for.
 * @see src/lib/routing/query-routes.ts
 */
export default function QueryCommitteesPage({ searchParams }: QueryCommitteesPageProps): Promise<JSX.Element> {
  return renderCommitteesRoute(searchParams);
}
