import { Star } from "lucide-react";

import type { Schema } from "@/lib/api/types";
import { postDate } from "@/lib/blog";
import { cn } from "@/lib/utils";

export type HotelReview = Schema<"HotelReviewDto">;
export type ReviewReplyView = Schema<"ReviewReplyViewDto">;

/**
 * HTL-24: one guest review, as the hotel page and the moderator's review
 * list show it. HTL-26 (bonus): the hotel's reply sits under the guest's
 * words, on a tint, signed with the hotel's name. `children` holds the
 * moderator's reply box when there is no reply yet.
 */
export function ReviewCard({
  review,
  hotelName,
  children,
}: {
  review: HotelReview;
  hotelName: string;
  children?: React.ReactNode;
}) {
  return (
    <article className="grid h-full content-start gap-3 rounded-[20px] border bg-card p-5 text-card-foreground">
      <div className="flex items-center justify-between gap-3">
        <span
          className="inline-flex gap-0.5 text-accent"
          role="img"
          aria-label={`Rated ${review.rating} out of 5`}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              aria-hidden
              className={`size-4 ${i < review.rating ? "fill-current" : "text-border"}`}
            />
          ))}
        </span>
        <time
          dateTime={review.createdAt}
          className="font-mono text-xs font-semibold text-muted-foreground uppercase"
        >
          {postDate(review.createdAt)}
        </time>
      </div>
      <p className="text-pretty">
        {review.text || (
          <span className="text-muted-foreground">
            Rated without a written review.
          </span>
        )}
      </p>
      {review.author?.name && (
        <p className="text-sm font-semibold text-muted-foreground">
          {review.author.name}
        </p>
      )}
      {review.reply ? (
        <ReviewReply reply={review.reply} hotelName={hotelName} />
      ) : (
        children
      )}
    </article>
  );
}

/** HTL-26: the hotel's answer, under the review it answers. */
export function ReviewReply({
  reply,
  hotelName,
  className,
}: {
  reply: ReviewReplyView;
  hotelName: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-1.5 rounded-xl bg-secondary px-4 py-3 text-secondary-foreground",
        className,
      )}
    >
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-bold">Reply from {hotelName}</span>
        <time
          dateTime={reply.createdAt}
          className="font-mono text-xs font-semibold text-muted-foreground uppercase"
        >
          {postDate(reply.createdAt)}
        </time>
      </p>
      <p className="text-sm text-pretty whitespace-pre-line">{reply.text}</p>
    </div>
  );
}
