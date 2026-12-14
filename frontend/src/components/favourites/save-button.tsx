"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bookmark, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Schema } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type FavouriteType = "hotel" | "itinerary";
type Favourite = Schema<"FavouriteDto">;

// The list comes 10 a page (newest first); a traveller keeps a handful.
const MAX_PAGES = 20;

/** My favourite for this hotel or trip, or null. */
async function findFavourite(
  type: FavouriteType,
  targetId: string,
): Promise<Favourite | null> {
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error, response } = await api.GET("/api/favourites", {
      params: { query: { page, limit: 10 } },
    });
    if (!response.ok || !data) throw new ApiError(response.status, error);
    const hit = data.data.find(
      (f) => f.type === type && f.targetId === targetId,
    );
    if (hit) return hit;
    if (page >= data.meta.totalPages) return null;
  }
  return null;
}

/**
 * BON-02 (bonus): save this hotel or shared trip to my favourites, or take
 * it off again. Travellers only; a guest is sent to log in and comes back.
 */
export function SaveButton({
  type,
  targetId,
  className,
}: {
  type: FavouriteType;
  targetId: string;
  className?: string;
}) {
  const { user } = useSession();
  const pathname = usePathname();
  const traveller = user?.role === "user";
  // undefined: still checking; null: not saved.
  const [saved, setSaved] = useState<Favourite | null | undefined>(undefined);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!traveller) return;
    let live = true;
    findFavourite(type, targetId)
      .then((f) => live && setSaved(f))
      .catch(() => live && setSaved(null));
    return () => {
      live = false;
    };
  }, [traveller, type, targetId]);

  if (user === null) {
    return (
      <Button variant="outline" asChild className={className}>
        <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
          <Bookmark /> Log in to save
        </Link>
      </Button>
    );
  }
  if (user && !traveller) return null;

  const checking = user === undefined || saved === undefined;
  const what = type === "hotel" ? "hotel" : "trip";

  async function toggle() {
    setPending(true);
    try {
      if (saved) {
        const { error, response } = await api.DELETE("/api/favourites/{id}", {
          params: { path: { id: saved._id } },
        });
        // 404: already removed elsewhere, which is what was asked.
        if (!response.ok && response.status !== 404) {
          throw new ApiError(response.status, error);
        }
        setSaved(null);
        toast.success(`Removed from your saved ${what}s`);
      } else {
        const { data, error, response } = await api.POST("/api/favourites", {
          body: { type, id: targetId },
        });
        if (response.status === 409) {
          // Saved in another tab: pick up that favourite.
          setSaved(await findFavourite(type, targetId));
        } else if (!response.ok || !data) {
          throw new ApiError(response.status, error);
        } else {
          setSaved(data as Favourite);
        }
        toast.success(`Saved. Find it under Saved in your menu.`);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant="outline"
      onClick={toggle}
      disabled={checking || pending}
      aria-pressed={!!saved}
      className={className}
    >
      {pending ? (
        <Loader2 className="animate-spin" />
      ) : (
        <Bookmark
          className={cn(
            "transition-[fill] duration-150 ease-out",
            saved && "fill-current",
          )}
        />
      )}
      {saved ? "Saved" : `Save ${what}`}
    </Button>
  );
}
