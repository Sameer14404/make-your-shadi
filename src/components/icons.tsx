import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";

/*
 * Material Symbols Outlined, the icon font the Stitch designs use (landing and
 * auth pages). Our keys map to Material ligature names. The stylesheet requests only these glyphs
 * (`icon_names`), so the font stays small. See docs/DECISIONS.md #16.
 */
const MATERIAL = {
  sparkles: "auto_awesome",
  flower: "spa",
  leaf: "eco",
  music: "music_note",
  heart: "favorite",
  party: "celebration",
  play: "play_circle",
  home: "home",
  calendar: "calendar_today",
  calendarPlus: "edit_calendar",
  users: "group",
  family: "diversity_3",
  wallet: "account_balance_wallet",
  restaurant: "restaurant",
  diamond: "diamond",
  gift: "redeem",
  flight: "flight",
  makeup: "brush",
  category: "category",
  call: "call",
  explore: "explore",
  star: "star",
  handshake: "handshake",
  directions: "directions_car",
  dance: "nightlife",
  planner: "event_note",
  pray: "self_improvement",
  store: "storefront",
  qr: "qr_code_2",
  scan: "qr_code_scanner",
  check: "check_circle",
  chat: "forum",
  calculator: "calculate",
  mail: "mail",
  globe: "language",
  image: "photo_library",
  hub: "hub",
  rupee: "payments",
  login: "login",
  send: "send",
  arrowRight: "arrow_forward",
  plus: "add",
  minus: "remove",
  menu: "menu",
  close: "close",
  // Auth pages
  arrowLeft: "arrow_back",
  eye: "visibility",
  eyeOff: "visibility_off",
  info: "info",
  error: "error",
  wifiOff: "wifi_off",
  refresh: "refresh",
  hourglass: "hourglass_top",
  logout: "logout",
  // Onboarding
  photo: "add_photo_alternate",
  schedule: "schedule",
  // Wedding details
  editNote: "edit_note",
  // Join wedding
  linkOff: "link_off",
  video: "videocam",
  receipt: "receipt_long",
  pin: "location_on",
  dress: "checkroom",
  florist: "local_florist",
  more: "more_horiz",
  edit: "edit",
  archive: "archive",
  external: "open_in_new",
  search: "search",
  delete: "delete",
  expand: "expand_more",
  tune: "tune",
  circle: "radio_button_unchecked",
  taskDone: "task_alt",
  filterOff: "filter_list_off",
  undo: "undo",
  personAdd: "person_add",
  personRemove: "person_remove",
  personSearch: "person_search",
  groupAdd: "group_add",
  copy: "content_copy",
  cloudOff: "cloud_off",
  decline: "cancel",
  share: "share",
  // Photo gallery
  upload: "cloud_upload",
  download: "download",
  chevronLeft: "chevron_left",
  chevronRight: "chevron_right",
  moveAlbum: "drive_file_move",
  print: "print",
  addPhoto: "add_a_photo",
  camera: "photo_camera",
  pause: "pause_circle",
  selectBox: "check_box",
  tick: "check",
  // Wedding website
  sun: "wb_sunny",
  temple: "temple_hindu",
  arrowUp: "arrow_upward",
  arrowDown: "arrow_downward",
  publish: "publish",
  unpublish: "unpublished",
} as const;

export type IconName = keyof typeof MATERIAL;

const ICON_NAMES = [...new Set(Object.values(MATERIAL))].sort().join(",");

/** Google Fonts stylesheet with just the glyphs above (names must be sorted). */
export const MATERIAL_SYMBOLS_HREF = `https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0,0&icon_names=${ICON_NAMES}&display=block`;

export type IconProps = {
  name: IconName;
  /** Rendered size in pixels. */
  size?: number;
  className?: string;
  style?: CSSProperties;
};

/** Decorative: hidden from assistive technology. */
export function Icon({ name, size = 20, className, style }: IconProps) {
  return (
    <span
      aria-hidden="true"
      translate="no"
      className={cn("material-symbols-outlined", className)}
      style={{ fontSize: size, ...style }}
    >
      {MATERIAL[name]}
    </span>
  );
}

/** Loads the icon font. React 19 hoists this <link> into <head>. */
export function IconFont() {
  return <link rel="stylesheet" href={MATERIAL_SYMBOLS_HREF} precedence="default" />;
}
