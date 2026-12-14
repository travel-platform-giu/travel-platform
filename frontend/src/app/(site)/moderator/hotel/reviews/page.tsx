import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquareText } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Pagination } from "@/components/common/pagination";
import { GuestRating } from "@/components/hotels/hotel-bits";
import { ReviewCard } from "@/components/hotels/review-card";
import { ReviewReplyForm } from "@/components/moderator/review-reply-form";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { ApiError } from "@/lib/api/errors";
import { serverApi } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

// Rendering: Dynamic SSR (session).
export const metadata: Metadata = { title: "Reviews" };

/**
 * HTL-26 (bonus): my hotel's guest reviews, newest first, 10 a page, each
 * with its reply or a box to write one. The same reviews and replies the
 * guests see on the hotel page (HTL-24).
 */
export default async function HotelReviewsPage({
  searchParams,
}: PageProps<"/moderator/hotel/reviews">) {
  const user = await requireUser(["hotel_moderator"]);
  const hotelId = user.assignedProviderId;
  const raw = (await searchParams).page;
  const asked = Number(Array.isArray(raw) ? raw[0] : raw);
  const page = Number.isInteger(asked) && asked > 1 ? asked : 1;

  if (!hotelId) {
    return (
      <EmptyState
        livery
        title="No hotel is linked to your account"
        description="Ask an admin to link your moderator account to its hotel."
      />
    );
  }

  const api = await serverApi();
  const [{ data: hotel }, { data, error, response }] = await Promise.all([
    api.GET("/api/hotels/{id}", { params: { path: { id: hotelId } } }),
    api.GET("/api/hotels/{id}/reviews", {
      params: { path: { id: hotelId }, query: { page, limit: 10 } },
    }),
  ]);
  const apiError = response.ok ? null : new ApiError(response.status, error);
  const hotelName = hotel?.name ?? "your hotel";
  const reviews = data?.data ?? [];
  const waiting = reviews.filter((r) => !r.reply).length;
  const href = (p: number) =>
    `/moderator/hotel/reviews${p > 1 ? `?page=${p}` : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reviews"
        description={
          data && data.ratingCount > 0 ? (
            <GuestRating
              average={data.ratingAverage}
              count={data.ratingCount}
            />
          ) : undefined
        }
      />

      {apiError ? (
        <Alert variant="destructive">
          <AlertTitle>{apiError.message}</AlertTitle>
        </Alert>
      ) : reviews.length ? (
        <>
          {waiting > 0 && (
            <p className="font-semibold text-muted-foreground">
              {waiting} on this page waiting for a reply
            </p>
          )}
          <ul className="grid gap-4 md:grid-cols-2 md:items-start">
            {reviews.map((review) => (
              <li key={review._id}>
                <ReviewCard review={review} hotelName={hotelName}>
                  <ReviewReplyForm
                    reviewId={review._id}
                    hotelName={hotelName}
                  />
                </ReviewCard>
              </li>
            ))}
          </ul>
          {data && (
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              href={href}
              label="Review pages"
            />
          )}
        </>
      ) : (
        <EmptyState
          icon={MessageSquareText}
          title={page > 1 ? "No more reviews" : "No reviews yet"}
          description={
            page > 1 ? (
              <Link href={href(1)} className="underline underline-offset-4">
                Back to the newest reviews
              </Link>
            ) : (
              "Guests can review your hotel after their stay. Their reviews show here, ready for your reply."
            )
          }
        />
      )}
    </div>
  );
}
