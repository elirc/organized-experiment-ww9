"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/http/client";

export type WaitlistEntryDto = {
  id: string;
  status: string;
  desiredDate: string;
  desiredStartTimeLocal: string;
  desiredEndTimeLocal: string;
  durationMinutes: number;
  notes: string | null;
  customer: {
    fullName: string;
  };
  resource: {
    name: string;
  };
};

const WAITLIST_KEY = ["waitlist"] as const;

export function useWaitlist() {
  return useQuery({
    queryKey: WAITLIST_KEY,
    queryFn: () => apiFetch<WaitlistEntryDto[]>("/api/waitlist"),
  });
}

export function useCreateWaitlistEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      resourceId: string;
      customerId: string;
      desiredDate: string;
      desiredStartTimeLocal: string;
      desiredEndTimeLocal: string;
      timezone: string;
      durationMinutes: number;
      notes?: string;
    }) =>
      apiFetch<WaitlistEntryDto>("/api/waitlist", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: WAITLIST_KEY });
    },
  });
}
