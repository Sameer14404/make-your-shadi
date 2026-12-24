import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <p className="text-sm font-medium tracking-wide text-cocoa uppercase">Coming soon</p>
      <h1 className="text-4xl font-semibold sm:text-5xl">Make My Marriage</h1>
      <p className="max-w-md text-lg text-fg-secondary">
        Plan your wedding together with your family, from the first event to the last photo.
      </p>
      {process.env.NODE_ENV !== "production" ? (
        <Link
          href="/dev/ui"
          className="inline-flex min-h-tap items-center rounded-xl border border-primary px-6 font-medium text-primary hover:bg-primary-tint"
        >
          View the UI kit
        </Link>
      ) : null}
    </main>
  );
}
