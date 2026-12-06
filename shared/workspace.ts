import type { Layout, Post, Settings, SiteContent } from "./models";
import type { PackCatalogDocument } from "./packs";
export type ConfigKind = "settings" | "site" | "posts" | "layout" | "packs";
export type Diagnostic = { file: string; path: string; message: string };
export type ConfigResult<T> = {
  revision: string;
  value: T;
  valueRevision?: string | null;
  state?: "current" | "last-valid" | "recovery";
  issues?: Diagnostic[];
};
export interface Overview {
  settings: ConfigResult<Settings>;
  content: ConfigResult<SiteContent>;
  posts: ConfigResult<Post[]>;
  layout: ConfigResult<Layout>;
  packs: ConfigResult<PackCatalogDocument>;
}
