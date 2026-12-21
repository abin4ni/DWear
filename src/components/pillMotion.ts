// Cadenza bottom-nav port. See COMPONENT_REFERENCES.md for upstream version and scope.
const PILL_TAP_DURATION=350;
const pillRailPulse='--pill-rail-pulse';

function beginPillTap(group: HTMLElement,position: number[],lift: number){
  return {
    start:performance.now(),from:position.slice(),lift,
    rail:Number(group.style.getPropertyValue(pillRailPulse))
  };
}

function samplePillTap(group: HTMLElement,tap: ReturnType<typeof beginPillTap>,target: number[],now: number){
  const progress=Math.max(0,(now-tap.start)/PILL_TAP_DURATION);
  if(progress>=1)return null;
  const tail=(1-progress)**3;
  // Apply the same damped response to every travel distance. Taper the
  // residual motion to zero at the deadline, including the glass and rail.
  const spring=1-(1-progress**2)*Math.exp(-8*progress)*
    (Math.cos(6.4*progress)+1.25*Math.sin(6.4*progress));
  const lift=tap.from[5]*tail+tap.lift*8*progress*tail*(1-Math.min(tap.from[5],1));
  const rail=(tap.rail+1.7*Math.sin(2*Math.PI*progress))*tail;
  group.style.setProperty(pillRailPulse,String(rail));
  const bounds=target.slice(0,4).map((value,index)=>tap.from[index]+(value-tap.from[index])*spring);
  return [...bounds,tap.from[4]*tail,lift];
}

const pillOptions = (group: HTMLElement) => Array.from(group.querySelectorAll('button'))
const selectedPillOption = (group: HTMLElement) => pillOptions(group).find(b => b.matches('[aria-current=page]'))
function measurePillOption(group: HTMLElement, option: HTMLButtonElement){
  if(option.offsetParent===group)return [option.offsetLeft,option.offsetTop,option.offsetWidth,option.offsetHeight];
  // Use CSS pixels even when an opening popover visually scales the group.
  const frame=group.getBoundingClientRect(),rect=option.getBoundingClientRect();
  const sx=frame.width/group.offsetWidth||1,sy=frame.height/group.offsetHeight||1;
  return [(rect.left-frame.left)/sx-group.clientLeft+group.scrollLeft,
    (rect.top-frame.top)/sy-group.clientTop+group.scrollTop,rect.width/sx,rect.height/sy]
    .map(value=>Math.round(value*10)/10);
}

