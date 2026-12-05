-- Prisma uses the server database role. No browser/Supabase anon role may read
-- private wrap-up tables through the REST API; access is via our server routes.
ALTER TABLE "LastDayEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LastDayAsset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LastDaySession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LastDayConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LastDayAccess" ENABLE ROW LEVEL SECURITY;
