import Link from "next/link";

import { AppShell } from "@/components/layout";
import { Card, EmptyState } from "@/components/ui";

export default function ShellPreviewPage() {
  return (
    <AppShell weddingTitle="Akshay ❤️ Princi" weddingSubtitle="14 February 2027 · Dehradun">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <h1 className="text-3xl font-semibold">Dashboard</h1>
        <Card
          title="App shell preview"
          description="Navigation items stay disabled until their step ships."
        >
          <Link href="/dev/ui" className="font-medium text-primary underline underline-offset-4">
            Back to the UI kit
          </Link>
        </Card>
        <EmptyState title="Coming soon" description="The wedding dashboard arrives in step 3." />
      </div>
    </AppShell>
  );
}
