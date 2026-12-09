import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/high-rollers.js";
const M=globalThis.BL.rollerMotion;
const player=(id,x=-16,y=0,z=-28)=>({id,x,y,z,body:"Ooga",zone:"emberden"});
test("100k includes live stacks once, excludes pots and retries a racing cash-out",async()=>{
  const row={chips:99999,play:"{}",revision:1};
  const env={DB:{prepare:()=>({bind:()=>({first:async()=>({...row})})})},GAMES:{
    idFromName:name=>name,get:name=>({ownedStack:async(key,id,sid)=>{
      assert.equal(key,name);assert.equal(id,7);assert.equal(sid,"abc");
      return name==="poker:table-2:v1"?1500:500;
    }})
  }};
  assert.equal(await R.qualifies(env,7),false);
  row.chips=100000;assert.equal(await R.qualifies(env,7),true);
  row.play=JSON.stringify({"poker:table-2:v1":{sid:"abc",chips:8000},"blackjack:blackjack-1:v1":{sid:"abc",chips:6000}});
  row.chips=97999;assert.equal(await R.qualifies(env,7),false);
  row.chips++;assert.equal(await R.qualifies(env,7),true);
  env.GAMES.get=()=>({ownedStack:async()=>{row.revision++;row.play="{}";row.chips=99999;return 10000;}});
  assert.equal(await R.qualifies(env,7),false);
});
test("lift calls coalesce, seats are exclusive and a visit survives losing chips until return",()=>{
  const s=R.fresh(),players=new Map();
  const p=player(1),start=1000;
  assert.match(R.request(s,p,0,false,start),/100,000/);
  assert.equal(s.trip,null);
  for(let i=1;i<=4;i++){
    const r=player(i);
    players.set(i,r);
    assert.equal(R.request(s,r,0,true,start+i),"");
    assert.ok(R.guest(s,i));
    assert.ok(R.controlled(s,i));
    assert.ok(R.request(s,r,0,true,start+i));
  }
  assert.equal(new Set(s.trip.riders.map(r=>r.dx+"/"+r.dz)).size,4);
  assert.match(R.request(s,player(5),0,true,start+6),/full/);
  const restored=structuredClone(s),trip=restored.trip;
  const pose={},mid=trip.close+3750;
  M.cabin(trip,mid,pose);assert.equal(pose.y,7.6);assert.equal(pose.open,0);
  for(const rider of trip.riders){
    M.rider(trip,rider,mid,pose);assert.equal(pose.y,7.6);
    assert.equal(pose.x,-16+rider.dx);
  }
  R.disconnect(restored,2,mid);
  R.advance(restored,players,trip.end);
  assert.equal(restored.floor,15.2);
  const guest=players.get(1);
  assert.ok(R.deck(guest));assert.ok(R.guest(restored,1));
  guest.z=-36;
  assert.equal(R.request(restored,guest,15.2,false,trip.end),"");
  R.advance(restored,players,restored.trip.end);
  assert.equal(guest.y,0);assert.equal(R.guest(restored,1),undefined);
  assert.match(R.request(restored,guest,0,false,trip.end+14000),/100,000/);
  R.advance(restored,players,mid+30000);
  assert.equal(R.guest(restored,2),undefined);
  assert.equal(R.delay(restored,mid+30000),Infinity);
});
test("low intruders can evade, two guards reserve only one target, recovery survives a wake and clears the pane",()=>{
  const s=R.fresh(),p=player(7,-6,22,-50),players=new Map([[7,p]]);
  R.visit(s,p,false,1000);assert.equal(s.chase.length,0);
  p.y=15.2;p.z=-54;
  R.visit(s,p,false,1000);R.advance(s,players,1100);
  assert.equal(s.catch,null);
  p.z=-72;R.leave(s,p.id);R.advance(s,players,1200);
  assert.equal(s.catch,null);assert.equal(R.delay(s,1200),Infinity);
  p.z=-48.5;
  R.visit(s,p,false,2000);
  s.guards[1].z=s.guards[0].z;R.advance(s,players,2000);
  const held=s.catch;assert.equal(held.id,7);
  const pose={},late={};
  M.caught(held,held.release,pose);
  assert.deepEqual([pose.x,pose.z],[4.1,-39]);
  R.disconnect(s,p.id,held.release+1);
  const restored=structuredClone(s);
  M.caught(restored.catch,held.impact,late);M.caught(held,held.impact,pose);
  assert.deepEqual(late,pose);assert.equal(late.y,held.paneY);
  R.advance(restored,players,held.impact);assert.ok(restored.pane.broken);
  const event=restored.pane.event;
  R.advance(restored,players,held.land);
  assert.equal(restored.pane.event,event);
  M.caught(held,held.land+2000,pose);assert.equal(pose.tilt,Math.PI/2);
  R.advance(restored,players,held.end);
  assert.deepEqual([p.x,p.y,p.z,p.tilt],[4.5,0,-26,0]);
  assert.equal(restored.catch,null);
  const bystander=player(8,4.1,15.7,-27);players.set(8,bystander);
  R.advance(restored,players,restored.pane.repair);assert.ok(restored.pane.broken);
  bystander.z=-20;R.advance(restored,players,restored.pane.repair);
  assert.equal(restored.pane.broken,false);
  assert.equal(R.delay(restored,held.end+30000),Infinity);
});
