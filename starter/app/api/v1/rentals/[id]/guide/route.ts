import { json, readApi } from "@/lib/api";
import { localSource } from "@/lib/read";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => readApi(req, async () => {
  const guide = await localSource.guide((await params).id);
  return guide ? json({ guide }) : json({ error: "No rental with that id." }, 404);
});
