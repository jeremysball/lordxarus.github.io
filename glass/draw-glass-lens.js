/**
 * Apply Astra's sampled lens over an existing Canvas 2D scene.
 * Geometry is in CSS pixels; source ImageData and destination share backing-pixel
 * alignment. This does not clear the canvas, change transforms, or draw UI.
 */
const integrals=new WeakMap();
export function drawGlassLens(ctx,source,{x,y,width,height,pixelRatio=1,mode='refractive',shape='plate',edge='legacy',reflection=null,tint=null,support=1,refraction=1}){
  if (![x,y,width,height,pixelRatio].every(Number.isFinite) || width<=0 || height<=0 || pixelRatio<=0)
    throw new RangeError('Lens geometry and pixel ratio must be finite with positive dimensions and scale');
  if(!Number.isFinite(refraction)||refraction<0||refraction>2)
    throw new RangeError('Expected refraction between 0 and 2');
  if (mode!=='refractive' && mode!=='solid') throw new RangeError('Unknown glass lens mode');
  if (!['plate','capsule','round'].includes(shape)) throw new RangeError('Unknown glass lens shape');
  if (edge!=='legacy' && edge!=='smooth') throw new RangeError('Unknown glass lens edge');
  if (reflection && (reflection.length!==3 || !Array.from(reflection).every(c=>Number.isFinite(c)&&c>=0&&c<=255)))
    throw new RangeError('Reflection must be an RGB triple');
  const smooth=edge==='smooth';
  const sw=source.width,sh=source.height,src=source.data;
  if (!Number.isSafeInteger(sw)||!Number.isSafeInteger(sh)||sw<1||sh<1||src?.length!==sw*sh*4)
    throw new RangeError('Expected non-empty RGBA ImageData');
  const solid=mode==='solid';
  const cx=x+width/2,cy=y+height/2,ratio=pixelRatio;
  const radius=Math.min(width,height)/2;
  const a=shape==='round'?radius:width/2,b=shape==='round'?radius:height/2;
  const r=shape==='plate'?Math.min(17,a,b):radius;
  const left=Math.floor((cx-a-2)*ratio),top=Math.floor((cy-b-2)*ratio);
  const x0=Math.max(0,left),y0=Math.max(0,top);
  const w=Math.min(ctx.canvas.width,left+Math.ceil((2*a+4)*ratio))-x0;
  const h=Math.min(ctx.canvas.height,top+Math.ceil((2*b+4)*ratio))-y0;
  if(w<=0||h<=0)return false;
  const tile=ctx.getImageData(x0,y0,w,h);
  let cache=integrals.get(source);
  if(smooth&&!solid&&!cache){
    // Twice the trapezoidal integral of the bilinear x reconstruction, for immutable source snapshots.
    cache = new Uint32Array(sw*sh*3);
    for(let yy=0;yy<sh;yy++){
      const row=yy*sw;
      for(let xx=1;xx<sw;xx++){
        const p=(row+xx)*4,d=(row+xx)*3;
        for(let c=0;c<3;c++)cache[d+c]=cache[d+c-3]+src[p+c-4]+src[p+c];
      }
    }
    integrals.set(source,cache);
  }

  const stride=sw*4, maxU=Math.max(0,sw-1.001),maxV=Math.max(0,sh-1.001);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(x0+i+.5)/ratio-cx,y=(y0+j+.5)/ratio-cy;
    const qx=Math.abs(x)-a+r,qy=Math.abs(y)-b+r;
    const qxp=Math.max(qx,0),qyp=Math.max(qy,0);
    const l=smooth?(qxp&&qyp?Math.hypot(qxp,qyp):qxp+qyp):Math.hypot(qxp,qyp);
    const d=r-l-Math.min(Math.max(qx,qy),0);
    // Signed distance in CSS pixels; feather only the boundary pixel, not the content.
    const coverage=smooth?Math.max(0,Math.min(1,d*ratio+.5)):+(d>=0);
    if(!coverage)continue;
    const depth=Math.max(0,d),idx=4*(j*w+i),bevel=Math.exp(-depth/7);
    const decay=Math.exp(-depth/2.7),profile=.18+.42*bevel;
    const power=(1-decay)*profile*refraction;
    const u=Math.min(maxU,Math.max(0,(cx+x*(1-power))*ratio-.5));
    const v=Math.min(maxV,Math.max(0,(cy+y*(1-power))*ratio-.5));
    const px=Math.floor(u),py=Math.floor(v),fx=u-px,fy=v-py;
    const p=(py*sw+px)*4,sx=px+1<sw?4:0,sy=py+1<sh?stride:0;
    // The legacy normal picks a different face abruptly along the interior diagonal.
    // Smooth falloff uses an analytic normal and fades axis switching in the fillet.
    const mix=Math.max(0,Math.min(1,.5+(qx-qy)/5));
    const normalX=qxp,normalY=qyp,nlen=l;
    const plane=smooth?Math.max(0,Math.min(1,nlen/4)):0;
    const legacyX=qx>0&&qy>0?Math.max(qx,0)/Math.hypot(qx,qy):+(qx>=qy);
    const legacyY=qx>0&&qy>0?Math.max(qy,0)/Math.hypot(qx,qy):+(qy>qx);
    const nx=smooth?mix*(1-plane)+(nlen?normalX/nlen:0)*plane:legacyX;
    const ny=smooth?(1-mix)*(1-plane)+(nlen?normalY/nlen:0)*plane:legacyY;
    const light=smooth?
      -.56*Math.max(-1,Math.min(1,x/3))*nx-.85*Math.max(-1,Math.min(1,y/3))*ny:
      -.56*Math.sign(x)*nx-.85*Math.sign(y)*ny;
    // Broader lobe reduces a single subpixel going highlight → black → highlight.
    // A strong bevel can map a single pixel across several fine bars in the source.
    // Integrate only that undersampled horizontal footprint; leave the rim and flat lens alone.
    const slope=depth<9&&nx>0?(decay/2.7*profile-(1-decay)*.42*bevel/7)*refraction:0;
    const stretch=Math.abs(1-power+Math.abs(x)*slope*nx);
    const footprint=smooth&&!solid?Math.min(7,Math.max(0,stretch-1.15)):0;
    // Reuse tap coordinates and fractions across RGB; allocate nothing for the flat lens.
    let k0=0,k1=0,f0=0,f1=0,sg0=0,sg1=0,p0=0,p1=0,inv=0;
    if(footprint>.15){
      const half=Math.min(7,stretch*support)*.5;
      const aa=Math.max(0,u-half),bb=Math.min(maxU,u+half);
      let i0=Math.floor(aa),i1=Math.floor(bb);
      f0=aa-i0;f1=bb-i1; sg0=f0*f0*.5;sg1=f1*f1*.5;
      const row=py*stride;
      k0=row+i0*4;k1=row+i1*4;p0=(py*sw+i0)*3;p1=(py*sw+i1)*3;
      inv=bb>aa?1/(bb-aa):0;
    }
    const rim=smooth?Math.exp(-((depth-1.35)**2)/2.7):Math.max(0,1-Math.abs(d-.72)/.9);
    for(let c=0;c<3;c++){
      let base=solid?(c===0?57:c===1?63:56):
        (1-fy)*(src[p+c]*(1-fx)+src[p+c+sx]*fx)+fy*(src[p+c+sy]*(1-fx)+src[p+c+sy+sx]*fx);
      if(inv){
        const blend=Math.min(1,footprint*.45);
        const j0=k0+c,j1=k1+c, q0=p0+c,q1=p1+c;
        const sy3=sy?sw*3:0;
        const low=(cache[q1]-cache[q0])*.5+(f1-sg1)*src[j1]+sg1*src[j1+4]-(f0-sg0)*src[j0]-sg0*src[j0+4];
        const high=(cache[q1+sy3]-cache[q0+sy3])*.5+(f1-sg1)*src[j1+sy]+sg1*src[j1+sy+4]-(f0-sg0)*src[j0+sy]-sg0*src[j0+sy+4];
        const average=((1-fy)*low+fy*high)*inv;
        base=base*(1-blend)+average*blend;
      }
      const transmitted=tint&&!solid?base*(1-(1-tint[c])*Math.min(1,.42+depth/23)):base;
      const value=transmitted+(solid?0:6+light*bevel*34)+rim*(smooth?35+light*79:58+light*118)+
        (solid?0:Math.exp(-((depth-5)**2)/5)*(-light)*26)+
        (reflection && !solid ? (reflection[c]-90)*Math.max(0,.35+light*.35)*rim*.46 : 0);
      tile.data[idx+c]=tile.data[idx+c]*(1-coverage)+value*coverage;
    }
  }
  ctx.putImageData(tile,x0,y0);
  return true;
}
