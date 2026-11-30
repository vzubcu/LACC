import test from 'node:test';
import assert from 'node:assert/strict';
import {checkSchema,checkValue} from '../skills/lean-tool-execution/scripts/lte-engine.mjs';
test('extended constraints enforced by actual schema validator',()=>{
 const s={type:'object',properties:{id:{type:'integer',minimum:1,maximum:5},name:{type:'string',minLength:1,maxLength:4},items:{type:'array',minItems:1,maxItems:2,items:{type:'number',exclusiveMinimum:0}}},required:['id','name','items'],additionalProperties:false,minProperties:3,maxProperties:3};
 checkSchema(s);checkValue(s,{id:1,name:'😀',items:[1]});
 for(const v of [{id:0,name:'x',items:[1]},{id:2,name:'12345',items:[1]},{id:2,name:'x',items:[]},{id:2,name:'x',items:[0]}])assert.throws(()=>checkValue(s,v));
 assert.throws(()=>checkSchema({type:'string',pattern:'x'}));assert.throws(()=>checkSchema({type:'string',minLength:5,maxLength:1}));
});
