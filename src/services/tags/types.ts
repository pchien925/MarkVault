/** As stored in `.data/tags.json`. Docs refer to a tag by its (normalised) name. */
export interface TagRecord {
  name: string;
  createdAt: string;
}

/** A tag with how many docs carry it, for the admin. */
export interface TagView {
  name: string;
  count: number;
}
