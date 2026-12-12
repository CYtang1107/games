import { Fishing } from './fishing';

export type Stage='ready'|'casting'|'flight'|'waiting'|'bite'|'fight'|'caught'|'lost';
export class Angling {
  stage:Stage='ready';
  ms=0;
  power=0;
  tension=0;
  distance=0;
  waitMs=0;
  reason:'early'|'late'|'snap'|'away'='early';
  private clock=0;
  private fish:Fishing;
  constructor(private silver=false,roll:()=>number=Math.random,private angler=0){
    this.fish=new Fishing(roll,1450);
  }
  private start(stage:Stage){this.stage=stage;this.ms=0;}
  private miss(reason:Angling['reason']){this.reason=reason;this.start('lost');}
  tick(delta:number,pressed:boolean,held:boolean):Stage {
    const dt=Math.min(100,Math.max(0,delta));
    this.clock+=dt;
    this.ms+=dt;
    switch(this.stage){
      case 'caught':case 'lost':
        if(this.ms<550)break;
        // Start the next cast directly from the result.
      case 'ready':
        if(pressed){this.power=0;this.start('casting');}
        break;
      case 'casting':
        this.power=Math.min(1,this.ms/1000);
        if(!held){this.distance=6+Math.round(10*this.power);this.start('flight');}
        break;
      case 'flight':
        if(this.ms>=520){this.fish.cast(this.clock);this.start('waiting');}
        break;
      case 'waiting':case 'bite': {
        const event=this.fish.update(this.clock);
        if(event.kind==='missed'){this.miss('late');break;}
        if(event.kind==='bite')this.start('bite');
        if(pressed){
          const out=this.fish.reel(this.clock);
          if(out.kind==='caught'){
            this.waitMs=out.waitMs;
            this.tension=.22;
            this.start('fight');
          }else this.miss('early');
        }
        break;
      }
      case 'fight': {
        const surge=Math.sin(this.ms/370)>0.45;
        this.tension=Math.max(0,this.tension+dt*(held?(surge ? .00064:.00032)*(this.silver ? .78:1)*(1-.1*this.angler):-.00072));
        this.distance+=dt*(held?-(this.silver ? .0048:.004):.0011);
        if(this.tension>=1)this.miss('snap');
        else if(this.distance>21 || this.ms>40000)this.miss('away');
        else if(this.distance<=0){this.distance=0;this.start('caught');}
        break;
      }
    }
    return this.stage;
  }
}
