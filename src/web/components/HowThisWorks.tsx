import { useEffect, useState } from "react";
import { readSaved, save } from "../storage";

const SEEN_KEY = "prd.seenHowThisWorks";

const CLOCKS: Record<string, string> = {
  "holy-week":
    "On Sunday 28 March, UK clocks jump from 1am to 2am. That night has no 1am, so the list goes from 12am straight to 2am. No real hour is lost: whoever has 12am hands over to whoever has 2am.",
  "autumn-week":
    "On Sunday 31 October, UK clocks go back from 2am to 1am. That night has two 1am hours, one in BST and one in GMT. They are different hours, and two different people can take them.",
  "seattle-24":
    "No clocks change while this room is running. It keeps Pacific time, so it is the room to view from London or Gqeberha.",
};

export function HowThisWorks({ roomId }: { roomId: string }) {
  const [firstVisit] = useState(() => readSaved(SEEN_KEY) === null);
  useEffect(() => save(SEEN_KEY, "yes"), []);

  return (
    <details className="how" open={firstVisit}>
      <summary>How this works</summary>
      <ul>
        <li>The room is a chain of real hours, one after another, from start to end. Each slot is one of them.</li>
        <li>{CLOCKS[roomId]}</li>
        <li>Changing “Viewing in” changes the labels, not the hours. A booking stays at the same moment.</li>
        <li>The database refuses a second booking for the same hour, even if two arrive at once. “Try to double-book” below sends two for real.</li>
        <li>This demo ignores today’s date, so every free hour can be booked. It resets every day.</li>
      </ul>
    </details>
  );
}
