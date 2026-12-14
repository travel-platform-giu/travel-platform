"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookmarkX, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { HotelPhoto, StarClass } from "@/components/hotels/hotel-bits";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Schema } from "@/lib/api/types";
import { destinationByCity } from "@/lib/destinations";
import { tripCode, tripDate } from "@/lib/itineraries/public";
import { cn } from "@/lib/utils";

type Favourite = Schema<"FavouriteDto">;

/**
 * The ticket's left stub. A hotel with a photo shows it; otherwise the
 * place is a code on teal over the livery (DESIGN.md): the city's airport
 * code for a hotel, the country codes for a trip. Something no longer
 * available gets a plain muted stub.
 */
function Stub({ favourite: f }: { favourite: Favourite }) {
  if (!f.available) {
    return (
      <div aria-hidden className="grid min-h-24 place-items-center bg-muted">
        <BookmarkX className="size-6 text-muted-foreground" />
      </div>
    );
  }
  if (f.hotel?.image) {
    return (
      <div aria-hidden className="min-h-24">
        <HotelPhoto cityId={f.hotel.cityId} src={f.hotel.image} />
      </div>
    );
  }
  const code = f.hotel
    ? (destinationByCity(f.hotel.cityId)?.code ??
      f.hotel.cityId.slice(0, 3).toUpperCase())
    : tripCode(f.itinerary?.countries ?? []);
  return (
    <div
      aria-hidden
      className="relative grid min-h-24 place-items-center bg-chrome px-2 pb-2 text-center text-chrome-foreground"
    >
      <span
        className={cn(
          "font-heading leading-none font-bold",
          code.length > 4 ? "text-base" : "text-[1.75rem]",
        )}
      >
        {code}
      </span>
      <span className="absolute inset-x-0 bottom-0 h-1.5 livery-band" />
    </div>
  );
}

/**
 * BON-02 (bonus): my saved hotels and shared trips, newest first, as
 * small tickets: a stub on the left (see Stub), what it is in the middle,
 * Remove on the right. One that is no longer available (hotel taken off,
 * trip made private) stays listed so I can remove it. `places` maps a city id to "City, Country".
 */
export function SavedList({
  items,
  places,
}: {
  items: Favourite[];
  places: Record<string, string>;
}) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [removing, setRemoving] = useState<string | null>(null);

  async function remove(f: Favourite) {
    setRemoving(f._id);
    try {
      const { error, response } = await api.DELETE("/api/favourites/{id}", {
        params: { path: { id: f._id } },
      });
      if (!response.ok && response.status !== 404) {
        throw new ApiError(response.status, error);
      }
      setList((now) => now.filter((x) => x._id !== f._id));
      toast.success("Removed from Saved");
      // The next page's first item moves up into this one.
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoving(null);
    }
  }

  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {list.map((f) => {
        const href =
          f.type === "hotel"
            ? `/hotels/${f.targetId}`
            : `/itineraries/${f.targetId}`;
        const name = f.hotel?.name ?? f.itinerary?.title;
        return (
          <li
            key={f._id}
            className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-stretch overflow-hidden rounded-[20px] border bg-card text-card-foreground sm:grid-cols-[112px_minmax(0,1fr)_auto]"
          >
            <Stub favourite={f} />

            <div className="grid min-w-0 content-center gap-1 px-4 py-4">
              {f.available && name ? (
                <>
                  <Link
                    href={href}
                    className="truncate font-bold underline-offset-4 hover:underline"
                  >
                    {name}
                  </Link>
                  {f.hotel && (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      <StarClass stars={f.hotel.starClass} />
                      <span>{places[f.hotel.cityId] ?? f.hotel.cityId}</span>
                      {f.hotel.ratingAverage > 0 && (
                        <span className="font-mono text-xs tabular-nums">
                          {f.hotel.ratingAverage.toFixed(1)} / 5
                        </span>
                      )}
                    </p>
                  )}
                  {f.itinerary && (
                    <p className="text-sm text-muted-foreground">
                      <span className="font-mono tabular-nums">
                        {f.itinerary.days} day
                        {f.itinerary.days === 1 ? "" : "s"}
                      </span>{" "}
                      · from {tripDate(String(f.itinerary.startDate))}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No longer available.{" "}
                  {f.type === "hotel"
                    ? "The hotel was taken off Wayfare."
                    : "Its author made the trip private."}
                </p>
              )}
            </div>

            <div className="flex items-center pr-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => remove(f)}
                disabled={removing === f._id}
                aria-label={`Remove ${name ?? "this item"} from Saved`}
              >
                {removing === f._id ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <X />
                )}
                <span className="hidden sm:inline">Remove</span>
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
