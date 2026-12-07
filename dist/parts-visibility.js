// Only a new step or an explicit request restarts the one-minute window.
export class PartsVisibility {
 constructor(onChange,{duration=60000,setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}={}){Object.assign(this,{onChange,duration,setTimer,clearTimer});this.key=null;this.visible=false;this.timer=null;this.generation=0;}
 setStep(key){if(key===this.key)return;this.key=key;if(key===null)this.hide();else this.show();}
 show(){if(this.key===null)return false;this.clearTimer(this.timer);const generation=++this.generation;this.visible=true;this.onChange(true);this.timer=this.setTimer(()=>{if(generation===this.generation)this.hide();},this.duration);return true;}
 hide(){this.clearTimer(this.timer);this.timer=null;++this.generation;this.visible=false;this.onChange(false);}
 dispose(){this.key=null;this.hide();}
}
