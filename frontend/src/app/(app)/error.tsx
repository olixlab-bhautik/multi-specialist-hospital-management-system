"use client"; // Error boundaries must be Client Components

import { CircleAlert, RotateCw } from "lucide-react";
import { usePageReloadRetry } from "@/components/reload-page-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  usePageReloadRetry(retry);
  // The error itself is not shown: it may hold server details the user should not see.
  return (
    <div className="mx-auto max-w-lg">
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>
          The page could not be loaded. Check that the API is running, then try again.
        </AlertDescription>
      </Alert>
      <Button variant="outline" className="mt-4" onClick={() => retry()}>
        <RotateCw />
        Try again
      </Button>
    </div>
  );
}
