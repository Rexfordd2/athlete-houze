import {writeFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';import {spawn} from 'node:child_process';import {fileURLToPath, pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const args=process.argv.slice(2), houze=args[args.indexOf('--houze-root')+1],nil=args[args.indexOf('--nil-root')+1];
if(!args.includes('--houze-root')||!args.includes('--nil-root'))throw new Error('Provide --houze-root <recovered Houze repository> --nil-root <recovered NIL repository>');
const tmp=await mkdtemp(path.join(os.tmpdir(),'recruiting-tsconfig-')),config=path.join(tmp,'tsconfig.json');
await writeFile(config,JSON.stringify({compilerOptions:{target:'ES2022',module:'ESNext',moduleResolution:'bundler',baseUrl:path.resolve(houze),paths:{'@/*':['src/*']}}}));
const env={PATH:process.env.PATH,HOME:process.env.HOME||process.env.USERPROFILE,TMPDIR:os.tmpdir(),NODE_ENV:'development',TSX_TSCONFIG_PATH:config};
for (const name of ['SystemRoot','SYSTEMROOT','windir','TEMP','TMP','PATHEXT','ComSpec','COMSPEC','USERPROFILE']) if (process.env[name]) env[name]=process.env[name];
if (process.env.RECRUITING_NATIVE_ADMIN_URL) { env.RECRUITING_NATIVE_ADMIN_URL=process.env.RECRUITING_NATIVE_ADMIN_URL; env.RECRUITING_NATIVE_ASSERTION=process.env.RECRUITING_NATIVE_ASSERTION; }
const child=spawn(process.execPath,['--conditions=react-server','--import',pathToFileURL(path.join(here,'node_modules/tsx/dist/loader.mjs')).href,path.relative(process.cwd(),path.join(here,'verify.mjs')),...args],{stdio:'inherit',env});
child.on('exit',code=>process.exitCode=code??1);
