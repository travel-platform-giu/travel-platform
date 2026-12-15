"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, Check, Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import { refreshUnreadCount } from "@/components/notifications/unread-count";
import { PayPanel } from "@/components/payments/pay-panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, errorMessage, unwrap } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { FIELD_TILE_COMPACT } from "@/lib/field-styles";
import { useSecondsLeft } from "@/lib/payments/countdown";
import {
  dayShift,
  duration,
  localDate,
  localTime,
  money,
} from "@/lib/flights/format";
import { cn } from "@/lib/utils";

type Booking = Schema<"FlightBookingViewDto">;
type Segment = Booking["segments"][number];
type FlightOption = Schema<"FlightOptionDto">;
type Change = Schema<"FlightChangeViewDto">;

type Leg = {
  date: string;
  results: FlightOption[] | null;
  more: boolean;
  page: number;
  loading: boolean;
  error: string | null;
  chosen: FlightOption | null;
};

/** The exact new total from the booking summary (FLT-21) before changing. */
type Review =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; newTotal: number; difference: number };

/**
 * FLT-27 (bonus): move a Confirmed flight booking to another flight or date
 * on the same route, in the same cabin, with the same passengers. Each leg
 * is searched on its own date; the summary prices the choice exactly as the
 * backend will, then a lower or equal fare is changed at once (the
 * difference refunded) and a higher one is paid with the PayPanel. A
 * change still waiting for its payment is loaded back after a reload.
 */
