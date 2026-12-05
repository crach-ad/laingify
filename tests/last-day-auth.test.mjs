import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import * as model from '../lib/last-day/model.ts';
const source=ts.transpileModule(readFileSync(new URL('../lib/last-day/auth.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture({learner=true,staff=true,email='crachad@lainglaing.com',orgId='org',classOrg='org',rostered=true,assigned=true}={}){
 const prisma={instructor:{findUnique:async()=>({id:'person',email,orgId,accessOrgs:[]})},class:{findUnique:async()=>({id:'class',orgId:classOrg,org:{name:'IgniteHer'}})},rosterEntry:{findUnique:async({where})=>{assert.deepEqual(where.classId_learnerId,{classId:'class',learnerId:'person'});return rostered?{learner:{id:'person'},class:{id:'class',org:{name:'IgniteHer'},modules:assigned?[{module:{title:model.MODULE_TITLE,board:'last-day'}}]:[]}}:null;}}};
 const dependencies={'@/lib/session':{getSession:async()=>learner?{learnerId:'person',classId:'class',via:'roster'}:null,getInstructorSession:async()=>staff?{instructorId:'person'}:null},'@/lib/db':{prisma},'./model':model};const exports={};new Function('require','exports',source)(name=>dependencies[name],exports);return exports;
}
test('existing classroom sign-in opens wrap-up without a second code or session',async()=>{
 const ctx=await fixture({staff:false}).learnerContext();assert.equal(ctx.learner.id,'person');
});
test('signed-out users, nonmembers and unassigned classes remain denied',async()=>{
 assert.equal(await fixture({learner:false}).learnerContext(),null);
 assert.equal(await fixture({rostered:false}).learnerContext(),null);
 assert.equal(await fixture({assigned:false}).learnerContext(),null);
 assert.equal(await fixture({staff:false}).staffContext('class'),null);
});
test('normal staff sessions preserve director-only survey access and classroom boundaries',async()=>{
 assert.equal((await fixture().staffContext('class')).director,true);
 assert.equal((await fixture({email:'other@example.test'}).staffContext('class')).director,false);
 assert.equal(await fixture({classOrg:'other'}).staffContext('class'),null);
});
