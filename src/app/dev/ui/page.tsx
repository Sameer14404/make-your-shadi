import Link from "next/link";

import { Showcase } from "./showcase";

export default function DevUiPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">UI kit</h1>
        <p className="text-fg-secondary">
          Development only. Every component and state in both colour schemes.{" "}
          <Link
            href="/dev/ui/shell"
            className="font-medium text-primary underline underline-offset-4"
          >
            Open the app shell preview
          </Link>
        </p>
      </header>
      <div className="grid gap-8 xl:grid-cols-2">
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </div>
    </main>
  );
}
