import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';import {createHash} from 'node:crypto';
import {createNamedDb,migrateNil} from './migration-probe.mjs';
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]??'workspace-evidence');await mkdir(out,{recursive:true});
const db=await createNamedDb('nil_roster_transfer_dev'),evidence={runtime:process.version,status:'RUNNING',checks:[],limitations:['PGlite PostgreSQL WASM: native multi-session concurrency not proven.','auth.users/auth.uid/roles are synthetic Supabase platform fixtures; real login/account session services not run.'],sourceHashes:{}};
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const pass=name=>{evidence.checks.push({name,status:'PASS'});console.log('PASS '+name)};
let currentOwner=null;
async function owner(id,role='authenticated'){currentOwner=id;await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id??'']);await db.exec(`SET ROLE ${role}`)}
const contact=(placeId,notes='first target')=>({placeId,starred:true,status:'Shortlisted',notes,lastContactedAt:null,createdAt:'2026-10-01T18:00:00Z',updatedAt:'2026-10-01T18:00:00Z',place:{name:'Synthetic Football College'}});
const target=async(c,importOnly=false,expected=currentOwner)=>(await db.query('SELECT public.save_recruiting_target($1::jsonb,$2,$3) AS saved',[JSON.stringify(c),importOnly,expected])).rows[0].saved;
const draft=(body='Initial draft',revision=0)=>({subject:'Synthetic football introduction',body,selectedRecipientIds:['synthetic-coach'],selectedClipId:'fixture-film',programId:'fixture-football',revision});
const saveDraft=async(d,rev,expected=currentOwner)=>(await db.query('SELECT public.save_recruiting_outreach_draft($1::jsonb,$2,$3) AS saved',[JSON.stringify(d),rev,expected])).rows[0].saved;
try{
 evidence.migrations=await migrateNil(db,root);for(const f of evidence.migrations)evidence.sourceHashes[f]=createHash('sha256').update(await readFile(path.join(root,'supabase/migrations',f))).digest('hex');
 if(db.native)evidence.limitations=evidence.limitations.filter(x=>!x.startsWith('PGlite'));
 evidence.engine=(await db.query('SELECT version(),current_database()')).rows[0];
 await db.query('INSERT INTO auth.users(id) VALUES($1),($2)',[a,b]);
 await db.query('INSERT INTO orgs(id,name,owner_id) VALUES($1,$2,$3)',[org,'Legacy Synthetic College',a]);
 await db.query('INSERT INTO user_targets(user_id,org_id,status,notes) VALUES($1,$2,$3,$4)',[a,org,'Contacted','Retain legacy target']);
 await owner(a);const saved=await target(contact('fixture-football'));assert.equal(saved.placeId,'fixture-football');assert.equal(saved.notes,'first target');
 const updated=await target(contact('fixture-football','updated target'));assert.equal(updated.notes,'updated target');assert.equal(Number((await db.query("SELECT count(*) AS n FROM user_targets WHERE client_id='fixture-football'")).rows[0].n),1);pass('Authenticated target create/update stores one owned record');
 assert.equal(await target(contact('fixture-football','stale browser import'),true),null);assert.equal((await db.query("SELECT notes FROM user_targets WHERE client_id='fixture-football'")).rows[0].notes,'updated target');pass('Explicit import skips existing target without overwrite');
 assert.equal(await target(contact('org:'+org,'stale legacy import'),true),null);const legacy=(await db.query('SELECT org_id,status,notes,client_id FROM user_targets WHERE org_id=$1',[org])).rows[0];assert.deepEqual(legacy,{org_id:org,status:'Contacted',notes:'Retain legacy target',client_id:null});pass('Existing organization target retained by import');
 const first=await saveDraft(draft(),0);assert.equal(first.revision,1);const second=await saveDraft(draft('Updated draft',1),1);assert.equal(second.revision,2);await assert.rejects(()=>saveDraft(draft('stale edit',1),1),/draft_conflict/);assert.equal((await db.query("SELECT payload->>'body' AS body FROM user_data WHERE data_type='recruiting_outreach_draft'")).rows[0].body,'Updated draft');pass('Draft revision increments and stale tab save is rejected');
 await owner(b);assert.equal((await db.query('SELECT * FROM user_targets')).rows.length,0);assert.equal((await db.query("SELECT * FROM user_data WHERE data_type='recruiting_outreach_draft'")).rows.length,0);await target(contact('fixture-football','Account B target'));assert.equal((await saveDraft(draft('Account B draft'),0)).revision,1);assert.equal((await db.query('SELECT user_id FROM user_targets')).rows[0].user_id,b);pass('Second account sees no first-account targets or drafts and owns separate records');
 const attack=await db.query('UPDATE user_targets SET notes=$1 WHERE user_id=$2',['overwrite owner A',a]);assert.equal(attack.affectedRows,0);await assert.rejects(()=>db.query('INSERT INTO user_targets(user_id,client_id,status,notes) VALUES($1,$2,$3,$4)',[a,'forged-owner','To Contact','bad']),/row-level security/);pass('Cross-account direct update and forged-owner insert blocked by RLS');
 await assert.rejects(()=>target(contact('switched-account'),false,a),/account_changed/);await assert.rejects(()=>saveDraft(draft('switched'),1,a),/account_changed/);pass('Expected-account binding prevents a mid-request account switch from writing under the new account');
 await owner(a);assert.equal((await db.query("SELECT payload->>'body' AS body FROM user_data WHERE data_type='recruiting_outreach_draft'")).rows[0].body,'Updated draft');await db.query("DELETE FROM user_targets WHERE client_id='fixture-football'");assert.equal((await db.query("SELECT * FROM user_targets WHERE client_id='fixture-football'")).rows.length,0);assert.equal((await db.query('SELECT * FROM user_targets WHERE org_id=$1',[org])).rows.length,1);pass('Owner deletion works without affecting legacy or other-account rows');
 await owner(b);assert.equal((await db.query("SELECT notes FROM user_targets WHERE client_id='fixture-football'")).rows[0].notes,'Account B target');
 for(const role of ['anon','service_role']){await owner(a,role);await assert.rejects(()=>target(contact('denied-rpc')),/permission denied/);await assert.rejects(()=>saveDraft(draft(),0),/permission denied/)}pass('Anonymous and service_role cannot call account-owned save RPCs');
 await owner(null);await assert.rejects(()=>target(contact('no-auth-uid')),/account_changed/);await assert.rejects(()=>saveDraft(draft(),0),/account_changed/);pass('Missing authenticated account identity fails closed');
 await owner(a);await assert.rejects(()=>target({...contact('forged-unknown'),user_id:b}),/invalid_target/);await assert.rejects(()=>saveDraft({...draft(),user_id:b},2),/invalid_draft/);pass('RPC payload cannot supply ownership or unknown top-level fields');
 await owner(a,'nil_recruiting_linker');
 const linkedAthlete='cccccccc-cccc-4ccc-8ccc-cccccccccccc',identity='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const state=async(user,status=null,generation=null)=>(await db.query('SELECT recruiting_private.recruiting_link_state($1,$2,$3) AS state',[user,status,generation])).rows[0].state;
 const bind=(user,generation)=>db.query('SELECT recruiting_private.bind_recruiting_account($1,$2,$3,$4)',[linkedAthlete,user,identity,generation]);
 const attempt=await state(a,'pending_connect');await bind(a,attempt.generation);assert.equal((await state(a)).status,'linked');
 const disconnect=await state(a,'pending_disconnect');await state(a,'disconnected',disconnect.generation);await assert.rejects(()=>bind(a,attempt.generation),/link_attempt_superseded/);
 await db.exec('RESET ROLE');assert((await db.query('SELECT revoked_at FROM athlete_houze_recruiting_links WHERE houze_athlete_id=$1',[linkedAthlete])).rows[0].revoked_at);pass('Disconnected pairing stays revoked and delayed old-generation bind is rejected');
 await owner(a,'nil_recruiting_linker');const fresh=await state(a,'pending_connect');await bind(a,fresh.generation);assert.equal((await state(a)).status,'linked');const otherAttempt=await state(b,'pending_connect');await assert.rejects(()=>bind(b,otherAttempt.generation),/mapping_conflict/);pass('Fresh pairing generation reactivates same owner and rejects another account');
 const requestAt=(await db.query('SELECT clock_timestamp()::text AS at')).rows[0].at;const revocationId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 const revoke=(id,time,athlete=linkedAthlete)=>db.query('SELECT recruiting_private.revoke_recruiting_account_from_houze($1,$2,$3,$4::timestamptz)',[athlete,a,id,time]);
 await revoke(revocationId,requestAt);await revoke(revocationId,requestAt);assert.equal((await state(a)).status,'disconnected');
 await assert.rejects(()=>revoke(revocationId,requestAt,'ffffffff-ffff-4fff-8fff-ffffffffffff'),/revocation_conflict/);
 const reconnected=await state(a,'pending_connect');await bind(a,reconnected.generation);await assert.rejects(()=>revoke(revocationId,requestAt),/revocation_superseded/);await assert.rejects(()=>revoke('dddddddd-dddd-4ddd-8ddd-ddddddddddd1',requestAt),/revocation_superseded/);assert.equal((await state(a)).status,'linked');pass('Reverse revocation retries are bound and stale signed requests cannot revoke a later pairing');
 await owner(a);await assert.rejects(()=>db.query('INSERT INTO user_data(user_id,data_type,payload) VALUES($1,$2,$3::jsonb)',[a,'recruiting_account_link_state',JSON.stringify({status:'linked'})]),/row-level security/);assert.equal((await db.query("UPDATE user_data SET payload='{}'::jsonb WHERE data_type='recruiting_account_link_state'")).affectedRows,0);assert.equal((await db.query("DELETE FROM user_data WHERE data_type='recruiting_account_link_state'")).affectedRows,0);pass('Authenticated account cannot forge, alter or delete server-owned pairing state');
 for(const role of ['anon','authenticated','service_role','nil_recruiting_receiver']){await owner(a,role);await assert.rejects(()=>state(a,'pending_connect'),/permission denied/);await assert.rejects(()=>bind(a,fresh.generation),/permission denied/)}pass('Only restricted linker role can execute pairing mutation functions');
 if(db.native){
  const {randomBytes}=await import('node:crypto');const {default:postgres}=await import('postgres');
  const linkerPassword=randomBytes(24).toString('hex'),receiverPassword=randomBytes(24).toString('hex');
  await db.exec('RESET ROLE');
  await db.exec(`ALTER ROLE nil_recruiting_linker LOGIN PASSWORD '${linkerPassword}'`);
  await db.exec(`ALTER ROLE nil_recruiting_receiver LOGIN PASSWORD '${receiverPassword}'`);
  const base=new URL(process.env.RECRUITING_NATIVE_ADMIN_URL);
  const linkUrl=new URL(base);linkUrl.username='nil_recruiting_linker';linkUrl.password=linkerPassword;linkUrl.pathname='/nil_roster_transfer_dev';
  const recvUrl=new URL(base);recvUrl.username='nil_recruiting_receiver';recvUrl.password=receiverPassword;recvUrl.pathname='/nil_roster_transfer_dev';
  const linker=postgres(linkUrl.toString(),{max:1,prepare:false,connect_timeout:5}),receiver=postgres(recvUrl.toString(),{max:1,prepare:false,connect_timeout:5});
  try{
   assert.equal((await linker`SELECT current_user AS role`)[0].role,'nil_recruiting_linker');
   assert.equal((await receiver`SELECT current_user AS role`)[0].role,'nil_recruiting_receiver');
   const bad=new URL(linkUrl);bad.password='incorrect-credential';const denied=postgres(bad.toString(),{max:1,prepare:false,connect_timeout:5});
   try{await assert.rejects(()=>denied`SELECT 1`,(error)=>error?.code==='28P01');}finally{await denied.end({timeout:1}).catch(()=>{})}
   await assert.rejects(()=>linker`SELECT recruiting_private.commit_athlete_houze_recruiting_event('{}'::jsonb)`,/permission denied/);
   await assert.rejects(()=>receiver`SELECT recruiting_private.recruiting_link_state(${a}::uuid,'pending_connect'::text,NULL::uuid)`,/permission denied/);
   pass('Native linker and receiver logins succeed, incorrect credentials fail, and each role lacks the other function');
  }finally{await linker.end();await receiver.end()}
 }
 evidence.status='PASS';
}catch(e){evidence.status='FAIL';evidence.error=e.stack;console.error(e.stack);process.exitCode=1}
finally{await db.close();await writeFile(path.join(out,'WORKSPACE_SQL_EVIDENCE.json'),JSON.stringify(evidence,null,2))}
