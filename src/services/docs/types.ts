/** As stored in `.data/docs.json`; the body lives in `.data/docs/<id>.md`. */
export interface DocRecord {
  id: string;
  slug: string;
  title: string;
  folderId: string | null;
  tags: string[];
  size: number;
  createdAt: string;
  updatedAt: string;
}

export interface SearchHit {
  doc: DocRecord;
  /** Text around the first content match, with the match itself split out for highlighting. */
  snippet: { before: string; match: string; after: string } | null;
}
