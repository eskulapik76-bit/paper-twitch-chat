(() => {
  const FRAME_MS = 1000 / 15, DURATION = 1100, COLS = 12, ROWS = 8;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const textureNames = ['grid','ruled','kraft','parchment','ledger','dot','linen','deckle'];
  let variantIndex = 0;
  const active = new Set();
  const removalObserver = new MutationObserver(() => {
    for (const cancel of active) if (!cancel.card.isConnected) cancel();
  });
  removalObserver.observe(document.documentElement, {childList:true,subtree:true});

  function paintTexture(ctx,w,h,kind,seed) {
    const palettes=[['#e3dfcb','#74879a'],['#f1ead8','#71869a'],['#c5a77e','#725b43'],['#ead9b7','#896c4d'],['#e7e1d2','#6f8391'],['#eee7d5','#887b64'],['#e9e2d0','#9b8b70'],['#e9dfc8','#806d53']];
    const [paper,ink]=palettes[kind]; ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);ctx.lineWidth=.7;
    if(kind===0||kind===4){ctx.strokeStyle=ink+'40';for(let x=0;x<=w;x+=22){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=0;y<=h;y+=22){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}}
    else if(kind===1){ctx.strokeStyle=ink+'55';for(let y=21;y<h;y+=22){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}ctx.strokeStyle='#a95e5680';ctx.beginPath();ctx.moveTo(26,0);ctx.lineTo(26,h);ctx.stroke();}
    else if(kind===5){ctx.fillStyle=ink+'60';for(let y=7;y<h;y+=14)for(let x=7;x<w;x+=14){ctx.beginPath();ctx.arc(x,y,.8,0,Math.PI*2);ctx.fill();}}
    else if(kind===6){ctx.strokeStyle=ink+'18';for(let x=-h;x<w;x+=5){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+h,h);ctx.stroke();}for(let x=0;x<w+h;x+=7){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x-h,h);ctx.stroke();}}
    if(kind===3||kind===7){const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#fff4');g.addColorStop(.5,'#57452a10');g.addColorStop(1,'#fff3');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
    let n=seed|0;for(let i=0;i<Math.min(1800,w*h/6);i++){n=(n*1664525+1013904223)|0;const x=(n>>>0)%Math.max(1,w);n=(n*1664525+1013904223)|0;const y=(n>>>0)%Math.max(1,h);ctx.fillStyle=(n&1)?'#51442b0b':'#ffffff18';ctx.fillRect(x,y,1,1);}
  }

  function animatePaper(card) {
    if(!(card instanceof Element)||!card.isConnected)return;
    const content=card.querySelector('.message-content');if(!content)return;
    card.__paperAnimation?.();
    const type=variantIndex++%8, textureName=textureNames[type];
    card.dataset.paperVariant=String(type);card.dataset.paperTexture=textureName;
    const oldPosition=card.style.position,oldVisibility=content.style.visibility,oldContentPosition=content.style.position,oldZ=content.style.zIndex,oldBackground=content.style.background;
    if(getComputedStyle(card).position==='static')card.style.position='relative';
    const sheet=document.createElement('canvas');sheet.setAttribute('aria-hidden','true');Object.assign(sheet.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'0'});card.insertBefore(sheet,content);
    content.style.position='relative';content.style.zIndex='1';content.style.background='transparent';content.style.visibility='hidden';
    const ctx=sheet.getContext('2d'),texture=document.createElement('canvas'),tctx=texture.getContext('2d');
    if(!ctx||!tctx){sheet.remove();content.style.visibility=oldVisibility;return;}
    let width=0,height=0,dpr=1,flat=[];
    function resize(){const r=card.getBoundingClientRect();if(!r.width||!r.height)return;width=r.width;height=r.height;dpr=Math.min(devicePixelRatio||1,2);sheet.width=Math.ceil(width*dpr);sheet.height=Math.ceil(height*dpr);texture.width=sheet.width;texture.height=sheet.height;tctx.setTransform(dpr,0,0,dpr,0,0);paintTexture(tctx,width,height,type,type*97+Math.round(width+height));ctx.setTransform(dpr,0,0,dpr,0,0);flat=Array.from({length:ROWS+1},(_,y)=>Array.from({length:COLS+1},(_,x)=>({x:width*x/COLS,y:height*y/ROWS})));}
    let timer=0,cancelled=false,finished=false;const observer=new ResizeObserver(()=>{if(!card.isConnected){cancel();return;}resize();draw(finished?1:lastProgress);});
    const restore=()=>{content.style.visibility=oldVisibility;content.style.position=oldContentPosition;content.style.zIndex=oldZ;content.style.background=oldBackground;if(card.style.position==='relative'&&oldPosition==='')card.style.position='';};
    const cancel=()=>{if(cancelled)return;cancelled=true;clearTimeout(timer);observer.disconnect();active.delete(cancel);sheet.remove();restore();if(card.__paperAnimation===cancel)delete card.__paperAnimation;};cancel.card=card;card.__paperAnimation=cancel;active.add(cancel);observer.observe(card);
    let lastProgress=0;
    function point(x,y,p){const u=x/COLS,v=y/ROWS,q=1-p,theta=u*Math.PI*4;let X=u,Y=v,z=0;
      switch(type){
        case 0:{const a=Math.sin(theta);X=u*p+(1-p)*(.5+.5*Math.sin(theta));z=Math.cos(theta*1.5)*width*.11*q;break;}
        case 1:{const a=Math.sin(v*Math.PI*4);Y=v*p+(1-p)*(.5+.5*Math.sin(v*Math.PI*4));z=Math.cos(v*Math.PI*6)*height*.10*q;break;}
        case 2:{const t=1-p;X=.5+(u-.5)*(.12+.88*p);Y=v*p+t;z=Math.sin(v*Math.PI)*height*.12*t;break;}
        case 3:{const t=1-p;X=u*p+t;Y=.5+(v-.5)*(.12+.88*p);z=Math.sin(u*Math.PI)*width*.12*t;break;}
        case 4:{const t=1-p,dist=(u+v)/Math.SQRT2;const f=Math.exp(-Math.pow(dist/(.22+.78*t),2));X=.5+(u-.5)*p;Y=.5+(v-.5)*p;z=height*.16*t*f;break;}
        case 5:{const d=(u+v)/2,front=p;const f=Math.max(0,1-Math.abs(d-front)*5);X=u*p+(1-p)*(.5+(.5-u)*Math.cos((u+v)*Math.PI/2));Y=v*p+(1-p)*(.5+(.5-v)*Math.cos((u+v)*Math.PI/2));z=width*.10*f*q;break;}
        case 6:{const side=u<.5?-1:1,local=u<.5?u*2:(1-u)*2;X=.5+(u-.5)*p;Y=v*p+(1-p)*(.5+(v-.5)*local);z=width*.09*Math.sin(local*Math.PI)*q;break;}
        default:{const wave=Math.sin(u*Math.PI*2);X=.5+(u-.5)*p;Y=.5+(v-.5)*p+(1-p)*wave*.12;z=width*.09*Math.cos(u*Math.PI*2)*q;}
      }
      const perspective=1/(1+z/Math.max(width,height,1)*.7);return{x:width/2+(X-.5)*width*perspective,y:height/2+(Y-.5)*height*perspective,z};
    }
    function draw(progress){if(!width||!height)return;const p=progress*progress*(3-2*progress);ctx.clearRect(0,0,width,height);if(p>=1){ctx.drawImage(texture,0,0,width,height);return;}const pts=flat.map((row,y)=>row.map((_,x)=>point(x,y,p)));
      for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){const defs=[[[x,y],[x+1,y],[x+1,y+1]],[[x,y],[x+1,y+1],[x,y+1]]];for(const def of defs){const [i,j,k]=def;const a=pts[i[1]][i[0]],b=pts[j[1]][j[0]],c=pts[k[1]][k[0]],s1=flat[i[1]][i[0]],s2=flat[j[1]][j[0]],s3=flat[k[1]][k[0]],ux=s2.x-s1.x,uy=s2.y-s1.y,vx=s3.x-s1.x,vy=s3.y-s1.y,det=ux*vy-uy*vx;if(Math.abs(det)<1e-6)continue;const ax=((b.x-a.x)*vy-(c.x-a.x)*uy)/det,bx=((c.x-a.x)*ux-(b.x-a.x)*vx)/det,ay=((b.y-a.y)*vy-(c.y-a.y)*uy)/det,by=((c.y-a.y)*ux-(b.y-a.y)*vx)/det;ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.clip();ctx.transform(ax,ay,bx,by,a.x-ax*s1.x-bx*s1.y,a.y-ay*s1.x-by*s1.y);ctx.drawImage(texture,0,0,width,height);ctx.restore();const shade=Math.max(0,Math.min(.22,(Math.abs(a.z)+Math.abs(b.z)+Math.abs(c.z))/Math.max(width,height)*.22));ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.fillStyle=`rgba(35,28,18,${shade})`;ctx.fill();ctx.restore();}}
    }
    resize();observer.observe(card);if(reduceMotion?.matches||!width||!height){draw(1);finished=true;content.style.visibility=oldVisibility;return;}
    const started=performance.now();function frame(){if(cancelled||!card.isConnected){cancel();return;}const elapsed=performance.now()-started;lastProgress=Math.min(1,elapsed/DURATION);draw(lastProgress);if(elapsed>=DURATION){finished=true;draw(1);content.style.visibility=oldVisibility;clearTimeout(timer);return;}timer=setTimeout(frame,FRAME_MS);}frame();
  }
  window.animatePaper=animatePaper;
})();