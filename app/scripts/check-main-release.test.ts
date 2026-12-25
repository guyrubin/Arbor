import { expect, it } from "vitest";
import { releaseState } from "./check-main-release.mjs";

const sha = "1".repeat(40);
const run = { head_sha: sha, head_branch: "main", event: "push", path: ".github/workflows/arbor-ci.yml",
  id: 10, status: "completed", conclusion: "success" };
it("requires a successful push of the current commit on main", () => {
  expect(releaseState([run], sha, sha)).toBe("ready");
  expect(releaseState([run], sha, "2".repeat(40))).toBe("stale");
  for (const invalid of [{ event: "pull_request" }, { head_branch: "other" }, { head_sha: "2".repeat(40) }, { path: "other" }]) {
    expect(releaseState([{ ...run, ...invalid }], sha, sha)).toBe("wait");
  }
  expect(releaseState([], sha, sha)).toBe("wait");
  expect(releaseState([{ ...run, status: "in_progress" }], sha, sha)).toBe("wait");
  for (const conclusion of ["failure", "cancelled", "skipped", "timed_out", null]) {
    expect(releaseState([run, { ...run, id: 11, conclusion }], sha, sha)).toBe("failed");
  }
});
