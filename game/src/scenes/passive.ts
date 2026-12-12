import {loc} from './awakeningPanel';
import type {Passive} from '../core/types';
export function trait(id:Passive,n:number){
  return {
    angler:[loc('Steady Hands','稳钓','安定の手'),loc('Tension gain','张力增长','張力上昇')+' −'+10*n+'%'],
    vitality:[loc('Vitality','强健','生命力'),loc('Max HP','最大生命','最大HP')+' +'+15*n],
    guard:[loc('Iron Skin','铁壁','鉄壁'),loc('Defence','防御','防御')+' +'+2*n],
    stride:[loc('Fleet Feet','疾行','俊足'),loc('Speed','移动速度','移動速度')+' +'+4*n+'%']
  }[id];
}