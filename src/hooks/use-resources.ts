"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/http/client";

export type ResourceDto = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  slotIntervalMinutes: number;
  bookingLeadMinutes: number;
  availabilityRules: Array<{
    id: string;
    dayOfWeek: number;
    startTimeLocal: string;
    endTimeLocal: string;
  }>;
};

export type AvailabilityDto = {
  resourceId: string;
  resourceName: string;
  timezone: string;
  date: string;
  slots: Array<{
    startsAtUtc: string;
    endsAtUtc: string;
    startsAtLocal: string;
    endsAtLocal: string;
  }>;
};

const RESOURCE_KEY = ["resources"] as const;

export function useResources() {
  return useQuery({
    queryKey: RESOURCE_KEY,
    queryFn: () => apiFetch<ResourceDto[]>("/api/resources"),
  });
}

export function useCreateResource() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      name: string;
      slug: string;
      timezone: string;
      slotIntervalMinutes: number;
      bookingLeadMinutes: number;
      availabilityRules: Array<{
        dayOfWeek: number;
        startTimeLocal: string;
        endTimeLocal: string;
      }>;
    }) =>
      apiFetch<ResourceDto>("/api/resources", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: RESOURCE_KEY });
    },
  });
}

export function useAvailability(resourceId: string | undefined, date: string, durationMinutes: number) {
  return useQuery({
    queryKey: ["availability", resourceId, date, durationMinutes],
    queryFn: () =>
      apiFetch<AvailabilityDto>(
        `/api/resources/${resourceId}/availability?date=${encodeURIComponent(date)}&durationMinutes=${durationMinutes}`,
      ),
    enabled: Boolean(resourceId && date),
  });
}
