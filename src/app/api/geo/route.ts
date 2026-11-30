import { geo } from "@/server/public-api";

export function GET() { return Response.json(geo()); }
