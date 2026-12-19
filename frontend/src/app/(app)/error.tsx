"use client"; // Error boundaries must be Client Components

export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  // The error itself is not shown: it may hold server details the user should not see.
  return (
    <div className="mx-auto max-w-md rounded-lg border border-red-200 bg-red-50 p-6 text-red-800">
      <h2 className="font-semibold">Something went wrong</h2>
      <p className="mt-1 text-sm">The page could not be loaded. Check that the API is running.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 rounded-md bg-red-700 px-3 py-1.5 text-sm text-white hover:bg-red-800"
      >
        Try again
      </button>
    </div>
  );
}
