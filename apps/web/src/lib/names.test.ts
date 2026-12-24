import { expect, it } from "vitest";
import { suggestedNames } from "./names";

it("offers people from the call and the account owner, once each", () => {
  const names = ["Priya Shah", "mic_off", "devices", "You", "Asha (You)", "priya shah", " "];
  expect(
    suggestedNames(
      names.map((name) => ({ name })),
      "Asha",
    ),
  ).toEqual(["Priya Shah", "Asha"]);
});

it("still offers the account owner when Meet showed nobody", () => {
  expect(suggestedNames([], "Asha")).toEqual(["Asha"]);
});
