import {PGlite} from '@electric-sql/pglite';
import {mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
export async function createNamedDb(name) {
 if(process.env.RECRUITING_NATIVE_ADMIN_URL){const {createNativeDb}=await import('./native-db.mjs');return createNativeDb(name)}
 const dir=await mkdtemp(path.join(os.tmpdir(),'recruiting-db-'));
 let db=await PGlite.create({dataDir:dir});
 await db.exec(`CREATE DATABASE ${name}`);await db.close();
 return await PGlite.create({dataDir:dir,database:name});
}
export async function migrateNil(db,root) {
 // Supabase platform fixtures only; application tables come from unchanged migrations.
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;
 CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,email text);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 GRANT USAGE ON SCHEMA auth TO authenticated,anon,service_role;
 GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated,anon,service_role;`);
 const dir=path.join(root,'supabase/migrations'), applied=[];
 for(const file of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort()) {
  const sql=await readFile(path.join(dir,file),'utf8');
  try{await db.exec(sql);applied.push(file);}catch(e){throw new Error(`${file}: ${e.message}`,{cause:e});}
 }
 return applied;
}
if(process.argv[1]?.endsWith('migration-probe.mjs')) {
 const db=await createNamedDb('nil_roster_transfer_dev');
 try {console.log(JSON.stringify({applied:await migrateNil(db,process.argv[2]),engine:(await db.query('select version(), current_database()')).rows},null,2));}
 finally{await db.close();}
}
