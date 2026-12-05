import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import * as model from '../lib/last-day/model.ts';
const source=ts.transpileModule(readFileSync(new URL('../lib/last-day/auth.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture({cookie='server-token',expired=false,role='staff',email='crachad@lainglaing.com',orgId='org',classOrg='org',rostered=true}={}){
 let hash;
 const prisma={lastDaySession:{findUnique:async({where})=>{hash=where.tokenHash;return cookie==='server-token'?{subjectId:'person',role,classId:'class',expiresAt:new Date(Date.now()+(expired?-1000:100000))}:null;}},instructor:{findUnique:async()=>({id:'person',email,orgId,accessOrgs:[]})},class:{findUnique:async()=>({id:'class',orgId:classOrg,org:{name:'IgniteHer'}})},rosterEntry:{findUnique:async()=>rostered?{learner:{id:'person'},class:{id:'class',org:{name:'IgniteHer'},modules:[{module:{title:model.MODULE_TITLE,board:'last-day'}}]}}:null}};
 const dependencies={'next/headers':{cookies:async()=>({get:()=>cookie?{value:cookie}:undefined})},'node:crypto':crypto,'@/lib/db':{prisma},'./model':model};const exports={};new Function('require','exports',source)(name=>dependencies[name],exports);return {...exports,hash:()=>hash};
}
test('private access rejects missing, forged, expired and wrong-role tokens',async()=>{
 for(const options of [{cookie:''},{cookie:'{"instructorId":"person"}'},{expired:true},{role:'learner'}])assert.equal(await fixture(options).staffContext('class'),null);
 const f=fixture();assert.ok(await f.staffContext('class'));assert.equal(f.hash(),crypto.createHash('sha256').update('server-token').digest('hex'));
});
test('director permissions require both an allowlisted account and classroom access',async()=>{
 assert.equal((await fixture().staffContext('class')).director,true);
 assert.equal((await fixture({email:'other@example.test'}).staffContext('class')).director,false);
 assert.equal(await fixture({classOrg:'other'}).staffContext('class'),null);
});
test('learner private access requires current roster membership and assigned wrap-up module',async()=>{
 assert.ok(await fixture({role:'learner'}).learnerContext());
 assert.equal(await fixture({role:'learner',rostered:false}).learnerContext(),null);
});

test('unlock strips signed-session metadata before Prisma compound identity lookups', async () => {
 const code=ts.transpileModule(readFileSync(new URL('../app/api/last-day/[action]/route.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const identity={learnerId:'learner',classId:'class'};let issued=false;
 const prisma={rosterEntry:{findUnique:async({where})=>{assert.deepEqual(where.classId_learnerId,identity);return {class:{org:{name:'IgniteHer'}}};}},$queryRaw:async()=>[],lastDayAccess:{findUnique:async({where})=>{assert.deepEqual(where.learnerId_classId,identity);return {pin:'123456',failedAttempts:0,lockedUntil:null};},update:async({where})=>{assert.deepEqual(where.learnerId_classId,identity);}}};prisma.$transaction=fn=>fn(prisma);
 const deps={'node:crypto':crypto,'@/lib/db':{prisma},'@/lib/session':{getSession:async()=>({...identity,via:'roster'})},'@/lib/last-day/auth':{issueWrapSession:async()=>{issued=true;}},'@/lib/last-day/server':{reply:(body,status=200)=>Response.json(body,{status})},'@/lib/last-day/model':model,'@/lib/completion':{}};
 const api={};new Function('require','exports',code)(name=>deps[name],api);
 const response=await api.POST(new Request('https://example.test/api/last-day/unlock',{method:'POST',headers:{origin:'https://example.test'},body:JSON.stringify({pin:'123456'})}),{params:Promise.resolve({action:'unlock'})});
 assert.equal(response.status,200);assert.equal(issued,true);
});
