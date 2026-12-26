"use client";

/* Signed Cloudinary URLs are already resized by Cloudinary. */
/* eslint-disable @next/next/no-img-element */

import { useRouter } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import { useId, useRef, useState, type ReactNode } from "react";

import { loginHref } from "@/components/auth/auth-routes";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import {
  UploadError,
  fileProblem,
  photoMimeType,
  postJson,
  sendToStorage,
} from "@/components/photos/photo-client";
import { downloadQr } from "@/components/photos/share-gallery";
import { cn } from "@/lib/cn";
import {
  BLESSING_MAX,
  CAPTION_MAX,
  MAX_WEBSITE_PHOTOS,
  SIGNED_BY_MAX,
  WEBSITE_SECTIONS,
  WEBSITE_SECTION_LABELS,
  WEBSITE_THEMES,
  WEBSITE_THEME_LABELS,
  WELCOME_MAX,
  youtubeVideoId,
  type WebsiteSectionKey,
  type WebsiteSettings,
  type WebsiteTheme,
} from "@/modules/website/schemas";

import { PALETTES } from "./site-theme";

const secondary = cn(secondaryClass, "w-auto! disabled:cursor-not-allowed disabled:opacity-60");
const primary = cn(primaryClass, "w-auto! px-5 disabled:cursor-not-allowed disabled:opacity-60");

export const WEBSITE_API = "/api/wedding/website";
export const PREVIEW_HREF = "/website/preview";

type Draft = {
  theme: WebsiteTheme;
  welcomeMessage: string;
  signedBy: string;
  blessingLine: string;
  sections: Record<WebsiteSectionKey, boolean>;
  photos: { id: string; caption: string }[];
  youtubeUrl: string;
  livestreamEnabled: boolean;
};

function draftOf(settings: WebsiteSettings): Draft {
  return {
    theme: settings.theme,
    welcomeMessage: settings.welcomeMessage ?? "",
    signedBy: settings.signedBy ?? "",
    blessingLine: settings.blessingLine ?? "",
    sections: { ...settings.sections },
    photos: settings.photos.map((photo) => ({ id: photo.id, caption: photo.caption ?? "" })),
    youtubeUrl: settings.livestream.youtubeUrl ?? "",
    livestreamEnabled: settings.livestream.isEnabled,
  };
}

/** Only what changed, in the PATCH shape. */
function changes(saved: Draft, draft: Draft): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (draft.theme !== saved.theme) body.theme = draft.theme;
  for (const field of ["welcomeMessage", "signedBy", "blessingLine"] as const) {
    if (draft[field].trim() !== saved[field].trim()) body[field] = draft[field].trim() || null;
  }
  const sections = Object.fromEntries(
    WEBSITE_SECTIONS.filter((key) => draft.sections[key] !== saved.sections[key]).map((key) => [
      key,
      draft.sections[key],
    ]),
  );
  if (Object.keys(sections).length > 0) body.sections = sections;
  const photosChanged =
    draft.photos.length !== saved.photos.length ||
    draft.photos.some(
      (photo, i) =>
        photo.id !== saved.photos[i]?.id ||
        photo.caption.trim() !== saved.photos[i]?.caption.trim(),
    );
  if (photosChanged) {
    body.photos = draft.photos.map((photo) => ({
      id: photo.id,
      caption: photo.caption.trim() || null,
    }));
  }
  const link = draft.youtubeUrl.trim();
  if (link !== saved.youtubeUrl || draft.livestreamEnabled !== saved.livestreamEnabled) {
    body.livestream = link
      ? { youtubeUrl: link, isEnabled: draft.livestreamEnabled }
      : { youtubeUrl: null };
  }
  return body;
}

type Notice = { tone: "success" | "error"; text: string } | null;

async function send(
  url: string,
  method: "PATCH" | "DELETE",
  body?: unknown,
): Promise<{
  data?: WebsiteSettings;
  signedOut?: boolean;
  error?: { message?: string; details?: Record<string, string> };
}> {
  try {
    const response = await fetch(url, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401) return { signedOut: true };
    return (await response.json().catch(() => ({}))) as {
      data?: WebsiteSettings;
      error?: { message?: string };
    };
  } catch {
    return { error: { message: "You seem to be offline. Please try again." } };
  }
}

