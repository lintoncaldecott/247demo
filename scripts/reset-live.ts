const base = process.argv[2]?.replace(/\/$/, "");
if (!base || !process.env.RESET_SECRET) throw new Error("Needs a base URL, and RESET_SECRET in .env.local");

const response = await fetch(`${base}/api/admin/reset`, {
  method: "POST",
  headers: { authorization: `Bearer ${process.env.RESET_SECRET}` },
});
if (response.status !== 204) throw new Error(`Reset failed: ${response.status}`);
console.log("Live site reset.");

export {}; // makes this file a module, which top-level await needs
