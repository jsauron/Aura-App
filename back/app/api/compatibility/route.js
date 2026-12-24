// Public compatibility contract. Never include session, infrastructure or user data.
export function GET() {
  return Response.json(
    { contract: 1, features: ["media"] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
