import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Pagination } from "@/components/common/pagination";
import { SavedList } from "@/components/favourites/saved-list";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import { serverApi } from "@/lib/api/server";
import { loadPlaces } from "@/lib/hotels/places";

// Rendering: Dynamic SSR (session).
export const metadata: Metadata = { title: "Saved" };

/**
 * BON-02 (bonus): the hotels and shared trips I saved, newest first, 10 a
 * page. Saved from the Save button on a hotel or a shared trip.
 */
export default async function SavedPage({
  searchParams,
}: PageProps<"/my/saved">) {
  const raw = (await searchParams).page;
  const asked = Number(Array.isArray(raw) ? raw[0] : raw);
  const page = Number.isInteger(asked) && asked > 1 ? asked : 1;

  const api = await serverApi();
  const [{ data, error, response }, countries] = await Promise.all([
    api.GET("/api/favourites", { params: { query: { page, limit: 10 } } }),
    loadPlaces(),
  ]);
  const apiError = response.ok ? null : new ApiError(response.status, error);
  const places = Object.fromEntries(
    countries.flatMap((c) =>
      c.cities.map((city) => [city.id, `${city.name}, ${c.name}`]),
    ),
  );
  const items = data?.data ?? [];
  const href = (p: number) => `/my/saved${p > 1 ? `?page=${p}` : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Saved" />

      {apiError ? (
        <Alert variant="destructive">
          <AlertTitle>{apiError.message}</AlertTitle>
        </Alert>
      ) : items.length ? (
        <>
          {/* Keyed by the server's list, so a reload after a removal (the
              next page's first item moving up) replaces the local one. */}
          <SavedList
            key={items.map((f) => f._id).join()}
            items={items}
            places={places}
          />
          {data && (
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              href={href}
              label="Saved pages"
            />
          )}
        </>
      ) : (
        <EmptyState
          icon={Bookmark}
          title={page > 1 ? "Nothing more saved" : "Nothing saved yet"}
          description={
            page > 1 ? (
              <Link href={href(1)} className="underline underline-offset-4">
                Back to the first page
              </Link>
            ) : (
              "Press Save on a hotel or a shared trip to keep it here."
            )
          }
          action={
            page > 1 ? undefined : (
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <Link href="/hotels">Find a hotel</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/itineraries">Browse shared trips</Link>
                </Button>
              </div>
            )
          }
        />
      )}
    </div>
  );
}