type Gesture = {
  id: number | string; pointerId?: number; x: number; y: number; start: number
  lastX: number; lastTime: number; vx: number; dragging: boolean
}
function createPillInteraction(group: HTMLElement) {
  const tapLift=.40
  const reducedMotion=matchMedia('(prefers-reduced-motion:reduce)');
  const controller=new AbortController();
  const {signal}=controller;
  function listen<K extends keyof WindowEventMap>(element: HTMLElement | Window, type: K,
    handler: (event: WindowEventMap[K]) => void, options?: AddEventListenerOptions) {
    element.addEventListener(type, handler as EventListener, {...options,signal})
  }
  const enabled=()=>pillOptions(group).filter(tab=>tab.offsetWidth&&!tab.matches(':disabled,[aria-disabled=true]')&&!tab.querySelector('input:disabled'));
  const active=()=>selectedPillOption(group);
  const properties=['--nav-drag-x','--nav-drag-y','--nav-drag-width','--nav-drag-height','--nav-glint-x','--nav-glint-angle','--nav-edge-shift','--nav-material'];
  const threshold=6;
  const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
  const rubber=(over:number,dim:number)=>over===0?0:(Math.sign(over)*(Math.abs(over)*dim*0.35)/(dim+0.35*Math.abs(over)));
  let target:number[],position:number[],velocity=[0,0,0,0,0,0],frame=0,dragFrame=0,lastFrame=0;
  let gesture: Gesture | null = null, tapMotion: ReturnType<typeof beginPillTap> | null = null
  let blockClick=false,blockClickTimer=0;

  function freeze() {
    cancelAnimationFrame(frame);
    frame=0;
    cancelAnimationFrame(dragFrame);
    dragFrame=0;
    tapMotion=null;
    group.style.removeProperty(pillRailPulse);
  }

  function paintedBounds() {
    const [left,top,width,height,stretch,lift]=position;
    const extension=Math.max(0,stretch);
    const l=Math.max(0,lift);
    const cushionX=l*4;
    const cushionY=l*3.6;
    const liftOffset=l*2.5;
    const visualWidth=width+extension+cushionX,visualHeight=height+cushionY;
    const x=left-(extension+cushionX)/2,y=top-liftOffset;

    return [x,y,visualWidth,visualHeight,l];
  }

  function paint() {
    if(!position)return;
    const [left,top,width,height,lift]=paintedBounds();
    const groupWidth=Math.max(1,group.clientWidth);
    const ratio=clamp((left+width/2)/groupWidth,0,1);
    const vx=gesture?gesture.vx:velocity[0];
    const tilt=reducedMotion.matches?0:clamp(vx/900,-1,1);
    const glintX=clamp(50+(ratio-0.5)*56+tilt*18,12,88).toFixed(1)+'%';
    const glintAngle=(168-tilt*14).toFixed(1)+'deg';
    const edgeShift=reducedMotion.matches?'0px':clamp(vx/140,-3.5,3.5).toFixed(2)+'px';
    group.style.setProperty(properties[0],left+'px');
    group.style.setProperty(properties[1],top+'px');
    group.style.setProperty(properties[2],width+'px');
    group.style.setProperty(properties[3],height+'px');
    group.style.setProperty(properties[4],glintX);
    group.style.setProperty(properties[5],glintAngle);
    group.style.setProperty(properties[6],edgeShift);
    const material=reducedMotion.matches?0:clamp(lift,0,1);
    group.style.setProperty(properties[7],material.toFixed(3));
    group.toggleAttribute('data-touch-nav-pill-raised',material>.001);
  }

  function resetPresentation() {
    freeze();
    position=target?.slice();
    velocity=[0,0,0,0,0,0];
    properties.forEach(property=>group.style.removeProperty(property));
    group.removeAttribute('data-touch-nav-pill-raised');
  }

  function stepDrag(now:number) {
    if(!gesture||!position){dragFrame=0;return;}
    const dt=clamp((now-lastFrame)/1000,0.001,0.032);
    lastFrame=now;
    if(now-gesture.lastTime>28){
      gesture.vx*=Math.exp(-20*dt);
      if(Math.abs(gesture.vx)<4)gesture.vx=0;
    }
    const desiredStretch=reducedMotion.matches?0:clamp(Math.abs(gesture.vx)/28,0,14);
    const desiredLift=reducedMotion.matches?0:1;
    // Elastic spring for horizontal stretch and glass lift while tracking finger 1:1
    velocity[4]+=(360*(desiredStretch-position[4])-27*velocity[4])*dt;
    position[4]+=velocity[4]*dt;
    velocity[5]+=(520*(desiredLift-position[5])-32*velocity[5])*dt;
    position[5]+=velocity[5]*dt;
    paint();
    dragFrame=requestAnimationFrame(stepDrag);
  }

  function startDragLoop() {
    if(dragFrame)return;
    lastFrame=performance.now();
    dragFrame=requestAnimationFrame(stepDrag);
  }

  function tick(now:number) {
    let remaining=clamp((now-lastFrame)/1000,0,0.035);
    lastFrame=now;
    while(remaining>0) {
      const dt=Math.min(remaining,1/120);
      // Position keeps the reference spring. Stretch and lift settle toward the flat target.
      const desired=target;
      const stiffness=[440,440,440,440,380,380];
      const damping=[32,32,32,32,28,32];
      for(let i=0;i<6;i++) {
        velocity[i]+=(stiffness[i]*(desired[i]-position[i])-damping[i]*velocity[i])*dt;
        position[i]+=velocity[i]*dt;
        if(i>=4&&position[i]<0){position[i]=0;velocity[i]=0;}
      }
      remaining-=dt;
    }
    const done=position.slice(0,5).every((v,i)=>Math.abs(v-target[i])<0.15&&Math.abs(velocity[i])<4)
      &&Math.abs(position[5]-target[5])<0.02&&Math.abs(velocity[5])<0.15;
    if(done) {
      resetPresentation();
      return;
    }
    paint();
    frame=requestAnimationFrame(tick);
  }

  function settle() {
    cancelAnimationFrame(dragFrame);
    dragFrame=0;
    if(!target||!position||reducedMotion.matches) {
      resetPresentation();
    }else if(!frame) {
      velocity[4]=Math.min(0,velocity[4]);
      velocity[5]=Math.min(0,velocity[5]);
      paint();
      lastFrame=performance.now();
      frame=requestAnimationFrame(tick);
    }
  }

  function tickTap(now:number) {
    if(!tapMotion)return;
    const next=samplePillTap(group,tapMotion,target,now);
    if(!next){resetPresentation();return;}
    velocity[0]=(next[0]-position[0])/Math.max(.001,(now-lastFrame)/1000);
    position=next;
    lastFrame=now;
    paint();
    frame=requestAnimationFrame(tickTap);
  }

  function align([left,top,width,height]:number[],animate:boolean) {
    // Drag release already sets its destination before it activates the tab.
    const changedTab=!!target&&(target[0]!==left||target[1]!==top);
    target=[left,top,width,height,0,0];
    // Size changes can arrive while a rebuilt page is still laying out. Keep
    // the current animation clock and let its next frame use the new bounds.
    if(gesture||(!animate&&frame&&!reducedMotion.matches))return;
    if(!animate||!position||reducedMotion.matches){
      resetPresentation();
    }else if(changedTab){
      cancelAnimationFrame(frame);
      tapMotion=beginPillTap(group,position,tapLift);
      lastFrame=tapMotion.start;
      paint();
      frame=requestAnimationFrame(tickTap);
    }else if(tapMotion){
      if(!frame)frame=requestAnimationFrame(tickTap);
    }else{
      settle();
    }
  }

  function ensurePosition() {
    if(position)return true;
    const selected=active();
    if(!selected||!selected.offsetWidth)return false;
    target=[...measurePillOption(group,selected),0,0];
    position=target.slice();
    return true;
  }

  function touchesPill(touch:Touch | PointerEvent, hit:EventTarget | null) {
    if(!(hit instanceof Node) || document.querySelector('dialog[open]'))return false;
    const selected=active();
    if(!selected||!enabled().includes(selected)||!ensurePosition())return false;
    if(selected.contains(hit))return true;
    // A moving pill can be painted over another tab. Use the painted bounds
    // as well as the selected button's hit area, without adding an overlay.
    const bounds=group.getBoundingClientRect();
    const [left,top,width,height]=paintedBounds();
    const x=touch.clientX-bounds.left-group.clientLeft+group.scrollLeft;
    const y=touch.clientY-bounds.top-group.clientTop+group.scrollTop;
    return x>=left&&x<=left+width&&y>=top&&y<=top+height;
  }

  // Touch events stay on the original nav target as the finger crosses labels.
  listen(group,'touchstart',event=>{
    if(event.touches.length!==1){cancelTouch();return;}
    clearTimeout(blockClickTimer);
    blockClick=false;
    const touch=event.changedTouches[0];
    if(!touchesPill(touch,event.target))return;
    freeze();
    velocity=[0,0,0,0,velocity[4],velocity[5]];
    gesture={
      id:touch.identifier,
      x:touch.clientX,
      y:touch.clientY,
      start:position[0],
      lastX:touch.clientX,
      lastTime:performance.now(),
      vx:0,
      dragging:false
    };
    if(!reducedMotion.matches)position[5]=Math.max(position[5],0.45);
    paint();
    if(!reducedMotion.matches)startDragLoop();
  },{passive:true});

  function trackedTouch(event:TouchEvent) {
    return Array.from(event.changedTouches).find(touch=>touch.identifier===gesture?.id);
  }

  function followClientX(clientX:number) {
    if(!gesture)return;
    const now=performance.now();
    const dt=Math.max(0.004,(now-gesture.lastTime)/1000);
    const instantVx=(clientX-gesture.lastX)/dt;
    gesture.vx=gesture.vx*0.45+instantVx*0.55;
    gesture.lastX=clientX;
    gesture.lastTime=now;
    const dx=clientX-gesture.x;
    const tabs=enabled();
    const first=tabs[0],last=tabs[tabs.length-1];
    if(!first)return;
    const [minLeft]=measurePillOption(group,first),[lastLeft,,lastWidth]=measurePillOption(group,last);
    const maxLeft=Math.max(minLeft,lastLeft+lastWidth-position[2]);
    const raw=gesture.start+dx;
    let left=clamp(raw,minLeft,maxLeft);
    if(!reducedMotion.matches){
      if(raw<minLeft)left=minLeft+clamp(rubber(raw-minLeft,24),-2.5,0);
      else if(raw>maxLeft)left=maxLeft+clamp(rubber(raw-maxLeft,24),0,2.5);
    }
    position[0]=left;
    if(reducedMotion.matches){position[4]=0;position[5]=0;}
    paint();
  }

  function follow(touch:Touch) {
    followClientX(touch.clientX);
  }

  function commitDragRelease(clientX:number,clientY:number,wasDragging:boolean,releaseVx:number) {
    gesture=null;
    if(wasDragging) {
      if(!reducedMotion.matches)velocity[0]=clamp(releaseVx,-1600,1600);
      blockNextClick();
      const bounds=group.getBoundingClientRect();
      const slop=44;
      if(clientX>=bounds.left-slop&&clientX<=bounds.right+slop&&clientY>=bounds.top-slop&&clientY<=bounds.bottom+slop) {
        const [left,,width]=paintedBounds();
        const center=left+width/2;
        const distance=(tab:HTMLButtonElement)=>{
          const [x,,w]=measurePillOption(group,tab);
          return Math.abs(x+w/2-center);
        };
        const selected=active();
        const nearest=enabled().reduce((closest,tab)=>!closest||distance(tab)<distance(closest)?tab:closest,selected);
        if(nearest&&nearest!==selected){
          target=[...measurePillOption(group,nearest),0,0];
          nearest.click();
        }
      }
    }
    if(!signal.aborted)settle();
  }

  listen(group,'touchmove',event=>{
    if(event.touches.length!==1){cancelTouch();return;}
    const touch=trackedTouch(event);
    if(!gesture||!touch)return;
    if(!gesture.dragging) {
      const dx=Math.abs(touch.clientX-gesture.x),dy=Math.abs(touch.clientY-gesture.y);
      if(Math.max(dx,dy)<threshold)return;
      blockClick=true;
      if(dy>=dx){cancelTouch();return;}
      gesture.dragging=true;
    }
    if(event.cancelable)event.preventDefault();
    follow(touch);
  },{passive:false});

  listen(group,'touchend',event=>{
    const touch=trackedTouch(event);
    if(!gesture||!touch)return;
    const wasDragging=gesture.dragging;
    const releaseVx=gesture.vx;
    if(wasDragging) {
      if(event.cancelable)event.preventDefault();
      follow(touch);
    }
    commitDragRelease(touch.clientX,touch.clientY,wasDragging,releaseVx);
  },{passive:false});

  function blockNextClick(){
    blockClick=true;
    clearTimeout(blockClickTimer);
    blockClickTimer=setTimeout(()=>{blockClick=false;},350);
  }

  function cancelTouch() {
    if(!gesture)return;
    releaseCapture();
    gesture=null;
    blockNextClick();
    settle();
  }
  listen(group,'touchcancel',cancelTouch);
  listen(group,'contextmenu',event=>{if(gesture)event.preventDefault();});
  listen(group,'pointerdown',event=>{
    if(event.pointerType==='mouse')blockClick=false;
    if(event.pointerType==='touch'||event.button!==0)return;
    if(!touchesPill(event,event.target))return;
    clearTimeout(blockClickTimer);
    freeze();
    velocity=[0,0,0,0,velocity[4],velocity[5]];
    gesture={
      id:'pointer:'+event.pointerId,
      pointerId:event.pointerId,
      x:event.clientX,
      y:event.clientY,
      start:position[0],
      lastX:event.clientX,
      lastTime:performance.now(),
      vx:0,
      dragging:false
    };
    if(!reducedMotion.matches)position[5]=Math.max(position[5],0.45);
    paint();
    if(!reducedMotion.matches)startDragLoop();
  });
  listen(group,'pointermove',event=>{
    if(!gesture||gesture.id!=='pointer:'+event.pointerId)return;
    if(!gesture.dragging){
      const dx=Math.abs(event.clientX-gesture.x),dy=Math.abs(event.clientY-gesture.y);
      if(Math.max(dx,dy)<threshold)return;
      blockClick=true;
      if(dy>=dx){cancelTouch();return;}
      gesture.dragging=true;
      try{group.setPointerCapture(event.pointerId);}catch{}
    }
    followClientX(event.clientX);
  });
  const endPointer=(event:PointerEvent)=>{
    if(!gesture||gesture.id!=='pointer:'+event.pointerId)return;
    const wasDragging=gesture.dragging;
    const releaseVx=gesture.vx;
    if(wasDragging)followClientX(event.clientX);
    try{if(group.hasPointerCapture(event.pointerId))group.releasePointerCapture(event.pointerId);}catch{}
    commitDragRelease(event.clientX,event.clientY,wasDragging,releaseVx);
  };
  listen(group,'pointerup',endPointer);
  listen(window,'pointerup',endPointer);
  listen(window,'pointercancel',event=>{
    if(gesture?.id==='pointer:'+event.pointerId)cancelTouch();
  });
  listen(window,'blur',cancelTouch);
  listen(group,'click',event=>{
    if(!blockClick||!event.isTrusted||!event.detail)return;
    event.preventDefault();
    event.stopPropagation();
    blockClick=false;
  },{capture:true});

  function releaseCapture() {
    const id=gesture?.pointerId
    if(id!==undefined && group.hasPointerCapture(id))group.releasePointerCapture(id)
  }
  function resetGesture() {
    if(gesture)blockNextClick()
    releaseCapture()
    gesture=null
    resetPresentation()
  }
  reducedMotion.addEventListener('change',resetGesture,{signal})
  listen(window,'resize',resetGesture)
  listen(window,'touchstart',event=>{
    if(event.touches.length>1)cancelTouch()
  },{capture:true,passive:true})
  group.setAttribute('data-touch-nav-pill','')
  return {
    align, resetGesture,
    destroy(){
      controller.abort()
      resetGesture()
      clearTimeout(blockClickTimer)
      group.removeAttribute('data-touch-nav-pill')
    }
  }
}

