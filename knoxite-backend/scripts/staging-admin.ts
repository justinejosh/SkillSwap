// One-shot operator utility. Never mounted by the API; no dotenv or URL arguments.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {execFileSync} from "node:child_process";
import {createInterface} from "node:readline/promises";
import {PrismaClient} from "@prisma/client";
import bcrypt from "bcrypt";
import {validateStagingUrl, validateStagingGrants, StagingTarget} from "./staging-preflight";
import {inspectFreshReleaseTarget} from "./release-preflight";
import {assertRuntimeSchema} from "../services/schemaReadiness";
import {AppConfig} from "../lib/config";

export const FRONTEND="https://knoxite.vercel.app", BACKEND="https://knoxite-backend-staging.onrender.com";
const backendRoot=fs.existsSync(path.resolve(__dirname,"../package.json"))?path.resolve(__dirname,".."):path.resolve(__dirname,"../..");
const tlsCheck=require(path.join(backendRoot,"development/railwayTlsCheck.cjs"));
const folder=()=>path.join(process.env.LOCALAPPDATA||"","Knoxite/staging-admin");
const configFile=()=>path.join(folder(),"target.private.json"), receiptFile=()=>path.join(folder(),"administrator.private.json");
const assert:(ok:unknown,code:string)=>asserts ok=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{safeCode:code});};
const hash=(v:Buffer|string)=>crypto.createHash("sha256").update(v).digest("hex");
interface Config {format:number;frontend:string;backend:string;ownerProfilePath:string;credentialsPath:string;expectedCurrentUser:string;ownerReference:string;}
function privateWrite(file:string,value:unknown){
  assert(process.platform==="win32"&&process.env.LOCALAPPDATA,"WINDOWS_PRIVATE_OPERATOR_REQUIRED");
  fs.mkdirSync(folder(),{recursive:true});
  // Protect directory before writing, including if icacls fails.
  execFileSync("icacls",[folder(),"/inheritance:r","/grant:r",`${process.env.USERDOMAIN}\\${process.env.USERNAME}:(OI)(CI)F`],{stdio:"pipe",windowsHide:true});
  fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n",{flag:"wx",mode:0o600});
}
async function prompt(label:string){
  assert(process.stdin.isTTY&&process.stdout.isTTY,"USE_YOUR_OWN_INTERACTIVE_TERMINAL");
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{return (await rl.question(label)).trim();}finally{rl.close();}
}
function absolute(value:string){const p=value.replace(/^"(.*)"$/,"$1");assert(path.isAbsolute(p),"ABSOLUTE_PRIVATE_PATH_REQUIRED");return p;}
export function validateConfig(c:Config){
  assert(c?.format===1&&c.frontend===FRONTEND&&c.backend===BACKEND,"WRONG_STAGING_WEB_TARGET");
  assert(path.isAbsolute(c.ownerProfilePath)&&path.isAbsolute(c.credentialsPath)&&/^knoxite_staging_app@[^\s]+$/.test(c.expectedCurrentUser),"INVALID_STAGING_OPERATOR_CONFIG");
  assert(typeof c.ownerReference==="string"&&c.ownerReference.length>=10&&c.ownerReference.length<=500,"OWNER_TARGET_REVIEW_REFERENCE_REQUIRED");
}
export function validateOwner(p:any){
  assert(p?.format===1&&p.scope==="knoxite-staging-readonly"&&p.database==="railway"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(p.serverUuid),"INVALID_OWNER_DATABASE_IDENTITY");
  const candidate=tlsCheck.parseConnection(`mysql://placeholder:unused@${p.host}:${p.port}/railway`);
  assert(candidate.host===p.host&&candidate.port===p.port&&/^[a-f0-9]{64}$/.test(p.caSha256)&&/^[a-f0-9]{64}$/.test(p.leafSha256),"INVALID_OWNER_DATABASE_IDENTITY");
  assert(![3306,3311,3319,3309].includes(p.port),"PROTECTED_DATABASE_PORT_REFUSED");
}
export async function requireEmptyAccounts(db:any){
  const counts=await Promise.all([db.user.count(),db.externalIdentity.count(),db.authSession.count()]);
  assert(counts.every(n=>n===0),"POPULATED_TARGET_REQUIRES_SEPARATE_REVIEW_NO_ACCOUNT_CHANGED");
}
export function adminData(email:string,name:string,passwordHash:string,now:Date){
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email===email.toLowerCase()&&email.length<=191,"INVALID_ADMIN_EMAIL");
  assert(name.length>=2&&name.length<=100,"INVALID_ADMIN_NAME");
  assert(/^\$2[aby]\$12\$/.test(passwordHash),"BCRYPT_COST_12_REQUIRED");
  return {id:crypto.randomUUID(),email,name,passwordHash,role:"ADMIN" as const,emailVerifiedAt:now};
}
export async function insertFirstAdmin(db:any,data:ReturnType<typeof adminData>,inspect:(db:any)=>Promise<void>){
  return db.$transaction(async(tx:any)=>{
    await inspect(tx);await requireEmptyAccounts(tx);
    // Only one User INSERT. No update/upsert, identity linking, role promotion or seeding.
    return tx.user.create({data,select:{id:true,role:true}});
  },{isolationLevel:"Serializable",timeout:30000});
}
async function configure(){
  assert(!fs.existsSync(configFile()),"PRIVATE_CONFIG_EXISTS_NO_OVERWRITE");
  const c:Config={format:1,frontend:FRONTEND,backend:BACKEND,
    ownerProfilePath:absolute(await prompt("Owner-downloaded Railway identity profile path (not a connection URL): ")),
    credentialsPath:absolute(await prompt("Private staging application-credentials JSON path (not its contents): ")),
    expectedCurrentUser:await prompt("Owner-confirmed staging CURRENT_USER() (e.g. knoxite_staging_app@%): "),
    ownerReference:await prompt("Reference/date of your review binding this Railway service to the two staging web URLs (no secrets): ")};
  validateConfig(c);validateOwner(JSON.parse(fs.readFileSync(c.ownerProfilePath,"utf8")));
  privateWrite(configFile(),c);console.log("Private staging target saved. No database connection or account creation performed.");
}
async function open(){
  assert(fs.existsSync(configFile()),"RUN_CONFIGURE_IN_YOUR_PRIVATE_TERMINAL");
  const c:Config=JSON.parse(fs.readFileSync(configFile(),"utf8"));validateConfig(c);
  const p=JSON.parse(fs.readFileSync(c.ownerProfilePath,"utf8"));validateOwner(p);
  const ca=fs.readFileSync(p.caFile),leaf=fs.readFileSync(p.leafFile);
  const certificate=tlsCheck.offline(p,ca,leaf);
  assert(certificate.ownerCertificateHostnameMatches&&certificate.ownerCertificateWithinDates&&certificate.caWithinDates,"OWNER_CERTIFICATE_NOT_VALID_FOR_PROXY_HOSTNAME");
  // This must pass BEFORE application credentials are loaded or sent.
  await tlsCheck.preauth(p,ca,leaf);
  const credentials=JSON.parse(fs.readFileSync(c.credentialsPath,"utf8"));
  assert(credentials.applicationUser==="knoxite_staging_app"&&typeof credentials.applicationPassword==="string"&&credentials.applicationPassword.length>=20,"RESTRICTED_STAGING_APPLICATION_CREDENTIALS_REQUIRED");
  const expected:StagingTarget={host:p.host,port:p.port,database:"railway",serverUuid:p.serverUuid,currentUser:c.expectedCurrentUser,caSha256:p.caSha256,role:"application"};
  const url=tlsCheck.prismaUrl({...p,username:credentials.applicationUser},credentials.applicationPassword);
  validateStagingUrl(url,expected);
  assert(require("@prisma/client/package.json").version==="6.19.3","PRISMA_6_19_3_REQUIRED");
  const db=new PrismaClient({datasources:{db:{url}},log:[]});
  const inspect=async(client:any)=>{
    const [id]=await client.$queryRaw`SELECT DATABASE() AS schemaName, @@server_uuid AS serverId, CURRENT_USER() AS actor, VERSION() AS version`;
    assert(id?.schemaName==="railway"&&id.serverId===p.serverUuid&&id.actor===c.expectedCurrentUser&&/^8\.4\./.test(id.version),"STAGING_DATABASE_IDENTITY_MISMATCH");
    const status=await client.$queryRawUnsafe("SHOW SESSION STATUS WHERE Variable_name IN ('Ssl_cipher','Ssl_version')");
    assert(status.some((r:any)=>r.Variable_name==="Ssl_cipher"&&r.Value)&&status.some((r:any)=>r.Variable_name==="Ssl_version"&&["TLSv1.2","TLSv1.3"].includes(r.Value)),"STRICT_TLS_SESSION_REQUIRED");
    const grants=await client.$queryRawUnsafe("SHOW GRANTS");validateStagingGrants(grants.flatMap((row:any)=>Object.values(row)) as string[],expected);
    assert(await inspectFreshReleaseTarget(client)==="RELEASE_HISTORY","VERIFIED_RELEASE_MIGRATION_REQUIRED");
    await assertRuntimeSchema(client,{sessionTimeouts:true,registrationConsent:{enabled:true}} as AppConfig);
    await client.user.findFirst({select:{id:true,role:true,emailVerifiedAt:true,tokenVersion:true}});
  };
  try{await inspect(db);return {c,p,db,inspect};}catch(e){await db.$disconnect();throw e;}
}
function encrypt(password:string){
  assert(process.platform==="win32","WINDOWS_PRIVATE_OPERATOR_REQUIRED");
  return execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","Add-Type -AssemblyName System.Security; $b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()); try {[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))} finally {[Array]::Clear($b,0,$b.Length)}"],{input:password,encoding:"utf8",stdio:["pipe","pipe","pipe"],windowsHide:true}).trim();
}
function decrypt(value:string){
  return execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","Add-Type -AssemblyName System.Security; $b=[Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String([Console]::In.ReadToEnd()),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); try {[Console]::Write([Text.Encoding]::UTF8.GetString($b))} finally {[Array]::Clear($b,0,$b.Length)}"],{input:value,encoding:"utf8",stdio:["pipe","pipe","pipe"],windowsHide:true});
}
// Operator libraries only; importing these never opens a connection or mounts an API.
export {open as openStagingAdminTarget};
export async function stagingAdministratorCredentials(f:Awaited<ReturnType<typeof open>>){
  const receipt=JSON.parse(fs.readFileSync(receiptFile(),"utf8"));
  assert(receipt.format===1&&receipt.scope==="RAILWAY_STAGING_INITIAL_ADMIN"&&receipt.serverUuid===f.p.serverUuid&&receipt.backend===BACKEND&&receipt.frontend===FRONTEND,"ADMIN_RECEIPT_TARGET_MISMATCH");
  const user=await f.db.user.findUnique({where:{id:receipt.userId}}),password=decrypt(receipt.passwordCiphertext);
  assert(user?.role==="ADMIN"&&user.email===receipt.email&&user.emailVerifiedAt&&!user.isSuspended&&user.passwordHash&&await bcrypt.compare(password,user.passwordHash)&&await f.db.externalIdentity.count({where:{userId:user.id}})===0,"ADMIN_CHANGED_NO_RESET_OR_PROMOTION");
  return {user,password};
}
export async function verifyApi(userId:string,email:string,password:string,request:typeof fetch=fetch){
  let token:string|undefined;
  const call=async(method:string,route:string,body?:unknown)=>{
    const r=await request(BACKEND+"/api"+route,{method,redirect:"error",signal:AbortSignal.timeout(20000),headers:{...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
    assert(r.status===200,"STAGING_API_AUTHORIZATION_CHECK_FAILED");return r.json();
  };
  try{
    const login=await call("POST","/auth/login",{email,password});token=login.token;
    assert(typeof token==="string"&&login.user?.id===userId&&login.user?.role==="ADMIN","STAGING_API_ADMIN_IDENTITY_MISMATCH");
    await call("GET","/admin/assessments");
    const timing=await call("GET","/auth/session-status");
    assert(timing.enabled===true&&Math.abs(Date.parse(timing.idleExpiresAt)-Date.parse(timing.serverNow)-15*60000)<10000&&Math.abs(Date.parse(timing.absoluteExpiresAt)-Date.parse(timing.serverNow)-4*3600000)<10000,"ADMIN_SESSION_POLICY_MISMATCH");
    await call("POST","/auth/logout",{});
    const revoked=await request(BACKEND+"/api/admin/assessments",{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(20000)});
    assert(revoked.status===401,"LOGOUT_REVOCATION_CHECK_FAILED");token=undefined;
  }finally{if(token){try{await call("POST","/auth/logout",{});}catch{console.error("VERIFY_LOGOUT_FAILED_REVIEW_NEW_ADMIN_SESSION");}}}
}
async function run(command:string){
  assert(process.argv.length===3,"NO_CREDENTIAL_ARGUMENTS_ALLOWED");
  if(command==="configure")return configure();
  assert(["check","create","verify","copy-password"].includes(command),"USE_CONFIGURE_CHECK_CREATE_VERIFY_OR_COPY_PASSWORD");
  const f=await open();
  try{
    if(command==="check"){
      await requireEmptyAccounts(f.db);
      console.log(JSON.stringify({targetVerified:true,strictTls:true,releaseSchemaVerified:true,emptyAccounts:true,accountCreated:false}));return;
    }
    if(command==="create"){
      assert(!fs.existsSync(receiptFile()),"PRIVATE_ADMIN_RECEIPT_EXISTS_NO_REPEAT_CREATION");await requireEmptyAccounts(f.db);
      console.log(JSON.stringify({frontend:FRONTEND,backend:BACKEND,database:"railway",serverIdentityVerified:true,newRole:"ADMIN"}));
      const email=(await prompt("Separate administrator email you control (private terminal only): ")).toLowerCase();
      const name=await prompt("Administrator display name: ");
      const reference=await prompt("Actual owner/admin identity review reference and date (no secrets): ");
      assert(reference.length>=10&&reference.length<=500,"ADMIN_IDENTITY_REVIEW_REFERENCE_REQUIRED");
      console.log("This creates one ADMIN only. Owner attestation is not email delivery or university approval. No student, consent, catalog or assessment record is created or changed.");
      assert(await prompt("After verifying the administrator identity/control, type PROVISION STAGING ADMIN to authorize initial admin verification and creation: ")==="PROVISION STAGING ADMIN","ADMIN_BOOTSTRAP_NOT_CONFIRMED");
      const password="Aa1!"+crypto.randomBytes(36).toString("base64url"),now=new Date();
      const data=adminData(email,name,await bcrypt.hash(password,12),now);
      const receipt={format:1,scope:"RAILWAY_STAGING_INITIAL_ADMIN",frontend:FRONTEND,backend:BACKEND,userId:data.id,email,
        serverUuid:f.p.serverUuid,ownerReference:f.c.ownerReference,identityReviewReference:reference,
        verificationMethod:"OWNER_ATTESTED_ADMIN_BOOTSTRAP_NOT_MAIL_DELIVERY",createdAt:now.toISOString(),
        migrationSha256:hash(fs.readFileSync(path.join(backendRoot,"prisma/release/migrations/20261117000000_current_release/migration.sql"))),
        passwordCiphertext:encrypt(password)};
      // Persist protected credentials/intent before the INSERT; never regenerate on retry.
      privateWrite(receiptFile(),receipt);
      const saved=await insertFirstAdmin(f.db,data,f.inspect);
      assert(saved.id===data.id&&saved.role==="ADMIN","ADMIN_CREATION_IDENTITY_MISMATCH");
      console.log("One staging ADMIN created. Private receipt retained. Verifying normal backend login; no catalogs initialized.");
      await verifyApi(data.id,email,password);
      console.log("ADMIN login, assessment access, 15-minute idle / 4-hour absolute limits and logout revocation verified. Use copy-password privately.");return;
    }
    const {user,password}=await stagingAdministratorCredentials(f);
    if(command==="verify"){await verifyApi(user.id,user.email,password);console.log("Normal ADMIN login, access, session policy and revocation verified; no catalog initialization performed.");}
    else{
      execFileSync("clip.exe",[],{input:password,stdio:["pipe","pipe","pipe"],windowsHide:true});
      console.log("Administrator email (private terminal only): "+user.email+"\nPassword copied privately; paste at "+FRONTEND+"/login, then clear clipboard. No password printed.");
    }
  }finally{await f.db.$disconnect();}
}
if(require.main===module)void run(process.argv[2]).catch(error=>{
  const code=error?.safeCode||tlsCheck.classify(error);
  console.error(JSON.stringify({success:false,reason:/^[A-Z0-9_]{2,100}$/.test(code)?code:"STAGING_ADMIN_REFUSED",passwordLogged:false,
    instruction:"Stop. Check private receipt before any retry; no account overwrite, promotion or automatic cleanup is performed."}));process.exitCode=1;
});
