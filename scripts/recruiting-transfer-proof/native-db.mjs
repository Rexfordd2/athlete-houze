import postgres from 'postgres';
import {randomBytes} from 'node:crypto';

/** Fresh CI PostgreSQL service only. Never accepts a hosted address or an existing test DB. */
export async function createNativeDb(name){
 if(process.env.RECRUITING_NATIVE_ASSERTION!=='disposable_empty_instance')throw new Error('Explicit disposable native instance assertion required');
 if(!['nil_roster_transfer_dev','athlete_houze_transfer_dev'].includes(name))throw new Error('Unexpected test database name');
 const url=new URL(process.env.RECRUITING_NATIVE_ADMIN_URL??'');
 if(!['postgres:','postgresql:'].includes(url.protocol)||!['127.0.0.1','localhost'].includes(url.hostname)||url.pathname!=='/postgres'||url.username!=='postgres')throw new Error('Native proof requires loopback PostgreSQL admin database');
 const admin=postgres(url.toString(),{max:1,prepare:false,connect_timeout:5,onnotice:()=>{}});
 try{const existing=await admin`SELECT 1 FROM pg_database WHERE datname=${name}`;if(existing.length)throw new Error(`Refusing existing database ${name}`);await admin.unsafe(`CREATE DATABASE "${name}"`)}finally{await admin.end()}
 const named=new URL(url);named.pathname='/'+name;const sql=postgres(named.toString(),{max:1,prepare:false,connect_timeout:5,onnotice:()=>{}});
 const receiverPassword=randomBytes(24).toString('hex'),receiver=new URL(named);receiver.username='nil_recruiting_receiver';receiver.password=receiverPassword;
 // postgres.js describes `$n::jsonb` as jsonb and then JSON.stringifies the bound value.
 // A JSON string would become a jsonb string. Text OID 25 keeps that SQL cast in charge.
 // Other strings stay untyped so PostgreSQL can cast them to uuid and similar types.
 const bind=(query,parameters)=>parameters.map((value,index)=>typeof value==='string'&&new RegExp('\\$'+(index+1)+'(?!\\d)\\s*::\\s*jsonb\\b').test(query)?sql.types(value,25):value);
 return {native:true,receiverUrl:receiver.toString(),receiverPassword,async query(query,parameters=[]){const result=await sql.unsafe(query,bind(query,parameters));return {rows:Array.from(result),affectedRows:result.count,command:result.command}},async exec(query){return await sql.unsafe(query)},async close(){await sql.end()},nativeSql:sql};
}
