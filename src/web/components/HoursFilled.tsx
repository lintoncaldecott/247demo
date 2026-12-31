import type { RoomSummary } from "../../shared/types";

export function HoursFilled({ room }: { room: RoomSummary }) {
  return (
    <div className="filled">
      <span>
        {room.filledSlots} of {room.totalSlots} hours filled
      </span>
      <progress aria-label="Hours filled" value={room.filledSlots} max={room.totalSlots} />
    </div>
  );
}
