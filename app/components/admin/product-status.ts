const LABELS: Record<string, string> = {
  draft: "Draft",
  active: "Active",
  unlisted: "Unlisted",
  archived: "Archived",
};

export const statusLabel = (status: string) => LABELS[status] ?? status;

/** Shoppers can open and buy it: listed, or only through its link. */
export const isPublished = (status: string) => status === "active" || status === "unlisted";
