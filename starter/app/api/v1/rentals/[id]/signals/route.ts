import { json, readApi } from "@/lib/api";
import { localSource } from "@/lib/read";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => readApi(req, async () => {
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(new URL(req.url).searchParams.get("limit"))) || 50));
  const signals = await localSource.signals((await params).id, limit);
  return signals ? json({ signals }) : json({ error: "No rental with that id." }, 404);
});
