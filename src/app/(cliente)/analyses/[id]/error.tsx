"use client";

import { RouteError } from "@/components/route-states/RouteError";

export default function AnalysisError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <RouteError error={error} retry={retry} backHref="/dashboard" />;
}
