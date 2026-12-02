import { getMlbClub } from "../../../../../lib/mlbClubDirectory";
import { getMlbClubTransactions } from "../../../../../lib/mlbClubContent";

export const dynamic = "force-dynamic";

// Read-only capture: allowlisted MLB IDs, fixed upstream, no credentials or writes.
export async function GET(_request: Request, context: { params: Promise<{ club: string }> }) {
  const { club } = await context.params;
  const team = /^\d{3}$/.test(club) ? getMlbClub(Number(club)) : null;
  if (!team) return Response.json({ error: "Unknown MLB club" }, { status: 404 });
  const result = await getMlbClubTransactions(team, true);
  return Response.json({ clubId: team.id, ...result }, {
    status: result.sourceStatus === "connected" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
