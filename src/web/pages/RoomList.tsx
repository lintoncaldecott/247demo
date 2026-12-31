import { useEffect, useState } from "react";
import type { Room } from "../../shared/rooms";
import { cityOf, formatMoment } from "../../shared/time";
import type { RoomSummary } from "../../shared/types";
import { getRooms } from "../api";
import { HoursFilled } from "../components/HoursFilled";
import { LoadStatus } from "../components/LoadStatus";

export function RoomList() {
  const [rooms, setRooms] = useState<RoomSummary[]>();
  const [failed, setFailed] = useState(false);

  function load() {
    setFailed(false);
    getRooms().then(setRooms, () => setFailed(true));
  }
  useEffect(() => {
    document.title = "Prayer room booking demo";
    load();
  }, []);

  return (
    <main>
      <h1>Prayer rooms</h1>
      <p>
        People take an hour each, day and night, so that someone is always praying. Open a room to see which hours are
        free.
      </p>
      {!rooms && <LoadStatus failed={failed} onRetry={load} />}
      <ul className="rooms">
        {rooms?.map((room) => (
          <li key={room.id}>
            <h2>
              <a href={`/rooms/${room.id}`}>{room.name}</a>
            </h2>
            <p>{room.host}</p>
            <p>{datesOf(room)}</p>
            <HoursFilled room={room} />
          </li>
        ))}
      </ul>
    </main>
  );
}

function datesOf(room: Room): string {
  const [start, end] = [room.start, room.end].map((instant) => formatMoment(instant, room.zone));
  return `${start} to ${end}, ${cityOf(room.zone)} time`;
}