async function uploadImage(file: File, kind: "cover" | "photo"): Promise<WebsiteSettings> {
  const mimeType = photoMimeType(file);
  const problem = fileProblem(file);
  if (!mimeType || problem) throw new UploadError(problem ?? "Please choose a photo.");
  const ticket = await postJson<{
    uploadUrl: string;
    fields: Record<string, string>;
    expiresAt: string;
    uploadToken: string;
  }>(`${WEBSITE_API}/upload-url`, {
    kind,
    filename: file.name.slice(0, 255) || "photo",
    mimeType,
    sizeBytes: file.size,
  });
  const receipt = await sendToStorage(ticket, file, () => {});
  return postJson<WebsiteSettings>(`${WEBSITE_API}/images`, {
    uploadToken: ticket.uploadToken,
    upload: {
      public_id: receipt.public_id,
      version: receipt.version,
      signature: receipt.signature,
      format: receipt.format,
      width: receipt.width,
      height: receipt.height,
      bytes: receipt.bytes,
    },
  });
}

/** The Website page (PRD 9.18–9.19, Stitch "Website Settings"). */
export function WebsiteSettingsView({
  initialSettings,
  couple,
}: {
  initialSettings: WebsiteSettings;
  couple: string;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [saved, setSaved] = useState(() => draftOf(initialSettings));
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState<null | "save" | "publish" | "cover" | "photos" | string>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const router = useRouter();
  const coverInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const body = changes(saved, draft);
  const dirty = Object.keys(body).length > 0;
  const linkProblem =
    draft.youtubeUrl.trim() && !youtubeVideoId(draft.youtubeUrl)
      ? "That doesn't look like a YouTube link."
      : null;
  const photoById = new Map(settings.photos.map((photo) => [photo.id, photo]));

  /** New server state: keep edits the member hasn't saved yet. */
  function adopt(next: WebsiteSettings, keepEdits: boolean) {
    const nextSaved = draftOf(next);
    setSettings(next);
    setSaved(nextSaved);
    setDraft((current) => {
      if (!keepEdits) return nextSaved;
      const captions = new Map(current.photos.map((photo) => [photo.id, photo.caption]));
      const kept = current.photos.filter((photo) =>
        nextSaved.photos.some((p) => p.id === photo.id),
      );
      const added = nextSaved.photos.filter((photo) => !captions.has(photo.id));
      return { ...current, photos: [...kept, ...added] };
    });
    setPreviewKey((key) => key + 1);
  }

  async function save(extra: Record<string, unknown> = {}, kind: "save" | "publish" = "save") {
    if (linkProblem) {
      setErrors({ "livestream.youtubeUrl": linkProblem });
      return null;
    }
    setBusy(kind);
    setNotice(null);
    setErrors({});
    const result = await send(WEBSITE_API, "PATCH", { ...body, ...extra });
    if (result.signedOut) {
      router.replace(loginHref("expired"));
      return null;
    }
    setBusy(null);
    if (!result.data) {
      setErrors(result.error?.details ?? {});
      setNotice({
        tone: "error",
        text: result.error?.message ?? "Something went wrong. Please try again.",
      });
      return null;
    }
    adopt(result.data, false);
    return result.data;
  }

  async function onSave() {
    if (await save()) setNotice({ tone: "success", text: "Changes saved." });
  }

  async function publish(isPublished: boolean) {
    setConfirmPublish(false);
    const result = await save({ isPublished }, "publish");
    if (result) {
      setNotice({
        tone: "success",
        text: isPublished
          ? "Your website is live."
          : "Your website is hidden. Only you can see it now.",
      });
    }
  }

  async function onCover(file: File | undefined) {
    if (!file) return;
    setBusy("cover");
    setNotice(null);
    try {
      adopt(await uploadImage(file, "cover"), true);
      setNotice({ tone: "success", text: "Cover photo updated." });
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof UploadError ? error.message : "Upload failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function onPhotos(files: File[]) {
    const room = MAX_WEBSITE_PHOTOS - settings.photos.length;
    if (files.length === 0) return;
    setBusy("photos");
    setNotice(null);
    let added = 0;
    let failed: string | null = null;
    for (const file of files.slice(0, room)) {
      try {
        adopt(await uploadImage(file, "photo"), true);
        added += 1;
      } catch (error) {
        failed = error instanceof UploadError ? error.message : "Upload failed.";
      }
    }
    setBusy(null);
    const skipped = files.length - Math.max(room, 0);
    if (failed) setNotice({ tone: "error", text: failed });
    else if (skipped > 0) {
      setNotice({
        tone: "error",
        text: `Added ${added}. Your website can show up to ${MAX_WEBSITE_PHOTOS} photos.`,
      });
    } else
      setNotice({ tone: "success", text: added === 1 ? "Photo added." : `${added} photos added.` });
  }

  async function removePhoto(id: string) {
    setBusy(id);
    const result = await send(`${WEBSITE_API}/photos/${id}`, "DELETE");
    if (result.signedOut) return void router.replace(loginHref("expired"));
    setBusy(null);
    if (result.data) adopt(result.data, true);
    else setNotice({ tone: "error", text: result.error?.message ?? "Couldn't remove the photo." });
  }

  async function removeCover() {
    setBusy("cover");
    const result = await send(WEBSITE_API, "PATCH", { cover: null });
    if (result.signedOut) return void router.replace(loginHref("expired"));
    setBusy(null);
    if (result.data) adopt(result.data, true);
    else setNotice({ tone: "error", text: result.error?.message ?? "Couldn't remove the cover." });
  }

  function move(index: number, step: number) {
    setDraft((current) => {
      const photos = [...current.photos];
      const [photo] = photos.splice(index, 1);
      photos.splice(index + step, 0, photo);
      return { ...current, photos };
    });
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    `You're invited to ${couple}'s wedding! Everything about the celebrations is here: ${settings.url}`,
  )}`;

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 pt-6 lg:px-8 lg:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-3xl text-fg">Website</h1>
            <span
              className={cn(
                "rounded-full px-3 py-1 text-sm",
                settings.isPublished ? "bg-done-bg text-done-fg" : "bg-pending-bg text-pending-fg",
              )}
            >
              {settings.isPublished ? "Published" : "Draft — only you can see it"}
            </span>
          </div>
          <p className="text-fg-secondary">A beautiful page to share with everyone you love.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={PREVIEW_HREF} target="_blank" rel="noopener" className={secondary}>
            <Icon name="eye" size={18} /> Preview
          </a>
          {settings.isPublished ? (
            <button
              type="button"
              className={secondary}
              disabled={busy !== null}
              onClick={() => publish(false)}
            >
              <Icon name="unpublish" size={18} /> Unpublish
            </button>
          ) : (
            <button
              type="button"
              className={primary}
              disabled={busy !== null}
              onClick={() => setConfirmPublish(true)}
            >
              <Icon name="publish" size={18} /> Publish website
            </button>
          )}
        </div>
      </header>

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl px-4 py-3",
            notice.tone === "error" ? "bg-error-bg text-error-fg" : "bg-done-bg text-done-fg",
          )}
        >
          {notice.text}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <Card title="Your link">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <p className="break-all rounded-lg border border-border bg-subtle px-3 py-2 font-medium">
                  {settings.url}
                </p>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={settings.url} />
                  <a href={settings.path} target="_blank" rel="noopener" className={secondary}>
                    <Icon name="external" size={18} /> Open
                  </a>
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={secondary}
                  >
                    <Icon name="chat" size={18} /> Share on WhatsApp
                  </a>
                </div>
                {!settings.isPublished && (
                  <p className="text-sm text-fg-secondary">
                    Only you can see it until you publish. Guests opening the link see &ldquo;not
                    available yet&rdquo;.
                  </p>
                )}
              </div>
              <QrBlock url={settings.url} name={`${couple} website`} />
            </div>
          </Card>

          <Card title="Theme & cover photo">
            <div className="grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup" aria-label="Theme">
              {WEBSITE_THEMES.map((theme) => {
                const palette = PALETTES[theme];
                const selected = draft.theme === theme;
                return (
                  <button
                    key={theme}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDraft({ ...draft, theme })}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-xl p-2 text-left",
                      selected
                        ? "border-2 border-primary bg-subtle"
                        : "border border-border bg-surface hover:bg-subtle",
                    )}
                  >
                    <span
                      style={{ background: palette.heroBg, borderColor: palette.frame }}
                      className="flex h-14 items-center justify-center gap-1 rounded-lg border"
                    >
                      <span
                        style={{ background: palette.heading }}
                        className="size-3 rounded-full"
                      />
                      <span
                        style={{ background: palette.ornament }}
                        className="size-3 rounded-full"
                      />
                      <span
                        style={{ background: palette.soft }}
                        className="size-3 rounded-full border border-black/10"
                      />
                    </span>
                    <span className="text-sm font-medium">{WEBSITE_THEME_LABELS[theme]}</span>
                    {selected && (
                      <span className="absolute right-2 top-2 rounded-full bg-primary text-white">
                        <Icon name="tick" size={16} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="flex items-center gap-3">
                {settings.cover ? (
                  <img
                    src={settings.cover.thumbUrl}
                    alt="Cover photo"
                    className="h-14 w-20 rounded-lg border border-border object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-20 items-center justify-center rounded-lg border border-dashed border-fg-muted text-fg-secondary">
                    <Icon name="photo" size={22} />
                  </span>
                )}
                <div>
                  <p className="font-medium">Cover photo</p>
                  <p className="text-sm text-fg-secondary">
                    Shown at the top. Landscape photos look best (JPG or PNG, up to 10 MB).
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {settings.cover && (
                  <button
                    type="button"
                    className={secondary}
                    disabled={busy !== null}
                    onClick={removeCover}
                  >
                    Remove
                  </button>
                )}
                <button
                  type="button"
                  className={secondary}
                  disabled={busy !== null}
                  onClick={() => coverInput.current?.click()}
                >
                  {busy === "cover" ? "Uploading…" : settings.cover ? "Change photo" : "Add photo"}
                </button>
                <input
                  ref={coverInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  className="sr-only"
                  aria-label="Choose a cover photo"
                  onChange={(event) => {
                    void onCover(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </div>
            </div>
          </Card>

          <Card title="Welcome message">
            <TextField
              label="Blessing line"
              hint="Shown above your names. Leave empty to hide it."
              value={draft.blessingLine}
              max={BLESSING_MAX}
              onChange={(blessingLine) => setDraft({ ...draft, blessingLine })}
            />
            <TextField
              label="Message to guests"
              value={draft.welcomeMessage}
              max={WELCOME_MAX}
              multiline
              placeholder="We can't wait to celebrate with you…"
              onChange={(welcomeMessage) => setDraft({ ...draft, welcomeMessage })}
            />
            <TextField
              label="Signed by"
              value={draft.signedBy}
              max={SIGNED_BY_MAX}
              placeholder="Sharma & Saxena families"
              onChange={(signedBy) => setDraft({ ...draft, signedBy })}
            />
          </Card>

          <Card
            title="Website photos"
            aside={
              <span className="rounded-full border border-border bg-subtle px-3 py-1 text-sm tabular-nums">
                {settings.photos.length} / {MAX_WEBSITE_PHOTOS} photos
              </span>
            }
          >
            <p className="-mt-2 text-sm text-fg-secondary">
              Your first three photos appear in &ldquo;Our story&rdquo; with their captions; the
              rest in &ldquo;Photo memories&rdquo;. Your private Photos gallery is never shown here.
            </p>
            {draft.photos.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-fg-muted px-4 py-8 text-center">
                <Icon name="image" size={28} />
                <p className="font-medium">Add your favourite photos to make your website shine</p>
                <p className="text-sm text-fg-secondary">
                  Pre-wedding shoot, roka, family moments…
                </p>
              </div>
            ) : (
              <ol className="flex flex-col gap-2">
                {draft.photos.map((photo, index) => {
                  const view = photoById.get(photo.id);
                  return (
                    <li
                      key={photo.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2 sm:flex-nowrap"
                    >
                      {view && (
                        <img
                          src={view.thumbUrl}
                          alt=""
                          className="mr-auto h-12 w-14 shrink-0 rounded-lg object-cover sm:mr-0"
                        />
                      )}
                      <input
                        type="text"
                        value={photo.caption}
                        maxLength={CAPTION_MAX}
                        placeholder={
                          index < 3
                            ? "Caption, e.g. The proposal · Mussoorie"
                            : "Caption (optional)"
                        }
                        aria-label={`Caption for photo ${index + 1}`}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            photos: draft.photos.map((p) =>
                              p.id === photo.id ? { ...p, caption: event.target.value } : p,
                            ),
                          })
                        }
                        className="order-last min-h-11 w-full min-w-0 rounded-lg border border-fg-muted bg-surface px-3 text-base sm:order-none sm:w-auto sm:flex-1"
                      />
                      <IconButton
                        label={`Move photo ${index + 1} up`}
                        icon="arrowUp"
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      />
                      <IconButton
                        label={`Move photo ${index + 1} down`}
                        icon="arrowDown"
                        disabled={index === draft.photos.length - 1}
                        onClick={() => move(index, 1)}
                      />
                      <IconButton
                        label={`Remove photo ${index + 1}`}
                        icon="delete"
                        disabled={busy !== null}
                        onClick={() => removePhoto(photo.id)}
                      />
                    </li>
                  );
                })}
              </ol>
            )}
            {settings.photos.length < MAX_WEBSITE_PHOTOS && (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => photoInput.current?.click()}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-fg-muted bg-surface px-4 font-medium hover:bg-subtle disabled:opacity-60"
                >
                  <Icon name="photo" size={18} />
                  {busy === "photos"
                    ? "Uploading…"
                    : `Upload photos (up to ${MAX_WEBSITE_PHOTOS - settings.photos.length} more)`}
                </button>
                <input
                  ref={photoInput}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  className="sr-only"
                  aria-label="Choose website photos"
                  onChange={(event) => {
                    void onPhotos(Array.from(event.target.files ?? []));
                    event.target.value = "";
                  }}
                />
              </>
            )}
          </Card>

          <Card title="Live stream & sections" id="live-stream">
            <div className="flex flex-col gap-1">
              <label htmlFor="youtube-link" className="font-medium">
                YouTube live link
              </label>
              <input
                id="youtube-link"
                type="url"
                inputMode="url"
                value={draft.youtubeUrl}
                placeholder="https://youtube.com/live/…"
                aria-invalid={Boolean(linkProblem || errors["livestream.youtubeUrl"])}
                aria-describedby="youtube-hint"
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    youtubeUrl: event.target.value,
                    livestreamEnabled: event.target.value.trim()
                      ? draft.livestreamEnabled || !saved.youtubeUrl
                      : false,
                  })
                }
                className="min-h-12 rounded-xl border border-fg-muted bg-surface px-3"
              />
              <p
                id="youtube-hint"
                className={cn(
                  "text-sm",
                  linkProblem || errors["livestream.youtubeUrl"]
                    ? "text-error-fg"
                    : "text-fg-secondary",
                )}
              >
                {linkProblem ??
                  errors["livestream.youtubeUrl"] ??
                  "Works with YouTube Live, youtube.com/watch and youtu.be links."}
              </p>
            </div>
            <Switch
              label="Show the live stream on the website"
              checked={draft.livestreamEnabled}
              disabled={!draft.youtubeUrl.trim()}
              onChange={(livestreamEnabled) => setDraft({ ...draft, livestreamEnabled })}
            />
            <div className="flex flex-col gap-3 border-t border-border pt-4">
              {WEBSITE_SECTIONS.map((key) => (
                <Switch
                  key={key}
                  label={WEBSITE_SECTION_LABELS[key]}
                  checked={draft.sections[key]}
                  onChange={(value) =>
                    setDraft({ ...draft, sections: { ...draft.sections, [key]: value } })
                  }
                />
              ))}
            </div>
          </Card>
        </div>

        <aside className="sticky top-6 hidden flex-col items-center gap-3 lg:col-span-5 lg:flex">
          <div className="h-[680px] w-[340px] overflow-hidden rounded-[44px] border-[10px] border-cocoa bg-cocoa shadow-lg">
            <iframe
              key={previewKey}
              src={PREVIEW_HREF}
              title="Website preview"
              className="h-full w-full rounded-[34px] bg-white"
            />
          </div>
          <p className="text-sm text-fg-secondary">
            Live phone preview · {WEBSITE_THEME_LABELS[saved.theme]} theme
            {dirty ? " · save to update" : ""}
          </p>
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-surface/95 backdrop-blur sm:mx-0 sm:rounded-t-2xl sm:border-x">
        <div className="flex items-center justify-end gap-2 px-4 py-3">
          {dirty && (
            <span className="mr-auto text-sm text-fg-secondary">You have unsaved changes</span>
          )}
          <a
            href={PREVIEW_HREF}
            target="_blank"
            rel="noopener"
            className={cn(secondary, "lg:hidden")}
          >
            Preview
          </a>
          <button
            type="button"
            className={primary}
            disabled={!dirty || busy !== null}
            onClick={onSave}
          >
            {busy === "save" ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>

      {confirmPublish && (
        <ConfirmDialog
          onCancel={() => setConfirmPublish(false)}
          onConfirm={() => publish(true)}
          busy={busy === "publish"}
        />
      )}
    </div>
  );
}

function Card({
  title,
  aside,
  id,
  children,
}: {
  title: string;
  aside?: ReactNode;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="flex scroll-mt-6 flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-heading text-xl text-fg">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function TextField({
  label,
  hint,
  value,
  max,
  multiline = false,
  placeholder,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  max: number;
  multiline?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const field = "w-full rounded-xl border border-fg-muted bg-surface px-3 text-base";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {multiline && (
          <span className="text-sm tabular-nums text-fg-secondary">
            {value.length} / {max}
          </span>
        )}
      </div>
      {multiline ? (
        <textarea
          id={id}
          rows={4}
          value={value}
          maxLength={max}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className={cn(field, "py-2")}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          maxLength={max}
          placeholder={placeholder}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(field, "min-h-12")}
        />
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-fg-secondary">
          {hint}
        </p>
      )}
    </div>
  );
}

function Switch({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className={cn(disabled && "text-fg-secondary")}>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full border-2 transition-colors disabled:opacity-50",
          checked ? "border-primary bg-primary" : "border-fg-muted bg-subtle",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </label>
  );
}

function IconButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: "arrowUp" | "arrowDown" | "delete";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-10 shrink-0 items-center justify-center rounded-lg text-fg-secondary hover:bg-subtle disabled:opacity-40"
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={secondary}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      <Icon name={copied ? "tick" : "copy"} size={18} />
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function QrBlock({ url, name }: { url: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <div className="rounded-xl border border-border bg-white p-2">
        <QRCodeCanvas
          ref={canvas}
          value={url}
          size={112}
          marginSize={1}
          title={`QR code for ${url}`}
        />
      </div>
      <button
        type="button"
        onClick={() => downloadQr(canvas.current, name)}
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        <Icon name="download" size={16} /> Download QR
      </button>
    </div>
  );
}

function ConfirmDialog({
  onCancel,
  onConfirm,
  busy,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-cocoa/40 p-4 sm:items-center"
      onKeyDown={(event) => event.key === "Escape" && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="publish-title"
        aria-describedby="publish-body"
        className="flex w-full max-w-md flex-col gap-4 rounded-2xl bg-surface p-6 shadow-xl"
      >
        <h2 id="publish-title" className="font-heading text-2xl">
          Publish your website?
        </h2>
        <p id="publish-body" className="text-fg-secondary">
          Anyone with the link will be able to see it. Any unsaved changes are saved too.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className={secondary} onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className={primary} disabled={busy} onClick={onConfirm}>
            {busy ? "Publishing…" : "Publish"}
          </button>
        </div>
      </div>
    </div>
  );
}
