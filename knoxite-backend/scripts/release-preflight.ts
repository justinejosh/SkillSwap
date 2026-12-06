import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export async function inspectFreshReleaseTarget(db: PrismaClient) {
  const tables = await db.$queryRaw<Array<{name:string}>>`SELECT TABLE_NAME AS name FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'`;
  if (!tables.length) return "EMPTY";
  if (!tables.some(t=>t.name==="_prisma_migrations")) throw new Error("Nonempty legacy target: fresh baseline is forbidden.");
  const rows=await db.$queryRaw<Array<{migration_name:string;checksum:string;finished_at:Date|null;rolled_back_at:Date|null}>>`SELECT migration_name,checksum,finished_at,rolled_back_at FROM _prisma_migrations`;
  const names=["20261117000000_current_release","20261121000000_flexible_session_ranges","20261122000000_actual_session_completion","20261123000000_moderation_and_report_evidence","20261126000000_temporary_student_suspensions","20261129000000_hourly_student_suspensions","20261205000000_swap_cancellation_actor","20261205010000_message_receipts","20261205020000_notification_state_and_avatar_audit","20261205030000_session_proposal","20261206000000_account_deletion_and_protected_cancellations","20261206010000_report_evidence_retention_holds"];
  const sorted=[...rows].sort((a,b)=>a.migration_name.localeCompare(b.migration_name));
  if(!sorted.length||sorted.length>names.length||sorted.some((row,i)=>{
    if(row.migration_name!==names[i]||!row.finished_at||row.rolled_back_at)return true;
    const sql=readFileSync(resolve(__dirname,`../../prisma/release/migrations/${names[i]}/migration.sql`));
    return row.checksum!==createHash("sha256").update(sql).digest("hex");
  }))
    throw new Error("Unknown, failed or changed migration history: stop for reviewed reconciliation.");
  return "RELEASE_HISTORY";
}
if(require.main===module) {
  if(process.env.KNOXITE_RELEASE_PREFLIGHT_APPROVED!=="true"||!process.env.DATABASE_URL) throw new Error("Explicit target and read-only inspection approval required; no dotenv fallback.");
  const db=new PrismaClient();
  inspectFreshReleaseTarget(db).then(status=>console.log(status)).catch(()=>{console.error("Release preflight refused. No migration executed.");process.exitCode=1;}).finally(()=>db.$disconnect());
}
