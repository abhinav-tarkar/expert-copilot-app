import { test } from "node:test";
import assert from "node:assert/strict";
import { BUILT_IN_PLAYBOOKS } from "../lib/playbooks/defaults";
import { validatePlaybook, blankPlaybook } from "../lib/playbooks/validate";

test("All built-in playbooks are valid", () => {
  for (const p of BUILT_IN_PLAYBOOKS) assert.deepEqual(validatePlaybook(p), [], p.id);
});

test("Validator catches duplicate rule ids, bad severity and bad regex", () => {
  const p: any = blankPlaybook();
  p.rules = [
    { id: "x", title: "a", instruction: "b", severity: "major" },
    { id: "x", title: "a", instruction: "b", severity: "huge", check: { type: "regex", pattern: "([", mustMatch: true } },
  ];
  const errs = validatePlaybook(p).join(" ");
  assert.match(errs, /duplicate id/);
  assert.match(errs, /severity/);
  assert.match(errs, /regex/);
});
