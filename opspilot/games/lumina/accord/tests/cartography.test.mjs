import test from 'node:test'
import assert from 'node:assert/strict'
import {chartPoint,chart} from '../src/cartography.js'
import {ports} from '../src/sea.js'
import {join,createWorld,command} from '../src/sim.js'
import {dock} from '../src/map.js'
import {districts} from '../src/districts.js'

test('Chart taps resolve the same port and merchant through display scaling and ward offsets',()=>{
 const targets=[
  {frame:{unit:438/252,zMid:1},points:ports},
  ...districts.map(d=>({frame:{unit:6,zMid:d.z,xMid:d.x},points:d.merchants.map(m=>m.stall)}))
 ]
 for(const width of [246,337,408,chart.ratio*chart.width]){
  const rect={width,height:width*chart.height/chart.width,left:15,top:82}
  for(const {frame,points} of targets){
   for(const {x,z} of points){
    const clientX=rect.left+rect.width*(.5+(x-(frame.xMid||0))*frame.unit/chart.width)
    const clientY=rect.top+rect.height*(.5+(z-frame.zMid)*frame.unit/chart.height)
    const q=chartPoint({clientX,clientY},rect,frame)
    assert.ok(Math.hypot(q.x-x,q.z-z)<1e-9)
   }
  }
 }
})

test('Willowstead skiffs can launch with weapons drawn',()=>{
 const w=createWorld(),p=join(w,7,{zone:'settlement',...dock,mode:'fight'})
 assert.equal(p.mode,'fight')
 command(w,p.id,{type:'act',action:'boat',id:'dock'})
 assert.equal(p.zone,'sea')
 assert.equal(p.mode,'farm')
})
