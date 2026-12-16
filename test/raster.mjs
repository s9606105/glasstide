// Software rasterizer: flat-shaded z-buffer render of the scene so poses/layout can be checked without a GPU.
import { PNG } from '/tmp/soulsdeps/node_modules/pngjs/lib/png.js';
import fs from 'fs';
export function render(THREE, g, file, W=640, H=360, camOverride, gain=1) {
  const scene=g.scene, cam=camOverride||g.camera; cam.aspect=W/H; cam.updateProjectionMatrix(); scene.updateMatrixWorld(true); cam.updateMatrixWorld(true);
  const vp=new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const col=new Float32Array(W*H*3), z=new Float32Array(W*H).fill(Infinity);
  const sky=[0.30,0.42,0.47]; for(let i=0;i<W*H;i++){const y=Math.floor(i/W)/H; col[i*3]=0.12+0.2*y; col[i*3+1]=0.15+0.27*y; col[i*3+2]=0.28+0.2*y;}
  const L=new THREE.Vector3(-30,45,20).normalize(); const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3(),t1=new THREE.Vector3(),t2=new THREE.Vector3();
  const pa=new THREE.Vector4(),pb=new THREE.Vector4(),pc=new THREE.Vector4(); const cc=new THREE.Color();
  scene.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh) return; let v=o; while(v){ if(!v.visible||v.userData.noRaster) return; v=v.parent; }
    const geo=o.geometry, pos=geo.attributes.position, idx=geo.index, vc=geo.attributes.color, m=o.material, mw=o.matrixWorld;
    const base=m.color?m.color:new THREE.Color(1,1,1), em=m.emissive?m.emissive.clone().multiplyScalar(m.emissiveIntensity??1):new THREE.Color(0,0,0);
    const cnt=idx?idx.count:pos.count;
    for(let i=0;i<cnt;i+=3){
      const i0=idx?idx.getX(i):i,i1=idx?idx.getX(i+1):i+1,i2=idx?idx.getX(i+2):i+2;
      a.fromBufferAttribute(pos,i0).applyMatrix4(mw); b.fromBufferAttribute(pos,i1).applyMatrix4(mw); c.fromBufferAttribute(pos,i2).applyMatrix4(mw);
      n.crossVectors(t1.subVectors(b,a),t2.subVectors(c,a)).normalize();
      const d=Math.max(0,n.dot(L)); const hemi=0.45+0.25*n.y;
      if(vc){cc.setRGB((vc.getX(i0)+vc.getX(i1)+vc.getX(i2))/3,(vc.getY(i0)+vc.getY(i1)+vc.getY(i2))/3,(vc.getZ(i0)+vc.getZ(i1)+vc.getZ(i2))/3);} else cc.copy(base);
      const sh=(hemi+d*0.75)*gain; const r=Math.min(1,cc.r*sh+em.r*0.6),gg=Math.min(1,cc.g*sh+em.g*0.6),bb=Math.min(1,cc.b*sh+em.b*0.6);
      pa.set(a.x,a.y,a.z,1).applyMatrix4(vp); pb.set(b.x,b.y,b.z,1).applyMatrix4(vp); pc.set(c.x,c.y,c.z,1).applyMatrix4(vp);
      if(pa.w<0.1||pb.w<0.1||pc.w<0.1) continue;
      const P=[pa,pb,pc].map(p=>[(p.x/p.w*0.5+0.5)*W,(1-(p.y/p.w*0.5+0.5))*H,p.w]);
      const minX=Math.max(0,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),maxX=Math.min(W-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0])));
      const minY=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),maxY=Math.min(H-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])));
      if(maxX-minX>W*2) continue;
      const area=(P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[2][0]-P[0][0])*(P[1][1]-P[0][1]); if(Math.abs(area)<1e-6) continue;
      for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++){
        const px=x+0.5,py=y+0.5;
        const w0=((P[1][0]-px)*(P[2][1]-py)-(P[2][0]-px)*(P[1][1]-py))/area, w1=((P[2][0]-px)*(P[0][1]-py)-(P[0][0]-px)*(P[2][1]-py))/area, w2=1-w0-w1;
        if(w0<0||w1<0||w2<0) continue;
        const dep=w0*P[0][2]+w1*P[1][2]+w2*P[2][2]; const k=y*W+x; if(dep>=z[k]) continue; z[k]=dep;
        const f=Math.min(1,Math.max(0,(dep-30)/105));
        col[k*3]=r*(1-f)+sky[0]*f; col[k*3+1]=gg*(1-f)+sky[1]*f; col[k*3+2]=bb*(1-f)+sky[2]*f;
      }
    }
  });
  const png=new PNG({width:W,height:H}); for(let i=0;i<W*H;i++){png.data[i*4]=Math.min(255,Math.pow(col[i*3],0.85)*255);png.data[i*4+1]=Math.min(255,Math.pow(col[i*3+1],0.85)*255);png.data[i*4+2]=Math.min(255,Math.pow(col[i*3+2],0.85)*255);png.data[i*4+3]=255;}
  fs.writeFileSync(file, PNG.sync.write(png));
}
