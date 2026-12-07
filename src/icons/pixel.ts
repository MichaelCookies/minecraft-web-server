import type { IconPack } from "./types";

const VIEW_BOX = "0 0 24 24";

/**
 * 「麦块像素」主题包独立正交像素图标库（24×24 网格、零曲线/零斜线）。
 */
export const pixelIconPack: IconPack = {
  palette: {
    viewBox: VIEW_BOX,
    path: "M6 3h12v2H6V3zm-2 2h2v2H4V5zm14 0h2v2h-2V5zM2 7h2v10H2V7zm18 0h2v6h-2V7zm-6 6h6v2h-6v-2zm-2 2h2v4h-2v-4zm-8 2h2v2H4v-2zm2 2h6v2H6v-2zm2-12h2v2H8V7zm6 0h2v2h-2V7zM6 11h2v2H6v-2z",
  },
  check: {
    viewBox: VIEW_BOX,
    path: "M2 12h2v2h2v2h4v-2h2v-2h2v-2h2V8h2V6h2V4h2v4h-2v2h-2v2h-2v2h-2v2h-2v2h-2v2H6v-2H4v-2H2v-4z",
  },
  close: {
    viewBox: VIEW_BOX,
    path: "M4 4h4v2h2v2h4V6h2V4h4v4h-2v2h-2v4h2v2h2v4h-4v-2h-2v-2h-4v2H8v2H4v-4h2v-2h2v-4H6V8H4V4z",
  },
  "chevron-down": {
    viewBox: VIEW_BOX,
    path: "M4 7h4v2h2v2h4V9h2V7h4v4h-2v2h-2v2h-2v2h-4v-2H8v-2H6v-2H4V7z",
  },
  copy: {
    viewBox: VIEW_BOX,
    path: "M4 2h12v4h-2V4H6v10h2v2H4V2zm4 4h12v16H8V6zm2 2v12h8V8h-8z",
  },
  book: {
    viewBox: VIEW_BOX,
    path: "M2 4h9v2h2V4h9v14h-9v2h-2v-2H2V4zm2 2v10h7V6H4zm9 0v10h7V6h-7zM6 9h3v2H6V9zm9 0h3v2h-3V9zM6 13h3v2H6v-2zm9 0h3v2h-3v-2z",
  },
  alert: {
    viewBox: VIEW_BOX,
    path: "M10 2h4v4h2v4h2v4h2v4h2v4H2v-4h2v-4h2v-4h2V6h2V2zm0 4v4H8v4H6v4H4v2h16v-2h-2v-4h-2v-4h-2V6h-4zm1 4h2v5h-2v-5zm0 7h2v2h-2v-2z",
  },
  info: {
    viewBox: VIEW_BOX,
    path: "M6 2h12v2h2v2h2v12h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2V2zm0 2v2H4v12h2v2h12v-2h2V6h-2V4H6zm5 3h2v2h-2V7zm-2 4h4v5h2v2H9v-2h2v-3H9v-2z",
  },
  refresh: {
    viewBox: VIEW_BOX,
    path: "M8 4h10V2h2v8h-8V8h4V6H8V4zM6 6h2v2H6V6zM4 8h2v8H4V8zm2 8h2v2H6v-2zm2 2h8v2H8v-2zm8-2h2v2h-2v-2z",
  },
  plus: {
    viewBox: VIEW_BOX,
    path: "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z",
  },
  delete: {
    viewBox: VIEW_BOX,
    path: "M9 2h6v2h5v2H4V4h5V2zM6 8h12v14H6V8zm2 2v10h8V10H8zm1 2h2v6H9v-6zm4 0h2v6h-2v-6z",
  },
  "arrow-left": {
    viewBox: VIEW_BOX,
    path: "M10 4h4v4h-2v2h8v4h-8v2h2v4h-4v-2H8v-2H6v-2H4v-4h2V8h2V6h2V4z",
  },
  "arrow-up": {
    viewBox: VIEW_BOX,
    path: "M10 4h4v2h2v2h2v2h2v4h-4v-2h-2v8h-4v-8H8v2H4v-4h2V8h2V6h2V4z",
  },
  "arrow-down": {
    viewBox: VIEW_BOX,
    path: "M10 4h4v8h2v-2h4v4h-2v2h-2v2h-2v2h-4v-2H8v-2H6v-2H4v-4h4v2h2V4z",
  },
  list: {
    viewBox: VIEW_BOX,
    path: "M4 5h2v2H4V5zm4 0h12v2H8V5zM4 11h2v2H4v-2zm4 0h12v2H8v-2zM4 17h2v2H4v-2zm4 0h12v2H8v-2z",
  },
  link: {
    viewBox: VIEW_BOX,
    path: "M4 6h6v2H4V6zM2 8h2v8H2V8zm2 8h6v2H4v-2zm10-10h6v2h-6V6zm6 2h2v8h-2V8zm-6 8h6v2h-6v-2zm-6-5h8v2H8v-2z",
  },
  external: {
    viewBox: VIEW_BOX,
    path: "M4 4h8v2H6v12h12v-6h2v8H4V4zm10 0h6v6h-2V6h-4V4zm2 2h2v2h-2V6zm-2 2h2v2h-2V8zm-2 2h2v2h-2v-2zm-2 2h2v2h-2v-2z",
  },
  key: {
    viewBox: VIEW_BOX,
    path: "M4 6h6v2h2v2h10v2h-2v4h-2v-4h-2v2h-2v-2h-2v4h-2v2H4v-2H2V8h2V6zm2 4v4h2v-4H6z",
  },
  "image-plus": {
    viewBox: VIEW_BOX,
    path: "M18 2h2v2h2v2h-2v2h-2V6h-2V4h2V2zM2 6h12v2H4v12h14v-8h2v10H2V6zm4 4h2v2H6v-2zm0 8v-2h2v-2h2v2h2v-4h2v2h2v4H6z",
  },
  pin: {
    viewBox: VIEW_BOX,
    path: "M7 3h10v2h-2v5h2v2h-4v8h-2v-8H7v-2h2V5H7V3z",
  },
  "pin-off": {
    viewBox: VIEW_BOX,
    path: "M9 3h8v2h-2v5h-2V5H9V3zM7 10h2v2H7v-2zm4 4h2v6h-2v-6zM3 3h2v2H3V3zm2 2h2v2H5V5zm2 2h2v2H7V7zm2 2h2v2H9V9zm2 2h2v2h-2v-2zm2 2h2v2h-2v-2zm2 2h2v2h-2v-2zm2 2h2v2h-2v-2zm2 2h2v2h-2v-2z",
  },
};
