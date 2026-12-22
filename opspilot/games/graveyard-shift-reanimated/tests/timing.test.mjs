import test from 'node:test';
import assert from 'node:assert/strict';
import {frameSlices,pixelLimit} from '../src/timing.js';
test('lower FPS keeps the same run clock while hit detection stays bounded',()=>{
  for(const fps of [7,10,15,20,30,60,144]){
    const {dt,steps}=frameSlices(1/fps);
    assert.ok(dt<=.043 && steps<=4);
    assert.ok(Math.abs(fps*dt*steps-1)<1e-6);
  }
  for(const value of [-1,NaN,Infinity,12]){
    const {dt,steps}=frameSlices(value);
    assert.ok(dt>=0&&dt*steps<=.16);
  }
});
test('a high density panel never multiplies a medium game into an 8K render',()=>{
  assert.ok(pixelLimit('medium',3840,2160,2)**2*3840*2160<=1450001);
  assert.equal(pixelLimit('high',1280,720,2),1.75);
});
