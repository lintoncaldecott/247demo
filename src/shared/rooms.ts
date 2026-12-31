// start and end are ISO UTC instants; zone is the named time zone the room keeps.
export type Room = { id: string; name: string; host: string; zone: string; start: string; end: string };

export const ROOMS: Room[] = [
  {
    id: "holy-week",
    name: "Holy Week prayer room",
    host: "St Example's",
    zone: "Europe/London",
    start: "2027-03-21T18:00:00Z",
    end: "2027-03-28T05:00:00Z",
  },
  {
    id: "autumn-week",
    name: "Autumn week of prayer",
    host: "St Example's",
    zone: "Europe/London",
    start: "2027-10-25T17:00:00Z",
    end: "2027-11-01T18:00:00Z",
  },
  {
    id: "seattle-24",
    name: "Seattle 24 hours",
    host: "Example Community Church",
    zone: "America/Los_Angeles",
    start: "2027-01-09T03:00:00Z",
    end: "2027-01-10T03:00:00Z",
  },
];

export function findRoom(id: string): Room | undefined {
  return ROOMS.find((room) => room.id === id);
}

export const VIEWING_ZONES: { zone: string; label: string }[] = [
  { zone: "Europe/London", label: "London" },
  { zone: "America/Los_Angeles", label: "Seattle" },
  { zone: "Africa/Johannesburg", label: "Gqeberha" },
];
