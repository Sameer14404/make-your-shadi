"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { loginHref } from "@/components/auth/auth-routes";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import type { EventType, EventView } from "@/modules/events/schemas";

import { type EventFormValues, emptyEventForm, formFromEvent } from "./event-form";
import type { PanelOutcome } from "./event-panel";

export type Notice = { tone: "success" | "info"; text: string } | null;

type PanelState =
  | { mode: "add"; initial: EventFormValues }
  | { mode: "edit"; initial: EventFormValues; event: EventView }
  | null;

/** Add / edit / archive shared by the Events list and an event's page. */
export function useEventActions({
  timeZone,
  onSaved,
  onArchived,
  onGone,
}: {
  timeZone: string;
  onSaved: (event: EventView, created: boolean) => void;
  onArchived: (event: EventView) => void;
  /** The event no longer exists for this wedding. Without it, the page is refreshed. */
  onGone?: (eventId: string) => void;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<PanelState>(null);
  const [archiving, setArchiving] = useState<EventView | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [retryArchive, setRetryArchive] = useState<EventView | null>(null);

  function openAdd(type: EventType | null = null, date = "") {
    setNotice(null);
    setPanel({ mode: "add", initial: emptyEventForm(type, date) });
  }

  function openEdit(event: EventView) {
    setNotice(null);
    setPanel({ mode: "edit", event, initial: formFromEvent(event, timeZone) });
  }

  function gone(eventId: string | undefined) {
    setNotice({ tone: "info", text: "That event no longer exists." });
    // The list keeps its own state, so a refresh alone would leave the card showing.
    if (onGone && eventId) onGone(eventId);
    else router.refresh();
  }

  function panelDone(outcome: PanelOutcome) {
    const editing = panel?.mode === "edit" ? panel.event.id : undefined;
    setPanel(null);
    if (outcome.kind === "signed-out") return router.replace(loginHref("expired"));
    if (outcome.kind === "gone") return gone(editing);
    onSaved(outcome.event, outcome.created);
    setNotice({
      tone: "success",
      text: outcome.created ? `${outcome.event.name} added` : `${outcome.event.name} saved`,
    });
  }

  async function archive(event: EventView) {
    setArchiving(null);
    setFailure(null);
    setRetryArchive(null);
    setBusy(true);
    const outcome = await submitAuth<EventView>(`/api/events/${event.id}`, {}, fetch, "DELETE");
    setBusy(false);
    if (outcome.ok) {
      onArchived(outcome.data);
      setNotice({ tone: "success", text: `${event.name} was archived` });
      return;
    }
    if (outcome.kind === "invalid-credentials") return router.replace(loginHref("expired"));
    if (outcome.kind === "not-found") return gone(event.id);
    setRetryArchive(event);
    setFailure(
      outcome.kind === "fields" || outcome.kind === "conflict" ? { kind: "server" } : outcome,
    );
  }

  return {
    panel,
    closePanel: () => setPanel(null),
    panelDone,
    openAdd,
    openEdit,
    archiving,
    askArchive: (event: EventView) => setArchiving(event),
    cancelArchive: () => setArchiving(null),
    archive,
    busy,
    notice,
    setNotice,
    failure,
    dismissFailure: () => setFailure(null),
    retry: retryArchive ? () => void archive(retryArchive) : undefined,
  };
}