// React keeps the same four buttons mounted. aria-current is the source of truth.
export function pillMotion(group: HTMLElement) {
  const motion=createPillInteraction(group)
  let geometry: number[] | undefined
  function update(animate:boolean) {
    const selected=selectedPillOption(group)
    if(!selected?.offsetWidth){
      geometry=undefined
      motion.resetGesture()
      return
    }
    const next=measurePillOption(group,selected)
    if(next.every((value,i)=>value===geometry?.[i]))return
    group.setAttribute('data-pill-ready','')
    ;['x','y','width','height'].forEach((key,i)=>group.style.setProperty('--pill-'+key,next[i]+'px'))
    motion.align(next,animate && !!geometry)
    geometry=next
  }
  const resize=new ResizeObserver(()=>update(false))
  resize.observe(group)
  pillOptions(group).forEach(button=>resize.observe(button))
  const selection=new MutationObserver(()=>update(true))
  selection.observe(group,{subtree:true,attributes:true,attributeFilter:['aria-current']})
  // Native modal dialogs already make the background inert. Cancel captured input too.
  const modal=new MutationObserver(()=>{
    if(document.querySelector('dialog[open]'))motion.resetGesture()
  })
  modal.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  update(false)
  return ()=>{
    modal.disconnect()
    selection.disconnect()
    resize.disconnect()
    motion.destroy()
    group.removeAttribute('data-pill-ready')
  }
}
