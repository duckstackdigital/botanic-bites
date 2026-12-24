import { z } from "zod";

/** Plain wording for limits that have no message of their own. Imported once, by the server entry. */
z.config({
  customError: (issue) => {
    if (issue.code === "too_big" && issue.origin === "string") return `Shorten this to ${issue.maximum} characters`;
    if (issue.code === "too_big" && issue.origin === "array") return `Use ${issue.maximum} at most`;
    if (issue.code === "too_small" && issue.origin === "string") return "Fill this in";
    if (issue.code === "invalid_type" || issue.code === "invalid_value") return "Check this";
    return undefined;
  },
});
