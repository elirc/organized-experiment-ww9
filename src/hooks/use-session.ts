"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/http/client";

export type SessionDto = {
  userId: string;
  email: string;
  fullName: string;
  platformRole: string;
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  organizationTimezone: string;
  membershipId: string | null;
  membershipRole: string | null;
};

const SESSION_KEY = ["session"] as const;

export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: () => apiFetch<SessionDto>("/api/auth/session"),
    retry: false,
  });
}

export function useCreateDemoSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { userId: string; organizationSlug: string }) =>
      apiFetch<{ session: SessionDto }>("/api/auth/demo-session", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SESSION_KEY });
    },
  });
}

export function useClearDemoSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<{ signedOut: boolean }>("/api/auth/demo-session", {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: SESSION_KEY });
    },
  });
}
