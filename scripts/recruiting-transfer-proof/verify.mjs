import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {randomBytes,createHmac,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import path from 'node:path';import {pathToFileURL} from 'node:url';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {createNamedDb,migrateNil} from './migration-probe.mjs';

async function main(){
const args=process.argv.slice(2),houze=path.resolve(args[args.indexOf('--houze-root')+1]),nil=path.resolve(args[args.indexOf('--nil-root')+1]);
const out=path.resolve(args.includes('--out')?args[args.indexOf('--out')+1]:'evidence');await mkdir(out,{recursive:true});
const evidence    ={runtime:process.version,startedAt:new Date().toISOString(),status:'RUNNING',checks:[],limitations:['PGlite is PostgreSQL WASM, single connection; native multi-session concurrency NOT PROVEN.','Socket login authentication is not supported; actual PostgreSQL role is set explicitly before HTTP calls.','Supabase auth.users/auth.uid and roles are platform fixtures; hosted auth and actual Clerk linkage NOT RUN.','Houze uses a minimal athletes prerequisite fixture plus unchanged 0039, not the full Houze migration history.','This is an application HTTP route and SQL round trip, not the full browser football journey.'],migrations:[]};
const pass=(name       ,details    ={})=>{evidence.checks.push({name,status:'PASS',...details});console.log(`PASS ${name}`)};
const fullRehearsal=args.includes('--houze-full-rehearsal');
if(fullRehearsal && process.env.RECRUITING_NATIVE_ADMIN_URL) throw new Error('Full compatibility rehearsal is embedded-only; native full-chain execution is not implemented');
const db=await createNamedDb('nil_roster_transfer_dev');
let hdb,houzeRehearsal;
try {
 if(fullRehearsal){
  const {createRehearsedDatabase}=await import(pathToFileURL(path.join(houze,'scripts/dev-migration-rehearsal/rehearse.mjs')).href);
  houzeRehearsal=await createRehearsedDatabase();hdb=houzeRehearsal.db;
 } else hdb=await createNamedDb('athlete_houze_transfer_dev');
} catch(error){await db.close();throw error}

let server    ,houzeServer    ,child    ,serverLog='';
const fixture={athlete:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',athlete2:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',account:'11111111-1111-4111-8111-111111111111',account2:'22222222-2222-4222-8222-222222222222',external:'local-ledger-owner-a',external2:'local-ledger-owner-b'};
const secret=randomBytes(32).toString('hex');
const event=(id       ,rev=1,key='program:fixture-one',decision='interested',athlete=fixture.athlete,external=fixture.external)=>({schemaVersion:'1.0.0',eventId:id,idempotencyKey:`${id}:idem`,eventType:'recruiting.change.recorded',sourceApp:'athlete_houze',sourceEnvironment:'development',houzeAthleteId:athlete,externalAthleteId:external,changeKey:key,sourceRevision:rev,occurredAt:'2026-10-01T18:00:00.000Z',recruitingChange:{kind:'shortlist_decision',decision,programKey:key,programName:'Synthetic Football College'}});
async function admin(fn    ){await db.exec('RESET ROLE');try{return await fn();}finally{await db.exec('SET ROLE nil_recruiting_receiver')}}
async function current(key       ){return await admin(async()=> (await db.query('SELECT source_revision,nil_record_id,authorized_summary,updated_at,user_id FROM athlete_houze_recruiting_current WHERE houze_athlete_id=$1 AND change_key=$2',[fixture.athlete,key])).rows[0])}
async function count(id       ){return await admin(async()=>Number((await db.query('SELECT count(*) AS n FROM athlete_houze_recruiting_inbox WHERE event_id=$1',[id])).rows[0].n))}
try{
 evidence.sourceHashes={};
 for(const [root,files] of [[houze,['src/lib/recruiting-transfer/application.ts','src/lib/recruiting-transfer/pairing.ts','src/lib/recruiting-transfer/load-graph-projection.ts','src/lib/recruiting-transfer/contract.ts','src/lib/recruiting-transfer/deliver.ts','src/lib/recruiting-transfer/houze-outbox.ts','src/db/migrations/0039_recruiting_transfer_outbox.sql','src/db/migrations/0040_recruiting_transfer_bound_ack.sql','src/db/migrations/0041_recruiting_pairing_fences.sql']],[nil,['api/_lib/athleteHouzeRecruitingReceiver.ts','api/integrations/athlete-houze/recruiting-events.ts','vite.config.js','vite.config.ts']]])for(const file of files){evidence.sourceHashes[`${root===houze?'houze':'nil'}/${file}`]=createHash('sha256').update(await readFile(path.join(root,file))).digest('hex')}
 evidence.engine=(await db.query('select version(),current_database()')).rows[0];
 evidence.migrations=await migrateNil(db,nil);for(const f of evidence.migrations)evidence.sourceHashes[`nil/supabase/migrations/${f}`]=createHash('sha256').update(await readFile(path.join(nil,'supabase/migrations',f))).digest('hex');pass('All NIL application migrations applied unchanged',{count:evidence.migrations.length});
 const last=evidence.migrations.at(-1);await db.exec(await readFile(path.join(nil,'supabase/migrations',last),'utf8'));pass('Hardening migration replays idempotently');
 await db.query('INSERT INTO auth.users(id) VALUES($1),($2)',[fixture.account,fixture.account2]);
 await db.query('INSERT INTO athlete_houze_recruiting_links(houze_athlete_id,user_id,external_athlete_id) VALUES($1,$2,$3),($4,$5,$6)',[fixture.athlete,fixture.account,fixture.external,fixture.athlete2,fixture.account2,fixture.external2]);
 evidence.houzeMigrationSubset=['0000_init.sql','0013_recruiting_board_sessions.sql','0020_intelligence_spine.sql','0021_recruiting_fitmap.sql','0033_athlete_source_connections.sql','0039_recruiting_transfer_outbox.sql','0040_recruiting_transfer_bound_ack.sql','0041_recruiting_pairing_fences.sql','0042_recruiting_revocation_receipts.sql'];
 if(fullRehearsal){
  delete evidence.houzeMigrationSubset;
  evidence.houzeSchemaMode='complete_pinned_chain_with_explicit_0003_default_adapter';
  evidence.houzeRehearsal=houzeRehearsal.evidence;
  for(const entry of houzeRehearsal.evidence.source.migrations)evidence.sourceHashes[`houze/src/db/migrations/${entry.file}`]=entry.sha256;
  for(const file of ['scripts/dev-migration-rehearsal/rehearse.mjs','scripts/dev-migration-rehearsal/migration-hashes.json','src/db/migrations/meta/_journal.json'])evidence.sourceHashes[`houze/${file}`]=createHash('sha256').update(await readFile(path.join(houze,file))).digest('hex');
  pass('Complete pinned Houze SQL chain reconstructed with explicit transactional 0003 default adaptation',{migrationCount:houzeRehearsal.evidence.migrations.length,drizzleJournalWritten:false});
 } else {
  evidence.houzeSchemaMode='explicit_prerequisite_subset';
  for(const file of evidence.houzeMigrationSubset){const raw=await readFile(path.join(houze,'src/db/migrations',file),'utf8');try{await hdb.exec(raw)}catch(error){throw new Error(`${file}: ${error.message}`,{cause:error})};evidence.sourceHashes[`houze/src/db/migrations/${file}`]=createHash('sha256').update(raw).digest('hex')}
 }
 await hdb.query('INSERT INTO users(id,email,full_name) VALUES($1,$2,$3),($4,$5,$6)',[fixture.account,'local-a@example.invalid','Synthetic A',fixture.account2,'local-b@example.invalid','Synthetic B']);
 await hdb.query('INSERT INTO athletes(id,user_id,grad_year,display_name) VALUES($1,$2,2027,$3),($4,$5,2027,$6)',[fixture.athlete,fixture.account,'Synthetic A',fixture.athlete2,fixture.account2,'Synthetic B']);
 evidence.limitations=evidence.limitations.filter((x       )=>!x.startsWith('Houze uses'));evidence.limitations.push(fullRehearsal?'Houze uses the complete pinned SQL chain with an explicit 0003 default adapter in a disposable database; unadapted history, native execution and production migration remain unverified.':'Houze uses an explicit unchanged migration subset; full fresh-history replay failed at historical 0003 action_status default cast and remains unproven.');
 const queryable={unsafe:async(q       ,p      =[])=> (await hdb.query(q,hdb.native?p:p.map(x=>x&&typeof x==='object'?JSON.stringify(x):x))).rows};
 const {enqueueRecruitingChange,loadOutboxEvent,saveRecruitingSnapshot,restoreSnapshotToPending}=await import(pathToFileURL(path.join(houze,'src/lib/recruiting-transfer/houze-outbox.ts')).href);
 const {deliverOutboxEvent}=await import(pathToFileURL(path.join(houze,'src/lib/recruiting-transfer/deliver.ts')).href);
 const freePort=()=>new Promise        ((resolve,reject)=>{const s=createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const a=s.address()       ;s.close(()=>resolve(a.port))})});
 const dbPort=db.native?Number(new URL(db.receiverUrl).port||5432):await freePort(),httpPort=await freePort();
 if(db.native){await db.exec(`ALTER ROLE nil_recruiting_receiver LOGIN PASSWORD '${db.receiverPassword}'`);evidence.limitations=evidence.limitations.filter((x       )=>!x.startsWith('PGlite')&&!x.startsWith('Socket login'));evidence.nativeConcurrency='pending';}
 await db.exec('SET ROLE nil_recruiting_receiver');
 assert.equal((await db.query('select current_user')).rows[0].current_user,'nil_recruiting_receiver');
 if(!db.native){server=new PGLiteSocketServer({db,host:'127.0.0.1',port:dbPort,maxConnections:2});await server.start()}
 const targetUrl=`http://127.0.0.1:${httpPort}/api/integrations/athlete-houze/recruiting-events`;
 child=spawn(process.execPath,[path.join(nil,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(httpPort),'--strictPort'],{cwd:nil,env:{PATH:process.env.PATH,HOME:process.env.HOME,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,PATHEXT:process.env.PATHEXT,USERPROFILE:process.env.USERPROFILE,NODE_ENV:'development',NIL_ROSTER_RECRUITING_RECEIVER_MODE:'development',NIL_ROSTER_TRANSFER_DEV_URL:db.native?db.receiverUrl:`postgresql://nil_recruiting_receiver:local-only@127.0.0.1:${dbPort}/nil_roster_transfer_dev`,NIL_ROSTER_RECRUITING_HMAC_SECRET:secret},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',(b    )=>serverLog+=b.toString());child.stderr.on('data',(b    )=>serverLog+=b.toString());
 let ready=false;for(let i=0;i<120;i++){if(child.exitCode!==null)throw new Error('Vite exited: '+serverLog);try{const r=await fetch(targetUrl);if(r.status===405&&r.headers.get('x-ah-receiver')==='nil-roster-application'){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250))}assert(ready,'NIL Vite route ready');pass('Actual NIL Vite application route ready');
 const deliver=(id       ,opts    ={})=>deliverOutboxEvent(queryable,{eventId:id,targetUrl,expectedNilAccountId:fixture.account,secret,...opts});
 const post=async(e    ,raw        ,signatureBody        )=>{const body=raw??JSON.stringify(e),t=Math.floor(Date.now()/1000);const signature=createHmac('sha256',secret).update(`${t}.`).update(signatureBody??body).digest('hex');const res=await fetch(targetUrl,{method:'POST',headers:{'content-type':'application/json','x-ah-timestamp':String(t),'x-ah-signature':`sha256=${signature}`},body});return {status:res.status,body:await res.json()}};
 const e1=event('roundtrip-event-0001');await enqueueRecruitingChange(queryable,e1);assert.equal((await deliver(e1.eventId)).delivered,true);const first=await current(e1.changeKey);assert.equal(first.user_id,fixture.account);assert.deepEqual((await loadOutboxEvent(queryable,e1.eventId)).authorized_summary,first.authorized_summary);pass('Sender -> Vite receiver -> SQL commit -> bound Houze acknowledgement');
 const retry=await post(e1);assert.equal(retry.status,200);assert.equal(retry.body.duplicate,true);assert.equal(await count(e1.eventId),1);assert.deepEqual(await current(e1.changeKey),first);pass('Identical HTTP retry leaves one receipt and unchanged current row');
 const lost=event('lostack-event-0001',1,'program:lost-ack');await enqueueRecruitingChange(queryable,lost);assert.equal((await deliver(lost.eventId,{dropAck:true})).delivered,false);const committed=await current(lost.changeKey);assert.equal((await deliver(lost.eventId)).delivered,true);assert.deepEqual(await current(lost.changeKey),committed);assert.equal((await loadOutboxEvent(queryable,lost.eventId)).attempt_count,2);assert.equal(await count(lost.eventId),1);pass('Lost acknowledgement retry records two attempts and one NIL receipt');
 const conflict={...e1,recruitingChange:{...e1.recruitingChange,decision:'pass'}};assert.equal((await post(conflict)).status,409);await assert.rejects(()=>enqueueRecruitingChange(queryable,conflict),/conflicts/);assert.equal((await post({...conflict,eventId:'conflict-new-id-0001'})).status,409);assert.equal((await post({...e1,eventId:'cross-account-event1',houzeAthleteId:fixture.athlete2,externalAthleteId:fixture.external2})).status,409);assert.deepEqual(await current(e1.changeKey),first);pass('Event/idempotency conflicts rejected in sender and receiver, including other account');
 const high=event('higher-revision-0009',9,e1.changeKey,'hold');await enqueueRecruitingChange(queryable,high);assert.equal((await deliver(high.eventId)).delivered,true);const newer=await current(e1.changeKey);assert.equal(newer.source_revision,9);assert.equal(newer.nil_record_id,first.nil_record_id);pass('Higher revision applies while keeping stable NIL record identity');
 const stale=event('stale-revision-0002',2,e1.changeKey);await enqueueRecruitingChange(queryable,stale);assert.equal((await deliver(stale.eventId)).delivered,true);assert.deepEqual(await current(e1.changeKey),newer);assert.deepEqual((await loadOutboxEvent(queryable,stale.eventId)).authorized_summary,newer.authorized_summary);pass('Stale delivery stores newer NIL summary without overwrite');
 const equal=event('equal-revision-0009',9,e1.changeKey,'hold');assert.equal((await post(equal)).body.revisionOutcome,'current_revision_matches');assert.deepEqual(await current(e1.changeKey),newer);assert.equal((await post({...equal,eventId:'equal-conflicting-09',idempotencyKey:'equal-conflicting-09:idem',recruitingChange:{...equal.recruitingChange,decision:'pass'}})).status,409);pass('Equal revision matches accepted; changed content rejected');
 const rollback=event('rollback-snapshot-01',1,'program:rollback');await enqueueRecruitingChange(queryable,rollback);const snap=await saveRecruitingSnapshot(queryable,{athleteId:fixture.athlete,label:'local-outbox-only',event:rollback});await deliver(rollback.eventId);const rbHigh=event('rollback-newer-0009',9,rollback.changeKey,'hold');assert.equal((await post(rbHigh)).status,200);const rbBefore=await current(rollback.changeKey);await hdb.query('DELETE FROM recruiting_transfer_outbox WHERE event_id=$1',[rollback.eventId]);await restoreSnapshotToPending(queryable,snap.id);assert.equal((await deliver(rollback.eventId)).delivered,true);assert.deepEqual(await current(rollback.changeKey),rbBefore);pass('Outbox snapshot replay preserves newer NIL row',{scope:'Outbox row restore, not whole database backup restore'});
 assert.equal((await post(event('mapping-missing-001',1,'program:missing','hold','cccccccc-cccc-4ccc-8ccc-cccccccccccc'))).body.error,'mapping_missing');assert.equal((await post({...e1,eventId:'mapping-mismatch-01',idempotencyKey:'mapping-mismatch-01:idem',externalAthleteId:fixture.external2})).body.error,'mapping_mismatch');
 await admin(()=>db.query('UPDATE athlete_houze_recruiting_links SET revoked_at=now() WHERE houze_athlete_id=$1',[fixture.athlete]));assert.equal((await post(e1)).body.error,'mapping_revoked');await admin(()=>db.query('UPDATE athlete_houze_recruiting_links SET revoked_at=NULL WHERE houze_athlete_id=$1',[fixture.athlete]));pass('Missing, mismatched, revoked mapping denied before acknowledgement');
 const pretty=event('pretty-bytes-000001',1,'program:pretty');assert.equal((await post(pretty,JSON.stringify(pretty,null,2))).status,200);assert.equal((await post(pretty,JSON.stringify(pretty,null,2),JSON.stringify(pretty))).status,401);assert.equal((await post({...pretty,privateNotes:'not allowed'})).status,400);assert.equal((await post(null,'x'.repeat(70000))).status,413);pass('Original body signature, unknown fields and request size enforced');
 const parallel=event('parallel-post-00001',1,'program:parallel');const results=await Promise.all([post(parallel),post(parallel)]);assert(results.every(r=>r.status===200));assert.equal(await count(parallel.eventId),1);pass('Concurrent HTTP replay through serialized embedded SQL yields one receipt',{nativeConcurrencyProven:false});
 const unbound=event('legacy-unbound-0001',1,'program:unbound');
 await admin(async()=>{
  await db.query('INSERT INTO athlete_houze_recruiting_current(houze_athlete_id,change_key,event_id,source_revision,nil_record_id,authorized_summary) VALUES($1,$2,$3,1,gen_random_uuid(),$4::jsonb)',[fixture.athlete,unbound.changeKey,unbound.eventId,JSON.stringify({programKey:unbound.changeKey})]);
  await db.query('INSERT INTO athlete_houze_recruiting_inbox(id,event_id,idempotency_key,houze_athlete_id,external_athlete_id,change_key,source_revision,payload,authorized_summary) VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,1,$6::jsonb,$7::jsonb)',[unbound.eventId,unbound.idempotencyKey,fixture.athlete,fixture.external,unbound.changeKey,JSON.stringify(unbound),'{}']);
 });
 assert.equal((await post(unbound)).status,409);assert.equal((await post({...unbound,eventId:'unbound-new-event-01',idempotencyKey:'unbound-new-event-01:idem'})).body.error,'mapping_mismatch');assert.equal((await current(unbound.changeKey)).user_id,null);pass('Historical unbound rows stay inaccessible and are never automatically assigned');
 if(db.native){
  const {default:postgres}=await import('postgres');
  const badUrl=new URL(db.receiverUrl);badUrl.password='incorrect-credential';
  const bad=postgres(badUrl.toString(),{max:1,prepare:false,connect_timeout:5});
  try{await assert.rejects(()=>bad`SELECT 1`,error=>/authentication failed|28P01/i.test(`${error&&error.code||''} ${error&&error.message||error}`));pass('Incorrect receiver password is rejected');}
  finally{await bad.end({timeout:1}).catch(()=>{})}
  const one=postgres(db.receiverUrl,{max:1,prepare:false}),two=postgres(db.receiverUrl,{max:1,prepare:false});
  try{const pids=await Promise.all([one`SELECT pg_backend_pid() pid,current_user`,two`SELECT pg_backend_pid() pid,current_user`]);assert.notEqual(pids[0][0].pid,pids[1][0].pid);assert(pids.every(p=>p[0].current_user==='nil_recruiting_receiver'));
   const bad=new URL(db.receiverUrl);bad.password='incorrect-credential';const denied=postgres(bad.toString(),{max:1,prepare:false,connect_timeout:5});
   try{await assert.rejects(()=>denied`SELECT 1`,(error)=>error?.code==='28P01');pass('Incorrect receiver database credentials are rejected');}
   finally{await denied.end({timeout:1}).catch(()=>{})}
   const e=event('native-concurrent-01',1,'program:native-concurrent');const commits=await Promise.all([one`SELECT recruiting_private.commit_athlete_houze_recruiting_event(${one.json(e)}) ack`,two`SELECT recruiting_private.commit_athlete_houze_recruiting_event(${two.json(e)}) ack`]);assert.equal(await count(e.eventId),1);assert(commits.every(r=>r[0].ack.acknowledged===true));assert.equal(commits.filter(r=>r[0].ack.duplicate).length,1);evidence.nativeConcurrency='PASS';pass('Native independent receiver login connections commit identical events once',{backendPids:pids.map(p=>p[0].pid)});
  }finally{await one.end();await two.end()}
 }
 // Actual Houze application persistence, using synthetic already-authorized access.
 const houzePort=hdb.native?Number(new URL(hdb.receiverUrl).port||5432):await freePort();
 if(!hdb.native){houzeServer=new PGLiteSocketServer({db:hdb,host:'127.0.0.1',port:houzePort,maxConnections:3});await houzeServer.start()}
 const adminSource=hdb.native?new URL(process.env.RECRUITING_NATIVE_ADMIN_URL ):new URL(`postgresql://postgres:local-only@127.0.0.1:${houzePort}/postgres`);adminSource.pathname='/athlete_houze_transfer_dev';
 process.env.DATABASE_URL=adminSource.toString();process.env.AH_RECRUITING_TRANSFER_MODE='development';process.env.NIL_ROSTER_RECRUITING_TRANSFER_URL=targetUrl;process.env.APP_REPORT_HMAC_SECRET_NIL_ROSTER=secret;
 const appAthlete='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',appSession='ffffffff-ffff-4fff-8fff-ffffffffffff';
 await hdb.query('INSERT INTO athletes(id,user_id,grad_year,display_name) VALUES($1,$2,2027,$3)',[appAthlete,fixture.account,'Application Fixture']);
 await hdb.query('INSERT INTO recruiting_board_sessions(id,athlete_id,intake_snapshot_json) VALUES($1,$2,$3::jsonb)',[appSession,appAthlete,'{}']);
 await hdb.query(`INSERT INTO athlete_external_identities(athlete_id,source_app,external_athlete_id,status,linked_by,consented_at) VALUES($1,'nil_roster',$2,'linked','nil_roster_connect',now())`,[appAthlete,fixture.account]);
 await admin(()=>db.query('INSERT INTO athlete_houze_recruiting_links(houze_athlete_id,user_id,external_athlete_id) VALUES($1,$2,$3)',[appAthlete,fixture.account,fixture.account]));
 const {saveFitMapDecisionAndTransfer}=await import(pathToFileURL(path.join(houze,'src/lib/recruiting-transfer/application.ts')).href);
 const session    ={id:appSession,package:{best25Targets:[{id:'program:actual-application',organizationId:'college:actual-application',organizationName:'Application Fixture College',bestContactUrl:'https://example.invalid'},{id:'program:rollback-application',organizationId:'college:rollback-application',organizationName:'Rollback College',bestContactUrl:'https://example.invalid'}]}};
 const input    ={access:{userId:fixture.account,athleteId:appAthlete,via:'ownership'},session,targetId:'program:actual-application',decision:'keep',explanation:'private-never-exported'};
 const appResult=await saveFitMapDecisionAndTransfer(input);assert.equal(appResult.recruitingTransfer.status,'delivered');
 const appRows=(await hdb.query('SELECT status,payload,bound_ack FROM recruiting_transfer_outbox WHERE event_id=$1',[appResult.recruitingTransfer.eventId])).rows;assert.equal(appRows[0].status,'delivered');assert.equal(appRows[0].bound_ack.nilAccountId,fixture.account);assert(!JSON.stringify(appRows[0].payload).includes(input.explanation));assert.equal((await hdb.query('SELECT explanation FROM recruiting_fitmap_decisions WHERE recruiting_session_id=$1',[appSession])).rows[0].explanation,input.explanation);pass('Actual Houze application saves private FitMap decision and delivers projected recruiting event');
 await hdb.exec(`ALTER TABLE recruiting_transfer_outbox ADD CONSTRAINT proof_reject_rollback_program CHECK(payload->'recruitingChange'->>'programName'<>'Rollback College')`);
 await assert.rejects(()=>saveFitMapDecisionAndTransfer({...input,targetId:'program:rollback-application'}));assert.equal(Number((await hdb.query("SELECT count(*) n FROM recruiting_fitmap_decisions WHERE target_id='program:rollback-application'")).rows[0].n),0);await hdb.exec('ALTER TABLE recruiting_transfer_outbox DROP CONSTRAINT proof_reject_rollback_program');pass('Actual decision and outbox transaction rolls back together when enqueue fails');
 const required=createRequire(path.join(houze,'package.json'));const {drizzle}=required('drizzle-orm/postgres-js');const {default:postgres}=await import('postgres');const client=postgres(adminSource.toString(),{max:1,prepare:false});
 try{const {loadRecruitingGraphSummaries}=await import(pathToFileURL(path.join(houze,'src/lib/recruiting-transfer/load-graph-projection.ts')).href);const model=drizzle(client);const graph=await loadRecruitingGraphSummaries(model,appAthlete,'athlete_self');assert.equal(graph.length,1);assert(!JSON.stringify(graph).includes(input.explanation));assert.deepEqual(await loadRecruitingGraphSummaries(model,appAthlete,'coach'),[]);pass('Actual Graph SQL loader shows validated owner summary and hides coach audience');
 const {createNilRosterConnectIntent}=await import(pathToFileURL(path.join(houze,'src/lib/intelligence-spine/nil-roster-connect.ts')).href);const {completeDevelopmentNilRosterConnect,disconnectDevelopmentNilRosterAccount}=await import(pathToFileURL(path.join(houze,'src/lib/recruiting-transfer/pairing.ts')).href);
 const intent=await createNilRosterConnectIntent(model,{athleteId:fixture.athlete2,createdByUserId:fixture.account2});const paired=await completeDevelopmentNilRosterConnect({connectCode:intent.code,externalAthleteId:fixture.account2,backfillConsented:false});assert.equal(paired.ok,true);assert.equal((await completeDevelopmentNilRosterConnect({connectCode:intent.code,externalAthleteId:fixture.account,backfillConsented:false})).ok,false);await disconnectDevelopmentNilRosterAccount(fixture.account2,fixture.athlete2);assert((await hdb.query("SELECT disconnected_at FROM athlete_external_identities WHERE source_app='nil_roster' AND external_athlete_id=$1",[fixture.account2])).rows[0].disconnected_at);pass('Actual pairing consumes code once and disconnects its stored identity');
 const delayed=await createNilRosterConnectIntent(model,{athleteId:fixture.athlete,createdByUserId:fixture.account});const unlinkedAccount='99999999-9999-4999-8999-999999999999';await disconnectDevelopmentNilRosterAccount(unlinkedAccount);const fenced=await completeDevelopmentNilRosterConnect({connectCode:delayed.code,externalAthleteId:unlinkedAccount,backfillConsented:false});assert.equal(fenced.ok,false);assert.equal(fenced.errorCode,'CONNECT_CODE_USED');assert.equal(Number((await hdb.query('SELECT count(*) n FROM athlete_external_identities WHERE external_athlete_id=$1',[unlinkedAccount])).rows[0].n),0);pass('Actual disconnect fence blocks delayed first-time pairing before any identity exists');}finally{await client.end()}
 const other=event('other-account-00001',1,'program:other','hold',fixture.athlete2,fixture.external2);assert.equal((await post(other)).status,200);
 await db.exec('RESET ROLE');
 for(const role of ['anon','authenticated','service_role','nil_recruiting_receiver']){
  await db.exec(`SET ROLE ${role}`);
  await assert.rejects(()=>db.exec('INSERT INTO athlete_houze_recruiting_links(houze_athlete_id,user_id,external_athlete_id) VALUES(gen_random_uuid(),gen_random_uuid(),\'forged-owner\')'),/permission denied/);
  await assert.rejects(()=>db.exec('DELETE FROM athlete_houze_recruiting_current'),/permission denied/);
  await assert.rejects(()=>db.exec('UPDATE athlete_houze_recruiting_current SET source_revision=99'),/permission denied/);
  await assert.rejects(()=>db.exec('INSERT INTO athlete_houze_recruiting_current DEFAULT VALUES'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT public.commit_athlete_houze_recruiting_event($1::jsonb)',[JSON.stringify(e1)]),/permission denied/);
  if(role!=='authenticated')await assert.rejects(()=>db.exec('SELECT * FROM athlete_houze_recruiting_current'),/permission denied/);
  if(role==='nil_recruiting_receiver')await assert.rejects(()=>db.query('SELECT recruiting_private.commit_athlete_houze_recruiting_event($1::jsonb)',[JSON.stringify({...e1,unknownField:'rejected by SQL'})]),/invalid_event/);
  if(role!=='nil_recruiting_receiver')await assert.rejects(()=>db.query('SELECT recruiting_private.commit_athlete_houze_recruiting_event($1::jsonb)',[JSON.stringify(e1)]),/permission denied/);
  await db.exec('RESET ROLE');
 }
 await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[fixture.account]);await db.exec('SET ROLE authenticated');const owned=(await db.query('SELECT user_id FROM athlete_houze_recruiting_current')).rows;assert(owned.length>0);assert(owned.every((r    )=>r.user_id===fixture.account));const forbidden=(await db.query('SELECT user_id FROM athlete_houze_recruiting_current WHERE user_id=$1',[fixture.account2])).rows;assert.equal(forbidden.length,0);await db.exec('RESET ROLE');pass('Database grants deny untrusted writes and cross-account RLS reads',{ownRows:owned.length,otherRows:forbidden.length});
 evidence.status='PASS';evidence.completedAt=new Date().toISOString();
}catch(e    ){evidence.status='FAIL';evidence.error=e.stack;evidence.postgres={code:e.code??null,schema:e.schema??null,table:e.table??null,column:e.column??null,routine:e.routine??null,where:e.where??null,detail:e.detail??null,hint:e.hint??null,position:e.position??null};console.error(e.stack);if(e.table||e.where||e.detail)console.error(JSON.stringify(evidence.postgres));process.exitCode=1}
finally {
 const cleanupFailures=[];
 const cleanup=async(resource,close)=>{try{await close()}catch(error){cleanupFailures.push({resource,errorType:error?.name??'Error'})}};
 await cleanup('nil_http_process',async()=>{if(!child||child.exitCode!==null)return;child.on('error',()=>{});const stopped=new Promise(resolve=>child.once('exit',()=>resolve()));try{child.kill()}catch{}await Promise.race([stopped,new Promise(resolve=>setTimeout(resolve,2000))]);if(child.exitCode===null){try{child.kill()}catch{}}});
 await cleanup('houze_socket',async()=>{if(houzeServer)await houzeServer.stop()});
 await cleanup('nil_socket',async()=>{if(server){await server.stop();await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve))}});
 // Each database closes even if another server/database cleanup failed.
 await cleanup('nil_database',()=>db.close());
 await cleanup('houze_database',()=>hdb.close());
 if(cleanupFailures.length){evidence.status='FAIL';evidence.cleanupFailures=cleanupFailures;process.exitCode=1}
 await writeFile(path.join(out,'DATABASE_HTTP_EVIDENCE.json'),JSON.stringify(evidence,null,2));
 await writeFile(path.join(out,'nil-vite.log'),serverLog);
}
}
main().catch(e=>{console.error(e);process.exitCode=1});
