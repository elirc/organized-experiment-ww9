"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/http/client";

export type BookingDto = {
  id: string;
  status: string;
  startsAtUtc: string;
  endsAtUtc: string;
  timezone: string;
  localStart: string;
  localEnd: string;
  notes: string | null;
  resource: {
    id: string;
    name: string;
  };
  customer: {
    id: string;
    fullName: string;
  };
};

const BOOKING_KEY = ["bookings"] as const;

export function useBookings(resourceId?: string) {
  const search = new URLSearchParams();

  if (resourceId) {
    search.set("resourceId", resourceId);
  }

  return useQuery({
    queryKey: [...BOOKING_KEY, resourceId ?? "all"],
    queryFn: () => apiFetch<BookingDto[]>(`/api/bookings${search.toString() ? `?${search.toString()}` : ""}`),
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      resourceId: string;
      customerId: string;
      startsAtLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    }) =>
      apiFetch<BookingDto>("/api/bookings", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: BOOKING_KEY });
      await queryClient.invalidateQueries({ queryKey: ["availability"] });
      await queryClient.invalidateQueries({ queryKey: ["waitlist"] });
    },
  });
}

export function useRescheduleBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      bookingId: string;
      startsAtLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    }) =>
      apiFetch<BookingDto>(`/api/bookings/${input.bookingId}/reschedule`, {
        method: "PATCH",
        body: JSON.stringify({
          startsAtLocal: input.startsAtLocal,
          timezone: input.timezone,
          durationMinutes: input.durationMinutes,
          notes: input.notes,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: BOOKING_KEY });
      await queryClient.invalidateQueries({ queryKey: ["availability"] });
    },
  });
}

export function useCancelBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { bookingId: string; cancellationReason: string }) =>
      apiFetch<{ canceledBooking: BookingDto; promotedBooking: BookingDto | null }>(
        `/api/bookings/${input.bookingId}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ cancellationReason: input.cancellationReason }),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: BOOKING_KEY });
      await queryClient.invalidateQueries({ queryKey: ["availability"] });
      await queryClient.invalidateQueries({ queryKey: ["waitlist"] });
    },
  });
}
