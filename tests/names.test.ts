import { expect, test } from "vitest";
import { cleanFirstName } from "../src/shared/names";

test.each(["Zoë", "José", "O'Brien", "Anne-Marie", "  Thandi  ", "Li"])("accepts %s", (n) =>
  expect(cleanFirstName(n)).toBe(n.trim()),
);

test.each(["", "   ", "A".repeat(21), "R2D2", "<b>Bob</b>", "a@b.co", "--", 42, null, undefined])("refuses %s", (n) =>
  expect(cleanFirstName(n)).toBeNull(),
);

test("accepts the curly apostrophe phones type, and accents sent as separate characters", () => {
  expect(cleanFirstName("O’Brien")).toBe("O’Brien");
  expect(cleanFirstName("Zoe\u0308")).toBe("Zoë");
});
