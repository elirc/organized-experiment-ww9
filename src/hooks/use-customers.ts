"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/http/client";

export type CustomerDto = {
  id: string;
  fullName: string;
  email: string;
  timezone: string | null;
};

export function useCustomers() {
  return useQuery({
    queryKey: ["customers"],
    queryFn: () => apiFetch<CustomerDto[]>("/api/customers"),
  });
}