export function ChangeFlightPanel({ booking }: { booking: Booking }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Change | null | undefined>(undefined);
  const [legs, setLegs] = useState<Leg[]>(() =>
    booking.segments.map((s) => ({
      date: s.departure.local.slice(0, 10),
      results: null,
      more: false,
      page: 1,
      loading: false,
      error: null,
      chosen: null,
    })),
  );
  // The summary of one choice of flights (chosenKey); another choice shows
  // "loading" until its own summary arrives.
  const [priced, setPriced] = useState<{ key: string; review: Review } | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The payment's 10 minutes ran out: the backend released the new seats.
  const pendingLeft = useSecondsLeft(pending?.expiresAt);
  const lapsed = !!pending && pendingLeft === null;

  const counts = {
    adults: booking.passengers.filter((p) => p.type === "adult").length,
    children: booking.passengers.filter((p) => p.type === "child").length,
    infants: booking.passengers.filter((p) => p.type === "infant").length,
  };
  const cabin = booking.segments[0].cabin;
  const roundTrip = booking.segments.length === 2;
  const chosenIds = legs.map((l) => l.chosen?._id ?? null);
  const anyChosen = chosenIds.some(Boolean);

  // A change made before a reload that still waits for its payment.
  useEffect(() => {
    let cancelled = false;
    unwrap(
      api.GET("/api/flight-bookings/{id}/change-flight", {
        params: { path: { id: booking._id } },
      }),
    )
      .then((r) => !cancelled && setPending(r.pending))
      .catch(() => !cancelled && setPending(null));
    return () => {
      cancelled = true;
    };
  }, [booking._id]);

  // Price the chosen flights exactly as the change will (FLT-21): the
  // changed legs at today's fares, the kept ones at what was paid.
  const chosenKey = chosenIds.join();
  const review: Review | null = !anyChosen
    ? null
    : priced?.key === chosenKey
      ? priced.review
      : { state: "loading" };
  useEffect(() => {
    if (!anyChosen) return;
    let cancelled = false;
    unwrap(
      api.POST("/api/flight-bookings", {
        body: {
          outboundFlightId: chosenIds[0] ?? booking.segments[0].flightId,
          returnFlightId: roundTrip
            ? (chosenIds[1] ?? booking.segments[1].flightId)
            : undefined,
          cabin,
          passengers: booking.passengers.map((p) => ({
            type: p.type,
            fullName: p.fullName,
            dateOfBirth: p.dateOfBirth,
            passportNumber: p.passportNumber,
            extraBags: (p.extraBags ?? []).map((b) => ({
              weightKg: b.weightKg,
            })),
          })),
        },
      }),
    )
      .then((quote) => {
        if (cancelled) return;
        const newTotal = booking.segments.reduce(
          (sum, s, i) =>
            sum +
            (chosenIds[i] ? quote.price.segments[i].subtotal : s.subtotal),
          0,
        );
        setPriced({
          key: chosenKey,
          review: {
            state: "ready",
            newTotal,
            difference: newTotal - booking.totalAmount,
          },
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setPriced({
            key: chosenKey,
            review: { state: "error", message: errorMessage(err) },
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // chosenKey stands for chosenIds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey]);

  function updateLeg(i: number, patch: Partial<Leg>) {
    setLegs((all) => all.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }

  async function search(i: number, page = 1) {
    const seg = booking.segments[i];
    const leg = legs[i];
    updateLeg(i, {
      loading: true,
      error: null,
      ...(page === 1 ? { results: null, chosen: null } : {}),
    });
    try {
      const found = await unwrap(
        api.GET("/api/flights/search", {
          params: {
            query: {
              from: seg.from,
              to: seg.to,
              date: leg.date,
              cabin,
              page,
              ...counts,
            },
          },
        }),
      );
      setLegs((all) =>
        all.map((l, j) =>
          j === i
            ? {
                ...l,
                loading: false,
                page,
                more: found.meta.page < found.meta.totalPages,
                results:
                  page === 1
                    ? found.data
                    : [...(l.results ?? []), ...found.data],
              }
            : l,
        ),
      );
    } catch (err) {
      updateLeg(i, { loading: false, error: errorMessage(err) });
    }
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const done = await unwrap(
        api.PATCH("/api/flight-bookings/{id}/change-flight", {
          params: { path: { id: booking._id } },
          body: {
            outboundFlightId: chosenIds[0] ?? booking.segments[0].flightId,
            returnFlightId: roundTrip
              ? (chosenIds[1] ?? booking.segments[1].flightId)
              : undefined,
          },
        }),
      );
      if (done.status === "PendingPayment") {
        setPending(done);
        setOpen(false);
        return;
      }
      toast.success(
        done.refund
          ? `Changed. ${money(done.refund.amount)} is on its way back to your card.`
          : done.difference < 0
            ? "Changed. We are sending the refund; you will get a message about it."
            : "Changed. Same price, nothing to pay.",
      );
      void refreshUnreadCount();
      router.refresh();
    } catch (err) {
      // 409: full flight, a change already waiting, or the booking changed.
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (pending === undefined) return null;

  if (pending && !lapsed) {
    const flights = pending.changedSegments
      .map((i) => pending.segments[i])
      .filter(Boolean);
    const newIds = flights.map((s) => s.flightId);
    return (
      <div id="change" className="grid scroll-mt-40 gap-3">
        <p className="text-sm text-muted-foreground">
          Your change to{" "}
          <span className="font-semibold text-foreground">
            {flights.map((s) => s.flightNumber).join(" and ")}
          </span>{" "}
          is waiting for the fare difference.
        </p>
        <PayPanel
          type="flight-change"
          bookingId={pending.changeId}
          total={pending.amountDue ?? pending.difference}
          expiresAt={pending.expiresAt ?? new Date().toISOString()}
          policies={null}
          statusPath={`/api/flight-bookings/${booking._id}`}
          isSettled={(body) => {
            const b = body as Booking | null;
            return !!b?.segments?.some((s) => newIds.includes(s.flightId));
          }}
          again={{ href: "#change", label: "Choose another flight" }}
          onReleased={() => setPending(null)}
        />
      </div>
    );
  }

  return (
    <Card id="change" className="scroll-mt-40">
      <CardHeader>
        <CardTitle>Change flight</CardTitle>
        <CardDescription>
          Another date or flight on the same route, in {cabin}, for the same
          passengers. A lower fare is refunded to your card; a higher one is
          paid here.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {lapsed && !open && (
          <Alert>
            <AlertDescription>
              The 10 minutes to pay the difference ran out, so the new seats
              were released. Your booking keeps its flights.
            </AlertDescription>
          </Alert>
        )}
        {!open ? (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => {
              setOpen(true);
              setPending(null);
            }}
          >
            <CalendarDays /> Find another flight
          </Button>
        ) : (
          <>
            {booking.segments.map((seg, i) => (
              <LegSearch
                key={seg.flightId}
                label={roundTrip ? (i === 0 ? "Out" : "Back") : null}
                segment={seg}
                leg={legs[i]}
                onDate={(date) => updateLeg(i, { date })}
                onSearch={(page) => search(i, page)}
                onChoose={(f) =>
                  updateLeg(i, {
                    chosen: legs[i].chosen?._id === f?._id ? null : f,
                  })
                }
              />
            ))}

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {anyChosen && (
              <ReviewBox
                review={review}
                paid={booking.totalAmount}
                submitting={submitting}
                onSubmit={submit}
              />
            )}

            <Button
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => {
                setOpen(false);
                setError(null);
                setLegs((all) =>
                  all.map((l) => ({ ...l, chosen: null, results: null })),
                );
              }}
            >
              Keep my flights
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LegSearch({
  label,
  segment: seg,
  leg,
  onDate,
  onSearch,
  onChoose,
}: {
  label: string | null;
  segment: Segment;
  leg: Leg;
  onDate: (date: string) => void;
  onSearch: (page?: number) => void;
  onChoose: (flight: FlightOption | null) => void;
}) {
  const fieldId = `change-date-${seg.flightId}`;
  return (
    <section
      aria-label={`${label ? `${label}: ` : ""}${seg.from} to ${seg.to}`}
      className="grid gap-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-heading text-lg font-bold">
          {label ? `${label} · ` : ""}
          {seg.from} → {seg.to}
        </h3>
        <p className="text-sm text-muted-foreground">
          Now {seg.flightNumber}, {localDate(seg.departure.local)} at{" "}
          <span className="font-mono tabular-nums">
            {localTime(seg.departure.local)}
          </span>
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch();
        }}
      >
        <label htmlFor={fieldId} className="grid gap-1.5 text-sm font-medium">
          Date
          <Input
            id={fieldId}
            type="date"
            required
            value={leg.date}
            onChange={(e) => onDate(e.target.value)}
            className={cn(FIELD_TILE_COMPACT, "w-44")}
          />
        </label>
        <Button type="submit" variant="secondary" disabled={leg.loading}>
          {leg.loading && !leg.results ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Search />
          )}
          Search
        </Button>
      </form>

      {leg.error && (
        <Alert variant="destructive">
          <AlertDescription>{leg.error}</AlertDescription>
        </Alert>
      )}

      {leg.results &&
        (leg.results.length === 0 ? (
          <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
            No {seg.cabin} seats for your party on {localDate(leg.date)}. Try
            another day.
          </p>
        ) : (
          <ul className="grid gap-2">
            {leg.results.map((f) => (
              <li key={f._id}>
                <FlightChoice
                  flight={f}
                  segment={seg}
                  chosen={leg.chosen?._id === f._id}
                  onChoose={() => onChoose(f)}
                />
              </li>
            ))}
          </ul>
        ))}
      {leg.more && (
        <Button
          variant="ghost"
          size="sm"
          className="justify-self-start"
          disabled={leg.loading}
          onClick={() => onSearch(leg.page + 1)}
        >
          {leg.loading && <Loader2 className="animate-spin" />}
          More flights
        </Button>
      )}
    </section>
  );
}

function FlightChoice({
  flight: f,
  segment: seg,
  chosen,
  onChoose,
}: {
  flight: FlightOption;
  segment: Segment;
  chosen: boolean;
  onChoose: () => void;
}) {
  const current = f._id === seg.flightId;
  const cabin = f.cabins.find((c) => c.category === seg.cabin);
  const shift = dayShift(f.departure.local, f.arrival.local);
  // The fare only: the summary below adds the bags and gives the exact sum.
  const diff = cabin ? cabin.totalFare - seg.fares : null;
  const disabled = current || !cabin || !f.bookable;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={chosen}
      onClick={onChoose}
      className={cn(
        "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-xl border-2 bg-card p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:grid-cols-[auto_minmax(0,1fr)_auto]",
        chosen
          ? "border-primary bg-primary/5"
          : "border-transparent bg-muted hover:border-border",
        disabled && "cursor-default opacity-70 hover:border-transparent",
      )}
    >
      <span className="font-mono text-lg font-bold whitespace-nowrap tabular-nums max-sm:col-span-2">
        {localTime(f.departure.local)}–{localTime(f.arrival.local)}
        {shift && (
          <sup className="ml-0.5 text-xs font-bold text-primary">{shift}</sup>
        )}
      </span>
      <span className="min-w-0 text-sm">
        <span className="block truncate font-semibold">
          {f.flightNumber} · {f.airline.name}
        </span>
        <span className="text-muted-foreground">
          {duration(f.durationMinutes)}
          {cabin &&
            ` · ${cabin.availableSeats} seat${cabin.availableSeats === 1 ? "" : "s"} left`}
        </span>
      </span>
      <span className="flex items-center gap-2 justify-self-end text-right text-sm">
        {current ? (
          <span className="text-muted-foreground">Your flight</span>
        ) : !cabin || !f.bookable ? (
          <span className="text-muted-foreground">Not available</span>
        ) : (
          <span className="grid">
            <span className="font-semibold tabular-nums">
              {diff === 0
                ? "Same fare"
                : `${diff! > 0 ? "+" : "−"}${money(Math.abs(diff!))}`}
            </span>
            <span className="text-xs text-muted-foreground">
              fare {money(cabin.totalFare)}
            </span>
          </span>
        )}
        <span
          aria-hidden
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors",
            chosen
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border",
            disabled && "invisible",
          )}
        >
          {chosen && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      </span>
    </button>
  );
}

function ReviewBox({
  review,
  paid,
  submitting,
  onSubmit,
}: {
  review: Review | null;
  paid: number;
  submitting: boolean;
  onSubmit: () => void;
}) {
  if (!review || review.state === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Pricing your new flights…
      </p>
    );
  }
  if (review.state === "error") {
    return (
      <Alert variant="destructive">
        <AlertDescription>{review.message}</AlertDescription>
      </Alert>
    );
  }
  const { newTotal, difference } = review;
  return (
    <div className="grid gap-4 rounded-2xl bg-secondary p-5 text-secondary-foreground">
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
        <dt>You paid</dt>
        <dd className="text-right tabular-nums">{money(paid)}</dd>
        <dt>New total</dt>
        <dd className="text-right tabular-nums">{money(newTotal)}</dd>
      </dl>
      <p className="flex items-baseline justify-between gap-4 border-t border-dashed border-current/25 pt-3">
        <span className="font-semibold">
          {difference > 0
            ? "You pay"
            : difference < 0
              ? "You get back"
              : "Price"}
        </span>
        <span className="font-heading text-2xl font-bold tabular-nums">
          {difference === 0 ? "No change" : money(Math.abs(difference))}
        </span>
      </p>
      <Button
        size="lg"
        variant={difference > 0 ? "accent" : "default"}
        disabled={submitting}
        onClick={onSubmit}
      >
        {submitting && <Loader2 className="animate-spin" />}
        {difference > 0 ? "Hold the seats and pay" : "Change my flight"}
      </Button>
      <p className="text-xs opacity-80">
        {difference > 0
          ? "The new seats are held for 10 minutes. Your booking keeps its current flights until you pay."
          : difference < 0
            ? "The change is made now and the difference goes back to the card you paid with. Seats you chose on the old flight are freed."
            : "The change is made now. Seats you chose on the old flight are freed."}
      </p>
    </div>
  );
}
