import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  Input,
  Spinner,
  StatusChip,
} from "@/components/ui";
import type { Status } from "@/components/ui";
import { formatInrFromPaise } from "@/lib/format/inr";

const SWATCHES: { name: string; token: string; text?: string }[] = [
  { name: "Background", token: "bg-background" },
  { name: "Surface", token: "bg-surface" },
  { name: "Subtle", token: "bg-subtle" },
  { name: "Border", token: "bg-border" },
  { name: "Primary", token: "bg-primary", text: "text-on-primary" },
  { name: "Primary hover", token: "bg-primary-hover", text: "text-on-primary" },
  { name: "Primary pressed", token: "bg-primary-pressed", text: "text-on-primary" },
  { name: "Primary tint", token: "bg-primary-tint", text: "text-primary" },
  { name: "Blush", token: "bg-blush", text: "text-on-blush" },
  { name: "Cocoa", token: "bg-cocoa", text: "text-surface" },
];

const STATUSES: Status[] = ["done", "inProgress", "pending", "declined", "archived", "error"];

const INR_EXAMPLES = [0, 50, 123450, 124500000, 174250000];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Every component and state, rendered under one forced colour scheme. */
export function Showcase({ theme }: { theme: "light" | "dark" }) {
  return (
    <div
      data-theme={theme}
      className="flex flex-col gap-10 rounded-3xl border border-border bg-background p-5 text-fg sm:p-8"
    >
      <p className="text-sm font-semibold tracking-wide text-fg-secondary uppercase">
        {theme} theme
      </p>

      <Section title="Colours">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SWATCHES.map((swatch) => (
            <div
              key={swatch.name}
              className={`flex h-20 items-end rounded-xl border border-border p-2 text-xs font-medium ${swatch.token} ${swatch.text ?? "text-fg"}`}
            >
              {swatch.name}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <div className="flex flex-col gap-2">
          <p className="font-heading text-4xl font-semibold">Akshay ❤️ Princi</p>
          <h1 className="text-3xl font-semibold">Heading 1 (Fraunces)</h1>
          <h2 className="text-2xl font-semibold">Heading 2</h2>
          <h3 className="text-xl font-semibold">Heading 3</h3>
          <p>Body text (Inter, 16px). 42 days to go until 14 February 2027.</p>
          <p className="text-fg-secondary">Secondary text for hints and descriptions.</p>
          <p className="text-xl text-fg-muted">Muted text: large sizes and disabled states only.</p>
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button size="sm">Small</Button>
          <Button loading>Saving…</Button>
          <Button disabled>Disabled</Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
        </div>
        <Button fullWidth>Full width</Button>
      </Section>

      <Section title="Inputs">
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Guest name" placeholder="Rajesh Sharma" required />
          <Input
            label="Email"
            type="email"
            hint="We'll send the invitation here."
            placeholder="name@example.com"
          />
          <Input label="Phone" defaultValue="98765" error="Enter a valid phone number." />
          <Input label="Wedding slug" defaultValue="akshay-princi-14022027" disabled />
        </div>
      </Section>

      <Section title="Badges and status chips">
        <div className="flex flex-wrap gap-2">
          <Badge>Neutral</Badge>
          <Badge tone="primary">Admin</Badge>
          <Badge tone="blush">Mehendi</Badge>
          <Badge tone="cocoa">Vendor</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((status) => (
            <StatusChip key={status} status={status} />
          ))}
          <StatusChip status="done" label="Attending" />
          <StatusChip status="declined" label="Not attending" />
        </div>
      </Section>

      <Section title="Banners">
        <Banner title="Invitations are queued">
          Emails will be sent over the next few minutes.
        </Banner>
        <Banner tone="success" title="RSVP saved">
          Thank you! You can change your response any time.
        </Banner>
        <Banner
          tone="error"
          title="Couldn't save"
          action={
            <Button size="sm" variant="secondary">
              Retry
            </Button>
          }
        >
          Please check your connection and try again.
        </Banner>
        <Banner>A banner with only a message.</Banner>
      </Section>

      <Section title="Cards">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card
            title="Expenses"
            description="Recorded so far"
            actions={<Badge tone="primary">INR</Badge>}
          >
            <p className="font-heading text-3xl font-semibold">{formatInrFromPaise(124500000)}</p>
          </Card>
          <Card>
            <p>A card with content only.</p>
          </Card>
        </div>
      </Section>

      <Section title="Spinner">
        <div className="flex items-center gap-4 text-primary">
          <Spinner size="sm" />
          <Spinner />
          <Spinner size="lg" />
        </div>
      </Section>

      <Section title="Empty state">
        <EmptyState
          icon="✦"
          title="No guests yet"
          description="Add your first guest to start sending invitations."
          action={<Button>Add guest</Button>}
        />
      </Section>

      <Section title="INR formatting (from paise)">
        <ul className="flex flex-col gap-1 font-mono text-sm">
          {INR_EXAMPLES.map((paise) => (
            <li key={paise}>
              {paise} → <strong>{formatInrFromPaise(paise)}</strong>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
