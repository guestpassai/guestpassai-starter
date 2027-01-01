import { json, readApi } from "@/lib/api";
import { localSource } from "@/lib/read";

export const GET = (req: Request) => readApi(req, async () => json({ rentals: await localSource.rentals() }));
