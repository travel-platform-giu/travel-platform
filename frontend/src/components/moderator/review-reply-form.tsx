"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Loader2, Reply } from "lucide-react";
import { toast } from "sonner";

import {
  ReviewReply,
  type ReviewReplyView,
} from "@/components/hotels/review-card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";

// The backend's limit (ReviewReplyDto, MAX_REPLY_TEXT).
const MAX_REPLY = 1000;

/**
 * HTL-26 (bonus): the hotel moderator answers one guest review, once. The
 * reply replaces the box at once and the list reloads behind it, so the
 * guest-facing page shows the same words.
 */
export function ReviewReplyForm({
  reviewId,
  hotelName,
}: {
  reviewId: string;
  hotelName: string;
}) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState<ReviewReplyView | null>(null);
  const trimmed = text.trim();
  const over = trimmed.length > MAX_REPLY;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed || over) return;
    setPending(true);
    setError(null);
    try {
      const {
        data,
        error: body,
        response,
      } = await api.POST("/api/reviews/{id}/reply", {
        params: { path: { id: reviewId } },
        body: { text: trimmed },
      });
      if (!response.ok) throw new ApiError(response.status, body);
      const reply = (data as { reply?: ReviewReplyView } | undefined)?.reply;
      setPosted(
        reply ?? { text: trimmed, createdAt: new Date().toISOString() },
      );
      toast.success("Reply posted. The guest has been told.");
      router.refresh();
    } catch (err) {
      // 409: someone on the team replied first; show theirs.
      if (err instanceof ApiError && err.status === 409) router.refresh();
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (posted) {
    return (
      <ReviewReply
        reply={posted}
        hotelName={hotelName}
        className="animate-in duration-200 ease-out fade-in slide-in-from-bottom-1"
      />
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-2 border-t border-dashed pt-3">
      <Label htmlFor={`${id}-reply`}>Your reply</Label>
      <Textarea
        id={`${id}-reply`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={MAX_REPLY + 200}
        aria-invalid={over || !!error}
        aria-describedby={`${id}-hint`}
        disabled={pending}
        className="min-h-20"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          id={`${id}-hint`}
          className={
            over || error
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {error ??
            (over
              ? `${trimmed.length - MAX_REPLY} characters over the limit`
              : "Shown under the review on your hotel page. One reply per review.")}
        </p>
        <Button type="submit" size="sm" disabled={pending || !trimmed || over}>
          {pending ? <Loader2 className="animate-spin" /> : <Reply />}
          Post reply
        </Button>
      </div>
    </form>
  );
}
