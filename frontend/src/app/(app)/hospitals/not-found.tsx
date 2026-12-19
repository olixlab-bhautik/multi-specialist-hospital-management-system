import Link from "next/link";
import { EmptyState } from "@/components/table-states";

export default function NotFound() {
  return (
    <EmptyState
      title="Record unavailable"
      description="This record could not be found in your hospitals."
      action={
        <Link className="text-primary hover:underline" href="/hospitals">
          View hospitals
        </Link>
      }
    />
  );
}
